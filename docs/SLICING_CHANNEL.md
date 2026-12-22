# Slicing for users: the `slicing` area of the control channel

As of 2026-12-21. **Part of camera contract 1** (a new area of the general control channel; neither side needs a
new contract number, as each ignores message types it does not know). How a person who is no admin but has the
permission `slicing.own` slices their own 3D request through the app (phase 3 of the permission overhaul, to-do
`slicing-for-users`, decided by the owner on 2026-12-21): the app asks the bridge over the bridge's control channel
([CAMERA_CHANNEL.md](CAMERA_CHANNEL.md), section 2), the bridge slices as for the admin's slicing view (AP-60,
`bruno-bridge` `docs/ARCHITECTURE.md`, "Slicing service"), and the result comes back to the app as an event of the
[bridge → app channel](BRIDGE_APP_CHANNEL.md#46-slicing-results) with its layer preview by
[an HTTPS call](BRIDGE_APP_CHANNEL.md#13-slicing-previews).

```
friend's browser ──HTTPS──▶ app Worker ──RPC──▶ Durable Object BridgeHub ◀──WebSocket── bridge
                               │  D1: request_slicings                                 │ slices (OrcaSlicer)
                               │  R2: slicings/<id>.blp.gz ◀──PUT preview──────────────┤
                               └──────────────◀── POST /api/bridge/events (slicing_ended)┘ (outbox)
```

## 1. Principles

- **The bridge's slicing pipeline is the admin's**: the same sandboxed OrcaSlicer, the nozzle the printer reports
  (or the one it reported last), the plate type set at the bridge, one slicing at a time. **The result is an
  ordinary job of the bridge's queue, on hold**, marked as sliced by the requester. Nothing here releases or starts
  a job, touches the plate, the plug or the AMS. **Printing stays the admin's**: the admin releases the job as any
  other (pre-flight, plate confirmation).
- **What a friend chooses:** the model's turn (or OrcaSlicer's own orientation), one of **OrcaSlicer's server
  presets** for the nozzle in the printer (never the owner's desktop presets), and a filament: **a spool of the
  app's inventory with filament left** (the list every signed-in person already sees, `GET /api/filaments`) or,
  with no inventory, a material. No AMS slot: the job's release pre-flight maps the slot by material and colour
  (AP-23), and a spool that is not loaded keeps the job blocked until the admin loads it.
- **The app decides who may slice** (`slicing.own` of `src/shared/permissions.ts`, the request is the person's own,
  a 3D request, still waiting, the file an STL or a 3MF project of it) and holds the limits (one slicing under way per person, 20
  a day). The bridge trusts the app's channel for these and checks what it checks for every slicing.
- **The bridge starts every connection**, as before. The channel carries the requests and the live state; the final
  result goes through the outbox (at least once, idempotent) and its preview by HTTPS.
- **Admins first:** the bridge runs one slicing at a time. App slicings wait in a short line at the bridge; an
  admin's slicing in the slicing view never waits behind them – it waits only for the one that runs (409 while it
  runs, as before).

## 2. Messages

JSON objects as every message of the channel (16 KiB at most, snake_case, unknown types and fields ignored). The
bridge lists `"slicing"` in `features` of its `hello` when it can slice for the app (a slicer and the app access are
set up); the app offers slicing to friends only while such a bridge is connected.

### 2.1 From the app

| `type` | When | Fields |
| --- | --- | --- |
| `slicing.start` | A person pressed "Slice"; again after a reconnect for one the bridge does not know ([2.3](#23-after-a-reconnect)) | below |
| `slicing.cancel` | The person cancelled | `slicing_id` |
| `slicing.discard` | The result is no longer wanted: the file was deleted, the request was rejected, deleted or moved to paper, or a newer result replaced it outside the bridge | `slicing_id` |
| `slicing.sync` | After every `hello` of a bridge that lists `slicing` | `open`: the ids of the app's slicings that have not ended (at most 50) |

`slicing.start`:

```json
{
  "type": "slicing.start",
  "slicing_id": "5b0f0a9e-6c1d-4b8e-9a51-0f2c3d4e5f60",
  "request_id": 17,
  "file_id": 42,
  "profile_id": "server:0.20mm Standard @BBL P2S (server)",
  "plate": null,
  "filament": { "kind": "spool", "spool_id": 7 },
  "filaments": null,
  "rotate": { "x": 0, "y": 90, "z": 0 },
  "orient": false,
  "replaces_job_id": 51,
  "user_id": 4
}
```

| Field | Type | Meaning |
| --- | --- | --- |
| `slicing_id` | UUID | The app's id of the slicing. A start with an id the bridge knows is a repeat: it answers with the state of that slicing and starts nothing |
| `request_id`, `file_id` | integer ≥ 1 | The request and its model file, as in [BRIDGE_APP_CHANNEL.md section 12](BRIDGE_APP_CHANNEL.md#12-model-files-for-slicing): the bridge fetches the file the same way |
| `profile_id` | string | A profile of the latest `slicing.catalog`. The bridge refuses any other, also a desktop preset |
| `filament` | `{ "kind": "spool", "spool_id" }` \| `{ "kind": "material", "material", "color_hex" }` | A spool of the app's inventory (the bridge reads it fresh from the app, as for a slot); or a material (`PLA`, upper or lower case) with a colour `#RRGGBB` or `null` – then OrcaSlicer's generic preset of the material |
| `plate` | integer 1–1000 \| null | The plate of a 3MF project ([SLICING_3MF.md](SLICING_3MF.md)); `null` or absent: the only one, `plate_missing` when there are several |
| `filaments` | array \| null | In place of `filament`, exactly one of the two: `[{ "colour", "filament" }]`, a filament (as in `filament`) for every colour the plate uses, by the project's filament number (1–64), each once. The same filament twice is printed as one. All of one material, at most `max_filaments` different ones |
| `rotate` | `{ x, y, z }` | Degrees about the bed's axes, −360 to 360, as for the admin's slicing |
| `orient` | boolean | OrcaSlicer lays the model down itself; `rotate` is then ignored. Turning and laying down a plate with several objects is refused (`project_unsupported`) |
| `replaces_job_id` | integer ≥ 1 \| null | The job an earlier result of the same request, file and plate became (from its `slicing_ended`). The bridge replaces it only while it still waits on hold; when it was released, started or ended meanwhile, the new slicing is **refused** (`already_released`) – a friend never adds a second job |
| `user_id` | integer ≥ 1 | The requester, for the bridge's log and the job's mark; never shown to others |

### 2.2 From the bridge

| `type` | When | Fields |
| --- | --- | --- |
| `slicing.catalog` | After `hello`, and whenever it changes (looked at every 30 s, so a new nozzle or plate shows within 30 s) | below |
| `slicing.state` | At every change of an app slicing (the bytes fetched at most once a second), and as the answer to `slicing.sync` and to a repeated `slicing.start` | below |

`slicing.catalog`: what a friend may choose now.

```json
{
  "type": "slicing.catalog",
  "available": true,
  "reason": null,
  "nozzle": { "diameter_mm": 0.4, "flow": "standard" },
  "plate_type": "textured_plate",
  "max_model_bytes": 67108864,
  "model_formats": ["stl", "3mf"],
  "max_filaments": 4,
  "mock": false,
  "profiles": [
    {
      "id": "server:0.20mm Standard @BBL P2S (server)",
      "name": "0.20mm Standard @BBL P2S (server)",
      "layer_height_mm": 0.2,
      "variant": "standard",
      "tree_supports": false,
      "supports": false
    }
  ]
}
```

| Field | Meaning |
| --- | --- |
| `available` | A slicing can start now |
| `reason` | `null` when available; otherwise `nozzle_unknown` (no nozzle known), `no_machine_preset` (no printer preset for the nozzle), `plate_unknown` (no plate type set at the bridge) |
| `nozzle` | The nozzle a slicing is for; `null` while unknown |
| `plate_type` | The plate type the bridge slices for (`textured_plate`, `cool_plate`, …), `null` while none is set |
| `max_model_bytes` | The largest model the bridge takes |
| `model_formats` | The model files it takes, by their ending. Absent (an older bridge): `["stl"]` |
| `max_filaments` | How many different filaments one print may have: the slots of the AMS, 4 while unknown. Absent (an older bridge): 1, and the app sends no `filaments` |
| `mock` | A stand-in slices (a bridge with mock hardware): the results are made up |
| `profiles` | **The server's presets only**, for the nozzle, in the bridge's order; the facets as in the bridge's `GET /api/slicing/profiles`. Empty while not available |

`slicing.state`:

```json
{
  "type": "slicing.state",
  "slicing_id": "5b0f0a9e-6c1d-4b8e-9a51-0f2c3d4e5f60",
  "status": "waiting",
  "position": 1,
  "status_since": "2026-12-21T14:03:00Z",
  "fetched_bytes": null,
  "total_bytes": null
}
```

| Field | Meaning |
| --- | --- |
| `status` | `waiting` (in the bridge's line), `fetching`, `slicing`, `importing`, `done`, `failed`, `cancelled`; `unknown` for an id the bridge does not know (only as an answer to `slicing.sync`) |
| `position` | While `waiting`: 1 for the next; otherwise `null` |
| `status_since` | When the status was reached (the bridge's clock) |
| `fetched_bytes`, `total_bytes` | While `fetching`: how much of the model has arrived; otherwise `null` or the last count |

The ended states are told here too, but **the result is the event `slicing_ended`** ([BRIDGE_APP_CHANNEL.md
4.6](BRIDGE_APP_CHANNEL.md#46-slicing-results)): the app shows "finishing" between a `done` here and the event.

### 2.3 After a reconnect

The bridge keeps its line of waiting app slicings **in memory**: a restart loses it, and a slicing that ran is
`failed` (`interrupted`) as every slicing a restart cuts off. So after every `hello` the app sends `slicing.sync`
with its open slicings, and for an answer `unknown`:

- a slicing the app still holds as `requested` or `waiting` (never begun at the bridge) is started again with the
  same `slicing.start`;
- any other one has ended without a word: the app marks it `failed` (`bridge_lost`).

A slicing the app holds as open for more than 30 minutes ends as `failed` (`timeout`) at the app: the bridge's own
limit is 16 minutes.

## 3. What the bridge does

- **Start:** a repeat (known `slicing_id`) answers its state. Otherwise the bridge checks what it can tell at once
  – the profile is a server preset of the catalog for the nozzle, a plate type is set, the line has room (8
  waiting) – and puts the slicing at the end of its line (`waiting`). What fails there is a `slicing_ended` with
  `status: "failed"` and no bridge slicing id: `profile_unknown`, `profile_wrong_nozzle`, `nozzle_unknown`,
  `no_machine_preset`, `plate_unknown`, `queue_full`, `already_released`, `spool_unknown` (no such spool in the
  app, or none with a material).
- **Running:** whenever no slicing runs, the first of the line starts as the admin's would: `fetching` → `slicing`
  → `importing` → `done`, with the filament of the spool or the material in place of a slot, and the replaced job
  (only on hold, same request and file, else refused before it starts). The job it becomes is on hold with its
  release pre-flight run: blocked when no loaded slot fits, which the automatic re-check lifts once the spool is
  loaded.
- **Cancel:** a waiting one leaves the line; a running one stops as the admin's cancel does (not once importing).
  Either way `slicing_ended` with `cancelled`.
- **Discard:** the job the slicing became is deleted while it still waits on hold for that request; otherwise it
  stays (the admin decides). No answer.
- **Ended:** the bridge uploads the preview ([BRIDGE_APP_CHANNEL.md section 13](BRIDGE_APP_CHANNEL.md#13-slicing-previews)),
  then writes `slicing_ended` into its outbox. A preview that could not be uploaded is `result.preview: false`.
  The admin's own slicings end with a `slicing_ended` as well (`origin: "admin"`, no preview upload): the app
  pushes it to the admins (to-do `slicing-done-push`).
- **The channel gone:** the line and a running slicing go on; their states are told again at the next `hello`
  (by `slicing.sync`), and the results wait in the outbox as every event.

## 4. What the app does

- **Data:** a row per slicing in `request_slicings` (D1): the request, the file, the person, the status, what was
  asked for, and from `slicing_ended` the figures, the error or warnings, the job, the preview's key in R2. The
  latest result of a request and file is its result; an earlier one is replaced. The preview lies in R2 at
  `slicings/<id>.blp.gz` and goes with its row.
- **The friend** asks the app's own endpoints (`bruno-workshop` `docs/API.md`, "Slicing for users") with the
  session; the app answers `503` while no bridge with `slicing` is connected. The page polls the slicing every
  2 s while it is under way and may be left: a push says when it ended (push type `slicing_ended`, the person's
  own; on by default).
- **The admin** sees on the request "Sliced by the requester – ready" with the figures, and prints with the
  existing release of that job (the admin's browser and the bridge over the VPN). A push `request_sliced` tells
  the admins (on by default).
- **Changes after slicing:** a deleted file, a rejected, deleted or moved request discard the result
  (`slicing.discard`); another spool chosen on the request marks it as outdated (the friend may slice again).
- **Cost:** the app shows grams × the spool's price per kg (or the material's typical price) as an estimate; the
  booking after the print stays what counts.

## 5. Limits

| Limit | Value |
| --- | --- |
| Slicings under way (waiting or running) per person | 1 |
| Slicings per person and day | 20 (admins: none) |
| Waiting at the bridge | 8 (beyond: `queue_full`) |
| Model | the app's upload limit (50 MB) and the bridge's 64 MiB |
| One run | the server's limits: 900 s, 3 GB, low CPU and I/O weight, nice 10 |
| Preview | 8 MiB gzipped ([section 13](BRIDGE_APP_CHANNEL.md#13-slicing-previews)) |
