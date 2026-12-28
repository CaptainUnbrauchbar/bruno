# Decisions

As of 2026-12-19. The numbers (E1–E6) come from the scope review. All six are decided.

| # | Question | Decision |
| --- | --- | --- |
| E1 | Build the core ourselves or use Bambuddy? | Our own lightweight bridge. Bambuddy is neither used as the engine nor forked. |
| E2 | Stack of the bridge | Node.js (LTS), TypeScript, Hono, zod, SQLite, Vitest – the conventions of the apps |
| E3 | How does the app reach the bridge? | The browser talks to the bridge directly over the VPN; the bridge reports status outbound to the app. |
| E4 | Who owns which data – and should the two apps be merged? | Merge `inventory-app` into `printing-queue-app` as an admin-only section. Plan: [MIGRATION.md](MIGRATION.md) |
| E5 | Licence and visibility | MIT. The two new repos stay private for now. |
| E6 | NFC reader | ACR1552U over PC/SC, nothing else; from the bridge with `nfc-pcsc` (2026-12-18, AP-30) |

## Constraints set by the owner

- **Language:** the working language is English (code, docs, commits, issues). Every user interface ships in
  English and German.
- **Scale:** one printer today, two at most. No print-farm features: no printer groups, billing, batch orders or
  dispatch across printers.
- **Hosting:** the PWA stays on Cloudflare. The backend runs on one fanless x86-64 home server that stands at the
  printer (Debian, amd64); there is no Raspberry Pi any more. See "Hardware" below.
- **CI:** the CI workflows of the two private repos are switched off on GitHub (no Actions minutes for private
  repos on this account). The checks are run locally before every push. Re-enable with
  `gh workflow enable ci.yml` once that changes or the repos are public.

## E1 – why not Bambuddy

Considered twice: as the engine behind our own UI, and as a fork that is stripped down to what one printer needs.
Both rejected. The figures are from the Bambuddy repo on 2026-12-13; the code itself was measured, not read in
depth.

- **Size.** The backend is 492 Python files with about 10.7 MB of source, tests excluded. Its core is three files
  of 500–700 KB each (`main.py`, `print_scheduler.py`, `bambu_mqtt.py`). 75 route modules, 227 service modules.
  The frontend is another 1,000 TypeScript files.
- **Change rate.** 336 commits in the last four weeks, about 6,000 in the last year, nearly all by one maintainer.
- **What stripping down would mean.** Farm features (scheduler, permissions, billing, pipelines) are not modules
  that can be unplugged; removing them means editing the large core files. Every later upstream merge then
  conflicts in exactly those files. Within weeks the fork is a hard fork: 10 MB of foreign Python to maintain
  alone, without the upstream fixes that were the reason to fork.
- **Licence.** A fork stays AGPL-3.0. That is fine for private use, but the backend could then never share a
  process or code with the MIT apps.
- **Unmodified, as engine only.** Technically possible and the fastest way to a printing setup. It brings its own
  queue, spool inventory and user model next to ours, and an API that follows its own UI at a dozen commits a
  day. For one printer we would use a small fraction of it.

What Bambuddy stays good for: a reference for behaviour, and a comparison on the bench (run it next to the bridge
and look at what it sends). If its code should ever be reused piece by piece, the bridge would have to be licensed
AGPL – that is the one decision that would unlock it.

## E3 – connectivity

- **Control and live view:** the admin's browser calls the bridge directly. The bridge is published inside the VPN
  with Tailscale Serve, which gives it an HTTPS address with a valid certificate. Only devices in the tailnet
  reach it.
- **Status outward:** the bridge reports events (started, finished, failed, progress) to the app with an API
  token. Web Push and the request status run over this channel. The connection always starts at the bridge.
- **Slicer:** OrcaSlicer uploads to the bridge inside the home network. Since 2026-12-15 the bridge can also
  slice an STL itself, for the slicing view of the app ("Slicing on the server" below).
- **Router:** no port forwarding and no open ports. Only fixed addresses (DHCP reservations) for the printer and
  the server.
- **Without internet:** a running print and the queue on the bridge continue. The user interface is not reachable,
  because it is served by Cloudflare.

### Depending on Tailscale, and the way out

Decided by the owner on 2026-12-16: stay with Tailscale, and keep leaving it cheap. Headscale was weighed and
deferred.

What comes from the company Tailscale: the coordination server (login, keys), the relays used when no direct
connection is possible, and the certificates for `*.ts.net` behind Tailscale Serve. The clients are open source
and the tunnels are WireGuard; the traffic does not pass through Tailscale's servers when a direct connection
works.

Rules that keep the way out cheap:

- Nothing in the bridge depends on Tailscale: no `ts.net` name, no Tailscale API, no Tailscale identity headers.
  The bridge takes its addresses and allowed origins from its configuration (`APP_ORIGINS` and the like) and
  checks its own tokens.
- Publishing is the job of the Ansible role, not of the bridge: Tailscale Serve terminates HTTPS in front of a
  bridge that listens on loopback or the home network. Another reverse proxy with its own certificate can take its
  place without a change to the bridge.
- Features only Tailscale has (Funnel) are optional extras with a fallback, never the only way to a function.

When to leave: Tailscale's free plan no longer covers this setup, its terms change in a way the owner does not
accept, or the service is gone.

How (weighed on 2026-12-16, not tried): Headscale, the open-source coordination server, on a small rented server
(VPS) – not on the home server, which would need a port forward and could not be reached from outside when the
home internet is down. The same Tailscale clients point to it. Because Headscale issues no certificates for
Tailscale Serve, the bridge then needs a domain of its own and a Let's Encrypt certificate by DNS challenge (for
example through Cloudflare DNS), and there is no Funnel. Effort: about one to one and a half days, as an Ansible
role; afterwards the updates and backups of the VPS are the owner's. Camera sharing with users outside the tailnet
is the next section.

### Camera for friends outside the VPN

Built and live since 2026-12-21 through Cloudflare Realtime (bridge v0.10.0, the app v1.25.0;
[CAMERA_CHANNEL.md](CAMERA_CHANNEL.md)); the live test with an account that is not an admin is still open (to-do
`camera-for-friends`). Tried before: the encoder for the 720p stream, the way out to a Durable Object with a simulated
camera, which works too, and the way through Cloudflare Realtime with the printer's camera, which the owner chose
(below).

Set by the owner on 2026-12-18:

- **Who:** a user who is not an admin sees the camera when an admin gave that user the camera permission (a
  setting per user in the app) and a request of their own is printing. Both must hold, and the picture ends when
  the print ends. Admins keep the camera in the printer view over the VPN (AP-15).
- **What:** live video, not still images. The camera's stream is compressed already (H.264, 1080p, 30 frames a
  second, 1.8 to 2.0 Mbit/s, [HARDWARE.md](HARDWARE.md#printer)).
- **The size follows the layout,** for admins and friends alike: the desktop layout of the app and the page in
  OrcaSlicer's Device tab show the camera's 1080p stream as it is. The phone layout of the app shows a 720p stream
  that still looks smooth.
- **"Printing" comes from the bridge:** the requests are to follow their jobs by themselves (AP-27), so that the
  camera opens and closes with the print. Until AP-27 is built an admin sets the status of a request by hand.

Changed by the owner on 2026-12-21 (the permission overhaul,
[below](#owner-decisions-of-2026-12-21-and-2026-12-22)): the picture on an own request stays until 10 minutes after its
print ended, and a second permission shows the camera at any time in a tab of its own.

This changes one sentence of the feature target below for these users: the camera no longer stays behind the VPN
for everyone.

Weighed on 2026-12-18. Terms and prices were read on that day. The third way was measured on 2026-12-21, the
fourth was added and measured the same day (below).

| | Tailscale Funnel | Cloudflare Tunnel | The bridge sends the stream out to the app | Cloudflare Realtime |
|---|---|---|---|---|
| Listener at home that the internet reaches | Yes, for the camera only | Yes | None | None |
| Key on a friend's device | A ticket signed by the app | A ticket signed by the app | None, the sign-in of the app | None, the sign-in of the app |
| Cost | None | None | None inside the free limits | None up to 1,000 GB egress a month, then $0.05 per GB |
| Limit | A bandwidth limit that is not published; Funnel is a beta | Video is not allowed on the free plan | 100,000 requests and 13,000 GB-s a day | None besides the bill |
| Upload at home | 1.8 Mbit/s per viewer | 1.8 Mbit/s per viewer | 1.8 Mbit/s once | 1.9 Mbit/s once, 1.0 more with the 720p track |
| Delay (measured 2026-12-21) | – | – | 0.5 to 0.6 s plus the camera's encoder | Under 200 ms, as the owner saw it |
| Depends on | Tailscale | Cloudflare | Cloudflare, where the app runs | Cloudflare, where the app runs, and its Realtime service |
| Effort (estimate) | 3 to 4 days | – | 5 to 7 days, about 2 of them the channel of AP-27 | Not estimated yet |

- **Tailscale Funnel.** Funnel publishes a port of the server (443, 8443 or 10000 only, TLS only) at its `ts.net`
  name. It would lead to a listener of the bridge that serves the camera and nothing else. Funnel carries no UDP,
  so the video comes as MSE through the bridge, not as WebRTC. TLS ends on the server: Tailscale's relays cannot
  read the video. The bridge does not know the users of the app, so the app has to hand a friend a key: a ticket
  it signs, valid for seconds and for one connection, which the bridge checks without calling the app. A ticket
  that lasts would still open the camera after the permission is gone. Against it: it is the first way from the
  internet into the server, it breaks the rule above (Funnel is never the only way to a function) and the rule that
  friends never reach the bridge, and the bandwidth limit is unknown. One measurement by a third party gives about
  7 Mbit/s, which is three viewers at most.
- **Cloudflare Tunnel.** Ruled out: Cloudflare's page on delivering video says that the public hostnames of a
  tunnel fall under the video restriction on the Free, Pro and Business plans. The account that hosts the app
  would be at risk.
- **The bridge sends the stream out to the app.** The bridge opens a WebSocket to a Durable Object of the app and
  sends go2rtc's MSE video (fMP4) while someone watches; the Durable Object passes it to the viewers. The app
  checks its own session, the permission and the printing request, so no key of the bridge reaches a friend and
  the server gets no listener. It keeps the rules of E3: the connection starts at the bridge, friends never reach
  it. The channel is the one AP-27 and AP-47 need (changed on 2026-12-18: AP-27, AP-34 and AP-47 use plain
  HTTPS requests instead, [BRIDGE_APP_CHANNEL.md](BRIDGE_APP_CHANNEL.md); this WebSocket carries the camera
  only). Limits of the Workers Free plan: 100,000 requests and
  13,000 GB-s a day for Durable Objects, only those with SQLite storage; 20 incoming WebSocket messages count as
  one request, outgoing ones are free; over a limit the calls fail, there is no bill. With four bundled messages a
  second one hour of video is 720 requests and about 461 GB-s, so a whole day stays below both limits (measured
  on 2026-12-21: about 730 requests and 0.6 GB-s, below). Open: the
  terms of the Developer Platform have no clause on video, and they do not say that relaying a live stream is
  fine either. The volume is small, about 0.8 GB per viewer and hour. If Cloudflare objects, the same channel can
  carry the WebRTC signalling instead, with Cloudflare Realtime as the relay (1,000 GB a month free, then $0.05
  per GB). Cloudflare handles the video unencrypted inside the app, as it does every other data of the app.
- **Cloudflare Realtime** (proposed by the owner on 2026-12-21). The home server publishes the camera once over
  WebRTC to Realtime, Cloudflare's SFU, and every viewer subscribes there. The connection starts at home, the
  home address stays hidden, and the video plays as WebRTC without an MSE buffer. The app's Worker holds the
  Realtime app's secret and makes the sessions; it checks the viewer like the relay would. Realtime's terms are
  made for video. Measured below.
- **Still images pushed to the app** were the first idea of this question. Set aside: the owner wants video.

For the two ways with MSE video (Funnel and the relay) an iPhone needs Safari 17 or newer (`ManagedMediaSource`,
as the header of go2rtc's player says). Realtime uses WebRTC and no MSE.

Decided by the owner on 2026-12-18: the bridge sends the stream out to the app. Before it is built, half a day
with the simulated camera to measure the delay and what it uses at Cloudflare.

Measured on 2026-12-21 (spike F in the bridge, `spikes/camera-out/README.md`, with every number). A test pattern
like the camera's (H.264, 1080p, 30 frames a second, a key frame every second, about 2 Mbit/s, the wall clock
burned in) went through go2rtc 1.10.0 to a sender, from there to a Durable Object of a throw-away Worker on the
Free plan and on to viewers. Sender and viewers ran on the development machine at home, so the video went up the
home connection to Cloudflare and back. The Worker was deleted afterwards. The way works:

- **Delay:** about 0.5 to 0.6 s from the frame to the screen, plus the camera's own encoder, which was not part of
  the test. Of that, 225 ms are the sender's bundling (8 frames a message, 4 messages a second), 40 to 80 ms the
  way through Cloudflare, about 0.4 s the player's buffer. The player decides most: go2rtc's player as the bridge
  has it stays 1 to 2 s behind (1.15 s from the frame to the screen); the viewer needs a player that keeps 0.3 to
  0.5 s. The first picture for the first viewer comes when go2rtc has the stream, 2 to 4 s with the test pattern.
- **Use at Cloudflare,** counted by Cloudflare for ten minutes of video: 2,446 incoming messages (about 122
  requests at 20:1) and 0.095 GB-s with one viewer, 0.097 GB-s with two. An hour is about 730 requests and 0.6
  GB-s, not 461: with the WebSocket Hibernation API an object is billed only while it handles a message. A viewer
  adds only outgoing messages, which are free. Ten minutes with the sender connected and nobody watching cost
  nothing: no message, no duration, the object left memory.
- **A slow viewer** must have a limit. Without one its delay grew without end (80 s after two minutes), the
  object kept the backlog in memory and stayed active the whole time (11.5 GB-s in two minutes, the rate of the
  461 GB-s an hour). Other viewers were not affected. The bytes a socket has queued (`bufferedAmount`) rise only
  after Cloudflare's own buffers hold some 30 s of video, so they are no limit. What worked: the viewer
  acknowledges every bundle that starts with a key frame, and the object sends nothing to a viewer that is more
  than one of them behind until it caught up, then goes on at the next key frame. The slow viewer stayed 2 to 6 s
  behind and saw mostly key frames; the object stayed idle.

What the relay needs from this, should the fallback be built:

- The object accepts its sockets with the Hibernation API and has no timers. The bridge keeps its connection with
  protocol pings, which wake nothing and cost nothing.
- The object tells the bridge `start` with the first viewer it admits and `stop` after the last one left; the
  bridge opens go2rtc's stream on `start` and closes it on `stop`. No video while nobody watches.
- The bridge starts a new message at every key frame. The object keeps go2rtc's init segment and the messages
  since the last key frame (at most about 260 kB) and sends them to a viewer who joins: a picture 0.3 s after
  joining, then the player moves to the live edge.
- Every viewer acknowledges each key frame message; that is one incoming message a second, about 180 requests an
  hour per viewer.
- Per day: about 730 requests an hour for the stream and 180 per viewer, so with two viewers about 90 hours of
  video before the 100,000 requests; the duration stays near 1 GB-s an hour. The limits reset at 00:00 UTC.

Measured the same day: the camera through Cloudflare Realtime (spike G in the bridge,
`spikes/camera-realtime/README.md`, with every number; bruno-bridge #181). The printer's real camera, read-only:
the publisher pulls go2rtc's stream like any viewer.

- **Publisher:** go2rtc cannot publish to the SFU. It only answers a viewer's WebRTC offer, and the SFU needs the
  publisher's offer. werift (MIT) in Node works: ffmpeg passes go2rtc's 1080p and 720p streams on without
  transcoding, as two tracks of one connection. Both together take about 16 % of one core (most of it werift's
  encryption in JavaScript) and about 100 MB of memory.
- **Viewer, desktop Chrome at home** (through a Worker, so out to Cloudflare and back): UDP, no TURN; 10 to 13 ms
  round trip to the SFU; a jitter buffer of 17 ms at 1080p and 30 ms at 720p; 30 frames a second at 1.9 and 1.0
  Mbit/s; no loss. The 720p track froze three times in 36 s (0.7 s together) without loss.
- **First picture:** 1.7 to 3.1 s after the page asks, most of it the wait for the next key frame: the publisher
  passes the camera's stream through and cannot answer the SFU's requests for one. From a stopped publisher to
  the first picture 3.3 s.
- **The owner's test on 2026-12-21:** it runs without a noticeable delay (under 200 ms) after the first 2 s to
  connect. On 2026-12-22 an iPhone showed the picture as well, for a friend's account without the VPN, in Safari and
  in Chrome.
- **Profile:** the SFU announces H.264 to viewers as Constrained Baseline (`42e01f`), but the bytes are the
  camera's High profile, level 4.1. Desktop Chrome decodes them.
- **Cost:** counted by Cloudflare, about 0.9 GB egress per viewer hour at 1080p and 0.4 GB at 720p; ingress is
  free, and a publication nobody watches costs nothing there. 1,000 GB a month are about 1,100 viewer hours at
  1080p.

Decided by the owner on 2026-12-21: the camera for friends goes through Cloudflare Realtime. The Durable Object
relay stays the documented fallback.

Built on 2026-12-21 ([CAMERA_CHANNEL.md](CAMERA_CHANNEL.md), camera contract 1): **on demand** – viewers hold
leases in a Durable Object of the app, which tells the bridge over its control channel (a WebSocket the bridge
opens) which feeds to publish, so the bridge learns of a viewer at once instead of by polling; the publisher stops
60 s after the last viewer. **The publisher is werift** in a child process of the bridge, so a crash cannot take the
bridge down; it always publishes both tracks but feeds only those asked for, so go2rtc's 720p encoder runs only
while a phone watches. go2rtc's 720p stream got a key frame every second. Measured end to end the same day against
a throw-away app (headless viewer at home): first key frame 4.5 s after the first ask from a cold start at 1080p,
6.5 s at 720p, 2.5 s while the publisher ran; 30 frames a second, no gap between frames above 90 ms (also at 720p,
so the freezes of the spike did not show at the packet level); a revoked permission ended the stream at the next
heartbeat (8 s later, nothing arrived after it); the publisher stopped 62 s after the last viewer left. Still open
below: TURN (`camera-turn`).

Open for the build (`camera-for-friends`):

- **TURN:** a network that blocks UDP needs Cloudflare's TURN service (its own key, the same free 1,000 GB). Not
  tried.
- **The profile on phones:** an iPhone decodes the High profile announced as Constrained Baseline (owner's test,
  2026-12-22). Should another phone refuse it, go2rtc encodes the phone track as Constrained Baseline.
- **The 720p freezes:** they look like the burstiness of go2rtc's on-demand encoder, not the path. A key frame
  every 30 frames instead of 60 would also bring the phone's first picture 1 s sooner, for about 0.1 Mbit/s.
- **When to publish:** on demand (the app tells the bridge someone watches; nothing runs at home meanwhile, but the
  bridge learns of a viewer by polling, which adds to the 3.3 s cold start) or for the whole print of a friend's
  request (a picture in about 2 s and no signal from the app, but the publisher's load and the 720p encoder run the
  whole print). A middle way: 1080p for the whole print, the 720p track added when a phone asks.
- **The final publisher:** Pion (MIT, Go), a small binary of the bridge next to go2rtc, or werift in the bridge's
  Node process. ffmpeg 8's WHIP output is a third choice, not tried either.

The 720p stream for the phone layout needs re-encoding on the server, which section 4 of
[PROJECT_SCOPE.md](PROJECT_SCOPE.md#4-binding-hardware-and-protocol-constraints-must-read) ruled out until
2026-12-18 (item 6). Planned so that the aim behind that rule holds, low power draw and little heat:

- go2rtc starts the re-encoding when the first viewer of the 720p stream comes and ends it with the last one.
  Nothing runs while nobody watches on a phone.
- It uses the hardware encoder of the server's graphics, not the processor. Tried on 2026-12-18
  ([HARDWARE.md](HARDWARE.md#server), "Video encoding"): it works with Debian's free driver and adds about 0.2 W
  to the processor's draw, where encoding in software adds about 1.2 W and takes more than one core.
- The 1080p stream stays untouched.

The 720p stream has 30 frames a second at about 1.1 Mbit/s, decided by the owner on 2026-12-18. The owner first
estimated 23; the camera sends 30, and a rate that does not divide 30 drops frames unevenly, which shows as
judder.

Sources: [Tailscale Funnel](https://tailscale.com/docs/features/tailscale-funnel),
[the measurement of Funnel](https://github.com/ericmasiello/skills/issues/107),
[Delivering videos with Cloudflare](https://developers.cloudflare.com/fundamentals/reference/policies-compliances/delivering-videos-with-cloudflare/),
[the terms of the Developer Platform](https://www.cloudflare.com/service-specific-terms-developer-platform/),
[Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) (billing example 4
for the Hibernation API, read on 2026-12-21),
[Durable Objects and WebSockets](https://developers.cloudflare.com/durable-objects/best-practices/websockets/),
[Durable Objects metrics](https://developers.cloudflare.com/durable-objects/observability/metrics-and-analytics/),
[Cloudflare Realtime pricing](https://developers.cloudflare.com/realtime/pricing/).

## E4 – one app, and who owns which data

The inventory becomes a section of the printing queue that only admins can see. Reasons, costs and the plan are in
[MIGRATION.md](MIGRATION.md). After the merge there are two owners of data:

- **The app** owns requests, users, push subscriptions and the spools (material, colour, remaining weight, NFC
  UID, filament ID; the K profile is chosen by the bridge, see "Spools at the touch panel"), and the inventory
  numbers ([below](#inventory-numbers-2026-12-19)).
- **The bridge** owns machine jobs, the plate state, the AMS assignment and the print history of the machine,
  with the energy of each print. It keeps a copy of the spools so that scanning and printing work without
  internet.

Only the bridge deducts filament.

## Hardware: one home server at the printer

Decided by the owner on 2026-12-13 and changed on 2026-12-14: the Raspberry Pi at the printer is dropped, and
everything runs on the one server, which now stands at the printer.

| Device | Hardware | Role |
| --- | --- | --- |
| Home server | MINIX Z150-0dB, fanless: Intel N150, 16 GB RAM, 512 GB NVMe | Runs everything: the bridge (printer connection, queue, database, API), camera proxy, VPN endpoint and the kiosk for the touch panel. The NFC reader (ACR1552U, USB) and Bluetooth to the smart plug are on it |
| Touch display | Waveshare 8DP-CAPLCD, an 8-inch capacitive touch display: 1280 × 800, IPS, 10-point, toughened glass; HDMI for the picture, USB-C for touch and power | The touch panel at the printer, attached to the server |

The printer has an AMS 2 Pro with its own power supply, so it can dry filament while a print runs. The NFC reader
is the ACR1552U-M1. The server is connected to the home network over Wi-Fi (5 GHz), not by cable – the owner's
choice on 2026-12-16, which replaces the earlier "by cable". What each device needs under Debian, the open questions and the findings are in
[HARDWARE.md](HARDWARE.md); the setup is in [SETUP.md](SETUP.md).

What follows for the project:

- **A minimal Debian.** Debian without a desktop (current stable, amd64) replaces the Windows 11 Pro the server
  ships with. Everything the bridge needs – `pcscd` for the NFC reader, BlueZ for Bluetooth, Tailscale, go2rtc,
  systemd – is at home there. amd64 is the only target.
- **One host, one process setup.** The bridge runs once, on this machine; reader, Bluetooth and display are
  local. There is no split into roles. Hardware access still sits behind interfaces with mocks, so development
  and tests work without the hardware.
- **Provisioning with Ansible.** The playbook lives in `bruno-bridge` and is run on the server itself: the
  development machine runs Windows, which cannot be an Ansible control node.
- **A touch panel at the printer** (work package AP-45). The kiosk is `cage`, a Wayland compositor for one
  application, running Chromium with a small page for what is done standing at the machine: confirming that the
  plate is clear, pause and cancel, loading a scanned spool into a slot, the AMS, light and power – and, since
  2026-12-18, running the queue ([below](#the-queue-at-the-touch-panel-2026-12-18)). The bridge
  serves the page on the same machine (loopback), so it works without internet and without the app on
  Cloudflare. It gets its own token with few rights: no file upload, no G-code, no settings. English and German
  like every other screen.
- **Low power draw and little heat** are the owner's aim with this setup, without giving up Chromium. No live
  camera on the panel by default (the printer is right there); it would be possible later. The camera stream is
  passed through without re-encoding. One exception since 2026-12-18: a 720p stream for the phone layout of the
  app, re-encoded only while someone watches it ([E3](#camera-for-friends-outside-the-vpn)).
- **No containers for the bridge.** Decided by the owner on 2026-12-14: the bridge and go2rtc run as plain
  systemd services set up by Ansible. Containers would need both hardware paths (the USB reader through `pcscd`,
  Bluetooth through BlueZ) and go2rtc's networking passed through, for no gain on a single host. The owner had
  first proposed Docker as part of the stack; Docker can still be installed later for other services.

The open points about the display were answered on 2026-12-17/18 ([HARDWARE.md](HARDWARE.md#touch-display)):
landscape without rotation, touch 1:1 under `cage`, power from a USB port of the server; dimming and switching off
when idle are done by a small helper of the kiosk role (DDC/CI and `wlr-randr`), without a larger compositor. The
size of the UI comes from Chromium's page zoom, not from the output scale, which gives blurry text under `cage` 0.2.
`cage` brings no on-screen keyboard: the panel page gets by without text input, except for the spool form, which
brings a keyboard inside the page ("Spools at the touch panel" below). The display goes fully dark on the lost HDMI
signal once the helper switches the output off; since bruno-bridge PR 105 (v0.6.1) the helper also keeps it off
when a restart of `cage` brings the output back (found on 2026-12-19, [HARDWARE.md](HARDWARE.md#touch-display)).

## Smart plug (Voltcraft SEM6000)

The printer is plugged into a Voltcraft SEM6000, a Bluetooth LE plug with an energy meter. bruno reaches it through
the MQTT bridge that already holds its Bluetooth connection on the server, never over Bluetooth itself (2026-12-18,
[below](#the-smart-plug-through-the-existing-mqtt-bridge-2026-12-18)). Work package AP-44: switch the printer on and
off from the app and the touch panel, and record the energy of each print next to its filament cost – done in
bruno-bridge v0.6.0 and the app v1.14.0 (2026-12-19). The rules for switching off are in the same section below: a
person's off is never refused, and nothing switches off by idle time on the server. Since 2026-12-15 the slicing
view switches the printer on when it opens ("Slicing on the server" below).

## Feature target and additions (2026-12-14)

Decided by the owner on 2026-12-14: together with the app, the bridge is to reach a feature level comparable to
Bambuddy for one printer – cut to the owner's needs, not a copy of it. Bambuddy stays what E1 says: a reference
for behaviour, none of its code.

The comparison, feature by feature, is in the development plan of the backend
(`bridge/docs/DEVELOPMENT_PLAN.md`, section 3). From it the owner took these additions to the scope:

| Addition | Extends |
| --- | --- |
| Electricity cost per print: the energy the smart plug measured × a price per kWh, next to the filament cost | Module 7 (AP-44) |
| USB stick present and door open or closed in the printer state; no stick blocks the start in the pre-flight | Modules 1 and 2 (AP-11, AP-23) |
| Firmware guard: the firmware of printer and AMS is shown, with a warning when it differs from the tested one | Module 1 (AP-11) |
| The outcome of a print ("came out well" / "failed") is asked together with the plate clearance | Module 2 (AP-22, AP-27) |
| Loading and unloading a slot from the app; the airduct mode of the P2S | Module 1 (AP-42) |
| Push events that can be switched on and off per event; the list of events is in AP-40 | Module 5 (AP-40) |
| HMS actions (resume, retry, ignore) from the app, and a history of HMS messages | Module 1 (AP-43) |
| AMS drying: start, stop, state, humidity warning | A new package: AP-46 |
| Live progress for the owner of a request: a friend sees progress, layer, remaining time and state of their own print in the app | Module 2, a new package: AP-47 |
| The plate on the bed: a field on the start screen of the touch panel, always visible, set by the owner when the plate changes; the pre-flight check compares the plate type of a file with it | Modules 2 and 6 (AP-23, AP-45) |

On the live progress: friends still never reach the bridge. The bridge sends a small snapshot of the running job
to the app, the app keeps the latest one for the linked request and shows it to its owner. The camera, the
controls and the AMS stay in the admin's printer view behind the VPN. Changed for the camera on 2026-12-18: a
friend with the camera permission sees it while a request of their own prints
([E3](#camera-for-friends-outside-the-vpn)).

On the plate: the bridge cannot read which plate lies on the bed. The P2S checks the plate itself when a print
starts, with its chamber camera and a marker on the newer plates, and warns on a mismatch; its reports are not
known to say which plate it saw, and owners report plates it does not recognise. So the owner sets the plate at
the panel, and the printer's check stays a second net. According to its FAQ the printer also looks for objects
on the bed before a print; that never replaces the confirmation of a clear plate. Setting another plate leaves
the plate state as it is: it confirms nothing, and a plate that was confirmed clear does not have to be confirmed
again, because a plate that was just laid on the bed is empty. *Later finding (2026-12-17/18):* the reports do name
the plate the printer recognised (`device.plate.cur_id`); the bridge takes it over when it is a known one, and the
manual setting stays for plates without a readable marker ([PROJECT_SCOPE.md, section 4 item
7](PROJECT_SCOPE.md#4-binding-hardware-and-protocol-constraints-must-read)).

**Declined** on the same day: a second order for the automatic slot detection (insert first, scan afterwards).
One order stays: scan the spool, then push it in.

**Noted for later,** in no phase yet: switching the printer on before a queued print and off after the cool-down;
statistics; printing again from the history and a small library of sliced files; the files and timelapse videos
on the printer's stick; diagnostics; the AMS filament backup; heat soak and a start at a set time; history
charts; maintenance reminders. *Since 2026-12-19* the off after the cool-down is built, as a switch per job
("Power off after the print", [below](#the-smart-plug-through-the-existing-mqtt-bridge-2026-12-18)).

**Not wanted:** publishing the state to Home Assistant or as Prometheus metrics. The state is shown in the app.

## Slicing on the server (2026-12-15)

Decided by the owner on 2026-12-15. Until then the scope ruled out any slicing on the bridge.

**What for.** The owner is away with only a phone and wants to print a model that is not sliced yet: download the
STL, put it on a request in the app, press "Print now". The app opens a slicing view in two steps:

1. **Set up:** a 3D view of the model that can be turned in steps of 15°, 30°, 45° or 90° about every axis; a
   spool from the AMS or the external spool; one of the owner's process profiles, for example "0.20 mm high
   quality with supports", which generates tree supports – enough in nine cases out of ten.
2. **Check:** a view of the sliced result – the model and its supports, not every layer – with time and filament;
   then the start.

The bridge slices with OrcaSlicer's command line. The result is an ordinary job and goes the normal way: queue,
pre-flight, upload, start. Nothing is bypassed.

**Limits.** One STL, one filament, one plate, the existing profiles, turning only. No painting or multi-colour, no
editing of supports, no modifiers, no 3MF projects with their own settings, no STEP. Anything more is done in
OrcaSlicer on the desktop, as before.
*Changed on 2026-12-22:* unsliced 3MF projects are taken as well, with their cut-outs, plates and colours
([below](#slicing-3mf-projects-and-several-colours-2026-12-22)); their settings still are not.
*Changed on 2026-12-28:* one slicing prints a model several times ([below](#several-copies-in-one-slicing-2026-12-28)).

**Taken with it:**

- **Plate confirmation from afar.** The admin may confirm in the app that the plate is clear wherever they are;
  the confirmation dialog shows the live camera image. This holds for every confirmation in the app, not only in
  the slicing view. It stays a person's deliberate confirmation, and the bridge still refuses it while it cannot
  see the printer.
- **Switching on at once.** "Print now" switches the printer on through the smart plug right away, not at the
  end: it boots while the server slices, the AMS state is current only while the printer runs, and the camera
  needs it too. Cancelling switches it off again; the rule that the plug is never switched off while a print runs
  or the nozzle is hot stays. This takes the switching on before a print, noted for later on 2026-12-14, into the
  slicing view; switching off after the cool-down stays noted for later. *Changed on 2026-12-19:* a person's off
  is no longer refused for a hot nozzle, and the off after the cool-down is a switch per job
  ([below](#the-smart-plug-through-the-existing-mqtt-bridge-2026-12-18)).
- **Profiles from the desktop.** OrcaSlicer on the desktop runs in stealth mode, without Orca Cloud or any other
  cloud. Its user profiles are kept in a git repository on the server; the bridge slices with a copy of them and
  never edits them. The server runs the same OrcaSlicer version as the desktop, because profile keys change
  between versions.
- **OrcaSlicer as a program.** OrcaSlicer is AGPL-3.0. It runs unchanged as a separate process at a pinned
  version, which the licence rule allows ([OPEN_SOURCE.md](OPEN_SOURCE.md#licence-rule)). Because it reads files
  from other people, it runs as its own user, without network, writing only to a temporary folder, with limits on
  memory and CPU.

**No fork of OrcaSlicer.** Decided by the owner on 2026-12-15, after the first half of the spike AP-05. A fork
would mean building a large C++ project ourselves – about 65 MB of source, several hundred commits a month, a
release nearly every week – and bringing it to the desktop's version again before every update: upkeep that one
maintainer cannot carry, the same reason as for Bambuddy in E1. What the command line of OrcaSlicer 2.5.4 lacks is
worked around in the bridge instead: a 3MF with the plate type as its input, `--ensure-on-bed` with every turn,
and the printer's model id, which 2.5.4 leaves empty (spike D in `bridge/spikes/README.md`). The two gaps
are proposed upstream as pull requests, which the owner makes. A workaround goes once a release has the fix – if
ever. *Correction of the 2026-12-15 measurements:* the command line does take the plate type, as
`--curr-bed-type "Textured PEI Plate"` (every setting key is an option with hyphens for underscores; spike D had
only tried `--curr_bed_type`). So only one gap is left, the printer's model id; AP-60 passes the option and needs
no 3MF around the STL for the plate type. Without the option the command line still takes Cool Plate, whatever the
printer (upstream PR 15598 would change that default).

**When.** The slicing view builds on nearly everything else – the printer state, the queue and the print start,
the spools in the slots, the plug, the camera – so it comes as phase 5, after phase 4: AP-60 (slicing in the
bridge), AP-61 (the slicing view in the app), AP-62 (starting from afar: power and plate). The spike AP-05 belongs
to phase 0 and does not hold up phase 1: does OrcaSlicer's command line run without a display on Debian 13, how
long does it take on the N150, and does the printer accept what it writes.

## OrcaSlicer without Bambu's network plug-in; the filament list through our own plug-in (2026-12-16)

Decided by the owner on 2026-12-16, after spike AP-03.

**The question.** AP-03 showed that OrcaSlicer 2.5.4, with the bridge as a third-party print host, uploads fine but
shows no AMS or device data. The scope had accepted that. The owner now finds it too cumbersome to pick the
filaments by hand in OrcaSlicer: full control over the filament data, including third-party spools that carry our
own NFC tags, is the main point of the own backend. So the filament list in OrcaSlicer shall follow the AMS
automatically, without sending anything to Bambu.

**Options weighed.**

1. *OrcaSlicer connects to the printer directly in LAN mode through Bambu's network plug-in* (a second printer
   preset used only for syncing). Rejected by the owner: the plug-in is closed source, is downloaded from Bambu's
   servers, and in the diagram on Bambu's wiki page on
   [third-party integration](https://wiki.bambulab.com/en/software/third-party-integration) it is a building
   block of Bambu's "authorization control" with a line to the cloud; what else it contacts cannot be checked. A
   "Print" in that preset would also bypass the queue and the plate confirmation.
2. *A virtual printer: the bridge poses as a Bambu printer.* Rejected: OrcaSlicer reaches Bambu printers only
   through that same plug-in.
3. *Replacing the network plug-in with an open reimplementation.* Such projects exist
   ([bambu_network_oss](https://git.contentnation.net/grumpydevelop/bambu_network_oss), GPL-3.0;
   [BB-Open](https://f.sfconservancy.org/lazerusrm/BB-Open);
   [reverse-networking](https://f.sfconservancy.org/praveen/reverse-networking), AGPL). Rejected: GPL and AGPL
   are excluded by our licence rule, so it would be a rewrite against an interface taken from AGPL code; at least
   one of them needs an OrcaSlicer patched to skip the integrity check of the plug-in; the interface changes with
   OrcaSlicer versions; and Bambu has threatened legal steps against a project that re-enabled blocked functions
   ([report](https://www.tomshardware.com/3d-printing/developer-re-enables-3d-printer-features-that-bambu-lab-disabled-firm-promptly-threatens-legal-action-orcaslicer-bambulab-project-now-shuttered)).
4. *The bridge poses as a Klipper/Moonraker printer*, and OrcaSlicer's built-in Moonraker printer agent syncs the
   filaments (it reads `GET /server/database/item?namespace=lane_data`). Rejected at the desk, not tried: judging
   by the texts in the 2.5.4 binary, that agent uploads the plate's plain G-code taken out of the 3MF, not the
   `.gcode.3mf` that the P2S needs for a start with an AMS mapping; whether the agent can be chosen for a Bambu
   preset is unknown.
5. *A helper that writes the filament selection into `OrcaSlicer.conf` before OrcaSlicer starts.* The file keeps,
   per printer preset under `orca_presets`, the keys `filament` and `filament_colors`, and ends with an MD5
   checksum line. It works only at start (OrcaSlicer reads the file at start and overwrites it on exit), so there
   is no sync during a session. **Kept as the fallback.**
6. *Our own OrcaSlicer plug-in in Python.* **Chosen.**

**The choice.** OrcaSlicer has had its own plug-in system since 2.5 (File > Plugins); the installed 2.5.4
contains it. Our plug-in asks the bridge for the slots (`GET /api/printer`, which exists since bonzai-backend
PR 22) and sets, for the bridge's printer preset, the filament preset per slot – and the colour, which the owner
calls a nice-to-have, not critical. The upload stays as it is: the `.gcode.3mf` goes to the bridge and into the
queue. There is no Bambu plug-in and no patched OrcaSlicer, and the code is our own, under MIT.

- *Evidence that it can work.* Two community plug-ins do nearly the same for Klipper printers.
  [orca-creality-cfs-sync](https://github.com/Ruivalim/orca-creality-cfs-sync) (MIT) syncs in the background every
  15 seconds once the printer is selected; it is the template. [orca_spoolman_presets](https://github.com/HappyPants9999/orca_spoolman_presets)
  (GPL-3.0; read for the interface only, nothing taken) sets the filament preset per slot and syncs when a printer
  preset is selected or a new project starts; it says that colours were not offered to plug-ins in 2.5.3.
- *Intended behaviour.* The list syncs automatically when the printer preset is selected, when a new project
  starts, and when the contents of the AMS change. A list the user changed by hand stays until the AMS changes or
  the user presses "sync".
- *Third-party spools.* A filament type in the app's inventory carries the name of the owner's OrcaSlicer filament
  preset; the bridge passes it on per slot and the plug-in selects it. Bambu spools and generic settings are
  matched through the filament id of the slot (for example `GFG97` is Generic PCTG).
- *The safety net stays.* The pre-flight of the bridge (AP-23) compares the file's filaments with the slots before
  every start, whatever OrcaSlicer showed.

**Open, to be answered by the spike AP-06.** The plug-in interface is new, no official documentation was found,
and it may change between OrcaSlicer versions; the pinned OrcaSlicer version, the same as on the server (see
[module 8](PROJECT_SCOPE.md#module-8-slicing-on-the-server-new-2026-12-15)), softens that. Whether colours can be
set in 2.5.4. Whether it works with a Bambu preset that uses a third-party print host, and in stealth mode.

**If the spike fails:** option 5.

**When.** The spike AP-06 belongs to phase 0 and does not hold up phase 1. The plug-in itself is AP-37 in phase 3,
because it needs the slot data and the filament-preset names of the spools (AP-33).

**Result of the spikes (2026-12-17).** The live test of spikes E and E2 (OrcaSlicer 2.5.4 in stealth mode, no Bambu
network plug-in) changed the way, not the aim. The plug-in registers its own printer agent, "Bonzai Bridge", next to
the script part, and in the bridge's Bambu printer preset (third-party print host on) it is chosen as the Printer
Agent. OrcaSlicer's own AMS sync button then sets the number of filament slots and their colours from the bridge's
slot data, which a script plug-in cannot do in 2.5.4; the script part only upgrades the presets afterwards (remaining
edge-case checks moved to AP-37; `orca-plugin-printer-agent-spike` done 2026-12-18). It works in stealth mode and without Bambu's network
plug-in, and the upload is unchanged (`.gcode.3mf` to the bridge's OctoPrint-style endpoint). The sync lists one
entry per spool: an empty slot is skipped, so the project's numbers do not match the AMS slots, and identical spools
appear twice. The owner decided to keep it that way: the pre-flight (AP-23) maps the file's filaments to slots by
material and colour, so the number chosen in OrcaSlicer does not matter; the duplicates are OrcaSlicer's normal
behaviour, and merging them would mean showing OrcaSlicer an AMS that does not exist; with two identical spools the
bridge can pick the fuller one. Details: `spikes/README.md` of bruno-bridge.

## Spools at the touch panel (2026-12-18)

The owner decided how spools are set up and loaded (details in
[module 3](PROJECT_SCOPE.md#module-3-nfc-spools-and-filament)):

- **Scans belong to the touch panel only.** The owner stands at the printer when scanning; the app has no use for
  a scan. So the app neither reacts to scans nor writes tags; the inventory section keeps the spool fields and an
  AMS view (AP-35).
- **A new spool is set up at the panel:** stick an unused tag on it, scan it; the panel offers to create a spool
  in the inventory (a form like the app's, with little typing) or to link one the inventory already has; after the
  confirmation the bridge asks for the tag again and writes it.
- **Loading:** after a scan the panel shows a dialog that waits 60 s for an insertion and can be cancelled; after
  the time the spool counts as put aside.
- **Original Bambu spools:** the reader on the server reads the UIDs of their tags (tried on 2026-12-18), so they
  can be told apart at the reader as well. In the AMS the bridge keys them on the spool ID the AMS reports
  (`tray_uuid`), because a spool has two tags with different UIDs; they are never written.
- **The K profile is chosen by the bridge, not kept on the spool** (owner, 2026-12-18): the printer keeps its K
  profiles itself, each with a filament ID and a nozzle. When it sets up a slot the bridge asks the printer for them
  (`extrusion_cali_get`) and selects the one with the spool's filament ID and the current nozzle; with none or
  several it leaves the printer's default (`cali_idx` -1). The spool in the app gets no K-profile field, so AP-32
  stays as released.

## The queue at the touch panel (2026-12-18)

The owner decided that the queue is run from the touch panel: "at the kiosk one cannot start print jobs; that is
wrong – I will use the queue from there most of the time." Until then the panel could only look at the queue and
confirm the plate; releasing a job needed the app.

- **The panel's token gets the queue:** releasing a job (which starts it once the plate is clear), putting it on
  hold, moving it, deleting it, and queueing an ended job again. The first reading of "a token with few rights"
  had kept all of that with the admin.
- **What stays with the admin:** file upload, G-code, settings and the speed level. Files reach the queue from
  OrcaSlicer or the app, never from the panel.
- **The safety rules do not move:** a release needs a passed pre-flight, the panel shows the filament mapping and
  the warnings before it, and nothing starts unless the plate is confirmed clear
  ([scope, section 4 item 7](PROJECT_SCOPE.md#4-binding-hardware-and-protocol-constraints-must-read)). Whoever
  stands at the panel stands at the printer, so a release there is at least as deliberate as one from afar.
- **Deleting** asks once more; cancelling a running print keeps its hold gesture.
- **Confirming the clear plate at the panel is one hold, without a second question** (owner, 2026-12-18): the
  panel stands at the printer, so whoever holds the button sees the plate. The hold was 2 s at first; on the
  owner's wish of the same day it is **1 s**, because the plate is confirmed many times a day (bruno-bridge v0.6.0;
  v0.5.0 still held for 2 s). In the app the confirmation keeps its two steps, with the live camera image, because
  it can be given from afar. Both are deliberate confirmations in the sense of the scope; the bridge's rule for the
  plate is the same for both.

To-do `panel-queue-control` (done); module 6 of the [scope](PROJECT_SCOPE.md#module-6-touch-panel-at-the-printer-new).

## Filament colour in the pre-flight (2026-12-18)

The owner decided how the bridge treats a filament's colour: "when slicing, the colour is set for aesthetic reasons
only and changes nothing about the print settings." Until then the automatic mapping wanted the same RGB value:
any other colour warned, and several slots of the material without an equal value blocked the job until a person
chose.

- **A colour that fits in general is accepted:** matching a green on a green is fine. The bridge judges by colour
  family (and white, grey and black by lightness), not by equal values, and picks the slot of the right material
  whose colour is nearest when one is clearly nearest.
- **A warning only for a strong deviation** (sliced with blue, the slot holds white), shown in the app and on the
  touch panel. A warning never blocks.
- **A wrong material is an error that cannot be ignored** (sliced for PETG, the slot holds PLA). When the slot's
  data is wrong and it does hold the right material, the assignment is corrected by hand first, in the app or on
  the touch panel; the bridge then writes the slot in the AMS as well, so that both stay the same.
- **The bridge never guesses between slots that fit equally well or not at all:** such a job waits for a person to
  choose, as before.

To-do `preflight-colour-hue-matching` (work package AP-23); module 2 of the
[scope](PROJECT_SCOPE.md#module-2-machine-queue-and-file-pipeline).

## The smart plug through the existing MQTT bridge (2026-12-18)

The owner decided how bruno reaches the printer's plug (Voltcraft SEM6000, work package AP-44): an MQTT bridge that
already runs on the home server controls the plug, because Home Assistant uses the plug as well and the plug accepts
only one Bluetooth connection at a time. **bruno never connects to the plug over Bluetooth**; the bridge is an MQTT
client of the server's local broker (port 1883), with the existing `mqtt` library. The contract, as the owner gave
it:

| Topic | Direction | Payload |
| --- | --- | --- |
| `sem6000/printer/state` | read, retained, every 10 s and right after each switch | `{"state": "ON", "power_w": 13.22, "voltage_v": 230, "current_a": 0.185, "freq_hz": 49}` |
| `sem6000/printer/energy` | read, retained, every 60 s | `{"today_kwh": 0.483}` – the plug's counter of today |
| `sem6000/printer/set` | written, **not retained** | `ON` or `OFF` |
| `sem6000/bridge/status`, `sem6000/printer/availability` | read, retained | `online` / `offline` |

The owner asked for the whole package: switching on and off at the touch panel and in the app, the plug's state and
power on both, and the energy of each print beside its filament cost. Switching on is always allowed. The first
version also refused switching off while a print ran, a queue job was active, the nozzle or bed was hot, or the plug
drew power while the printer was out of sight; the owner replaced that rule on 2026-12-19 (below). The earlier plan
– a Bluetooth spike from the server and an Ansible role for BlueZ – is on hold (to-dos `plug-spike-script`,
`ansible-bluetooth-role`): either would take the plug's one connection from the existing bridge.

Done: to-do `smart-plug-sem6000` (work package AP-44, issue #39), in bruno-bridge v0.6.0 and the app v1.14.0. The
contract was checked on the server on 2026-12-19 ([HARDWARE.md](HARDWARE.md#smart-plug)).

### Switching by a hold; a person's off is never refused (2026-12-18/19)

- **A hold, no dialog:** switching on and off is a hold of **2 s**, in the app and on the touch panel (owner,
  2026-12-18).
- **A person's off is never refused** (owner, 2026-12-19: "I want to be able to switch the printer off with a hot
  nozzle and bed – that does no harm. Other locks such as high power make no sense either. Only while the printer
  prints should the button react with a delay (10 s hold), so that it still works as an emergency stop."). What the
  bridge knows – the printer prints, a queue job is active, the nozzle or bed is hot, the plug drew more than 60 W in
  the last 3 minutes, too few fresh readings – stands below the button as hints.
- **The emergency stop:** while the printer prints, prepares or is paused, or a queue job is uploading, starting,
  printing or paused, the off needs a **10 s hold** and ends the print; the bridge's API then needs
  `"emergency": true` and refuses an off without it (409). The bridge also counts a printer out of sight whose plug
  drew more than 60 W in the last 3 minutes as one that may be printing.
- Not guarded yet: an off during a firmware update (to-do `plug-off-during-firmware-update`).

### No automatic off by idle time; power off after the print (2026-12-19)

- **Nothing switches the printer off by idle time on the server, ever.** The bridge has an automatic off
  (`PLUG_AUTO_OFF_MINUTES`), but it stays unset there and the Ansible role never writes it.
- **Instead a switch per job, "Power off after the print"** ("Nach dem Druck ausschalten"), set with the release
  and changeable until the job ends, in the app and on the touch panel. After a **completed** job the bridge waits
  for the nozzle to cool below 50 °C, at most 15 minutes, and then switches the plug off as a person's normal off
  would. Not after a failed job (the error stays readable on the printer) or a cancelled one (whoever cancelled is
  there), and not while another released job waits to start. The app and the panel say so in a hint below the
  switch, which counts only released jobs behind the job in the queue.

### Energy and cost per print (2026-12-18/19)

- The energy of every print is kept on its print record in the bridge and sent in the job's end event to the app
  ([BRIDGE_APP_CHANNEL.md](BRIDGE_APP_CHANNEL.md#41-job-events)), with its cost at `PLUG_EUR_PER_KWH`.
- The price is **0.32 €/kWh** (owner, 2026-12-19; confirmed on 2026-12-22).

## Plate names in every language (2026-12-19)

The owner decided that plate types are always shown by their **English original name** – "Textured PEI Plate",
"Engineering Plate" and so on – in the German UI too, on the touch panel and in the app, as the printer and the
slicer name them (bruno-bridge v0.6.0, the app v1.14.0).

## The app's printer page (2026-12-18)

The owner set the order of the printer page, the same on the phone and the desktop (the app v1.14.0): the camera at
the top, centred; directly below it one status block with all controls; then the AMS and the rest; the plug's card
with its switch last.

## Inventory numbers (2026-12-19)

The owner decided on one kind of number for the inventory (the app v1.13.0):

- **`T001`–`T999`** for parts and tools, **`F001`–`F999`** for filament, **`O001`–`O999`** for locations; after
  999 a fourth digit follows. The app's database hands them out and never twice.
- **Every existing entry was renumbered once** by the migration; the owner prints the labels again.
- **Labels print the number without "#"**: the letter says what it is.
- **The internal ids and the QR codes stay**, so printed labels keep working.
- **Search and the scanner's manual entry** take a number with or without its leading zeros and in any case (`t42`
  or `T042`).
- **Where an item lies** (owner, 2026-12-19; the app v1.15.0): the item card names only the lowest location with
  its note in brackets, because the note holds the compartment's coordinate (`Kasten 4 (A1)`); the item's detail
  keeps the full path with that note as a second line. The locations tab creates a location with a floating "+" in
  the place of the parts tab's.

## Labels (2026-12-18/19)

- **The small sheet:** Avery Zweckform L4731REV, 25.4 × 10 mm, 7 × 27 labels on A4 (the app v1.11.0).
- **A short QR code for this small format alone** (owner, 2026-12-18; the app v1.11.1): `BW:I<id>` for an item,
  `BW:L<id>` for a location, read by the app's scanner only, not by a phone's camera app. All larger formats keep the
  full link into the app.
- **Every A4 sheet format can be calibrated** with offset fields on the device (the app v1.12.0); the L4731REV
  defaults are the owner's measurement of 2026-12-19.

## No page zoom in the installed app (2026-12-18)

The installed app does not pinch-zoom or double-tap-zoom the page, so it does not feel like a web page; a browser
tab keeps its zoom, for accessibility (the app v1.10.1). Zoom inside the camera picture is to-do
`camera-pinch-zoom`.

## HMS texts: fetched, never committed (2026-12-19)

The texts that explain the printer's HMS and error codes (AP-43) are Bambu Lab's, and Bambu Lab claims its content
and data without a licence. ha-bambulab's MIT licence covers its code, not these texts. So:

- **No repo holds them**; the tests use made-up texts. The bridge's format and code are our own.
- **The deploy fetches them** at every run, as a built copy from ha-bambulab's repository at a pinned commit, into
  the bridge's data folder (`/var/lib/bruno-bridge/hms-catalogue.json`). The same commit gives the same file, so the
  bridge restarts only when the texts change. A refresh is a new pinned commit in the bridge.
- **A failed fetch is tried three times**, keeps the file there was, and says so; a run that leaves the bridge with
  no file ends with an ignored failure the Ansible recap counts, so it is not missed. Without texts the panel and the
  app show the codes alone. `GET /api/health` shows `hms_texts` (loaded, source commit, counts).
- **Source (chosen 2026-12-19, by use):** ha-bambulab's built copy. It names the P2S's text for each code, or
  the one most models share; for about a quarter of the HMS codes Bambu Lab's current P2S list words it otherwise.
- **Open option for the owner:** Bambu Lab's own list endpoint gives the current P2S texts, but it is a Bambu Lab web
  service, so the scope's rule against Bambu Lab's cloud APIs is why it is not used yet.

## Owner decisions of 2026-12-20

- **The plate check right after a release** (variant A with C's waiting mark): after a release the touch panel asks
  for the plate check at once and shows a waiting mark until it is done; the app's printer view shows the plate sheet
  the same way (bruno-bridge v0.7.0, the app v1.19.0). The plate still becomes clear only by a person's deliberate act.
- **Usage bookings are on** (`APP_SEND_BOOKINGS=true` on the home server since 2026-12-20): the bridge books what a
  print used to the spools in the app. Several spools in one print are booked per segment (a spool swapped in
  mid-print gets its share; bruno-bridge v0.7.0).
- **Spools and filament IDs:** every spool has its own inventory ID (and a Bambu spool its own tag UUID); the
  filament ID (`tray_info_idx`, e.g. `GFA00`) names only the type, so two spools may share it.
- **Writing the AMS slot during a print is required:** a third-party spool put into a slot during a print gets its
  material, colour and K profile written by the bridge, so nobody enters them by hand. Until a test at the printer
  shows that a slot the print feeds from can be written safely, the bridge assigns such a spool without a write (to-do
  `slot-write-during-print`).
- **AMS auto refill is wanted:** when a spool runs out mid-print the AMS may switch to another slot with the same
  filament; the bookings must then follow the slot that took over (to-do `ams-auto-refill-bookings`, needs a
  recording first).
- **Extended printer control in the app only** (AP-42, variant A): admins may heat, cool, set the part cooling fan
  and load or unload a slot from the app's printer view. The touch panel gets no such controls, because it sits next
  to the printer's own screen. Heating is confirmed every time and names its automatic switch-off; the air duct
  control stays hidden until its modes are checked at the printer; G-code stays out of the UI (the app v1.19.0).
- **The Bluetooth plug work is closed** (bruno-bridge PRs 74 and 75 closed unmerged): the smart plug stays on the
  server's MQTT bridge.
- **AP-48 (a public 3D print monitor fork) is postponed** until the current tasks are done; the owner discusses it
  then.
- **Slicing on the server** (AP-60): an STL attached to a 3D request is sliced on the home server with OrcaSlicer's
  command line, started from the app by an admin. The result is a job on hold in the queue; releasing it and the plate
  check stay the queue's own steps (bruno-bridge v0.8.0).
- **All P2S profiles live on the server:** the system ones and the owner's own, which are synced from the desktop
  OrcaSlicer a few seconds after every save (`tools/profile-sync` in bruno-bridge). For now the server offers 0.16 mm
  Fine, 0.20 mm Standard and 0.24 mm Draft, each with and without tree supports and at High Quality and Standard
  speed (12 variants; OrcaSlicer 2.5.4 has no P2S Draft preset, so the Draft ones build on 0.24 mm Standard).
- **The slicing view is variant A** (AP-61): the model full screen with floating turn tools, a dock with spool,
  profile and plate, bottom sheets on the phone. The check shows a layer preview built from the slice data the bridge
  exports (BLP v1), not a G-code viewer or a virtual display; the look was approved on 2026-12-20 (the app v1.21.0).
- **Only OrcaSlicer's own profiles and the owner's** (correction the same day): the server mirrors OrcaSlicer's P2S
  process presets under their own names, per nozzle (0.4: 0.16 mm High Quality and Standard, 0.20 mm High Quality and
  Standard, 0.24 mm Standard; 0.2, 0.6 and 0.8: all of OrcaSlicer's), each with and without tree supports; no
  made-up Fine or Draft presets and no 0.24 mm High Quality. The app shows the layer height without words and the
  full name, e.g. "0,16 mm High Quality" (bruno-bridge v0.9.0, the app v1.22.0).
- **The nozzle comes from the printer:** the bridge slices with the profiles for the nozzle the printer reports
  (diameter and standard or high flow); there is no nozzle choice in the app. A sliced file for another diameter or
  flow type must never start, because of the risk of hardware damage: it is refused at release and right before the
  start. The owner's nozzles: 0.2, 0.4, 0.6 and 0.8 HF.
- **Filament presets:** the preset with the nozzle in its name, then without, then the generic one of the material;
  the generic fallback is always acceptable. Special settings are sliced on the desktop, which is out of scope for the
  app.

## Owner decisions of 2026-12-21 and 2026-12-22

- **Single permissions per user** (2026-12-21, the app v1.25.0): the roles stay admin and user; an admin grants a user
  single permissions: requests for 3D and for paper, the place in the queue, the camera on own prints, the camera at
  any time, slicing own requests, reading the inventory per kind, API tokens. New and existing users have the first
  four by default (the camera on own prints among them). **Operating the printer is no permission:** it stays with the
  admins.
- **The camera for friends goes through Cloudflare Realtime** (2026-12-21,
  [above](#camera-for-friends-outside-the-vpn)). Someone else's print shows neither its name nor its file.
- **Users slice their own requests** (approved on 2026-12-22, the app v1.26.0, bridge v0.11.0;
  [SLICING_CHANNEL.md](SLICING_CHANNEL.md)): the result is a job on hold in the queue and an admin prints it. Users
  choose among OrcaSlicer's own profiles, not the owner's, and any spool with filament left or just a material; they do
  not see the AMS. One slicing at a time and 20 a day per person; admins go first.
- **The app's database stays on Cloudflare** (2026-12-22), as [EVALUATION_DB_LOCATION.md](EVALUATION_DB_LOCATION.md)
  recommends: friends reach the app when the home is not reachable, and nothing at home listens to the internet.
- **AP-48, print failure detection, is the next work package** (2026-12-22; it was postponed on 2026-12-20):
  - **The printer's built-in detection comes first;** other software at most later, if real prints show that the
    built-in one misses failures. No fork of `3d-print-monitor` for now.
  - **The bridge only reports:** it never pauses or stops a print by itself. The printer may pause by itself, by its own
    setting; whether it does is tested at the printer (`docs/DETECTION_TESTS.md` in bruno-bridge, tests 1, 2 and 4).
  - **Stills of prints may be kept on the server for 30 days,** also of friends' prints, to judge a detection on real
    prints. They stay on the server: nothing sends or serves them.
- **The plate check shows the camera in 16:9** (2026-12-22), the camera's own format, as the app does already; the
  4:3 of the design document is dropped.

## Slicing 3MF projects and several colours (2026-12-22)

Decided by the owner on 2026-12-22, as a priority. It lifts the limit "one STL, one filament" of the slicing on the
server for admins and for people with `slicing.own`; the design is [SLICING_3MF.md](SLICING_3MF.md).

- **Unsliced 3MF projects** of Bambu Studio and OrcaSlicer are sliced as they are, with their cut-outs (negative
  parts), several objects and a choice of the plate.
- **Several colours belong to it.** They may be developed apart, but come out together with the 3MF projects.
- **The author's settings are a hint only;** the owner's and OrcaSlicer's profiles hold. Scripts, G-code and presets
  of a project never reach the slicer.

## The filament runs out during a print (2026-12-22)

The owner chose variant B of three: the print card itself says it and asks, on the touch panel and in the app.
Variants A (a sheet over the whole panel) and C (only the AMS block) are dropped.

- **Asked at once, blocking nothing:** "War PLA Schwarz (F004) leer?" with *Nein* and *Ja, leer*, always with the name and
  the code of the spool that ran out and what the inventory has of it. The answer can be changed until
  the print ends and is booked with it: the grams the print took, then the rest of that spool to 0 g. *Nein* is a normal
  booking. Without an answer it is booked normally too, and the question stays open on the request's page in the app,
  for admins, once. The same spool pushed in again ends the question. A weight a person set after the run-out is newer
  than the answer and stays.
- **Who answers:** whoever stands at the panel; in the app the admins.
- **Nothing resumes by itself.** *Fortsetzen* is off only while the bridge knows that the slot is empty and no other
  slot stands in for it; when it does not know, it stays on. The printer's own screen always works.
- **A new spool** has to have the same filament ID; another colour is only a hint.
- **A spool that is in the AMS already** (the owner's wish on top of B): when the printer goes on by itself from a slot
  with the same filament and colour, the card says "A2 leer · weiter aus A4", nothing waits, and the bookings follow
  the slot that feeds. When it pauses although another slot has the same filament ID (another colour), the card names
  that spool. **"Weiter aus A4" is no button yet:** nobody has seen the printer do it; the ways to try are steps at the
  printer (bridge `docs/PRINTER_TESTS.md`), and the button follows what works.

## Several copies in one slicing (2026-12-28)

Asked for by the owner: the slicing view takes the number of copies, and OrcaSlicer arranges them.

- **The number starts at the request's quantity,** for an STL and for a plate with a single object. A plate with several
  objects starts at 1: the quantity does not say how often the whole plate is meant, and the copies are of the whole plate.
- **All or none.** OrcaSlicer 2.5.4 leaves out without a word what finds no room. The bridge counts the objects of the
  result and fails the slicing instead of printing fewer; the text names the number that fits, and the way back to the
  set-up puts it in. Nothing is spread over a second plate.
- **One job.** The copies are one print, released, booked and counted as one.
- **In the same package:** a tap on a model of a request opens its 3D preview instead of downloading it; the download has
  its own button.

### Several models in one slicing (2026-12-28)

Asked for by the owner right after: a request often holds several single STLs, and two of each should be one print.

- **Further STLs of the same request, each with its own number,** beside the model the slicing view is open for; none
  unless chosen. At most 16 models and 100 pieces.
- **One filament and one profile for all, one job.** The slicing stays that of the model it was started from: "slice
  again" replaces its job, and jobs of the other models' own slicings stay where they are.
- **Only the first is turned.** The others lie as in their files, or OrcaSlicer lays all of them down. A 3D view of the
  whole plate would come before turning each of them; the result's layer preview shows how they lie.
- **All or none,** as with the copies: every model has to be there as often as asked for.
- **STLs only.** A project has filaments and a plate of its own.
