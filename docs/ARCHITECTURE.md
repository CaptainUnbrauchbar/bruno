# Architecture and repo layout

As of 2026-12-13. This follows the decisions in [DECISIONS.md](DECISIONS.md): our own bridge, direct access over
the VPN, an outbound status channel. One decision is open (E4, merging the two apps). If the apps are merged, the
two frontend columns below become one and the connection between them disappears; nothing else changes.

## The four repos

| Repo | Role | Runs on | Visibility |
| --- | --- | --- | --- |
| `bye-bye-bambu` (this folder) | Umbrella: includes the three others as submodules, holds everything shared | – | private |
| `bonzai-backend` | Bridge to the printer | Raspberry Pi in the home network | private |
| `printing-queue-app` | UI for print requests and the printer | Cloudflare Worker (interim) | public |
| `inventory-app` | UI for inventory and spools | Cloudflare Worker (interim) | public |

Cloudflare is an interim host until a home server exists. New code must not depend on it: services stay free of
Cloudflare APIs, and nothing is added that only exists there.

## What belongs where

### `bye-bye-bambu` – shared, no runtime code

- Scope, architecture, decisions, open-source overview (`docs/`)
- Hardware setup: printer settings, Pi, NFC reader, VPN
- Work packages (issues, milestones, project board) for all repos
- Rules for work across repo boundaries (`CLAUDE.md`)
- Later: a script that starts everything locally

### `bonzai-backend` – everything that touches the printer or the NFC reader

- `PrinterService`: MQTT connection, state model, control commands, FTPS upload; mock fed with recorded messages
- `QueueService`: machine queue, state machine, plate clearance
- Parsing of `.gcode.3mf`, pre-flight, AMS mapping
- `NfcService`: PC/SC reader, reading and writing OpenSpool; mock
- Slot assignment: `ams_filament_setting`, K profile, automatic slot detection
- Computing usage per spool and reporting it to the inventory (with a buffer in case the internet is down)
- Upload endpoint for OrcaSlicer
- Reporting events to the printing queue
- Configuration for go2rtc, installation and operation on the Pi
- REST and WebSocket API with an OpenAPI description – the contract for the apps

### `printing-queue-app` – requests and printer view

Stays what it is (requests from friends). New, for the admin only:

- Section "Printer": live status, AMS, camera, control, HMS messages
- Machine queue: assign a sliced file to a request, map filaments, start, plate clearance, skip objects
- Endpoint for events from the bridge → request status and Web Push (push already exists there)
- Settings: address and token of the bridge

### `inventory-app` – spools

Stays the only source for spools. New:

- Fields on the spool: NFC UID, Bambu filament ID, K profile, temperatures (as `attributes`, possible without a
  schema change)
- "Link / write tag" through the reader on the Pi, optionally Web NFC on Android
- "Load into AMS slot" and a view of which spool is in which slot
- Usage bookings from the bridge through the existing endpoint `POST /api/items/:id/adjust`

Every new screen is bilingual (English and German), like the rest of both apps.

## Data ownership

Every kind of data has exactly one owner. The others query it or hold at most a copy for lookups.

| Data | Owner | Note |
| --- | --- | --- |
| Spool: material, colour, remaining weight, NFC UID, filament ID, K profile | `inventory-app` | The bridge keeps a copy so that scanning and printing work without internet. |
| A friend's request, its history, users, push subscriptions | `printing-queue-app` | Unchanged. |
| Machine job (one plate of a `.gcode.3mf`), order, plate state | `bonzai-backend` | Can point to a request; a request can have several jobs. |
| AMS assignment (slot → spool), print history of the machine | `bonzai-backend` | |
| Printer state | the printer | The bridge only holds it in memory. |
| Printer credentials | `.env` on the Pi | Never in a database, never in a repo. |

**Terms:** a "request" is a friend's wish in the printing queue. A "job" is one run on the machine, in the bridge.
The scope calls both "queue", which invites confusion.

**Filament deduction:** only the bridge deducts, per spool and also after a cancelled print. The printing queue
then marks a request as done with `deduct: false` and only shows grams and cost.

## Connections

```text
                          Internet
   ┌───────────────────────────┴───────────────────────────┐
   │  Cloudflare (interim)                                 │
   │  [printing-queue-app]  ──(service binding)──►  [inventory-app]
   └────▲──────────────────────────▲───────────────────────┘
        │ (3) events,              │ (4) book usage,
        │     request status       │     fetch spools
        │     HTTPS + API token    │     HTTPS + API token
        │                          │
   ┌────┴──────────────────────────┴────┐         home network
   │  Raspberry Pi                      │
   │  [bonzai-backend]   [go2rtc]       │◄──(1) HTTPS + token over the VPN──  admin's browser
   │       │  ▲              │          │        (REST, WebSocket, camera)       (PWA from Cloudflare)
   │   USB │  │              │          │
   │  [NFC reader]           │          │◄──(2) HTTP in the LAN──  OrcaSlicer (upload)
   └───────┼─────────────────┼──────────┘
           │ MQTTS 8883      │ RTSPS 322
           │ FTPS 990        │
       [Bambu Lab P2S + AMS]
```

1. **Control and view:** the admin's browser talks to the bridge directly. Only devices in the owner's VPN get
   there. Friends never see the printer.
2. **Slicer:** OrcaSlicer uploads to the bridge inside the home network; the file becomes a job in the queue and
   never starts by itself.
3. **Status outward:** the bridge reports events to the printing queue. The connection always starts at the Pi;
   nothing is open from outside.
4. **Inventory:** the bridge fetches spools and books usage. Without internet the booking waits in the bridge.

No router configuration is needed beyond fixed addresses (DHCP reservations) for the printer and the Pi.

## Working folder

```text
bye-bye-bambu/            main repo
├─ README.md  CLAUDE.md  LICENSE
├─ docs/                  DECISIONS.md, SCOPE_REVIEW.md, ARCHITECTURE.md, OPEN_SOURCE.md
├─ scripts/               checks that CI runs
├─ bonzai-backend/        submodule
├─ inventory-app/         submodule
└─ printing-queue-app/    submodule (itself still contains an empty submodule inventory-app/)
```

Every submodule stays a repo of its own with its own CI and releases. The main repo only records which commits of
the three belong together.

### The nested submodule

`printing-queue-app` includes `inventory-app` as a submodule of its own. Next to the main repo that is redundant,
and it can cause trouble:

- A recursive clone or `git submodule update --init --recursive` fetches the inventory app twice. Two copies in
  one working folder invite edits in the wrong one.
- There are two pins for the same repo, one here and one in the printing queue, and they drift apart.

It does not break anything as long as submodules are initialised without `--recursive`, which is what the README
and CI of this repo do. The clean fix is to remove the nested submodule from `printing-queue-app`; merging the two
apps (E4) removes it as a side effect.
