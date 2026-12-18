# The bridge → app channel

As of 2026-12-18. **Contract 1.** How the bridge tells the app what happens on the machine: job events (AP-27),
usage bookings per spool (AP-34), the live progress of a request (AP-47) and the events that become push messages
(AP-40). The two sides are built against this page and need nothing else from each other. Where it and a repo's
own notes disagree, this page is right and the notes get corrected.

Terms as in [PROJECT_SCOPE.md](PROJECT_SCOPE.md), module 2: a **request** is a friend's wish in the app (the app's
table `jobs`); a **job** is one plate of a `.gcode.3mf` on the machine, owned by the bridge. A job can point to a
request (`request_id`), a request can have several jobs.

## 1. What the channel is

- **Plain HTTPS requests that the bridge starts**, to the app's origin, with an API token of the app. Nothing is
  open from outside ([DECISIONS.md](DECISIONS.md), E3).
- **No WebSocket and no Durable Object.** The WebSocket to a Durable Object in
  [DECISIONS.md](DECISIONS.md#camera-for-friends-outside-the-vpn) carries the camera for friends and nothing else;
  events, bookings and progress never go over it.
- **Fed from the bridge's outbox** (`bruno-bridge`, choice B15): events and bookings wait there while the internet is
  down and are delivered later, exactly once in effect. Progress snapshots are never queued.
- **Not part of this contract:** the spools (the bridge reads and writes them through the app's inventory API, see
  [section 9](#9-the-token-of-the-bridge)), the model files the bridge fetches for slicing (AP-60), and everything
  the admin's browser asks the bridge directly.

| Call | What for | Through the outbox |
| --- | --- | --- |
| `GET /api/bridge/hello` | Does the app speak this contract, is the token good, the limits | – |
| `POST /api/bridge/events` | What happened to a job, and notices for push messages | Yes, in order |
| `POST /api/bridge/bookings` | Filament used, per spool | Yes |
| `PUT /api/bridge/requests/{request_id}/progress` | The latest progress of a request's running job | Never |

## 2. Rules for every call

- **Address:** the app's origin (the bridge's `APP_URL`) plus the path. HTTPS only; redirects are not followed.
- **Auth:** `Authorization: Bearer pq_…`, the token of [section 9](#9-the-token-of-the-bridge). No cookie.
- **Bodies:** JSON in snake_case with `Content-Type: application/json`, at most 64 KiB. The app ignores fields it
  does not know and never stores them. The bridge ignores fields of an answer it does not know.
- **Timestamps:** ISO 8601 in UTC with `Z`, to the second (`2026-12-18T14:03:00Z`). Fractions of a second are
  accepted and cut off. They come from the bridge's clock; the app never orders by them across calls, except the
  progress snapshots of one request.
- **Ids:** every event and every booking has an id, a UUID (RFC 9562, version 4 or 7; the app compares it without
  regard to case) that the bridge makes **when it writes the outbox entry**, never when it sends. It is the id of
  the outbox entry. It travels as `id` in the item and as the header `Idempotency-Key`, which the outbox sends
  with every delivery; the app takes `id`, and for a call with exactly one item without an `id` the header. An id
  is never used for a second thing.
- **A known id is always answered `200`** with the first result and `duplicate: true`, without a second effect –
  never `409` or `422`, also when what comes with it this time no longer fits. And there is no "still being
  worked on": everything an item does is one database transaction whose first statement stores the id, so a
  second call with the same id – the bridge sends one about half a second after a time-out – either finds the id
  stored or fails on storing it, and answers `200` with the first result both ways.
- **Ids are kept for good.** The app never removes the id of a job event or a booking: those rows are also what
  it shows with a request (its jobs, its usage), not only a guard. So an entry that waited for weeks in the
  outbox still has exactly one effect. What bounds the tables is the machine: a print makes about three job
  events and one booking per spool, a few kilobytes together (an estimate); ten prints a day stay under 15 MB a
  year, against the 500 MB of a D1 database on the free plan. Notices are stored too; once a notice's
  `expires_at` is 30 days past the app may remove it, because the bridge dropped it long before (not built yet).
- **Order:** one call at a time, events in the order of the outbox. The outbox sends one item per call; the app
  takes up to the limits below and applies the items of a call in the order of the array. Bookings are
  independent of each other and of the events. A call that got no answer is repeated with the same items before
  anything newer is sent.
- **The status of the answer says everything** ([section 7](#7-what-the-bridge-does-with-an-answer)): `2xx` –
  every item of the call is done with; `5xx` – send the same call again; `401` and `403` – the token is wrong,
  wait; any other `4xx` – it will never succeed. The body of a `200` tells what became of each item; the bridge
  may read it for its history and need not. The app therefore never answers `2xx` for something that should be
  sent again, and never `4xx` for a state that can still change: a request it does not have is a `200` with
  `ignored`, not a `404`.
- **Errors:** the app's usual body, `{ "error": { "code", "message", "details"? } }`; `message` follows
  `Accept-Language` (`en`, `de`). The bridge acts on the HTTP status, never on a text.
- **Versions:** this is contract 1. A change that an older side survives keeps the number: a new optional field,
  a new event type (an older app answers `unsupported`), a new field in an answer. Anything else is a new
  contract with new paths (`/api/bridge/v2/…`); the app then serves both for at least one release. The app is
  always released first, the bridge follows.

**Limits** (the app runs on the Workers Free plan: 100,000 requests a day, 50 subrequests and 10 ms of CPU a call):

| Limit | Value |
| --- | --- |
| Events per call | 1 to 5 |
| Bookings per call | 1 to 10 |
| Body | 64 KiB (`413` above) |
| Progress | one snapshot per request every 30 s at most; one more at once when `state` changes |
| Time limit of a call (the bridge's) | 10 s |

More items than the limit are a `400` for the whole call.

## 3. `GET /api/bridge/hello`

The bridge calls it after every start, after a change of its app settings and before it sends again after a `401`,
`403` or `404`. Without a `200` from it the bridge sends nothing else: that keeps an app from before this contract,
which answers `404` on every path here, from having the outbox's entries parked.

```json
{
  "contract": 1,
  "contracts": [1],
  "app_version": "1.9.0",
  "now": "2026-12-18T14:03:00Z",
  "token": "bridge",
  "limits": {
    "events_per_call": 5,
    "bookings_per_call": 10,
    "body_bytes": 65536,
    "progress_interval_seconds": 30,
    "progress_stale_seconds": 120
  },
  "event_types": [
    "job_started", "job_completed", "job_failed", "job_cancelled", "job_outcome", "job_removed",
    "print_finished", "print_paused", "hms_error"
  ]
}
```

| Field | Type | Meaning |
| --- | --- | --- |
| `contract` | integer | The newest contract the app speaks |
| `contracts` | integer[] | All contracts it speaks. The bridge needs `1` in it |
| `app_version` | string | For logs |
| `now` | timestamp | The app's clock. More than 5 minutes off the bridge's: the bridge logs a warning |
| `token` | `bridge` \| `personal` | The kind of the token used (`personal`: an admin's own token, see section 9) |
| `limits` | object | The limits above. The bridge uses these values, not its own constants |
| `event_types` | string[] | The `type` values this app acts on. The bridge may send others; they come back `unsupported` |

`404` here means an app from before this contract: the bridge keeps its outbox and asks again every hour.

## 4. `POST /api/bridge/events`

```json
{ "events": [ { "id": "…", "type": "…", "occurred_at": "…", "expires_at": null, "job": { }, "data": { } } ] }
```

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | UUID | Section 2. May be left out in a call with one event that carries `Idempotency-Key` |
| `type` | string, 1–40 characters | Which event |
| `occurred_at` | timestamp | When it happened on the machine |
| `expires_at` | timestamp \| null, optional | After this moment the event is worth nothing: the bridge drops it instead of sending it (the time to live of its outbox entry), and the app answers `expired`. `null` or left out for every `job_…` event, required for a notice |
| `job` | object \| null | The job the event is about; required for `job_…`, `null` or left out for a notice without a job |
| `job.id` | integer ≥ 1 | The bridge's job id |
| `job.request_id` | integer ≥ 1 \| null | The request the job points to. Required (not `null`) for `job_…` |
| `job.filename` | string, 1–255 | The original file name, for display |
| `job.plate` | integer ≥ 1 | The plate in the file |
| `data` | object | Per type, below |

### 4.1 Job events

The bridge writes one for every job that points to a request, in the same database transaction as the change of
the job. A job without a request sends none.

| `type` | When (the bridge's job, `docs/QUEUE.md` there) | `data` |
| --- | --- | --- |
| `job_started` | The print is seen on the printer: `STARTING` → `PRINTING` or `PAUSED`. Also when a request is set on a job that is already printing or paused | `estimated_seconds`; may be left out as a whole |
| `job_completed` | → `COMPLETED` | `open_jobs`, `print_seconds`, `energy` |
| `job_failed` | → `FAILED` | `open_jobs`, `reason`, `printed_share`, `print_seconds`, `energy` |
| `job_cancelled` | → `CANCELLED` | `open_jobs`, `printed_share`, `print_seconds`, `energy` |
| `job_outcome` | A person said how the print came out, with the confirmation of the plate | `outcome` |
| `job_removed` | A job that never printed no longer counts for the request: deleted while `QUEUED`, or its request was taken away or changed | `open_jobs` |

| Field of `data` | Type | Meaning |
| --- | --- | --- |
| `open_jobs` | integer ≥ 0, required where listed | How many **other** jobs of the same request are `QUEUED` (on hold or released), `UPLOADING`, `STARTING`, `PRINTING` or `PAUSED` in the bridge when the event is written |
| `reason` | string, 1–64, required for `job_failed` | The bridge's `failure_reason`: `start_timeout`, `print_failed`, `printer_lost_print`, `bridge_restarted`; the app keeps any other value as it is |
| `outcome` | `good` \| `bad`, required for `job_outcome` | |
| `estimated_seconds` | integer ≥ 0 \| null, optional | The print time from the file |
| `print_seconds` | integer ≥ 0 \| null, optional | From the start of the print to its end |
| `printed_share` | number 0–1 \| null, optional | How much of the print was done when it ended; the share the bookings were scaled with |
| `energy` | object \| null, optional | AP-44, `null` until the smart plug is built: `{ "wh": number ≥ 0, "cost_eur": number ≥ 0 \| null, "eur_per_kwh": number ≥ 0 \| null }`, the energy of this print, its electricity cost and the price it was computed with |

**The request of a job is fixed once the job is past the queue:** the bridge lets a request be set on a job at any
time before it ends, and changed or taken away only while the job is `QUEUED`.

### 4.2 What a job event does to its request

A request is `queued` → `printing` → `done` → `picked_up`, or `rejected`. `picked_up` and `rejected` are closed:
no event changes a closed request (`ignored`, `request_closed`). For an open request (`queued`, `printing`,
`done`):

| Event | The request becomes |
| --- | --- |
| `job_started` | `printing` |
| `job_completed`, `open_jobs` = 0 | `done` |
| `job_completed`, `open_jobs` > 0 | `printing`: it is in production and more plates follow |
| `job_failed`, `job_cancelled` | **the failed-job rule:** `queued`, at the front of the app's queue, with a line in its history that says why. A request that is still `queued` (its job never printed) is left alone |
| `job_outcome` `bad` | the failed-job rule, as if the job had failed |
| `job_outcome` `good` | unchanged |
| `job_removed`, `open_jobs` = 0, the request is `printing` | `done` if a job of it has completed (and was not called `bad`), otherwise `queued` |
| `job_removed` otherwise | unchanged |

A request that already has the status stays as it is: no second line in the history, no push.

- **Who says that a request is complete: the bridge, with `open_jobs`.** Only the bridge knows its queue: a job
  that is linked but has not started is invisible to the app, and so is a job that was deleted. So the app never
  counts jobs to decide; it marks a request `done` when a job of it completes and the bridge says that nothing
  else is queued or running for it. `job_started` opens a `done` request again, which makes the rule right when a
  further plate is queued later (a reprint, a second upload): the request goes `printing` and `done` once more.
- **The limit of that rule:** a request with several plates turns `done` as soon as the last plate completes with
  nothing queued, also when an earlier plate failed and nobody queued it again. Queue the reprint before the last
  plate ends, or set the request back by hand.
- **The failed-job rule is one switch** in the app (`FAILED_JOB_POLICY` in `src/shared/bridgeRules.ts`): `requeue`
  as above, or `keep` (the status stays, only the line is written). It is the owner's decision
  ([section 10](#10-decisions)).
- **A person always wins afterwards:** an admin can set any status by hand. The next event applies its row of the
  table to the status it finds.
- **Timestamps of the request:** `started_at` and `finished_at` take `occurred_at` (never later than the app's
  clock); back to `queued` clears both.
- **Filament:** the app marks a request `done` without a deduction of its own. Grams and cost come from the
  bookings ([section 5](#5-post-apibridgebookings)).
- **The app keeps what it heard about each job** (state, times, reason, outcome, energy) to show it with the
  request. That is a copy; the bridge stays the owner of its jobs.
- **Progress:** an event that ends a job also ends the stored progress of that job
  ([section 6](#6-put-apibridgerequestsrequest_idprogress)).

### 4.3 Notices

Events that change no request and exist to become push messages (AP-40, module 5 of the scope). The bridge sends
them for every print, with or without a job or a request. The app of this contract stores them (`recorded`) and
sends nothing yet; the push per event and its switches come with AP-40 and need no change here.

| `type` | When | `expires_at` | `data` |
| --- | --- | --- | --- |
| `print_finished` | A print ended as finished: the plate has to be cleared | `occurred_at` + 6 h | `name`: string ≤ 255 \| null, what was printed, when there is no job; `data` may be left out |
| `print_paused` | The printer paused: filament ran out, a filament change, an error, or a person | `occurred_at` + 1 h | `cause`: `filament_runout` \| `filament_change` \| `error` \| `user` \| `unknown`; `print_error`: integer \| null, the printer's code |
| `hms_error` | A new HMS error | `occurred_at` + 1 h | `code`: string ≤ 40, as the printer writes it (`0700-2000-0002-0001`); `message`: `{ "en": string, "de": string }` \| null, the text of the bridge's catalogue |

The other events of AP-40 (failed or cancelled, a job that cannot start, a slot without a spool, started, first
layer, bed cooled down, AMS humidity and drying, the printer out of reach) get their `type` when they are built;
until an app knows a type it answers `unsupported` and the bridge is done with the event.

### 4.4 The answer

`200`, one entry per event in the order of the request. Every `result` is final: the bridge is done with the
event.

```json
{
  "results": [
    { "id": "…", "result": "applied", "duplicate": false, "request": { "id": 7, "status": "printing", "changed": true } },
    { "id": "…", "result": "ignored", "duplicate": false, "reason": "request_not_found" }
  ]
}
```

| `result` | Meaning | Stored |
| --- | --- | --- |
| `applied` | A job event; its row of 4.2 ran. `request` tells the status afterwards and whether this event changed it | Yes |
| `recorded` | A notice was stored | Yes |
| `ignored` | Understood, no effect. `reason`: `request_not_found` (no such request, or it was deleted), `request_not_3d` (a request for the paper printer), `request_closed` | Yes |
| `expired` | It arrived after `expires_at` | No |
| `unsupported` | This app does not know the `type` | No |

- `duplicate: true` says that the id was stored before: `result`, `reason` and `request` are those of the first
  time, and nothing happened now.
- **`400`:** an event of a known type whose fields do not fit, a missing id, too many events. The call is refused
  before anything is applied; `details` names the field (`events.0.data.open_jobs`). It will never fit: the
  bridge parks the entry.
- **`5xx`:** the app failed on an event. Nothing of that event was stored and nothing after it was applied; the
  events before it in the same call were, and are repeats the next time.

### 4.5 Pushes

A status change caused by an event sends the app's existing status push to the owner of the request, **at most
once**: after the call, one push per request whose status differs from the one before the call, for the status
it has now, with the line of the history as its text. A repeat sends none, and an event sends no push of its own
besides. With one event per call every status change gives its push; they share a tag, so on the device a newer
one replaces the one before. A push that the push service loses is not sent again.

## 5. `POST /api/bridge/bookings`

Only the bridge deducts filament (scope, module 3). After a print it writes one booking for every filament the
print used: the grams from the file, scaled by the printed share after a failed or cancelled print, for the spool
that was assigned to the slot at the start. A filament from a slot without a spool is a booking without a spool,
so that the usage is not lost silently. A filament that used nothing sends no booking.

```json
{
  "bookings": [
    {
      "id": "0193e3a2-7c1e-7b3a-9d5e-2f1d3b4c5a6e",
      "job_id": 41,
      "request_id": 7,
      "spool_id": 12,
      "grams": 23.4,
      "occurred_at": "2026-12-18T14:03:00Z",
      "cause": "completed",
      "share": 1,
      "filament": { "index": 1, "material": "PETG", "color_hex": "#1A1A1A" },
      "slot": { "ams_id": 0, "tray_id": 2 }
    }
  ]
}
```

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | UUID | Section 2. May be left out in a call with one booking that carries `Idempotency-Key` |
| `job_id` | integer ≥ 1 | The bridge's job |
| `request_id` | integer ≥ 1 \| null | The request of the job; `null` for a job without one. The spool is booked either way |
| `spool_id` | integer ≥ 1 \| null | The spool: the id of the filament item in the app's inventory. `null`: the slot had no spool assigned |
| `grams` | number > 0, ≤ 10,000 | What the print took. The app rounds to 0.01 g |
| `occurred_at` | timestamp | When the print ended |
| `cause` | `completed` \| `failed` \| `cancelled` | How the print ended |
| `share` | number 0–1 \| null, optional | The printed share the grams were scaled with; `1` for a completed print |
| `filament` | object \| null, optional | Which filament of the file: `index` (integer ≥ 1), `material` (string ≤ 50 \| null), `color_hex` (`#RRGGBB` \| null). Shown where there is no spool |
| `slot` | object \| null, optional | `ams_id`, `tray_id` (integers ≥ 0; the external spool is 255 / 254) |

**What the app does, in one database transaction per booking:** it stores the booking, takes the grams off the
spool by the inventory's own rule (never below 0; the gross weight of the spool follows), and writes the sums of
the request's bookings into the request (`filament_used_g`, `filament_cost_eur`, and `filament_deducted`, which
stops a second deduction by hand). The cost is the grams at the spool's price per kilogram on that day; without
a price, the typical price of the material; without that, none.

`200`, one entry per booking in the order of the request. Every `result` is final:

```json
{ "results": [ { "id": "…", "result": "booked", "duplicate": false, "spool": { "id": 12, "remaining_g": 906.6 }, "cost_eur": 0.54 } ] }
```

| `result` | Meaning | The bridge |
| --- | --- | --- |
| `booked` | Stored and taken off the spool. `spool.remaining_g` is what was left after this booking | May refresh its copy of the spool |
| `unassigned` | A booking without a spool: stored for the request, nothing deducted | – |
| `spool_missing` | The spool no longer exists (or the id is not a filament): stored, nothing deducted | A hint in the job's history, if it reads the answer |

`duplicate` as for events. An unknown `request_id` is no error: the spool is booked, and no request shows it.
`400` and `5xx` as for events: a booking that does not fit refuses the call before anything is booked; when the
app fails on a booking, nothing of that booking is kept (the deduction is taken back with it).

## 6. `PUT /api/bridge/requests/{request_id}/progress`

The latest snapshot of the running job of a request (AP-47), for the owner of the request and admins. While a
job that points to a request is active, the bridge sends one every 30 seconds at most, and one at once when
`state` changes, also the last one when the job ends. It sends nothing else about the printer here.

```json
{
  "job_id": 41,
  "state": "printing",
  "percent": 42,
  "layer": 120,
  "total_layers": 300,
  "remaining_minutes": 95,
  "expected_end_at": "2026-12-18T15:38:00Z",
  "captured_at": "2026-12-18T14:03:00Z"
}
```

| Field | Type | Meaning |
| --- | --- | --- |
| `job_id` | integer ≥ 1 | The bridge's job |
| `state` | `preparing` \| `printing` \| `paused` \| `finished` \| `failed` \| `cancelled` | `preparing`: the job is `UPLOADING` or `STARTING`, or the printer prepares; the last three are the end of the job |
| `percent` | integer 0–100 \| null | |
| `layer`, `total_layers` | integer ≥ 0 \| null | |
| `remaining_minutes` | integer ≥ 0 \| null | |
| `expected_end_at` | timestamp \| null | `captured_at` plus the remaining time |
| `captured_at` | timestamp | When the bridge read the values |

Every field is required. Unknown values are `null`, never 0.

- **Only the latest counts.** The app keeps one snapshot per request and replaces it. A snapshot whose
  `captured_at` is older than the stored one is not stored (`200` with `stored: false`, `reason: "older"`).
- **Never queued, never repeated.** It does not go through the outbox. On any failure the bridge drops the
  snapshot and sends the next one at its time. The print goes on without the internet.
- **Answers:** `200` `{ "stored": true }`; `404` `not_found` when the request does not exist or is not a 3D
  request: the bridge sends no further snapshot for this job; `400` for a body that does not fit.
- **It goes stale by the app's clock.** A snapshot that is not an end state and that the app received more than
  120 seconds ago is `stale`: the app then says that it has no fresh values instead of showing old ones. An end
  state never goes stale.
- **A job event ends it too:** `job_completed`, `job_failed` and `job_cancelled` set the stored snapshot of that
  job to `finished`, `failed` or `cancelled`, so a lost last snapshot leaves no print running for ever. After
  that a snapshot that says the same job is still running is not stored (`stored: false`, `reason: "ended"`).
- The progress may arrive before the `job_started` of the same job; it is stored whatever the status of the
  request.

## 7. What the bridge does with an answer

This is how the bridge's outbox reads an answer (`bruno-bridge`, `feat/print-records-outbox`); the app answers
to fit it.

| Answer | Events and bookings (the outbox) | Progress |
| --- | --- | --- |
| `2xx` | Delivered, also when it cannot read the body. If it reads it: the `result` per item, for its history | – |
| No answer, a lost connection, a time-out, `5xx`, `408`, `429` | Keeps the entry and sends the same call again with a growing delay, 2 s up to 5 minutes. Repeating is safe: the ids make it so | Drops the snapshot |
| `401`, `403` | Pauses the whole outbox until the app is reached again; its `GET /api/app-access` shows the reason | Stops in the same way |
| Any other `4xx` (`400`, `413`, `415`) | **Parks** the entry for good: kept in the bridge with the app's message, shown, never sent again by itself. Only a mistake of the bridge gets here | Drops the snapshot, logs it. `404`: no further snapshot for this job |
| `404` on `hello` | The app is from before this contract: nothing is sent, `hello` is asked again every hour | The same |

**The `4xx` answers of the app.** A parked entry stays parked: there is no way yet to send it again from the
bridge. So the app answers `4xx` to an event or a booking only for the body itself, something no state of the
app can make right, and every such answer carries `error.code`, a `message` in words and, where a field is at
fault, `details` with its `path`, for the bridge's outbox view:

| Status | `error.code` | When | `details[].path` |
| --- | --- | --- | --- |
| `400` | `validation_error` | The body is not JSON; a field is missing, of the wrong type or out of range; an event of a known type does not fit that type; no items, or more than the limit | The item and the field: `bookings.0.grams`, `events.0.data.open_jobs` |
| `400` | `validation_error` | An item has no id: neither `id` nor, for a single item, an `Idempotency-Key` that is a UUID | `events.0.id`, `bookings.0.id` |
| `413` | `validation_error` | The body is larger than 64 KiB | – |
| `415` | `validation_error` | The `Content-Type` is not `application/json` | – |
| `401` | `unauthorized` | No token, or one the app does not know: revoked, or its account is deactivated or no longer an admin (pauses) | – |
| `403` | `forbidden` | The token may not call this path (pauses) | – |
| `404` | `not_found` | Progress only: the request does not exist or is not a 3D request. And every path of an app from before this contract | – |

Everything that depends on a state is a `200` with a `result`, never a `4xx`: a spool that does not exist, was
deleted or is no filament (`spool_missing`), a slot without a spool (`unassigned`), a spool with nothing left
(booked down to 0), a request the app does not have, a closed one or one for the paper printer (`ignored`; a
booking is booked without it), an event of an unknown type (`unsupported`), a notice past its time (`expired`),
and every repeat.

- **Nothing is dropped silently.** An event or a booking leaves the outbox only by a `2xx`, at its `expires_at`
  (notices only), or by being parked.
- **Job events and bookings never expire.** However long the internet was down, they are delivered when it is back.
- **No effect in the bridge depends on the answer:** the queue, the plate and a running print never wait for the
  app.

## 8. What the app shows

`GET /api/jobs/{id}` of the app (the owner of the request and admins; a request of somebody else is `404`) carries
`machine`:

| Field | Meaning |
| --- | --- |
| `machine.progress` | The stored snapshot with `received_at` and `stale`, or `null` |
| `machine.jobs` | The jobs the app heard of for this request: `job_id`, `filename`, `plate`, `state` (`printing`, `completed`, `failed`, `cancelled`), `failure_reason`, `outcome`, `started_at`, `ended_at`, `print_seconds`, `energy_wh`, `energy_cost_eur` |
| `machine.usage` | The bookings of this request: `id`, `job_id`, `spool_id`, `spool_name`, `material`, `color_hex`, `grams`, `cost_eur`, `status` (`booked`, `unassigned`, `spool_missing`), `booked_at` |
| `machine.totals` | `grams`, `filament_cost_eur`, `energy_wh`, `energy_cost_eur` over the above |

Nothing of it names the bridge's address or a token of it. The lists of requests do not carry it. How the pages
show it is the app's own matter (to-do `app-request-follows-job`).

## 9. The token of the bridge

The app has two kinds of API tokens. Both look the same (`pq_` and 43 characters), so the bridge's settings do not
change.

| Kind | Made by | May call |
| --- | --- | --- |
| `personal` | Admins and people with the permission `api_tokens` | Everything its person may, as before |
| `bridge` | Admins only, in the app under More › For scripts and AI agents, with the kind “Printer bridge” | `/api/bridge/*` and exactly the inventory calls the bridge makes: `GET` and `POST /api/admin/inventory/items`, `GET` and `PATCH /api/admin/inventory/items/{id}`, and `PATCH /api/admin/inventory/items/{id}/spool-fields` (the key-only write for linking a spool, once the app has it). Everything else is `403` |

- `/api/bridge/*` takes a `bridge` token, and the `personal` token of an admin: the token the bridge has today
  keeps working after the release, for the spools and for this channel, until the owner swaps it. Everybody else
  gets `403`, also a signed-in browser.
- A `bridge` token belongs to the admin who made it and stops working when that account is deactivated or is no
  longer an admin.
- The swap: create a bridge token in the app, put it on the server as `APP_API_TOKEN` (the helper
  `deploy/ansible/set-app-access.sh` of `bruno-bridge`), then revoke the old one in the app.

## 10. Decisions

Taken with this contract on 2026-12-18. The first three are the owner's to confirm; until then the default
stands.

| # | Question | Built |
| --- | --- | --- |
| 1 | What happens to a request when a job of it fails or is cancelled? | Back to `queued`, at the front, with a line in its history (`requeue`). The other choice, `keep`, leaves it `printing` for an admin to decide |
| 2 | Who says that a request is complete? | The bridge: a completed job with no other job of the request queued or running (`open_jobs` = 0). The other choice would be a person's confirmation for every request |
| 3 | Does "failed" at the plate confirmation take back a request that is `done`? | Yes: `job_outcome` `bad` counts as a failed job |
| 4 | Transport | Plain HTTPS requests from the outbox; no WebSocket, no Durable Object |
| 5 | How does the bridge learn what became of an item? | From the HTTP status alone, as its outbox reads it; the results in the body are for its history |
| 6 | Which tokens may use the channel? | A `bridge` token and an admin's `personal` token, so that the release needs no swap on the same day |
| 7 | Does the owner of a request get the status push when it is the admin's own request? | Yes: the machine caused the change, not the person |

## 11. Checklists

**The bridge** (`bridge-events-progress-wiring`, `usage-bookings-ap34`, `push-event-detectors-bridge`):

- [ ] The outbox entry of an event or a booking is written in the transaction of the change it reports. Its id is
      given to the outbox and put into the item as `id`; for job events `open_jobs` is counted in that
      transaction.
- [ ] The payload of an entry is the whole body of the call: `{ "events": [ … ] }` or `{ "bookings": [ … ] }`
      with the one item.
- [ ] `hello` before the first delivery and after `401`, `403`, `404`; without a `200` from it the outbox stays
      paused, so that an app from before this contract cannot have entries parked by its `404`.
- [ ] A notice gets the time to live of its outbox entry and the same moment as `expires_at`.
- [ ] `job_started` also when a request is set on an active job; `job_removed` when a queued job with a request
      is deleted or loses its request; a request cannot change on an active or ended job.
- [ ] A booking per used filament with the spool of the slot at the start, `spool_id: null` for a slot without
      one; grams scaled by the printed share after a failed or cancelled print.
- [ ] Progress every 30 s while an active job has a request, at once on a change of `state`, the end state last;
      a direct call, never an outbox entry; no further snapshot for a job after a `404`.
- [ ] The fake app (`src/adapters/app/fake.ts`) answers these calls by this page, so the tests run without the app.

**The app** (`app-bridge-inbox`): the four calls, the token kind, the tables behind them and `machine` in the
request detail are built with contract 1; its `docs/API.md` describes the same calls from the app's side.
