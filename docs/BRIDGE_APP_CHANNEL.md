# The bridge → app channel

As of 2026-12-20. **Contract 1.** How the bridge tells the app what happens on the machine: job events (AP-27),
usage bookings per spool (AP-34), the live progress of a request (AP-47) and the events that become push messages
(AP-40). Since 2026-12-20 also the one thing the bridge fetches from the app over it: the model files of a request,
for slicing on the server (AP-60, [section 12](#12-model-files-for-slicing); two new `GET` calls, which an older
side survives – the contract stays 1). The two sides are built against this page and need nothing else from each
other. Where it and a repo's own notes disagree, this page is right and the notes get corrected.

Terms as in [PROJECT_SCOPE.md](PROJECT_SCOPE.md), module 2: a **request** is a friend's wish in the app (the app's
table `jobs`); a **job** is one plate of a `.gcode.3mf` on the machine, owned by the bridge. A job can point to a
request (`request_id`), a request can have several jobs.

## 1. What the channel is

- **Plain HTTPS requests that the bridge starts**, to the app's origin, with an API token of the app. Nothing is
  open from outside ([DECISIONS.md](DECISIONS.md), E3).
- **No WebSocket and no Durable Object.** The bridge's control channel, a WebSocket from the bridge to a Durable
  Object of the app over which the app asks the bridge for things – first the camera for viewers through Cloudflare
  Realtime, then slicing for users ([SLICING_CHANNEL.md](SLICING_CHANNEL.md)) – is a page of its own
  ([CAMERA_CHANNEL.md](CAMERA_CHANNEL.md), camera contract 1, since 2026-12-21); events, bookings and progress never
  go over it.
- **Fed from the bridge's outbox** (`bruno-bridge`, choice B15): events and bookings wait there while the internet is
  down and are delivered later, exactly once in effect. Progress snapshots are never queued.
- **Not part of this contract:** the spools (the bridge reads and writes them through the app's inventory API, see
  [section 9](#9-the-token-of-the-bridge)) and everything the admin's browser asks the bridge directly. **The model
  files the bridge fetches for slicing** (AP-60) are two further calls under the same rules, beside the gate and
  the outbox: [section 12](#12-model-files-for-slicing).
- **The other way, only as a hint from the admin's browser:** the app never calls the bridge. After a filament
  spool changed in the app (a weighing, an edit, a delete, a booking by hand, an import), the admin's browser asks
  the bridge set up on that device to refresh its copy of the spools now (`POST /api/app-access/refresh` of the
  bridge, its admin token; from app v1.16.0 – a bridge with `bruno-bridge` PR #110 follows a refresh under way
  with one more, an older one joins it). It is never awaited and fails silently; without it the bridge's periodic
  refresh (`APP_SYNC_MINUTES`) brings the change, as before. To-do `spool-copy-stale-weight`; the details are in each repo's `docs/ARCHITECTURE.md`.

| Call | What for | Through the outbox |
| --- | --- | --- |
| `GET /api/bridge/hello` | Does the app speak this contract, is the token good, the limits | – |
| `POST /api/bridge/events` | What happened to a job, and notices for push messages | Yes, in order |
| `POST /api/bridge/bookings` | Filament used, per spool | Yes |
| `PUT /api/bridge/requests/{request_id}/progress` | The latest progress of a request's running job | Never |
| `GET /api/bridge/requests/{request_id}/files`, `…/files/{file_id}` | The model files of a request, for slicing ([section 12](#12-model-files-for-slicing)) | Never |
| `PUT /api/bridge/slicings/{app_slicing_id}/preview` | The layer preview of a person's slicing ([section 13](#13-slicing-previews)) | Never |

## 2. Rules for every call

- **Address:** the app's origin (the bridge's `APP_URL`) plus the path. HTTPS only; redirects are not followed.
- **Auth:** `Authorization: Bearer pq_…`, the token of [section 9](#9-the-token-of-the-bridge). No cookie.
- **Bodies:** JSON in snake_case with `Content-Type: application/json`, at most 64 KiB. The app ignores fields it
  does not know and never stores them. The bridge ignores fields of an answer it does not know.
- **Timestamps:** ISO 8601 in UTC with `Z`, to the second (`2026-12-18T14:03:00Z`). Fractions of a second are
  accepted and cut off. They come from the bridge's clock. The app compares them in these places and no others:
  - **The bridge's clock with itself:** the progress snapshots of one request with each other and with the start
    of a job ([section 6](#6-put-apibridgerequestsrequest_idprogress)); and the jobs of one request with each
    other, when the app asks which of them were queued after a loss
    ([4.2](#42-what-a-job-event-does-to-its-request)) – every one of them by the same kind of time, a removal like
    a start or an end, so that neither the cap nor the correction below puts one before another.
  - **The bridge's clock with the app's, corrected** by the offset of the next rule: the `occurred_at` of a job
    event with the moment a person last set the status of its request (4.2, rule 2); the moment a job was lost
    with that same moment (a person who set the status after a loss has decided, 4.2); and the `expires_at` of a
    notice with the app's clock at its arrival, for the answer `expired` and for the time to live of its push
    ([4.3](#43-notices), [4.4](#44-the-answer)).
  - **The cap, uncorrected:** a time of a job event that is ahead of the app's clock at its arrival is stored as
    that clock (4.2, the timestamps of the request and of its jobs), so that nothing shows as happening in the
    future.
- **The bridge's clock travels with every call:** every request to `/api/bridge/*` carries the header
  `X-Bridge-Time`, the bridge's clock at the moment **this attempt** is sent, as a timestamp
  (`X-Bridge-Time: 2026-12-18T14:03:00Z`). It is made anew for every attempt, also for a repeat, and never stored
  with an outbox entry. The app takes the difference to its own clock at the arrival of the call as the offset of
  the bridge's clock and adds it to the bridge's times before every comparison with its own clock (the list
  above). An offset is that of the clock, not of the event: an event that waited for hours in the outbox is
  judged as rightly as a fresh one. So a bridge that is three minutes behind does not have its fresh events
  thrown away as late, and one that is ahead does not push a late event past a person's decision.
  - **The offset assumes that the clock was not set between the writing of an entry and its sending.** A clock
    that was stepped in between – by NTP after a start without the right time, or by hand – has that entry
    judged off by the size of the step. The app cannot see that. A step larger than 5 minutes shows in the
    warning of `hello` ([section 3](#3-get-apibridgehello)).
  - Without the header, or with a value that is no timestamp, the app compares the times as they are – never an
    error.
  - An offset of more than **24 hours** is not believed: the app ignores the header for that call, compares the
    times as they are and logs it once (once per running Worker).
  - The time a call is on its way counts into the offset: a few seconds at most, within the 10 s of a call.
  - The header corrects only those comparisons. Every time the app stores (`occurred_at`, the times of a job, of
    a request and of a snapshot) is the bridge's own, never corrected – with the one cap above: a time of a job
    event ahead of the app's clock at its arrival is stored as that clock. `hello` still carries the app's clock,
    and the bridge still warns when the two differ by more than 5 minutes: a clock that far off shows in every
    time a person reads.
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
  anything newer is sent. The one exception: a parked entry that an admin sends again
  ([section 7](#7-what-the-bridge-does-with-an-answer)) arrives after the entries that went out while it was
  parked.
- **The status of the answer says everything** ([section 7](#7-what-the-bridge-does-with-an-answer)): `2xx` –
  every item of the call is done with; `5xx` – send the same call again; `401` and `403` – the token is wrong,
  wait; `404` on `events` or `bookings` – this app has no such endpoint, keep everything and wait; any other
  `4xx` – it will never succeed. The body of a `200` tells what became of each item; the bridge may read it for
  its history and need not. The app therefore never answers `2xx` for something that should be sent again, and
  never `4xx` for a state that can still change: a request it does not have is a `200` with `ignored`, not a
  `404`.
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

The gate of the channel. The bridge asks it only while an entry waits in its outbox: for the first waiting entry
after its start or after a change of its app settings, and before it sends again after a `401`, `403` or `404`.
A bridge with an empty outbox asks nothing. **Without a `200` from it whose `contracts` contains `1` the bridge
sends nothing else** – no event, no booking, no progress – and its outbox is paused: every entry is kept, none is
parked, none is dropped except a notice at its `expires_at`.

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

What closes the gate, and what the bridge does then:

| `hello` answers | It means | The bridge |
| --- | --- | --- |
| `404` | An app from before this contract (or the address is not the app) | Pauses the outbox, keeps every entry, asks `hello` again once an hour at most |
| `200` without `1` in `contracts` | This app no longer speaks contract 1: the bridge is too old for it | The same: pauses, keeps every entry, asks once an hour at most, and gives the reason in its `GET /api/app-access` (“The app does not speak the bridge's contract 1.”). It never sends contract 1 calls to such an app and never parks an entry because of it |
| `401`, `403` | The token is wrong or of the wrong kind | Pauses the outbox ([section 7](#7-what-the-bridge-does-with-an-answer)) and asks `hello` again before it sends: after 15 minutes, or at once when another request of the bridge reaches the app |
| No answer, `5xx` | The app cannot be reached | Asks again with the growing delay of the outbox |

The gate opens with the first `hello` that is a `200` with `1` in `contracts`; the outbox then goes on with the
oldest entry.

**`404` on `events` or `bookings` closes the gate again.** The app of this contract never answers `404` there –
a request or a spool it does not have is a `200` with a `result`. So a `404` on one of the two paths can only mean
“this app has no such endpoint”: it was rolled back to a version from before this contract, or the address points
somewhere else. **The bridge keeps the entry (it does not park it), pauses the outbox, and asks `hello` once an
hour at most until the gate opens.** This is the one `4xx` besides `401` and `403` that never parks: a parked
entry is not sent again unless an admin does it by hand, and it is deleted 30 days after its last try, so parking
on a `404` would lose the prints of an outage.

## 4. `POST /api/bridge/events`

```json
{ "events": [ { "id": "…", "type": "…", "occurred_at": "…", "expires_at": null, "job": { }, "data": { } } ] }
```

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | UUID | Section 2. May be left out in a call with one event that carries `Idempotency-Key` |
| `type` | string, 1–40 characters | Which event |
| `occurred_at` | timestamp | When it happened on the machine |
| `expires_at` | timestamp \| null, optional | After this moment the event is worth nothing: the bridge drops it instead of sending it (the time to live of its outbox entry), and the app answers `expired`. Required for a notice. A `job_…` event never expires: the bridge leaves the field out or sends `null`, and the app ignores whatever comes in it |
| `job` | object \| null | The job the event is about; required for `job_…`, `null` or left out for a notice without a job |
| `job.id` | integer ≥ 1 | The bridge's job id. Ids grow in the order in which jobs are queued; a job that is queued again is a new job with a new id |
| `job.request_id` | integer ≥ 1 \| null | The request the job points to. Required (not `null`) for `job_…` |
| `job.filename` | string, 1–255 | The original file name, for display |
| `job.plate` | integer ≥ 1 | The plate in the file |
| `data` | object \| null | Per type, below. Where every field of it is optional it may be left out or `null` |

**The app refuses only what it cannot understand.** A refused event is parked for good, so an extra never is a
reason: a field the app does not know, an `expires_at` on a job event, `"data": null` where `data` may be left
out are accepted and ignored.

### 4.1 Job events

The bridge writes one for every job that points to a request, in the same database transaction as the change of
the job. A job without a request sends none.

| `type` | When (the bridge's job, `docs/QUEUE.md` there) | `data` |
| --- | --- | --- |
| `job_started` | The print is seen on the printer: `STARTING` → `PRINTING` or `PAUSED`. Also when a request is set on a job that is already printing or paused | `estimated_seconds`; may be left out as a whole, or `null` |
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
| `energy` | object \| null, optional | AP-44, filled since bruno-bridge v0.6.0, `null` without a plug or a measurement of the print: `{ "wh": number ≥ 0, "cost_eur": number ≥ 0 \| null, "eur_per_kwh": number ≥ 0 \| null }`, the energy of this print, its electricity cost and the price it was computed with (`PLUG_EUR_PER_KWH` of the bridge) |

**The request of a job is fixed once the job is past the queue:** the bridge lets a request be set on a job at any
time before it ends, and changed or taken away only while the job is `QUEUED`.

**A job never starts again after its end:** `COMPLETED`, `FAILED` and `CANCELLED` are final in the bridge, and a
job that is queued again is a new job with a new id. So a `job_started` that arrives after an end of the same job
is late – an entry an admin sent again ([section 7](#7-what-the-bridge-does-with-an-answer)). The app stores it
(its id is known from then on, and its answer is a `200` like any event's) and changes nothing: neither the request
nor what it keeps about the job.

### 4.2 What a job event does to its request

A request is `queued` → `printing` → `done` → `picked_up`, or `rejected`. Three rules come before the table:

1. **A closed request never changes.** `picked_up` and `rejected` are closed (`ignored`, `request_closed`).
2. **A person decides last.** A job event whose `occurred_at` – corrected by the offset of section 2 – is older
   than the last status change a person made on the request changes no status, writes no line and sends no
   push: `ignored`, `superseded`. It is stored (its id is known from then on), and what it says about the job
   itself is kept for display. An event from the same
   second as the person's change, or later, runs the table on the status it finds. A status change made by an
   event is not a person's: the app marks the lines it writes for an event with that event's id. A message
   without a status change does not count either.
3. **A job that never printed takes nothing back – but it does not leave a request `printing` with nothing
   printing.** `job_failed` and `job_cancelled` run the failed-job rule only when the app got a `job_started` for
   that job. A job whose upload or start failed, or that was cancelled before it printed, is recorded and leaves
   the request as it is – a request that is `done`, one that waits, and one that is `printing` while other jobs
   of it are still queued or running (`open_jobs` > 0). The one exception: when such a job ends with `open_jobs`
   = 0 and its request is `printing`, the bridge has just said that nothing is queued or running for it any
   more. The request then goes to `queued`, at the front of the app's queue, with the line “A print did not
   start, and nothing else is queued at the printer.” (with the failed-job rule set to `keep`: only the line).

For an open request (`queued`, `printing`, `done`) that no person has set since the event:

| Event | The request becomes |
| --- | --- |
| `job_started` | `printing` |
| `job_completed`, `open_jobs` = 0 | `done` – unless a part is still missing (below): then `queued` |
| `job_completed`, `open_jobs` > 0 | `printing`: it is in production and more plates follow |
| `job_failed`, `job_cancelled` of a job that had started | **the failed-job rule:** `queued`, at the front of the app's queue, with a line in its history that says why. A request that is `queued` anyway is left alone |
| `job_failed`, `job_cancelled` of a job that never started, `open_jobs` = 0, the request is `printing` | `queued`, with the line that nothing is printing or queued for it any more (rule 3) |
| `job_failed`, `job_cancelled` of a job that never started, otherwise | unchanged (rule 3) |
| `job_outcome` `bad` | the failed-job rule, as if the job had failed |
| `job_outcome` `good` | unchanged |
| `job_removed`, `open_jobs` = 0, the request is `printing` | `done` if a job of it has completed (and was not called `bad`) – unless a part is still missing: then `queued`; `queued` as well if none has completed |
| `job_removed` otherwise | unchanged |

A request that already has the status stays as it is: no second line in the history, no push.

- **Who says that a request is complete: the bridge, with `open_jobs`.** Only the bridge knows its queue: a job
  that is linked but has not started is invisible to the app, and so is a job that was deleted. So the app never
  counts jobs to decide that; it marks a request `done` when a job of it completes and the bridge says that
  nothing else is queued or running for it. `job_started` opens a `done` request again, which makes the rule
  right when a further plate is queued later (a reprint, a second upload): the request goes `printing` and `done`
  once more.
- **`done` is held back while a part is missing.** `open_jobs` counts what is still to come, not what went wrong
  before. So when the table says `done`, the app looks at its own record of the request's jobs. A job that
  printed and gave no good part – it failed or was cancelled after its start, or was called `bad` – is **lost**,
  and a lost job needs a replacement of its own: a completed job of the same `filename` and `plate` (not called
  `bad`) that was **queued after the loss**. One replacement makes good one lost job. While a lost job has none,
  the request goes back to `queued` instead of `done`, with the line “Not complete yet: a part that failed still
  has to be printed again.”
  - **A job that was queued anyway is no replacement.** Two copies of a plate queued as two jobs, the first fails,
    the second completes: one copy is missing, the request is not `done`. Three copies, two fail: two more jobs
    have to complete.
  - **How the app knows which jobs were queued after a loss**, from what the events carry: the event that ends a
    job says in `open_jobs` how many other jobs of the request were queued at that moment, and job ids grow in
    the order in which jobs are queued. So of the jobs of the request that start, end without a start or are
    removed after the loss, the `open_jobs` with the lowest ids were queued before it – planned anyway – and only
    a job beyond them can be a replacement. For a job called `bad` the loss is the end of its print, with the
    `open_jobs` of its `job_completed`. “After the loss” compares the times of the jobs with each other, every
    one by the same kind of time, a removal like a start or an end ([section 2](#2-rules-for-every-call)).
  - The job that completes now counts as completed. A lost job stays lost: a job never starts again after its end
    (4.1), and a reprint is a new job. A person who sets the status after a loss has decided (rule 2, by the
    corrected time of section 2): older losses hold nothing back any more.
- **The limit of that rule:** the app knows a replacement only by the same file name and plate. A part that is
  printed again from a newly sliced file with another name leaves the request `queued` when its last job
  completes; a person sets it to `done` then. The bridge therefore keeps `filename` and `plate` of a reprint as
  they were wherever it can (a job that is queued again keeps both).
- **The failed-job rule is one switch** in the app (`FAILED_JOB_POLICY` in `src/shared/bridgeRules.ts`): `requeue`
  as above, or `keep` (the status stays, only the line is written; a missing part then keeps the request
  `printing` instead of `done`). It is the owner's decision ([section 10](#10-decisions)).
- **Timestamps of the request:** `started_at` and `finished_at` take `occurred_at` – the bridge's own time, never
  later than the app's clock at the arrival (the cap of section 2); back to `queued` clears both. The times the
  app keeps of a job are capped the same way.
- **Filament:** the app marks a request `done` without a deduction of its own. Grams and cost come from the
  bookings ([section 5](#5-post-apibridgebookings)).
- **The app keeps what it heard about each job** (state, times, reason, outcome, energy) to show it with the
  request, and to know which parts were lost. That is a copy; the bridge stays the owner of its jobs.
- **Progress:** an event that ends a job also ends the stored progress of that job, and a `job_started` clears
  the progress captured before it ([section 6](#6-put-apibridgerequestsrequest_idprogress)).

**Examples.** Each line is one event with the status of the request after it.

| What happened | Events → status |
| --- | --- |
| One plate | `job_started` → `printing`; `job_completed` (`open_jobs` 0) → `done` |
| Two plates | plate 1 `job_started` → `printing`; `job_completed` (1) → `printing`; plate 2 `job_started` → `printing`; `job_completed` (0) → `done` |
| Plate 1 fails, plate 2 is fine, plate 1 is printed again | plate 1 `job_started` → `printing`; `job_failed` (1) → `queued`; plate 2 `job_started` → `printing`; `job_completed` (0) → `queued` (the part of plate 1 is missing); plate 1 queued again, a new job: `job_started` → `printing`; `job_completed` (0) → `done` |
| Plate 1 is finished, the job of plate 2 fails before it prints | plate 1 `job_started` → `printing`; `job_completed` (1) → `printing`; plate 2 `job_failed` (0, `start_timeout`, no `job_started` before) → `queued`: nothing is printing or queued for it any more (rule 3). Plate 2 queued again: `job_started` → `printing`; `job_completed` (0) → `done` |
| Plate 1 prints, the job of plate 2 is cancelled in the bridge's queue | plate 1 `job_started` → `printing`; plate 2 `job_cancelled` (1, no `job_started` before) → `printing`, unchanged: plate 1 is still running |
| Two copies of a plate as two jobs, the first fails | copy 1 `job_started` → `printing`; `job_failed` (1) → `queued`; copy 2 `job_started` → `printing`; `job_completed` (0) → `queued`: copy 2 was queued anyway, the failed copy has no replacement. A third job, queued after the failure: `job_started` → `printing`; `job_completed` (0) → `done` |
| “Failed” at the plate | `job_completed` (0) → `done`; `job_outcome` `bad` → `queued`; the reprint `job_started` → `printing`; `job_completed` (0) → `done` |
| The app was unreachable; the print ran, and a person set the request to `done` by hand at 15:00 | Delivered afterwards: `job_started` (14:03) → `ignored`, `superseded`; `job_completed` (14:50) → `ignored`, `superseded`. The request stays `done` as the person set it |
| A person put the request back to `queued` at 15:00; the outbox then delivers the print before | `job_completed` (14:50) → `ignored`, `superseded`: it stays `queued`. The next print, `job_started` (15:30) → `printing` |
| The `job_started` of a print was parked; an admin sends it again after the job ended | `job_completed` (0) → `done`; the `job_started` sent again → a `200`, nothing changes (4.1): it stays `done` |

### 4.3 Notices

Events that change no request and exist to become push messages for the admins (AP-40, module 5 of the scope).
The bridge sends them for every print, with or without a job or a request, and only what a person wants to hear
about: nothing a person did, and each one once its cause is known. The app stores each one (`recorded`) and turns
a fresh one into a push to the admins whose switch for it is on ([4.5](#45-pushes)).

| `type` | When | `expires_at` | `data` |
| --- | --- | --- | --- |
| `print_finished` | A print the bridge saw running or paused ended as finished – or one whose job the queue completed just now, so that every `job_completed` has its notice: the plate has to be cleared. For a job of the queue it goes after that job's `job_completed`, or 60 s after the finish when the queue cannot end the job | `occurred_at` + 6 h | `name`: string ≤ 255 \| null, what was printed, `null` when there is a job; `data` may be left out |
| `print_failed` | A print the bridge saw running or paused ended failed, and no person stopped it. A stop is the printer's code `0300-400C`, a `stop` the printer confirmed at most 30 s before, or the cancel of the job in the bridge's queue: then nothing is sent. The bridge waits up to 30 s for those signs, and sends at once when another code names the failure. `occurred_at` is when the bridge saw the failure. For a job of the queue it goes after that job's `job_failed`, or 60 s after the failure when the queue cannot end the job | `occurred_at` + 6 h | `reason`: `filament_runout` \| `error` \| `unknown`; `print_error`: integer \| null, the printer's code; `message`: `{ "en": string, "de": string }` \| null, the text of the bridge's catalogue for the code or for the HMS entry behind the failure; `name`: string ≤ 255 \| null, what was printed, `null` when there is a job |
| `print_paused` | The printer paused a print by itself: filament ran out, a filament change, an error. Never a pause a person made: the bridge leaves out a pause that follows a `pause` the printer confirmed. Sent once the cause is known – at once when the printer names a code, otherwise 20 s after the pause began, with what is known then; a pause that ends within those 20 s without a code is not sent. A resume the printer refuses is no new pause: a pause with the same `cause` and `print_error` as the print's last pause is not sent when the print ran less than 60 s since that pause ended. `occurred_at` is when the pause began | `occurred_at` + 1 h | `cause`: `filament_runout` \| `filament_change` \| `error` \| `unknown` (below); `print_error`: integer \| null, the printer's code; `message`, optional: `{ "en": string, "de": string }` \| null, the text of the bridge's catalogue for the code or for the HMS entry behind the pause; `runout`, optional: object \| null, only with `cause` `filament_runout` and when the bridge knows the slot (below) |
| `hms_error` | An HMS error of the severity fatal or serious appears, or the warning of a possible spaghetti failure (`0C00-0300-0003-0008`, `0C00-0300-0003-001B`, severity common; since the bridge v0.12.0), only while the printer prepares, prints or is paused: once per code while it lasts, again after it was gone for a minute. Never for a code that explains the pause just reported, while that pause lasts | `occurred_at` + 1 h | `code`: string ≤ 40, as the printer writes it (`0700-2000-0002-0001`); `message`: `{ "en": string, "de": string }` \| null, the text of the bridge's catalogue |

**The causes** of a pause, and the `reason` of a failure the same way:

- `filament_runout`: the printer's runout code, or an HMS runout entry.
- `filament_change` (a pause only): a prompt to load or unload a filament – a code `xxxx-C0xx` of the AMS or of
  the external spool – or, without a code, the AMS in the middle of a change. A jam or any other fault of the AMS
  is `error`.
- `error`: any other code; without a code, an active HMS error.
- `unknown`: none of these.
- `user` is still a value the app accepts for `cause`; the bridge does not send it.

**`runout`** tells the push what a person needs at the printer: `slot` (`ams_id`, `tray_id`), `spool` (`{ id, name }` or
`null`: none was assigned), `percent` (0–100) and `layer` (integer ≥ 0 or `null`). With it the push reads
"Filament leer: A2 · PLA Schwarz" and how far the print is. It is an addition to contract 1: an app that does not know
it ignores it, and one that cannot read it drops it and keeps the notice.

**`print_failed` is a new type in contract 1** (a new type keeps the number, section 2). The app lists it in
`event_types` of `hello` since v1.19.0; an older app answers `unsupported` and the bridge is done with the event; the
request learns of the failure from `job_failed` anyway. A text in `message` is at most 500 characters in each language.

The other events of AP-40 (cancelled, a job that cannot start, a slot without a spool, started, first layer, bed
cooled down, AMS humidity and drying, the printer out of reach) get their `type` when they are built; until an app
knows a type it answers `unsupported` and the bridge is done with the event.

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
| `ignored` | Understood, no effect on the request. `reason`: `request_not_found` (no such request, or it was deleted), `request_not_3d` (a request for the paper printer), `request_closed`, `superseded` (a person set the status after the event happened, 4.2) | Yes |
| `expired` | It arrived after `expires_at`, by the app's clock with the offset of section 2 | No |
| `unsupported` | This app does not know the `type` | No |

- `duplicate: true` says that the id was stored before: `result`, `reason` and `request` – its `status` and its
  `changed` – are those of the first time, and nothing happened now.
- **`400`:** an event of a known type whose fields do not fit, a missing id, too many events. The call is refused
  before anything is applied; `details` names the field (`events.0.data.open_jobs`). It will never fit: the
  bridge parks the entry.
- **`5xx`:** the app failed on an event. Nothing of that event was stored and nothing after it was applied; the
  events before it in the same call were, and are repeats the next time.

### 4.5 Pushes

A status change caused by an event sends the app's existing status push to the owner of the request, **at most
once**: after the call, one push per request whose status differs from the one before the call, for the status
it has now, with the line of the history as its text. A repeat sends none. With one event per call every status
change gives its push; they share a tag, so on the device a newer one replaces the one before. A push that the
push service loses is not sent again.

A fresh notice (4.3) sends one push to the admins whose switch for its type is on, never to the owner of the
request as such, with a time to live up to its `expires_at`. An admin who owns the request and has the switch of
`print_finished` on hears the end of their own print once: of `job_completed` and its twin `print_finished`,
whichever reaches the app first sends the push. A job event sends no push besides the status push.

### 4.6 Slicing results

Since 2026-12-21 (slicing for users, [SLICING_CHANNEL.md](SLICING_CHANNEL.md)): **`slicing_ended`**, an event that
changes no request's status and tells the app how a slicing on the server ended – one a person started through the
app (`origin: "app"`), and one an admin started in the slicing view (`origin: "admin"`, to-do `slicing-done-push`).
It goes through the outbox in order like every event, after the preview of an app slicing was uploaded
([section 13](#13-slicing-previews)). `expires_at`: `occurred_at` + 7 days (a result nobody saw for a week is worth
nothing). `job`: `null`; the job the result became is in `data.job_id`.

| Field of `data` | Type | Meaning |
| --- | --- | --- |
| `slicing_id` | UUID \| null | The bridge's id; `null` for an app slicing the bridge refused before it began |
| `app_slicing_id` | UUID \| null | The app's id (`slicing.start`); `null` for an admin's |
| `origin` | `app` \| `admin` | Who started it |
| `request_id`, `file_id` | integer ≥ 1 | The request and its model file |
| `filename` | string \| null | The model's name |
| `status` | `done` \| `failed` \| `cancelled` | How it ended |
| `error` | object \| null | When `failed`: `code` (the bridge's failure codes, and those of [SLICING_CHANNEL.md section 3](SLICING_CHANNEL.md#3-what-the-bridge-does)), `message` `{ "en", "de" }` (at most 500 characters each), `detail` (OrcaSlicer's text or the reason, English, at most 2000 characters, or `null`) |
| `warnings` | array | `{ code, message: { en, de }, detail }`; the app keeps 20, the bridge sends at most 10. Texts longer than the app keeps (`message` 500, `detail` 2000) are cut by both sides, never refused |
| `result` | object \| null | When `done`: `print_time_seconds`, `filament_grams` (model and supports), `support_grams`, `filament_meters`, `layer_count` (each a number or `null`), `preview` (boolean: the app has the preview) |
| `profile` | `{ id, name }` \| null | The profile it was sliced with |
| `filament` | object \| null | `preset` (the filament preset used), `material`, `color_hex`, `spool_id` (each or `null`); with several filaments the first |
| `plate` | integer ≥ 1 \| null | The plate of a 3MF project; `null` for an STL. Absent from an older bridge, as the next two |
| `filaments` | array | Every filament of the print, at most 16: `colours` (the project's filament numbers it prints; empty for an STL), `material`, `color_hex`, `spool_id`, `grams`, `purged_grams` (the part of `grams` that is purged or in the prime tower); empty when the slicing never began |
| `filament_changes` | integer \| null | How often the filament changes |
| `nozzle` | `{ diameter_mm, flow }` \| null | The nozzle it was sliced for |
| `plate_type` | string \| null | The plate type it was sliced for |
| `job_id` | integer ≥ 1 \| null | The job the result became, on hold |
| `replaced_job_ids` | array of integers ≥ 1, optional | The jobs that went from the bridge's queue when this slicing's own was added, also when that one was dropped since and `status` is `cancelled`: the results they were are gone. Left out by a bridge up to v0.12.0 |

The app answers `recorded` (stored; a fresh one may push), or `ignored` with `reason: "slicing_not_found"` for an
app slicing it does not have (deleted with its request). A `done` nobody wants any more – cancelled, discarded, its
request deleted – is answered on the control channel with `slicing.discard`. An app from before the type answers `unsupported`, and the
bridge is done with it. Pushes: an app slicing's end goes to its person (push type `slicing_ended`) and, when
`done`, to the admins (`request_sliced`); an admin's slicing goes to the admins (`slicing_ended`). The texts of
`message` are the bridge's, so that the app needs no catalogue of the bridge's codes.

## 5. `POST /api/bridge/bookings`

Only the bridge deducts filament (scope, module 3). After a print it writes one booking for every filament the
print used: the grams from the file, scaled by the printed share after a failed or cancelled print, for the spool
that was assigned to the slot while it was printed. A filament from a slot without a spool is a booking without a
spool, so that the usage is not lost silently. A filament that used nothing sends no booking.

**Booking per segment** (owner, 2026-12-19; bridge to-do `print-multi-spool-runout`): a print whose spools stay
where they are sends one booking per filament, for the spool at the start, as before. When the spool in a
filament's slot changes during the print – a run-out, a swap – the bridge splits that filament's grams by the
spans of the print and sends **one booking per spool**: the same `job_id`, `filament.index` and `slot`, each with
its own `id`, its own `spool_id` and the part of its span. The spans go **by layers** when the printer reported a
layer count (a spool changed at layer 150 of 300 of a completed print: half the grams for each spool), **else by
the progress** (changed at 62 %: 62 % for the first spool, the rest for the second). Layers follow the filament
more closely: the progress counts time, and the preparation before the first layer and the end after the last take
a share of it. A span for which the bridge knows no spool – after a run-out nothing was assigned – is a booking
with `spool_id: null`; a spool assigned later takes such a span whole, as it fed since the run-out, unless that
span ran out itself (a spool pushed in without an assignment ran out too), the slot was reported empty after
something was printed in it (a run-out with a code the bridge does not know), or the printer is paused: then the
span ends where the slot was last seen empty, or at the pause, and stays without a spool. A slot the AMS merely
reports empty keeps its spool, which feeds on from the path; a new spool pushed in before the printer stops begins
where the old one's filament ends, not where it was pushed in. The same spool pushed in again after a run-out stays
one booking. The bridge keeps which slot it saw empty through a restart, so a stale tag the AMS still reports after
a run-out never takes the rest of the print; a slot that shows another tag later was read. The bookings of a filament always add up to
what one booking would have said, to the hundredth of a gram. `share` and `cause` are the print's in every one of
them. The app stores each booking by its `id`, takes it off its own spool and sums the request's bookings.

**When the printer goes on from another slot by itself** (AMS auto refill; bridge to-do `ams-auto-refill-bookings`), the
part printed from there is a booking for the spool in that slot, and its `slot` is the one that fed it, not the one the
file's filament was mapped to. That needs the same filament and colour in the other slot and the print's slot run out; what
a person loads at the printer beside that is a booking with `spool_id: null`.

**The part and its run-out** (2026-12-22, two optional fields, an addition to contract 1): a booking of a part of a print
says which part in `span`, and in `runout` that the filament ran out at its end, how long the print waited, where it
went on, and what a person answered to "was the spool empty?" while it ran. **`empty: true` corrects the spool:** after
the grams, in the same transaction, the app takes off what is left, so that the spool has 0 g. The correction is kept
with the booking (`corrected_g`) and never counts as used: `grams`, the cost and the request's sums stay what the print
took. `false` is a normal booking, and so is `null`; then the app asks its admins on the request's page, once, and the
same correction runs there. **It never takes more than what was left at the run-out:** when a person set the spool's
weight after `runout.occurred_at` (weighed, filled again under its number), that weight is newer than the answer. Then only
the grams come off, also for a booking that arrives late or an answer given days later, and the page says so. A booking
of a whole print from one spool has neither field. The bridge asks only when a booking will carry the answer; a print
without a request has no page to ask on afterwards.

**The app deploys first:** an older app drops both fields without a word and books normally, so an answer given at the
panel would be lost, and the result is final. **Then the bridge**, right after a backup of its database (its migration
keeps an older bridge from starting on it) and only while nothing prints: a print begun before does not tell what its
slots were set to, so the bridge would not follow the printer to another slot. In the table, a percentage is how far the print had got by what the split goes by.

| The slot during the print | Bookings of the filament |
| --- | --- |
| spool A to layer 150 of 300, then B, completed | half the grams to A, half to B |
| spool A to 62 %, then B, completed, no layer count | 62 % to A, the rest to B |
| a run-out of A at 40 %, nothing assigned afterwards | 40 % to A, the rest with `spool_id: null` |
| a run-out of A at 40 %, B assigned only at 50 % | 40 % to A, the rest to B |
| no spool at the start, a run-out at 40 %, then B (also a run-out code the bridge does not know: the slot was reported empty at 40 %) | 40 % with `spool_id: null`, the rest to B |
| no spool at the start, B assigned at 70 % while it prints, the slot never reported empty | everything to B |
| no spool at the start, B assigned during a pause at 70 %, the slot not seen empty | 70 % with `spool_id: null`, the rest to B |
| a run-out of A at 40 %, nothing assigned, the spool pushed in runs out at 55 %, then B | 40 % to A, 15 % with `spool_id: null`, the rest to B |
| a run-out of A at 62 %, A pushed in again | one booking for A, the whole amount |
| a run-out of A at 62 %, then B; cancelled at 80 % | 62/80 of the cancelled amount to A, 18/80 to B |
| a run-out of A in A2 at 62 %, the printer goes on by itself from A4 with C | 62 % to A with `slot` A2, the rest to C with `slot` A4 |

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
| `spool_id` | integer ≥ 1 \| null | The spool: the id of the filament item in the app's inventory that was in the slot over the span booked. `null`: the slot had no spool assigned then |
| `grams` | number > 0, ≤ 10,000 | What the print took of this spool. The app rounds to 0.01 g |
| `occurred_at` | timestamp | When the print ended |
| `cause` | `completed` \| `failed` \| `cancelled` | How the print ended |
| `share` | number 0–1 \| null, optional | How far the print got: the printed share the filament's grams were scaled with, `1` for a completed print. The same in every booking of a print; a booking of a print with a spool change holds only its span's part of those grams |
| `filament` | object \| null, optional | Which filament of the file: `index` (integer ≥ 1), `material` (string ≤ 50 \| null), `color_hex` (`#RRGGBB` \| null). Shown where there is no spool |
| `slot` | object \| null, optional | `ams_id`, `tray_id` (integers ≥ 0; the external spool is 255 / 254): the slot that fed it |
| `span` | object \| null, optional | The part of the print it covers: `from_percent`, `to_percent` (0–100), `from_layer`, `to_layer` (integers ≥ 0, or `null` when the split went by the progress) |
| `runout` | object \| null, optional | The run-out at the end of that part: `occurred_at` (timestamp), `percent`, `layer` (or `null`), `waited_seconds` (integer ≥ 0; 0 when it never stopped – the printer went on by itself, or a new spool was in the slot in time –, `null` when the print never went on), `went_on_from` (`{ ams_id, tray_id }` of another slot, or `null`), `empty` (boolean, or `null`: nobody answered) |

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

### 5.1 Before the bridge sends bookings

The app takes bookings from its first release with this contract. The step in which the bridge **starts to send**
them has two conditions; until both hold, the bridge sends none.

1. **One print is deducted once.** The app's “done” dialog can deduct the filament of a request by hand, and that
   deduction must not add to a booking of the same print (seen in a test: 46 g taken off a spool for a print of
   23 g, once by hand and once by the booking). How the two exclude each other is the owner's decision (to-do
   `manual-deduction-vs-bridge-booking`); the app refuses a deduction by hand only after a booking has arrived
   (`filament_deducted`), not the other way round.
2. **The bridge writes tags through `spool-fields`.** While it links a spool with the general `PATCH` and all the
   attributes it read earlier, that body carries the weight from before a booking; an app that took it as it is
   would put the spool's weight back. With a `bridge` token the app writes only the tag fields of such a body
   ([section 9](#9-the-token-of-the-bridge)), with an admin's `personal` token it writes all of it – so the
   bridge changes to `PATCH …/items/{id}/spool-fields` before bookings go live, whatever token it has (to-do
   `bridge-link-via-spool-fields`).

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
- **A start clears what was before it:** `job_started` removes the stored snapshot of the request when it was
  captured before the start and belongs to another job or is an end state. That is what lets a job id print
  again: a job that is run again, and the job with the same number of a bridge that lost its database and counts
  from 1 – without it the stored end of the old job would refuse every snapshot of the new print as late. A
  snapshot of the starting job itself stays, and so does everything captured after the start (the event may
  arrive long after the print).
- The progress may arrive before the `job_started` of the same job; it is stored whatever the status of the
  request. Before the `job_started` of a job id that has printed for this request before, its snapshots are
  answered `ended`; they are stored from the event on.

## 7. What the bridge does with an answer

This is how the bridge's outbox reads an answer (`bruno-bridge`, `feat/print-records-outbox`); the app answers
to fit it.

| Answer | Events and bookings (the outbox) | Progress |
| --- | --- | --- |
| `2xx` | Delivered, also when it cannot read the body. If it reads it: the `result` per item, for its history | – |
| No answer, a lost connection, a time-out, `5xx`, `408`, `429` | Keeps the entry and sends the same call again with a growing delay, 2 s up to 5 minutes. Repeating is safe: the ids make it so | Drops the snapshot |
| `401`, `403` | Pauses the whole outbox until the app is reached again; its `GET /api/app-access` shows the reason | Stops in the same way |
| `404` on `events` or `bookings` | **“This app has no such endpoint”, never “no such request”:** keeps the entry, **does not park it**, pauses the whole outbox and asks `hello` once an hour at most ([section 3](#3-get-apibridgehello)) | – |
| Any other `4xx` (`400`, `413`, `415`) | **Parks** the entry: kept in the bridge with the app's message, shown, and not sent again by itself. An admin can send it again from the bridge (`POST /api/outbox/{id}/retry` there): it goes out with its same id, before the entries that still wait – but after every entry that went out while it was parked, so the app gets it late. Deleted 30 days after its last try. Only a mistake of the bridge gets here | Drops the snapshot, logs it. `404` on `progress`: no further snapshot for this job |
| `hello`: `404`, or a `200` without `1` in `contracts` | The gate is closed ([section 3](#3-get-apibridgehello)): nothing is sent, every entry is kept, `hello` is asked again once an hour at most | The same: no snapshot is sent |

**The `4xx` answers of the app.** A parked entry stays parked until an admin sends it again from the bridge, and
is gone 30 days after its last try. So the app answers `4xx` to an event or a booking only for the body itself,
something no state of the app can make right, and every such answer carries `error.code`, a `message` in words
and, where a field is at fault, `details` with its `path`, for the bridge's outbox view. An entry sent again
keeps its id: should an earlier try have reached the app after all, the app answers the repeat and nothing
happens twice. It does come out of order, though, and the app runs it as any event, with what it knows by
then: a person's later change still wins (4.2, rule 2), and a `job_started` of a job that has ended changes
nothing (4.1). Whatever else it changes, the admin who sends it checks the request afterwards.

| Status | `error.code` | When | `details[].path` |
| --- | --- | --- | --- |
| `400` | `validation_error` | The body is not JSON; a field is missing, of the wrong type or out of range; an event of a known type does not fit that type; no items, or more than the limit | The item and the field: `bookings.0.grams`, `events.0.data.open_jobs` |
| `400` | `validation_error` | An item has no id: neither `id` nor, for a single item, an `Idempotency-Key` that is a UUID | `events.0.id`, `bookings.0.id` |
| `413` | `validation_error` | The body is larger than 64 KiB | – |
| `415` | `validation_error` | The `Content-Type` is not `application/json` | – |
| `401` | `unauthorized` | No token, or one the app does not know: revoked, or its account is deactivated or no longer an admin (pauses) | – |
| `403` | `forbidden` | The token may not call this path (pauses) | – |
| `404` | `not_found` | On `progress` and on the model files ([section 12](#12-model-files-for-slicing)) only: the request does not exist or is not a 3D request, or it has no such model file. On `events`, `bookings` and `hello` this app never answers it; there it is the answer of an app without these endpoints (does not park, see above) | – |

Everything that depends on a state is a `200` with a `result`, never a `4xx`: a spool that does not exist, was
deleted or is no filament (`spool_missing`), a slot without a spool (`unassigned`), a spool with nothing left
(booked down to 0), a request the app does not have, a closed one or one for the paper printer (`ignored`; a
booking is booked without it), an event of an unknown type (`unsupported`), a notice past its time (`expired`),
and every repeat.

- **Nothing is dropped silently.** An event or a booking leaves the outbox only by a `2xx`, at its `expires_at`
  (notices only), or by being parked – and it is parked only for a body that does not fit (`400`, `413`, `415`),
  never for a `404`, a `401`, a `403` or a closed gate.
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
| `machine.usage` | The bookings of this request: `id`, `job_id`, `spool_id`, `spool_name`, `material`, `color_hex`, `grams`, `cost_eur`, `status` (`booked`, `unassigned`, `spool_missing`), `booked_at`, `spool_code`, `slot`, `span`, `runout` (as sent, with `corrected_g`, `answered`, `weight_changed` and, while the question is open, `left_g`). What is on a spool, its code and who answered are for admins: the owner of the request gets `null` for `spool_code`, `corrected_g`, `answered` and `left_g` |
| `machine.totals` | `grams`, `filament_cost_eur`, `energy_wh`, `energy_cost_eur` over the above |

Nothing of it names the bridge's address or a token of it. The lists of requests do not carry it. How the pages
show it is the app's own matter (to-do `app-request-follows-job`).

## 9. The token of the bridge

The app has two kinds of API tokens. Both look the same (`pq_` and 43 characters), so the bridge's settings do not
change.

| Kind | Made by | May call |
| --- | --- | --- |
| `personal` | Admins and people with the permission `api_tokens` | Everything its person may, as before |
| `bridge` | Admins only, in the app under More › For scripts and AI agents, with the kind “Printer bridge” | `/api/bridge/*` and the five inventory calls below, for filament spools only. Everything else is `403` |

What a `bridge` token reaches of the inventory – the calls the bridge makes for its copy of the spools, and no
more of them than it needs:

| Call | With a `bridge` token |
| --- | --- |
| `GET /api/admin/inventory/items?type=filament` | The list of spools. `type=filament` has to be there; without it or with another kind: `403` |
| `GET /api/admin/inventory/items/{id}` | One spool. A part or a tool: `404`, as if it did not exist |
| `POST /api/admin/inventory/items` | A new spool: `item_type` has to be `filament`, `403` otherwise; and `category` has to be a filament category the app has – another kind's category, or a name the app does not know, is a `400` (the bridge creates no categories) |
| `PATCH /api/admin/inventory/items/{id}/spool-fields` | The tag fields of a spool: `nfc_uid`, `bambu_tray_uuid`, `tray_info_idx`. A part or a tool: `404` |
| `PATCH /api/admin/inventory/items/{id}` | Until the bridge links through `spool-fields`: the body has to hold `attributes` as an object (`400` without it) and nothing else (`403` otherwise), and of the attributes **only the three tag fields are written** – the same write as `spool-fields`. Every other attribute in the body is dropped without an error. A part or a tool: `404` |

So a `bridge` token cannot change a quantity, a weight, a name, a price, a location or the kind of an item, cannot
delete anything, and reads no part, tool, location or category. The general `PATCH` leaves the token's reach as
soon as the bridge no longer uses it ([5.1](#51-before-the-bridge-sends-bookings)).

- `/api/bridge/*` takes a `bridge` token, and the `personal` token of an admin: the token the bridge has today
  keeps working after the release, for the spools and for this channel, until the owner swaps it. Everybody else
  gets `403`, also a signed-in browser.
- A `bridge` token belongs to the admin who made it and stops working when that account is deactivated or is no
  longer an admin.
- The swap: create a bridge token in the app, put it on the server as `APP_API_TOKEN` (the helper
  `deploy/ansible/set-app-access.sh` of `bruno-bridge`), then revoke the old one in the app.

## 10. Decisions

Taken with this contract on 2026-12-18. **Rows 1, 2, 3, 10, 11 and 12 are open for the owner:** until the owner
confirms or changes one, what is built stands. Each open row carries one recommendation; the other rows are
settled.

| # | Question | Built | The owner |
| --- | --- | --- | --- |
| 1 | What happens to a request when a job of it fails or is cancelled? | Back to `queued`, at the front, with a line in its history (`requeue`). The other choice, `keep`, leaves it `printing` for an admin to decide | **Open.** Recommended: keep `requeue` – a failed print nearly always needs a reprint, and the front of the queue is where an admin sees it; `keep` leaves requests `printing` with nothing printing |
| 2 | Who says that a request is complete? | The bridge: a completed job with no other job of the request queued or running (`open_jobs` = 0). The other choice would be a person's confirmation for every request | **Open.** Recommended: keep the bridge – only it knows its queue, and the plate confirmation (row 3) already catches a bad part without a tap for every print |
| 3 | Does "failed" at the plate confirmation take back a request that is `done`? | Yes: `job_outcome` `bad` counts as a failed job | **Open.** Recommended: keep yes – it is the only way the app learns of a bad part from a print that ended well |
| 4 | Transport | Plain HTTPS requests from the outbox; no WebSocket, no Durable Object | Settled |
| 5 | How does the bridge learn what became of an item? | From the HTTP status alone, as its outbox reads it; the results in the body are for its history | Settled |
| 6 | Which tokens may use the channel? | A `bridge` token and an admin's `personal` token, so that the release needs no swap on the same day | Settled |
| 7 | Does the owner of a request get the status push when it is the admin's own request? | Yes: the machine caused the change, not the person | Settled |
| 8 | An event arrives after a person set the status by hand – who wins? | The person, when the event happened before their change (`superseded`); a later event runs its rule | Settled |
| 9 | Does a job that failed or was cancelled before it printed take a request back? | No, with one exception (row 11): it is recorded and the request stays as it is | Settled |
| 10 | A part failed, the others are finished and nothing is queued – is the request `done`? | No: it waits (`queued`) until every job that printed and gave no good part has a completed job of its own, of the same file and plate, that was queued after the loss – or until a person sets the status. A job that was queued anyway (a second copy) is no replacement. A reprint under another file name is not recognised | **Open.** Recommended: keep it, and reprint with the bridge's “queue again”, which keeps file and plate; after a reprint from a newly sliced file a person sets `done` |
| 11 | A job that never printed ends, the bridge holds no other job of the request, and the request is `printing` – does it stay `printing`? | No: it goes to `queued`, at the front, with a line that says that nothing is printing or queued for it. With other jobs still queued or running, or with the request in another status, nothing changes. A job cancelled in the bridge's queue counts the same, so the same act ends differently by its moment: plate 2 cancelled while plate 1 prints – the request is `done` once plate 1 completes; cancelled after plate 1 completed – `queued`; deleted instead (`job_removed`) – `done` | **Open.** Recommended: only a start that failed (`job_failed` without a `job_started`) takes the request back; a job a person cancels before it prints counts like a deleted one, so the moment no longer matters |
| 12 | The clocks of the bridge and the app differ – how is “before a person's change” decided? | Every call carries the bridge's clock (`X-Bridge-Time`); the app adds the difference to its own clock to the bridge's times before every comparison with its own clock (section 2): an event or a loss against a person's change, a notice against its `expires_at`. Without the header the times are compared as they are; a difference of more than 24 hours is ignored and logged once per running Worker | **Open.** Recommended: keep it – it costs the bridge one header, and a clock off by more than 5 minutes still shows in the warning of `hello` |

## 11. Checklists

**The bridge** (`bridge-events-progress-wiring`, `usage-bookings-ap34`, `push-event-detectors-bridge`):

- [ ] The outbox entry of an event or a booking is written in the transaction of the change it reports. Its id is
      given to the outbox and put into the item as `id`; for job events `open_jobs` is counted in that
      transaction.
- [ ] The payload of an entry is the whole body of the call: `{ "events": [ … ] }` or `{ "bookings": [ … ] }`
      with the one item.
- [ ] `hello` for the first waiting entry and after `401`, `403`, `404`; without a `200` from it that has `1` in
      `contracts` the outbox stays paused and keeps every entry. A `404` on `events` or `bookings` pauses the
      outbox and is never parked; `hello` is asked once an hour at most while the gate is closed.
- [ ] Every request to `/api/bridge/*` carries `X-Bridge-Time`: the clock at the moment the attempt is sent,
      made anew for a repeat, never stored with the entry.
- [ ] A job event carries no `expires_at`; `job_started` leaves `data` out when it has no estimate.
- [ ] A job that is queued again keeps its `filename` and `plate` and gets a new, higher id (job ids grow in the
      order jobs are queued), so that the app knows the replacement of a lost part.
- [ ] Spools are linked with `PATCH …/items/{id}/spool-fields` (only the changed tag fields) before the first
      booking is sent; no booking is sent while the app's deduction by hand can add to it (5.1).
- [ ] A notice gets the time to live of its outbox entry and the same moment as `expires_at`.
- [ ] Notices as in 4.3: no `print_paused` for a person's pause and none for a pause that ends within 20 s without
      a code; no `print_failed` for a stop; `hms_error` only while the printer prepares, prints or is paused;
      `print_finished` and `print_failed` of a job after its `job_completed` or `job_failed` (60 s at most).
- [ ] `job_started` also when a request is set on an active job; `job_removed` when a queued job with a request
      is deleted or loses its request; a request cannot change on an active or ended job.
- [ ] A booking per used filament and spool that was in its slot during the print (one per filament when nothing
      changed: the spool at the start), `spool_id: null` for a span without one; grams scaled by the printed share
      after a failed or cancelled print, split by the spans of the layers (else of the progress), adding up to the
      unsplit amount.
- [ ] Progress every 30 s while an active job has a request, at once on a change of `state`, the end state last;
      a direct call, never an outbox entry; no further snapshot for a job after a `404`.
- [ ] The fake app (`src/adapters/app/fake.ts`) answers these calls by this page, so the tests run without the app.

**The app** (`app-bridge-inbox`): the four calls, the token kind, the tables behind them and `machine` in the
request detail are built with contract 1; its `docs/API.md` describes the same calls from the app's side.

## 12. Model files for slicing

As of 2026-12-20, for slicing on the server (AP-60): the bridge turns one STL of a request – since
2026-12-22 also a plate of a 3MF project ([SLICING_3MF.md](SLICING_3MF.md)) – into a job of its queue.
The model stays the app's; the bridge fetches a copy when an admin starts a slicing, and deletes it when the slicing
has ended. **Both sides are built:** the app's in `bruno-workshop` PR 136 (`src/worker/routes/bridge.ts`,
`src/worker/services/bridge/files.ts`, the schema `BridgeRequestFile` in `src/shared/bridgeChannel.ts`), the
bridge's in `bruno-bridge` PRs 170 and 171 (`AppModels` in `src/adapters/app/client.ts`; its fake app answers both
calls by this section). Two calls, both `GET`, both under the rules of
[section 2](#2-rules-for-every-call) – the address, the token, `X-Bridge-Time`, the error body – and
[section 9](#9-the-token-of-the-bridge): a `bridge` token or an admin's `personal` token, everybody else `403`,
never a session.

**Who names the file.** The admin's browser starts a slicing at the bridge (below) with the `request_id` – the
app's request, as in `…/requests/{request_id}/progress` – and the `file_id` of one of its model files (the app's
`job_files.id`). The bridge never picks a file itself; it checks the pair against the app and fetches that file.

**They stand beside the gate and the outbox.** `hello` is not asked for them, nothing is queued, and a call is
made only while a person waits for a slicing. So a `404` here does not close the gate of
[section 3](#3-get-apibridgehello): it means "the app has no such model for the bridge" – also for an app from
before these calls – and fails that one slicing.

### 12.1 `GET /api/bridge/requests/{request_id}/files`

The model files of a request: its files of the kind `model` that are not deleted; photos and documents are not
listed. `Accept: application/json`.

```json
{
  "files": [
    {
      "id": 12,
      "kind": "model",
      "filename": "bracket.stl",
      "content_type": "model/stl",
      "size": 184684,
      "created_at": "2026-12-18T14:03:00Z"
    },
    {
      "id": 13,
      "kind": "model",
      "filename": "lid.3mf",
      "content_type": "model/3mf",
      "size": 912344,
      "created_at": "2026-12-18T14:05:00Z"
    }
  ]
}
```

| Field | Type | Meaning | The bridge |
| --- | --- | --- | --- |
| `id` | integer ≥ 1 | The file's id in the app; the `file_id` of the next call | Needs it |
| `kind` | `model` | Always `model`: nothing else is listed | Ignores it |
| `filename` | string | The name the person uploaded it under, with its extension | Needs it: it decides by the extension what the file is (it slices `.stl` only, without regard to case), and checks the content after the download |
| `content_type` | string | The type stored with the upload | Ignores it |
| `size` | integer ≥ 0 | Bytes, as stored; the `Content-Length` of the download | Needs it: the limit before the download, and the total of the progress it shows |
| `created_at` | timestamp | When the file was uploaded | Ignores it |

- Every model file of the request is listed, whatever its format: the bridge says which ones it can slice.
  **Oldest first** (by `id`). A request without model files answers `200` with an empty list.
- The app sends these six fields and may add more; the bridge reads `id`, `filename` and `size` and ignores the
  rest. An entry without one of those three is left out by the bridge.
- **Answers:** `200`; `404` `not_found` when the request does not exist or is not a 3D request.
- The bridge reads at most 8 MiB of the answer, allows 10 s for an attempt, and tries twice more after no answer,
  a time-out or a `5xx` (half a second and a second later). Nothing else is repeated.

### 12.2 `GET /api/bridge/requests/{request_id}/files/{file_id}`

The bytes of one model file, as they were uploaded. `Accept: */*`.

- **`200`** with the file as the body, streamed from the app's storage by the Worker itself: **no redirect** (the
  bridge follows none, so no signed address of the storage), no `Content-Encoding`.
- **`Content-Length`** is the stored size. The bridge refuses a file over its limit by it before it reads a byte.
  (How far the download is, the bridge shows against the `size` of the list.)
- **`Cache-Control: private, no-store, no-transform`.** `no-transform` is there for the `Content-Length`: without
  it Cloudflare's edge may compress the body on its way and then sends it without a length, and the bridge's check
  before the first byte would have nothing to check.
- `Content-Type` is the stored type or `application/octet-stream`; the app also sends `Content-Disposition:
  attachment` with the file's name and `X-Content-Type-Options: nosniff`. The bridge looks at none of them. No range
  requests, no `ETag`, no hash: the bridge checks what arrived itself (a binary STL has exactly the size its
  triangle count says; an ASCII one starts with `solid`).
- **`404` `not_found`** when the request does not exist or is not a 3D request, and when the file does not exist,
  is deleted, is not of the kind `model`, or **belongs to another request**: the pair has to fit, so that an id
  alone never reaches a file. A deleted file carries its own `message` (the app's `fileDeleted`) under the same
  `404` `not_found`; the bridge reads only the status.
- The bridge allows 120 s for an attempt with the whole file, tries twice more in the same cases, and ends the
  download when the person cancels the slicing.

**Size.** The bridge takes a model of at most **64 MiB**: by `size` of the list, by `Content-Length`, and while
the bytes arrive. The app's own limit for an upload (50 MB) is below that and stays the one that counts; the app
needs no further limit here. The call streams a stored object and computes nothing, which keeps it within the
Worker's CPU time.

**What the bridge makes of an answer** (the failure of the slicing, shown to the admin in English or German; the
app only answers in its usual format):

| The app answers | The slicing fails with |
| --- | --- |
| `404` on either call; the `file_id` is not in the list | `model_not_found` |
| `401`, `403`, another `4xx`, `5xx` after the repeats, no answer | `app_unreachable`, with the app's `message` as its detail when there is one |
| A file whose name does not end in `.stl` | `model_not_stl` (nothing is downloaded) |
| A file over the limit | `model_too_large` |
| Bytes that are no STL | `model_invalid` |

**Nothing comes back by a call of its own.** The sliced file becomes an ordinary job of the bridge that points to
the request (`request_id`), on hold; from there the job events, the progress and the bookings of this contract
tell the app about it, as for an uploaded file.

### 12.3 What the admin's browser asks the bridge

Not part of the channel – the browser reaches the bridge over the VPN with the bridge's admin token, as for the
printer tab – and listed here only so that the slicing view (AP-61) finds it. The reference is the bridge's
OpenAPI document (`GET /api/openapi.json`, tag "Slicing") and its `docs/ARCHITECTURE.md`, "Slicing service".

| Call of the bridge | What for |
| --- | --- |
| `GET /api/health` | `slicing: true` when this bridge can slice |
| `GET /api/slicing/profiles` | The process profiles that fit the printer (`id`, `name`, `source` `server` or `desktop`, `layer_height_mm`, `supports`), the limit for a model, the formats (`model_formats`: `stl`, `3mf`; the older `formats` stays `stl`), `max_filaments`, how many filaments one print may have, `max_copies`, how many copies one slicing takes, and `max_models`, how many different STLs. To choose by facets instead of names (`bruno-bridge` PR 173): `speed` (`standard`, `high_quality`), `tree_supports` (`true`, `false`) and `quality`, the word for the layer height (`extra_fine`, `fine`, `optimal`, `standard`, `draft`, `extra_draft`); each is `null` where the preset does not say it, and the server's twelve presets say all of them |
| `POST /api/slicings` | Starts one: `request_id`, `file_id`, `profile_id`, `target` (the slot whose filament is used, as in a job's `filament_overrides`: `{ "kind": "ams", "unit", "slot" }` or `{ "kind": "external" }`) or in its place `filaments` (`[{ "colour", "filament" }]`, a slot, a spool or a material per colour of a 3MF project), `plate` (of a project with several), `rotate` (`x`, `y`, `z` in degrees, optional), `orient` (OrcaSlicer lays the model down itself), `copies` (how often it lies on the bed, arranged by OrcaSlicer; `copies_do_not_fit` when not all fit), `others` (`[{ "file_id", "copies" }]`, further STLs of the request on the same plate, as in [SLICING_CHANNEL.md](SLICING_CHANNEL.md)), `replaces_job_id` (optional, below). `202` with the slicing; one at a time (`409`) |
| `GET /api/slicings/{id}`, `GET /api/slicings?request_id=` | Its state (`fetching`, `slicing`, `importing`, `done`, `failed`, `cancelled`), the error or the warnings in the reader's language, and when `done`: `job_id`, print time, grams, layers |
| `POST /api/slicings/{id}/cancel` | Stops it while it fetches or slices |
| `GET /api/slicings/{id}/preview` | The layers of the result for a layer slider, a binary file in the format BLP v1 (described in the OpenAPI document) |
| The live WebSocket, message `slicing` | Every change of a slicing, so that the view need not poll |

The job a slicing ends in is on hold and is released like every other: the pre-flight, the upload and the
confirmation of the plate at the printer stay as they are.

**Slicing a model again** (`bruno-bridge` PR 173): the view names the job of the earlier result as
`replaces_job_id` in the start and **never deletes that job itself**. Between a look at a job and a
`DELETE /api/jobs/{id}` a person may release it at the panel, and the bridge's delete refuses only a job that is
on its way or printing – so the two steps could delete a job somebody had just released, and the earlier result
would be gone even when the new start is refused or the new slicing fails. The bridge decides instead, in the
transaction that adds the new job:

| The earlier job at that moment | What happens | The slicing says |
| --- | --- | --- |
| Waits on hold, of the same `request_id` | It is deleted, the new job takes its place in the queue | Nothing: `done`, no warning |
| Released meanwhile | It stays; the new job joins the queue beside it | Warning `replaced_job_kept`, `detail` `released` |
| On its way to the printer or printing | It stays | `replaced_job_kept`, `started` |
| Ended | It stays | `replaced_job_kept`, `ended` |
| Of another request, or of none | It stays | `replaced_job_kept`, `other_request` |
| Deleted meanwhile | Nothing to replace | Nothing |

A start that is refused and a slicing that fails or is cancelled never touch the earlier job. **Only the job an
earlier slicing of the same `request_id`, `file_id` and plate became can be named** (one of the slicings the bridge still
lists): any other id – a `.gcode.3mf` somebody uploaded for the request, the result of another model, a job that
is not there – is ignored when the slicing starts, so a wrong id never deletes somebody's upload. The slicing
echoes what it will replace as `replaces_job_id` (`null` for none or ignored); a warning carries a `message` in
the reader's language beside its `code` and `detail`.

## 13. Slicing previews

Since 2026-12-21 (slicing for users, [SLICING_CHANNEL.md](SLICING_CHANNEL.md)): the layer preview of a slicing a
person started through the app, uploaded by the bridge before it writes the slicing's `slicing_ended`
([4.6](#46-slicing-results)), so that the person's browser reads it from the app.

`PUT /api/bridge/slicings/{app_slicing_id}/preview` – the rules of [section 2](#2-rules-for-every-call) except the
body:

- **Body:** the preview file in the format "bruno layer preview" (BLP v1, `bruno-bridge` `src/shared/slicing.ts`),
  **gzipped**, as the bridge stores it; `Content-Type: application/octet-stream`, no `Content-Encoding`, with
  `Content-Length`. At most **8 MiB** (`413` `too_large` above; the bridge's largest previews are about 1.5 MB).
- **Answers:** `204` (stored; a repeat replaces it), `404` `not_found` when the app has no such slicing (its request
  was deleted, it is no app slicing, or nobody wants its result any more), `400` a body that is no gzip.
- **Repeats:** like a `GET` – after no answer, a time-out or a `5xx`, twice more. A preview that could not be
  uploaded is no failure of the slicing: its event says `result.preview: false`.
- The app stores it in R2 and serves it to the person with `Content-Encoding: gzip`.
