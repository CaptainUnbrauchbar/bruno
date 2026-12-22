# Architecture and repo layout

As of 2026-12-14, the data ownership brought up to date on 2026-12-19 (bruno-bridge v0.6.0, the app v1.14.0). This
follows the decisions in [DECISIONS.md](DECISIONS.md): our own bridge on one home server, direct access over the VPN,
an outbound status channel, and one app instead of two.

The two former apps are one since printing-queue-app 1.1.0 (2026-12-14). The former `inventory-app` is archived
and its address redirects to the app ([MIGRATION.md](MIGRATION.md)).

## The repos

| Repo | Role | Runs on | Visibility |
| --- | --- | --- | --- |
| `bruno` (this folder) | Umbrella: includes the others as submodules, holds everything shared | – | private |
| `bruno-bridge` (`bridge/`) | Bridge to the printer | Home server (MINIX Z150-0dB) at the printer | private |
| `bruno-workshop` (`workshop/`) | The app: print requests, inventory (admins), printer view (admins) | Cloudflare Worker | public |
| `inventory-app` | *Retired:* only a redirect to the app | Cloudflare Worker | archived, no longer a submodule |

## What belongs where

### `bruno` – shared, no runtime code

- Scope, architecture, decisions, migration plan, open-source overview (`docs/`)
- Hardware setup: the guide [SETUP.md](SETUP.md) (printer settings, server, router, VPN, the bridge), the hardware facts
  and findings in [HARDWARE.md](HARDWARE.md), and the answer file for the Debian installer in `server/`
- Work packages (issues, milestones, project board) for all repos
- Rules for work across repo boundaries (`CLAUDE.md`)
- Later: a script that starts everything locally

### `bruno-bridge` – everything that touches the printer or other hardware

- `PrinterService`: MQTT connection, state model, control commands, FTPS upload; mock fed with recorded messages
- `QueueService`: machine queue, state machine, plate clearance
- Parsing of `.gcode.3mf`, pre-flight, AMS mapping
- `NfcService`: PC/SC reader, reading and writing OpenSpool; mock
- `PowerService`: the smart plug, through the MQTT bridge that holds its Bluetooth connection on the server (bruno
  never connects to it itself) – switching, the energy of each print, "Power off after the print"; mock
- Slot assignment: `ams_filament_setting`, K profile, automatic slot detection
- Computing usage per spool and reporting it to the app (with a buffer in case the internet is down)
- Upload endpoint for OrcaSlicer
- Slicing an STL or a plate of a 3MF project (cut-outs, several colours) with OrcaSlicer's command line, for the slicing view of the app (phase 5)
- Reporting events to the app
- Configuration for go2rtc; installation and operation on the server with an Ansible playbook
- REST and WebSocket API with an OpenAPI description – the contract for the app
- The touch panel: a small page for the display at the printer, served by the bridge itself and shown by Chromium
  in `cage`; the queue is run from there as well (release, hold, move, delete, print again – no upload), and the
  plug is switched there

It runs on a minimal Debian (amd64) on the home server, which stands at the printer; the NFC reader, Bluetooth and
the touch display are attached to it. One host, one process setup. Hardware access sits behind interfaces with
mocks, so development and tests work without the hardware. The bridge and go2rtc run as plain systemd services,
without containers ([DECISIONS.md](DECISIONS.md)).

### `bruno-workshop` – the app

Three sections with one login:

- **Requests** (friends and admins): unchanged.
- **Inventory** (admins only): everything from the former inventory app. New: fields on the spool for NFC UID, the
  Bambu spool ID, Bambu filament ID and temperatures; a view of which spool is in which slot; the inventory numbers
  (`T001`, `F001`, `O001`) and the labels that carry them. Scanning, setting up a tag and loading a spool happen at
  the touch panel, not in the app (no Web NFC, AP-36 not planned).
- **Printer** (admins only): live status, AMS, camera, control, HMS messages; the machine queue with file upload,
  filament mapping, start, plate clearance (with the live camera image, so it can be confirmed from afar), skip
  objects; power switch, "Power off after the print" per job, and the energy of each print. From phase 5 the
  slicing view: "Print now" on a request with an STL slices it on the server, also from a phone.

Also: the intake for the bridge's reports – job events, usage bookings and live progress, with a token kind of
its own for the bridge ([BRIDGE_APP_CHANNEL.md](BRIDGE_APP_CHANNEL.md)); Web Push, which already exists; and
settings for the address and token of the bridge. Every screen is bilingual (English and German).

## Data ownership

Every kind of data has exactly one owner. The other side queries it or holds at most a copy for lookups.

| Data | Owner | Note |
| --- | --- | --- |
| A friend's request, its history, users, push subscriptions | the app | Unchanged. Model files stay in the app; the bridge fetches a copy to slice one (phase 5). |
| Spool: material, colour, remaining weight, NFC UID, filament ID | the app | The bridge keeps a copy so that scanning and printing work without internet. |
| Inventory numbers: `T001` parts and tools, `F001` filament, `O001` locations | the app | Handed out by the app's database, never twice (since the app v1.13.0). The internal ids stay the key of links and QR codes. |
| Machine job (one plate of a `.gcode.3mf`), order, plate state | the bridge | Can point to a request; a request can have several jobs. A job carries its own switch "Power off after the print" (`power_off_after`). |
| AMS assignment (slot → spool), print history of the machine, energy per print | the bridge | The energy of a print and its cost (at `PLUG_EUR_PER_KWH`) live on its print record; they reach the app in the job's end event ([BRIDGE_APP_CHANNEL.md](BRIDGE_APP_CHANNEL.md#41-job-events)), and the app keeps what it heard to show it with the request. |
| OrcaSlicer profiles: machine, process, filament | the owner's OrcaSlicer on the desktop | A git repository on the server keeps them; the bridge slices with a copy and never edits them (phase 5). |
| Printer state | the printer | The bridge only holds it in memory. |
| Printer credentials | `.env` on the server | Never in a database, never in a repo. |

**Terms:** a "request" is a friend's wish in the app. A "job" is one run on the machine, in the bridge. The
original scope called both "queue", which invited confusion; [PROJECT_SCOPE.md](PROJECT_SCOPE.md) keeps the two
terms apart.

**Filament deduction:** only the bridge deducts, per spool and also after a cancelled print. The app then marks a
request as done without a deduction of its own and only shows grams and cost, and the energy and its cost that the
bridge reported.

The app's database stays on Cloudflare (owner, 2026-12-22); the reasons are weighed in
[EVALUATION_DB_LOCATION.md](EVALUATION_DB_LOCATION.md).

## Connections

```text
                          Internet
   ┌───────────────────────────┴───────────────────────────┐
   │  Cloudflare                                           │
   │  [bruno-workshop]   requests · inventory · printer view
   └────▲──────────────────────────────────────────────────┘
        │ (3) events, request status, usage per spool;
        │     fetch spools and model files – HTTPS + API token, always started by the bridge
        │
   ┌────┴───────────────────────────────┐         home network
   │  Home server, at the printer       │
   │  [bruno-bridge]  [go2rtc]          │◄──(1) HTTPS + token over the VPN──  admin's browser
   │  [Tailscale Serve]                 │        (REST, WebSocket, camera)       (PWA from Cloudflare)
   │  [cage + Chromium] → touch display │◄──(2) HTTP in the LAN──  OrcaSlicer (upload)
   │  NFC reader (USB) · Bluetooth      │
   └──┬───────────────────────────┬─────┘
      │ MQTTS 8883, FTPS 990,     │ Bluetooth LE
      │ RTSPS 322                 │
      ▼                           ▼
  [Bambu Lab P2S + AMS] ◄─power─ [smart plug]
```

1. **Control and view:** the admin's browser talks to the bridge directly. Only devices in the owner's VPN get
   there. Friends never see the printer.
2. **Slicer:** OrcaSlicer uploads to the bridge inside the home network; the file becomes a job in the queue and
   never starts by itself.
3. **Status and inventory:** the bridge reports events and books usage in the app, and fetches the spools from
   it – from phase 5 also the model files it slices. The connection always starts at the bridge; nothing is open
   from outside. Without internet the bookings wait in the bridge. The contract of this channel – calls, ids,
   what each event does to a request, limits, the bridge's token – is
   [BRIDGE_APP_CHANNEL.md](BRIDGE_APP_CHANNEL.md).

On the server itself, the kiosk shows the panel page that the bridge serves over loopback; the NFC reader is on
USB, and the bridge reaches the smart plug through the local MQTT broker, whose MQTT bridge holds the plug's
Bluetooth LE connection.

No router configuration is needed beyond fixed addresses (DHCP reservations) for the printer and the server.

## Working folder

```text
bruno/                    main repo
├─ README.md  CLAUDE.md  LICENSE
├─ docs/                  PROJECT_SCOPE.md, DECISIONS.md, MIGRATION.md, SCOPE_REVIEW.md, ARCHITECTURE.md,
│                         BRIDGE_APP_CHANNEL.md, OPEN_SOURCE.md, SETUP.md, HARDWARE.md, DESIGN.md (screens
│                         in design/)
├─ server/                preseed.cfg (answers for the Debian installer), README.md
├─ scripts/               checks (run locally; the CI workflow is switched off while the repo is private)
├─ bridge/                submodule (bruno-bridge)
└─ workshop/              submodule (bruno-workshop)
```

Every submodule stays a repo of its own with its own releases. The main repo only records which commits belong
together. Versions: this repo and `bruno-bridge` are tagged `v0.x.y` with a GitHub release each, the minor number
following the phase; a release here pins both submodules at released tags. The app keeps its own line, `v1.x.y`. Until version 1.1.0 the printing queue included `inventory-app` as a nested submodule of its own; the
merge removed it, so there are no nested submodules any more.
