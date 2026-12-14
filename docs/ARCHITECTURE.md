# Architecture and repo layout

As of 2026-12-14. This follows the decisions in [DECISIONS.md](DECISIONS.md): our own bridge on one home server,
direct access over the VPN, an outbound status channel, and one app instead of two.

**Transition:** today there are still two apps. `inventory-app` is being merged into `printing-queue-app`
([MIGRATION.md](MIGRATION.md)); until the switch-over it stays a submodule here and keeps running. This document
describes the target and marks what is different until then.

## The repos

| Repo | Role | Runs on | Visibility |
| --- | --- | --- | --- |
| `bye-bye-bambu` (this folder) | Umbrella: includes the others as submodules, holds everything shared | – | private |
| `bonzai-backend` | Bridge to the printer | Home server (MINIX Z150-0dB) at the printer | private |
| `printing-queue-app` | The app: print requests, inventory (admins), printer view (admins) | Cloudflare Worker | public |
| `inventory-app` | *Until the merge:* inventory and spools | Cloudflare Worker | public, archived afterwards |

## What belongs where

### `bye-bye-bambu` – shared, no runtime code

- Scope, architecture, decisions, migration plan, open-source overview (`docs/`)
- Hardware setup: printer settings, server with touch display, NFC reader, smart plug, VPN
- Work packages (issues, milestones, project board) for all repos
- Rules for work across repo boundaries (`CLAUDE.md`)
- Later: a script that starts everything locally

### `bonzai-backend` – everything that touches the printer or other hardware

- `PrinterService`: MQTT connection, state model, control commands, FTPS upload; mock fed with recorded messages
- `QueueService`: machine queue, state machine, plate clearance
- Parsing of `.gcode.3mf`, pre-flight, AMS mapping
- `NfcService`: PC/SC reader, reading and writing OpenSpool; mock
- `PowerService`: Bluetooth smart plug – switching and energy readings; mock
- Slot assignment: `ams_filament_setting`, K profile, automatic slot detection
- Computing usage per spool and reporting it to the app (with a buffer in case the internet is down)
- Upload endpoint for OrcaSlicer
- Reporting events to the app
- Configuration for go2rtc; installation and operation on the server with an Ansible playbook
- REST and WebSocket API with an OpenAPI description – the contract for the app
- The touch panel: a small page for the display at the printer, served by the bridge itself and shown by Chromium
  in `cage`

It runs on a minimal Debian (amd64) on the home server, which stands at the printer; the NFC reader, Bluetooth and
the touch display are attached to it. One host, one process setup. Hardware access sits behind interfaces with
mocks, so development and tests work without the hardware. Whether the bridge and go2rtc run as systemd services
or in containers is still open ([DECISIONS.md](DECISIONS.md)).

### `printing-queue-app` – the app

Three sections with one login:

- **Requests** (friends and admins): unchanged.
- **Inventory** (admins only): everything from today's inventory app. New: fields on the spool for NFC UID, Bambu
  filament ID, K profile and temperatures; "link / write tag" through the reader of the bridge, optionally Web NFC
  on Android; "load into AMS slot"; a view of which spool is in which slot.
- **Printer** (admins only): live status, AMS, camera, control, HMS messages; the machine queue with file upload,
  filament mapping, start, plate clearance, skip objects; power switch and energy.

Also: an endpoint for events from the bridge (request status and Web Push, which already exists), and settings
for the address and token of the bridge. Every screen is bilingual (English and German).

## Data ownership

Every kind of data has exactly one owner. The other side queries it or holds at most a copy for lookups.

| Data | Owner | Note |
| --- | --- | --- |
| A friend's request, its history, users, push subscriptions | the app | Unchanged. |
| Spool: material, colour, remaining weight, NFC UID, filament ID, K profile | the app | The bridge keeps a copy so that scanning and printing work without internet. Until the merge: `inventory-app`. |
| Machine job (one plate of a `.gcode.3mf`), order, plate state | the bridge | Can point to a request; a request can have several jobs. |
| AMS assignment (slot → spool), print history of the machine, energy per print | the bridge | |
| Printer state | the printer | The bridge only holds it in memory. |
| Printer credentials | `.env` on the server | Never in a database, never in a repo. |

**Terms:** a "request" is a friend's wish in the app. A "job" is one run on the machine, in the bridge. The
original scope called both "queue", which invited confusion; [PROJECT_SCOPE.md](PROJECT_SCOPE.md) keeps the two
terms apart.

**Filament deduction:** only the bridge deducts, per spool and also after a cancelled print. The app then marks a
request as done without a deduction of its own and only shows grams and cost.

## Connections

```text
                          Internet
   ┌───────────────────────────┴───────────────────────────┐
   │  Cloudflare                                           │
   │  [printing-queue-app]   requests · inventory · printer view
   └────▲──────────────────────────────────────────────────┘
        │ (3) events, request status, usage per spool;
        │     fetch spools – HTTPS + API token, always started by the bridge
        │
   ┌────┴───────────────────────────────┐         home network
   │  Home server, at the printer       │
   │  [bonzai-backend]  [go2rtc]        │◄──(1) HTTPS + token over the VPN──  admin's browser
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
   it. The connection always starts at the bridge; nothing is open from outside. Without internet the bookings
   wait in the bridge.

On the server itself, the kiosk shows the panel page that the bridge serves over loopback; the NFC reader is on
USB and the smart plug is reached over Bluetooth LE.

No router configuration is needed beyond fixed addresses (DHCP reservations) for the printer and the server.

## Working folder

```text
bye-bye-bambu/            main repo
├─ README.md  CLAUDE.md  LICENSE
├─ docs/                  PROJECT_SCOPE.md, DECISIONS.md, MIGRATION.md, SCOPE_REVIEW.md, ARCHITECTURE.md,
│                         OPEN_SOURCE.md
├─ scripts/               checks (run locally; the CI workflow is switched off while the repo is private)
├─ bonzai-backend/        submodule
├─ printing-queue-app/    submodule (itself still contains an empty submodule inventory-app/)
└─ inventory-app/         submodule, removed after the merge
```

Every submodule stays a repo of its own with its own releases. The main repo only records which commits belong
together.

### The nested submodule

`printing-queue-app` includes `inventory-app` as a submodule of its own. Next to the main repo that is redundant,
and it can cause trouble:

- A recursive clone or `git submodule update --init --recursive` fetches the inventory app twice. Two copies in
  one working folder invite edits in the wrong one.
- There are two pins for the same repo, one here and one in the printing queue, and they drift apart.

It does not break anything as long as submodules are initialised without `--recursive`, which is what the README
of this repo says. The merge removes the nested submodule (AP-57).
