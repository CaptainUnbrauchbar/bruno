# The bridge's control channel, and the camera for viewers

As of 2026-12-22. **Camera contract 1.** The bridge's control channel: a WebSocket the bridge opens to a Durable
Object of the app, over which the app can ask the bridge for things. It is general – messages are named
`<area>.<name>`, and either side ignores what it does not know – and its **first area is the camera**: how the
printer's camera reaches people outside the VPN through Cloudflare Realtime, as the owner decided on 2026-12-21
([DECISIONS.md](DECISIONS.md#camera-for-friends-outside-the-vpn)), with the bridge's publication to Realtime and the
endpoints of the app that viewers use. The second area is slicing for users (`slicing.*`, since 2026-12-21),
on a page of its own: [SLICING_CHANNEL.md](SLICING_CHANNEL.md). The two sides are built against this page. It is separate from the
[bridge → app channel](BRIDGE_APP_CHANNEL.md) (contract 1 there), which stays plain HTTPS; this page adds the one
WebSocket that page names, and two HTTPS calls of the bridge under the same token.

```
browser (app session) ──HTTPS──▶ app Worker ──RPC──▶ Durable Object BridgeHub ◀──WebSocket── bridge
        │                          │  (holds the Realtime secret)                        │ (opens it)
        │                          └──HTTPS──▶ Cloudflare Realtime (SFU) ◀──WebRTC───────┘ publisher
        └─────────────WebRTC (UDP)───────────────────▲
```

## 1. Principles

- **The secret stays in the Worker.** The Realtime app's id and secret are Worker secrets
  (`REALTIME_SFU_APP_ID`, `REALTIME_SFU_APP_SECRET`). The Worker makes every Realtime call (`sessions/new`,
  `tracks/new`, `renegotiate`, `tracks/close`). Neither the home server nor a browser ever holds them.
- **The bridge starts every connection** (E3): the WebSocket to the app, the HTTPS calls, the WebRTC connection to
  the SFU. Nothing at home listens to the internet.
- **On demand.** The bridge publishes only while someone watches: viewers hold leases in the Durable Object, and
  the object tells the bridge what to publish.
- **The app decides who watches**, on every new viewer and on every heartbeat ([section 5](#5-who-may-watch)).
- **The publisher only reads go2rtc**, like any viewer of it: the printer and a running print are never touched.

## 2. The control channel

`GET /api/bridge/channel`, a WebSocket upgrade, to the app's origin (the bridge's `APP_URL`) with
`Authorization: Bearer pq_…`: the bridge token of [BRIDGE_APP_CHANNEL.md section 9](BRIDGE_APP_CHANNEL.md#9-the-token-of-the-bridge)
(or an admin's personal token, the same rule as `/api/bridge/*`). A session cookie is refused (`403`).

- **One object, one bridge.** The Worker hands the upgrade to the one Durable Object `BridgeHub` of the app (SQLite
  storage class, so it runs on the Workers Free plan), which accepts it with the WebSocket Hibernation API: an idle
  channel costs nothing. A new connection of the bridge replaces an older one, which is closed with `4001`
  (`replaced`).
- **Keepalive:** the bridge sends a WebSocket ping every 30 s; Cloudflare answers it without waking the object. No
  pong within 30 s: the bridge closes and connects again.
- **Reconnect:** after a close or failure the bridge connects again after 1 s, doubling to 60 s, ±20 % jitter;
  the delay starts at 1 s again once a connection held for 60 s. A handshake answered `401` or `403`: 15 minutes
  (as the outbox). `404` (an app without the channel): 10 minutes. The print never waits for it.
- **Messages:** JSON text frames, at most 16 KiB, each an object with a `type` of the form `<area>.<name>` and
  fields in snake_case. **A side ignores every type it does not know** and every field it does not know, so either
  side can add messages later without a new contract (slicing for users under `slicing.*`,
  [SLICING_CHANNEL.md](SLICING_CHANNEL.md); the bridge then lists `"slicing"` in `features` of its `hello`). A binary frame, a frame that is no JSON object or one larger than 16 KiB is ignored and logged once.

### 2.1 From the bridge

| `type` | When | Fields |
| --- | --- | --- |
| `hello` | First message of every connection | `contract` (`1`), `bridge_version` (string), `features`: the areas it speaks (`"camera"`, `"slicing"`) |
| `printer.status` | After `hello`, every 30 s, and at once when `state`, `job_id`, `request_id` or `filament_hex` changes | `status`, the object below |
| `camera.state` | After `hello` and at every change of the publisher | `publishing` (bool: the publication is up at the SFU), `feeds` (the qualities with packets flowing, `["1080p","720p"]`, a subset of what was asked), `error` (`null` or a short code: `go2rtc_unreachable`, `sfu_failed`, `app_refused`, `crashed`) |

The status (every field required; unknown values are `null`, never 0):

```json
{
  "type": "printer.status",
  "status": {
    "state": "printing",
    "percent": 42,
    "layer": 120,
    "total_layers": 300,
    "remaining_minutes": 95,
    "expected_end_at": "2026-12-21T15:38:00Z",
    "job_id": 41,
    "request_id": 17,
    "filament_hex": "#FF8800",
    "captured_at": "2026-12-21T14:03:00Z"
  }
}
```

| Field | Type | Meaning |
| --- | --- | --- |
| `state` | `idle` \| `preparing` \| `printing` \| `paused` \| `finished` \| `failed` \| `offline` \| `unknown` | The printer's state; `offline` when the bridge has no fresh report of it (60 s) |
| `percent` | integer 0–100 \| null | Of the current print |
| `layer`, `total_layers` | integer ≥ 0 \| null | |
| `remaining_minutes` | integer ≥ 0 \| null | |
| `expected_end_at` | timestamp \| null | `captured_at` plus the remaining time |
| `job_id` | integer ≥ 1 \| null | The bridge's active job (uploading, starting, printing, paused), `null` when none (also for a print started at the printer itself) |
| `request_id` | integer ≥ 1 \| null | The app's request of that job, `null` when the job has none |
| `filament_hex` | `#RRGGBB` \| null | The colour of the spool the printer feeds from now, six hex digits in upper case (an alpha value the printer reports is dropped) |
| `captured_at` | timestamp | When the bridge read the values (ISO 8601 UTC, to the second) |

### 2.2 From the app

| `type` | When | Fields |
| --- | --- | --- |
| `camera.start` | After the bridge's `hello` while there is demand, and at every change of it | `feeds`: the qualities wanted, a non-empty subset of `["1080p","720p"]` |
| `camera.stop` | After `hello` while there is none, and when the last demand ended | – |
| `camera.viewers` | After `hello`, and whenever somebody starts or stops watching (since 2026-12-22) | `viewers`: everybody who watches through the app now, empty when nobody does ([section 2.3](#23-who-watches)) |

Each message states the whole wish, never a difference: the bridge sets its publisher to the last one it got. **When
the channel is gone for 60 s the bridge stops publishing by itself**, so a lost app never leaves the camera
running at home.

### 2.3 Who watches

The touch panel at the printer shows who watches the camera, and its display behaves by it (the owner's wish of
2026-12-22): whoever stands at the printer sees that they are being watched, and by whom. `camera.stop` cannot say
that, as it comes 60 s after the last viewer left.

```json
{
  "type": "camera.viewers",
  "viewers": [{ "id": "user:12", "name": "Mara", "admin": false, "since": "2026-12-22T14:03:00Z" }]
}
```

| Field | Meaning |
| --- | --- |
| `id` | Names the person, opaque to the bridge; an admin who watches directly from the bridge gives the same one there, so one person is one entry |
| `name` | The person's name in the app as it is when the message is sent; `null` when it is not known |
| `admin` | Whether the person is an admin |
| `since` | When they started watching (ISO 8601 UTC, to the second) |

- **The whole list, never a difference,** the longest first. One entry per person, however many devices or tabs they
  watch on; they are in it from their first lease ([section 4](#4-the-viewers-endpoints)) to the end of their last. A
  heartbeat or another quality sends nothing.
- **Back within 60 s is no new start:** the person keeps their `since` (a reload, a reconnect). A later `since` for
  the same `id` is a new start, which wakes the display at the printer.
- **The channel is gone:** the bridge keeps the last list for 60 s, as it keeps publishing, then empties it.
- **An older side:** a bridge from before this message ignores it; from an app that never sends it the bridge takes no
  viewers and changes nothing. An entry the bridge cannot read is left out, the rest counts; without `admin` a person
  counts as no admin.
- **Privacy:** the names go to the touch panel and to admins only, never to another viewer or to OrcaSlicer's token,
  and into no log. Nobody keeps who watched when: the object holds ids and start times while somebody watches and 60 s
  longer, reads the names from the database only for the message, and the bridge holds the list in memory.

Admins who watch directly from the bridge, in the VPN or at home, are no part of this message: the bridge knows them
itself (`bruno-bridge` `docs/ARCHITECTURE.md`, "Who watches the camera").

## 3. The publication

On `camera.start` the bridge starts its publisher (a process of its own, so that a crash of the WebRTC stack cannot
take the bridge down). It publishes one WebRTC connection to the SFU with **always both tracks**, named `1080p`
(go2rtc's `printer`, the camera's own stream passed through) and `720p` (go2rtc's `printer_720p`), but **feeds only
those in `feeds`**: a track that is not asked for carries no packets, and go2rtc's 720p encoder runs only while a
viewer in the phone layout watches. A change of `feeds` starts or stops a feed without new signalling. On
`camera.stop` it ends the publication.

The signalling goes over HTTPS with the same token, the rules of [BRIDGE_APP_CHANNEL.md section 2](BRIDGE_APP_CHANNEL.md#2-rules-for-every-call)
(JSON, snake_case, 64 KiB, no redirects):

| Call | Body | Answer |
| --- | --- | --- |
| `PUT /api/bridge/camera/publication` | `sdp` (the publisher's offer), `tracks`: `[{ "mid": "0", "name": "1080p" }, { "mid": "1", "name": "720p" }]` | `200` `{ "publication_id", "sdp" }`: the SFU's answer. The app makes a Realtime session with the two local tracks and keeps it as the publication, in place of an older one |
| `DELETE /api/bridge/camera/publication?publication_id=…` | – | `204`. The app forgets the publication when it is still that one (a late call never removes a newer one) |

- `publication_id` is the app's own id for it (random, not the Realtime session id).
- `400` a body that does not fit; `503` `unavailable` when the app has no Realtime secrets (the bridge then reports
  `camera.state` with `error: "app_refused"` and tries again after 10 minutes while asked to publish); `502`
  `unavailable` when Realtime refused or failed (the bridge tries again after 5 s, doubling to 60 s).
- The publisher's own failure (go2rtc unreachable, the connection to the SFU failed, the process ended): the bridge
  ends the publication, reports `camera.state`, and starts a new one after 5 s, doubling to 60 s, while still asked.
- **Viewers notice a new publication** by its `publication_id` in their heartbeat answer
  ([section 4](#4-the-viewers-endpoints)) and subscribe again.
- No TURN server yet (to-do `camera-turn`).

## 4. The viewers' endpoints

All under the app's session cookie only: an API token of any kind gets `403` (`sessionOnly`). Bodies JSON in
snake_case. `503` `unavailable` everywhere when the app has no Realtime secrets.

| Call | Body | Answer |
| --- | --- | --- |
| `POST /api/camera/viewers` | `scope`: `{ "kind": "request", "request_id": 17 }` or `{ "kind": "printer" }`; `quality`: `1080p` \| `720p`; optional `viewer_id` to renew one's own viewer | `200` `{ "viewer_id", "state": "waiting", "retry_ms" }` while nothing is published, or `{ "viewer_id", "state": "offer", "publication_id", "session_id", "sdp" }`: the SFU's offer for the track of that quality |
| `PUT /api/camera/viewers/{viewer_id}/answer` | `sdp`: the browser's answer | `204` |
| `POST /api/camera/viewers/{viewer_id}/heartbeat` | – | `200` `{ "state": "live" \| "waiting", "publication_id" }` (`null` while nothing is published) |
| `DELETE /api/camera/viewers/{viewer_id}` | – | `204`; the viewer's tracks at the SFU are closed |
| `GET /api/camera/status` | – | `200`, the status below |

- **A viewer is a lease.** `POST /api/camera/viewers` makes one (or renews the given one, which must be the
  person's own; a lease that expired is made anew under a new id) and is the demand the object passes on to the
  bridge. The browser sends a heartbeat every **15 s**; a lease without one for **45 s** expires, and its tracks at
  the SFU are closed. The object asks the bridge to stop a feed **60 s** after the last lease of that quality
  ended, and to stop altogether 60 s after the last lease.
- **`waiting`** means: allowed, but there is nothing to subscribe to yet (the publisher is starting). The browser
  asks again after `retry_ms` with its `viewer_id`; the first picture comes about 3 s after the first ask from a
  cold start, about 2 s while the publisher runs (the wait for the next key frame).
- **Every heartbeat checks the permission again.** Not allowed any more: the app closes the viewer's tracks at the
  SFU, removes the lease and answers `403` (`forbidden`): the browser shows that the camera is not available to the
  person and does not try again by itself. So a revoked permission or an ended print stops the picture within
  about 15 s (30 s at most, with one heartbeat lost).
- `404` on `answer`, `heartbeat` or `DELETE`: no such lease of this person (expired); the browser starts over with
  `POST /api/camera/viewers`.
- **A new `publication_id`** in a heartbeat answer (the publisher restarted): the browser subscribes again with its
  `viewer_id`.
- The browser plays the track muted and inline, with `stun:stun.cloudflare.com:3478` as its only ICE server.
- **Limits:** 8 leases per person, 32 in all (`429` `rate_limited` beyond).

### 4.1 `GET /api/camera/status`

For admins, people with `camera.always`, and people with `camera.own` (a reduced form); everybody else `403`.
From the latest `printer.status` the object holds.

```json
{
  "state": "printing",
  "percent": 42,
  "layer": 120,
  "total_layers": 300,
  "remaining_minutes": 95,
  "expected_end_at": "2026-12-21T15:38:00Z",
  "filament_hex": "#FF8800",
  "own_request_id": 17,
  "live": true,
  "captured_at": "2026-12-21T14:03:00Z",
  "updated_at": "2026-12-21T14:03:05Z",
  "stale": false
}
```

| Field | Meaning |
| --- | --- |
| `state` | `offline` \| `idle` \| `preparing` \| `printing` \| `paused`: the bridge's state of 2.1, with `finished` and `failed` as `idle` and `unknown` as `offline`; `offline` also while the bridge's channel is down or its last status is older than 90 s (`stale`) |
| `percent` … `filament_hex` | As in 2.1. **For a person with `camera.own` only** (neither admin nor `camera.always`): `null` unless the running job is a request of that person |
| `own_request_id` | The running job's request when it is the asker's own, else `null`. Never the id, name or files of somebody else's request |
| `live` | The publication is up (a viewer can subscribe now) |
| `captured_at` | The status's `captured_at` (the bridge's clock), for an honest "as of"; `null` when no status came yet |
| `updated_at` | When the app received the last status (its own clock), `null` when it never did |
| `stale` | The last status is older than 90 s or the channel is down: the figures are old |

## 5. Who may watch

The Worker decides on every `POST /api/camera/viewers` and on every heartbeat, with the person's permissions as
they are in the database at that moment (permission codes of the app's `src/shared/permissions.ts`):

| Person | Scope `printer` | Scope `request` |
| --- | --- | --- |
| Admin | Yes | Yes, any request |
| `camera.always` (implies `camera.own`) | Yes | Yes, any request |
| `camera.own` | No | Only a request of their own, while its job prints and until 10 minutes after the print ended (below) |
| Anybody else, any API token | No | No |

**"While its job prints"** for `camera.own` holds when any of these holds:

1. The object's latest `printer.status` names the request as `request_id`, with `state` `preparing`, `printing` or
   `paused`, received less than 90 s ago.
2. The app's stored progress of the request (`bridge_progress`, [BRIDGE_APP_CHANNEL.md section 6](BRIDGE_APP_CHANNEL.md#6-put-apibridgerequestsrequest_idprogress))
   is `preparing`, `printing` or `paused` and was received less than 10 minutes ago.
3. The print ended less than 10 minutes ago: the stored progress is `finished`, `failed` or `cancelled` and was
   received less than 10 minutes ago, or a job of the request (`bridge_jobs`) has `ended_at` less than 10 minutes
   ago.

So the camera opens with the job's start and closes 10 minutes after its end, also when the bridge's channel was
down at the end. The request's status set by hand plays no part.

## 6. What it costs

- **At Cloudflare:** Realtime egress per viewer, about 0.9 GB an hour at 1080p and 0.4 GB at 720p (1,000 GB a
  month free). Durable Object requests: the channel's messages (a status every 30 s, at 20 messages a request about
  6 requests an hour), one per viewer call (240 an hour per watching viewer) and an alarm per lease change; far below
  the 100,000 a day of the Free plan. With the Hibernation API the idle channel costs no duration.
- **At home:** nothing while nobody watches. While someone does: the publisher (about 16 % of one core with both
  feeds, about 100 MB) and go2rtc's 720p encoder while a phone watches.

## 7. Checklists

**The app** (`bruno-workshop`): the Durable Object `BridgeHub` (binding `BRIDGE_HUB`, SQLite class, migration tag
`v1-bridge-hub` in `wrangler.jsonc`), the two Worker secrets, the routes of sections 2 to 4, the rule of section 5, the client module
`src/client/lib/realtimeCamera.ts` for the pages; who watches (2.3) in `src/worker/services/camera/viewers.ts`.

**The bridge** (`bruno-bridge`): the channel client with keepalive and reconnect, the status of 2.1, the publisher
as a child process (werift, MIT; ffmpeg passes go2rtc's RTSP on without transcoding), the stop after 60 s without
the channel; who watches (2.3) in `src/services/camera/viewers.ts`; on when the app access and the camera are both configured.
