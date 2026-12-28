# Slicing for users: the `slicing` area of the control channel

As of 2026-12-22 (the fixes of the independent review, to-do `slicing-review-fixes`: [section 6](#6-versions)). **Part of camera contract 1** (a new area of the general control channel; neither side needs a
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
  admin's slicing in the slicing view never waits behind them – only for the one that runs. The bridge still refuses
  it then (409, as before), but behind an app slicing the line holds back for it afterwards: until the admin starts
  again, for at most two minutes after that one ended. The text of the 409 says so then, and only then.

## 2. Messages

JSON objects as every message of the channel (16 KiB at most, snake_case, unknown types and fields ignored). The
bridge lists `"slicing"` in `features` of its `hello` when it can slice for the app (a slicer and the app access are
set up); the app offers slicing to friends only while such a bridge is connected.

### 2.1 From the app

| `type` | When | Fields |
| --- | --- | --- |
| `slicing.start` | A person pressed "Slice"; again after a reconnect for one the bridge does not know ([2.3](#23-after-a-reconnect)) | below |
| `slicing.cancel` | The person cancelled | `slicing_id` |
| `slicing.discard` | The slicing is no longer wanted: discarded in the app, the file deleted, the request rejected, deleted or moved to paper, the person's right or account taken away, or a result came for one that was cancelled. Again after every `hello` until the bridge confirms it (`slicing.discarded`) | `slicing_id` |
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
  "copies": 4,
  "others": [{ "file_id": 43, "copies": 2 }],
  "replaces_job_id": 51,
  "user_id": 4,
  "by_admin": false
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
| `copies` | integer 1–100, optional | How often the model, or the whole plate of a project, lies on the bed; OrcaSlicer arranges the copies. When not all of them fit, the slicing fails with `copies_do_not_fit` and becomes no job; its `detail` says how many do (`16 of 40`), `null` where nobody knows. Left out or `null`: 1. An older bridge ignores it: the app sends more than 1 only up to the catalog's `max_copies` |
| `others` | array of up to 15 `{ "file_id", "copies" }`, optional | Further STLs of the same request on the same plate, each file once and with its own number (1–100): one slicing of `file_id` and one job, in one filament and profile, arranged by OrcaSlicer. At most 100 pieces and `max_model_bytes` in all. `rotate` turns the model of `file_id` alone, the others lie as in their files; `orient` lays all of them down. When not all fit, `copies_do_not_fit` counts the pieces (`16 of 50 pieces`). Beside a project, or with a project in it: `project_unsupported`. Left out or `null`: none. An older bridge ignores it: the app sends it only up to the catalog's `max_models` |
| `replaces_job_id` | integer ≥ 1 \| null | The job an earlier result of the same request, file and plate became (from its `slicing_ended`). **A hint only:** the bridge itself looks for the open jobs of this request, file and plate ([section 3](#3-what-the-bridge-does)) – a friend never adds a second job |
| `user_id` | integer ≥ 1 | The requester, for the bridge's log and the job's mark; never shown to others |
| `by_admin` | boolean, optional | An admin asks, though through the app: the job counts as an admin's ([section 3](#3-what-the-bridge-does)). Left out: `false` |

### 2.2 From the bridge

| `type` | When | Fields |
| --- | --- | --- |
| `slicing.catalog` | After `hello`, and whenever it changes: the nozzle and the plate type (and everything, while no slicing can start) are looked at every second, the presets every 30 s | below |
| `slicing.state` | At every change of an app slicing (the bytes fetched at most once a second), and as the answer to `slicing.sync` and to a repeated `slicing.start` | below |
| `slicing.discarded` | The answer to every `slicing.discard`, once it has taken effect: nothing of the slicing runs any more and its job, if it still waited on hold, is deleted. Also for an id the bridge does not know | `slicing_id` |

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
  "max_copies": 100,
  "max_models": 16,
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
| `max_copies` | How many copies one slicing takes at most, whether they fit or not. Absent (an older bridge): 1, and the app offers no copies |
| `max_models` | How many different STLs one slicing takes at most, with that of `file_id`. Absent (an older bridge): 1, and the app offers no further ones |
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
  same `slicing.start` – if its person may still slice; otherwise it is `cancelled`;
- any other one has ended without a word: the app marks it `failed` (`bridge_lost`).

Before the `slicing.sync` it repeats every `slicing.discard` the bridge has not confirmed.

A slicing the bridge began more than 30 minutes ago, or has not answered for as long, ends as `failed` (`timeout`)
at the app, and the app sends `slicing.cancel`; the bridge's own limit is 16 minutes. **The time in the line does not
count**; one that still waits after 24 hours ends as well. A `done` that comes after all for a slicing the app itself
had closed (`timeout`, `bridge_lost`) is taken as its result.

## 3. What the bridge does

- **Start:** a repeat (known `slicing_id`) answers its state. Otherwise the bridge checks what it can tell at once
  – the profile is a server preset of the catalog for the nozzle, a plate type is set, the line has room (8
  waiting) – and puts the slicing at the end of its line (`waiting`). What fails there is a `slicing_ended` with
  `status: "failed"` and no bridge slicing id: `profile_unknown`, `profile_wrong_nozzle`, `nozzle_unknown`,
  `no_machine_preset`, `plate_unknown`, `queue_full`, `already_released`, `sliced_by_admin`, `spool_unknown` (no
  such spool in the app, or none with a material).
- **Running:** whenever no slicing runs, the first of the line starts as the admin's would: `fetching` → `slicing`
  → `importing` → `done`, with the filament of the spool or the material in place of a slot. The job it becomes is on hold with its
  release pre-flight run: blocked when no loaded slot fits, which the automatic re-check lifts once the spool is
  loaded.
- **One job per request and file, of a 3MF project per plate:** the bridge looks for the jobs of this request, file and
  plate that have not ended, by what each job was sliced from, whoever sliced it and whatever `replaces_job_id` says –
  when the slicing leaves the line and again when it adds the new job. A job that an admin queued again after its print is still one of them.
  Every rule below counts per plate: an admin's job of plate 1 refuses nothing for plate 2. A job from before the plates
  has none and counts as the only plate of its file.
  - **A friend's job on hold is replaced.** One that was released or prints refuses the slicing (`already_released`),
    also when it was released while the slicing ran.
  - **An admin's job is never replaced by a friend's slicing:** a job that came from an admin's
    slicing refuses it with `sliced_by_admin`, on hold, released or printing alike – also when the friend's slicing
    waited in the line behind the admin's. The text says calmly that an admin has already sliced the model, without a
    job number. An admin's slicing may replace either kind while it waits on hold (from the slicing view the one it
    names in `replaces_job_id`).
  - The jobs that went are named in the slicing's end (`replaced_job_ids`).
- **Between the line and the run** (the spools are read, up to 2.5 s) a slicing counts as `waiting`, position 1:
  cancel, discard, sync and a repeated start find it.
- **Cancel:** a waiting one leaves the line; a running one stops as the admin's cancel does (not once importing).
  Either way `slicing_ended` with `cancelled`.
- **Discard:** a waiting one leaves the line; a running one is stopped; one that imports never becomes a job, and the
  job it was to replace stays; when its job is there already it is deleted at the end (`slicing_ended` says
  `cancelled` either way). The job of an ended one is deleted while it still waits on hold for that request, otherwise
  it stays (the admin decides), and so does one an admin queued again from it. Then `slicing.discarded`.
- **Ended:** the bridge uploads the preview ([BRIDGE_APP_CHANNEL.md section 13](BRIDGE_APP_CHANNEL.md#13-slicing-previews)),
  then writes `slicing_ended` into its outbox. A preview that could not be uploaded is `result.preview: false`.
  The admin's own slicings end with a `slicing_ended` as well (`origin: "admin"`, no preview upload): the app
  pushes it to the admins (to-do `slicing-done-push`).
- **A power cut during the import** leaves job and slicing together: the job's id is stored in the transaction that
  adds the job, and the next start ends such a slicing as `done` without a preview instead of `interrupted`.
- **Texts and size:** messages are cut to 500 characters after they are put together, an error's `detail` to 2000, a
  warning's to 1000, and at most 10 warnings go along, so that the event stays below the app's 64 KiB per call.
- **The channel gone:** the line and a running slicing go on; their states are told again at the next `hello`
  (by `slicing.sync`), and the results wait in the outbox as every event.

## 4. What the app does

- **Data:** a row per slicing in `request_slicings` (D1): the request, the file, the person, the status, what was
  asked for, and from `slicing_ended` the figures, the error or warnings, the job, the preview's key in R2. The
  latest result of a request and file (of a project: of each plate) is its result; an earlier one is replaced. So is every result whose job is in
  the `replaced_job_ids` of a slicing that ended, an admin's included and whatever became of that slicing itself: no
  card says "ready to print" for a job that is gone. The preview lies in R2 at
  `slicings/<id>.blp.gz` and goes with its result: when a newer one replaces it, when it is given up, and with its
  request, also if the upload crosses the deletion.
- **What is left to do** for a slicing nobody wants any more is in a table without a foreign key (`slicing_cleanup`),
  so that it survives the request: the discard until the bridge has confirmed it, the preview until it is deleted. At
  most 100 discards are under way at once; each confirmation lets the next go.
- **Ends nobody waits for:** a `done` for a cancelled or discarded slicing, or for one whose request is gone, is
  answered with `slicing.discard`: no job without a slicing stays at the bridge.
- **The limits:** a slicing discarded while it ran counts as under way until the bridge has ended it. The day's count
  is kept apart from the requests, so deleting one does not reset it.
- **The rights are checked before every start**, also the one after a reconnect. Taking `slicing.own` away,
  deactivating or deleting the account cancels what waits or runs.
- **The friend** asks the app's own endpoints (`bruno-workshop` `docs/API.md`, "Slicing for users") with the
  session; the app answers `503` while no bridge with `slicing` is connected. The page polls the slicing every
  2 s while it is under way and may be left: a push says when it ended (push type `slicing_ended`, the person's
  own; on by default).
- **The admin** sees on the request "Sliced by the requester – ready" with the figures, and prints with the
  existing release of that job (the admin's browser and the bridge over the VPN). A push `request_sliced` tells
  the admins (on by default).
- **Changes after slicing:** a deleted file, a rejected, deleted or moved request discard the result
  (`slicing.discard`); another spool, material or colour on the request marks it as outdated (the friend may slice
  again), also a slicing under way. An edit that leaves these values as they are changes nothing.
- **Who sees a slicing:** the request's owner and the admins, whoever started it. **Who cancels or discards it:** the
  person who started it, and the admins; the owner only opens an admin's.
- **`sliced_by_admin` is no fault:** the app shows the bridge's text under "already sliced", not as a failure.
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

## 6. Versions

**Copies (2026-12-28, bridge v0.16.0, app v1.32.0):** additive, in either order. Without `max_copies` in the catalog the
app offers no copies and refuses more than 1; an older app sends no `copies` and gets one.

**Several STLs (2026-12-28, bridge v0.17.0, app v1.33.0):** additive, in either order. Without `max_models` in the
catalog the app offers no further models and refuses them; an older app sends no `others`.

The fixes of 2026-12-22 need no new contract; the app is deployed first, and either side works with the other's older
version:

| App | Bridge | What is different |
| --- | --- | --- |
| new | v0.12.0 or older | The bridge never confirms a discard and ignores one while it slices. The app repeats it after every `hello`, sends it again when the result comes, and a discarded slicing stops counting as under way with its `slicing_ended` (at the latest after 30 minutes). It names no `replaced_job_ids`, so a result whose job went for one that was discarded in the end is still shown, as before; it ignores `by_admin`, and a friend's slicing neither replaces a job of the slicing view nor is refused for it: a second job joins the queue. Everything left is confirmed once the bridge is updated |
| v1.27.0 or older | new | The app ignores `slicing.discarded`. All that the bridge decides by itself (one job per file, an admin's never taken, cancel and discard at any moment, the cut texts, the catalog at once) works already; `sliced_by_admin` is shown with the bridge's text as a failure. A slicing an admin starts through the app counts as the person's |
