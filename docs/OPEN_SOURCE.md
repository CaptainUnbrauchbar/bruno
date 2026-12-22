# Work packages and existing open-source building blocks

As of 2026-12-13, phase 5 added on 2026-12-15; the building blocks actually used were filled in on 2026-12-18 from
the `package.json` files of the bridge and the app, and the rows of AP-42 and AP-44 brought to the state of
2026-12-19; AP-48 added on 2026-12-19. Licences and activity are taken from GitHub on those days. The numbers
(AP-xx) match the issues in the main repo.

## The result in one sentence

One project covers almost the whole scope (Bambuddy, rejected as too large – see [DECISIONS.md](DECISIONS.md)),
and for every single work package there is a library, a finished program or a template – but hardly anything that
is worth a **fork**. Forking means maintaining someone else's code; that is only necessary where it has to be
changed.

## How a building block is used

| Kind | Meaning | Upkeep |
| --- | --- | --- |
| **Program** | Install and configure as it is | Pin the version, apply updates |
| **Library** | A dependency in `package.json` | Dependabot |
| **Template** | Read the behaviour or the code, write our own | None; mind the licence |
| **Fork** | Our own copy with changes | Ours, kept in step with the original |
| **Own code** | Nothing suitable exists, or integrating is more work than writing | Ours |

## Licence rule

The bridge is MIT, like the apps. From that follows:

- **Copying code is allowed** (with attribution): MIT, Apache-2.0.
- **Behaviour only, no code:** AGPL, GPL (Bambuddy, OctoPrint-BambuPrinter, bambu-printer-mcp,
  open-bamboo-networking), Apache with Commons Clause (SpoolEase), no licence (bambu-sprout).
- **Using something as a program** works regardless of its licence.
- **A project's licence covers its code, not data it copies from a third party.** Bambu Lab's HMS texts are Bambu
  Lab's, without a licence, even in an MIT project's copy: they are fetched at deploy and never committed to any
  repo (AP-43).

## Work packages

### Phase 0 – clarify

| AP | Content | Building block | Kind |
| --- | --- | --- | --- |
| AP-00 | [Scope v2](PROJECT_SCOPE.md) (all decisions are taken) | – | – |
| AP-01 | Printer spike: read status, upload a file, start a print, record messages | `curl`, `mosquitto_pub/sub`; procedure from BambuLab-P2S-Automation (MIT) | Template |
| AP-02 | NFC spike: ACR1552U on the server, read a UID, write NDEF | `pcscd`, `pcsc-tools`, ACS driver `acsccid` | Program |
| AP-03 | OrcaSlicer spike: upload a `.gcode.3mf` to a test endpoint | OrcaSlicer options `bbl_use_printhost`, `use_3mf` | Program |
| AP-04 | ~~Try Bambuddy on the Pi 3~~ – dropped, E1 is decided | – | – |
| AP-05 | Slicer spike for phase 5: OrcaSlicer's command line on Debian 13 without a display – slice an STL with the owner's profiles, time it on the server, start the result on the printer | OrcaSlicer (AGPL-3.0), unmodified | Program |
| AP-06 | OrcaSlicer plug-in spike: can a Python plug-in set the filament list of the bridge's printer preset from the bridge's slot data | OrcaSlicer's plug-in system; template orca-creality-cfs-sync (MIT) | Template |

### Phase 1 – read

| AP | Content | Building block | Kind |
| --- | --- | --- | --- |
| AP-10 | Bridge skeleton: server, configuration, token check, database, CI | Hono, zod, SQLite – as in the apps | Library |
| AP-11 | Printer connection and state model, reconnect, mock | `mqtt` (MIT); field meanings from ha-bambulab (MIT) and OpenBambuAPI | Library + template |
| AP-12 | Live API (WebSocket, snapshot over REST) | Hono, `@hono/node-server` with `ws` (MIT) | Library |
| AP-13 | Connectivity and operation: HTTPS over the VPN, provisioning of the server with Ansible (run on the server itself), systemd services without containers ([DECISIONS.md](DECISIONS.md)), backup | Tailscale Serve, Ansible, systemd | Program |
| AP-14 | Printer view in the app | – | Own code |
| AP-15 | Camera | go2rtc (MIT): pass RTSPS through as WebRTC/MSE without re-encoding | Program |

### Phase 2 – print

| AP | Content | Building block | Kind |
| --- | --- | --- | --- |
| AP-20 | Parse `.gcode.3mf`: plates, thumbnail, time, filaments, objects, nozzle, plate type | `yauzl` (MIT, random access), `fast-xml-parser` (MIT) | Library + own code |
| AP-21 | FTPS upload with session reuse, streamed, verified, with cleanup | `basic-ftp` (MIT) | Library |
| AP-22 | Machine queue, state machine, plate clearance | – (safety-critical core logic) | Own code |
| AP-23 | Pre-flight and AMS mapping | Rules from OpenBambuAPI; colours judged by hue in OKLab/Okhsl (a published method); the test table's colour values of real filaments from SpoolmanDB (MIT) and Bambu Studio's colour list (values only, AGPL: no code or text taken) | Own code |
| AP-24 | Print start and basic control (pause, resume, cancel, speed, light) | Commands from OpenBambuAPI | Own code |
| AP-25 | Upload endpoint for OrcaSlicer (subset of the OctoPrint API) | `busboy` (MIT) for the streamed form upload | Own code + library |
| AP-26 | UI: queue, mapping, plate clearance, link to requests | – | Own code |
| AP-27 | Print history and status reports to the app | The app's existing API | Own code |
| AP-47 | Live progress of a request for its owner: the bridge sends a snapshot, the app shows it to the friend | The channel of AP-27 | Own code |
| AP-45 | Touch panel at the printer: kiosk page on the server's touch display for the queue (release, hold, move, delete, print again), plate clearance, pause, spool loading, AMS, power | Chromium under `cage`, `wlr-randr` and `ddcutil` (programs; no `labwc` needed: the idle helper is ours); the page itself is ours | Program + own code |

### Phase 3 – filament

| AP | Content | Building block | Kind |
| --- | --- | --- | --- |
| AP-30 | NFC service for PC/SC readers, mock | `nfc-pcsc` (MIT, no commit since 2024) with its native part `@pokusew/pcsclite` (ISC), unchanged, as an optional dependency (decided 2026-12-18) | Library |
| AP-31 | Read and write OpenSpool tags | OpenSpool format (specification) | Own code |
| AP-32 | Spool fields in the inventory: NFC UID, filament ID (the K profile is chosen by the bridge) | The existing `attributes`; the default filament IDs per material checked against `filaments.json` of ha-bambulab (MIT) | Own code + data |
| AP-33 | Slot assignment, `ams_filament_setting`, K profile, automatic slot detection | Procedure from OpenSpoolMan (MIT); idea from SpoolEase | Template |
| AP-34 | Deduct usage per spool, also after a cancelled print, with a buffer | Calculation from OpenSpoolMan (MIT) | Template |
| AP-35 | UI in the inventory section: link a tag, load into a slot, AMS view | – | Own code |
| AP-36 | Web NFC on Android – not planned (2026-12-18: scans belong to the touch panel) | – | – |
| AP-37 | OrcaSlicer plug-in: the filament list follows the AMS (depends on AP-06; AP-33 for third-party spools) | OrcaSlicer's plug-in system; orca-creality-cfs-sync (MIT) as template | Own code |

### Phase 4 – comfort

| AP | Content | Building block | Kind |
| --- | --- | --- | --- |
| AP-40 | Events → Web Push | Web Push of the printing queue (exists) | Own code, small |
| AP-41 | Skip objects | Command from OpenBambuAPI | Own code |
| AP-42 | Extended control, in the bridge since bruno-bridge v0.5.0 (admin only): temperatures set back to 0 after 30 minutes, the part cooling fan, the air duct mode, loading and unloading an AMS slot, one `gcode_line` from an allowlist; axis moves and homing wait for to-do `extended-control-moves-after-recording` | Commands from OpenBambuAPI; command strings and fields as in ha-bambulab (MIT) | Own code |
| AP-43 | HMS messages in plain text, English and German – the catalogue in the bridge since v0.6.0; actions and a history wait | Bambu Lab's own texts, as ha-bambulab (MIT) keeps a built copy of them: **fetched at every deploy** from ha-bambulab's repository at a pinned commit into the server's data folder, **never committed** (the texts are Bambu Lab's, without a licence; ha-bambulab's MIT covers its code only). Format and code are our own; the tests use made-up texts. See [DECISIONS.md](DECISIONS.md#hms-texts-fetched-never-committed-2026-12-19) | Template (source of the data), own code |
| AP-46 | AMS drying: start, stop, state, humidity warning | Recordings of AP-01 and the protocol references; an existing MIT implementation first | Template, own code |
| AP-44 | Smart plug Voltcraft SEM6000: switch the printer, energy per print – done in bruno-bridge v0.6.0 and the app v1.14.0: switching on a hold in the app and on the panel, the energy and its cost per print, "Power off after the print" per job | The MQTT bridge that already runs on the server for the plug (Home Assistant uses it too), read and switched over the local broker with `mqtt` (MQTT.js); no Bluetooth from bruno (decided 2026-12-18) | Own code |
| AP-48 | Print failure detection: the P2S's built-in detection first (owner, 2026-12-22), its codes pushed, its switches shown in the app, tested at the printer; the bridge keeps stills of prints for 30 days to judge it on real prints and only reports, it never pauses. Other software at most later: PrintGuard or Obico's detector as a separate, alert-only service, or [`3d-print-monitor`](https://github.com/kdmukAI-bot/3d-print-monitor) (MIT) for parts that come loose | the printer itself; go2rtc for the stills | Own code |

### Phase 5 – slice

Decided on 2026-12-15 ([DECISIONS.md](DECISIONS.md#slicing-on-the-server-2026-12-15)).

| AP | Content | Building block | Kind |
| --- | --- | --- | --- |
| AP-60 | Slicing in the bridge: OrcaSlicer as a confined program, the profiles from the desktop by git, an API for profiles, slicing, progress and result, a preview of walls and supports | OrcaSlicer's command line (AGPL-3.0, unmodified, a separate process); git | Program + own code |
| AP-61 | Slicing view in the app: turn the model, choose spool and profile; check the result as model and supports, with time and grams | three.js (MIT, already in the app); `gcode-preview` (MIT) or our own line drawing | Library + own code |
| AP-62 | Starting from afar: the printer switched on at "Print now" and off on cancel; the plate confirmed with the live camera image | AP-44 (plug), AP-15 (camera), AP-22 (plate) | Own code |

### App merge

Bringing `inventory-app` into `printing-queue-app` ([MIGRATION.md](MIGRATION.md)) – done on 2026-12-14. All of it
was our own code moving between our own repos; nothing to reuse from outside.

| AP | Content |
| --- | --- |
| AP-50 | Preconditions: both bilingual conversions on `main`, same core, same dependency versions |
| AP-51 | Bring the inventory code in with its history, move it into place, build green |
| AP-52 | Database: inventory tables as a migration, import that keeps IDs, seed data |
| AP-53 | Access: inventory API under the admin prefix, refusal test for every route, longer secret for admins, one kind of API token |
| AP-54 | Replace the HTTP integration by direct calls (filament picker, deduction, photos); the planned switch-over flag was dropped |
| AP-55 | UI: inventory as an admin section, navigation, page addresses, languages, offline cache |
| AP-56 | Switch-over: release, export and import, verification, redirect release of the old app |
| AP-57 | Clean-up: remove the old integration and the nested submodule, archive inventory-app, update this repo |

## Fork candidates

- **`3d-print-monitor`** (AP-48): not forked for now (owner, 2026-12-22: the printer's built-in detection first).
  MIT-licensed Python monitor built and tested for the Bambu Lab P1S only (1280×720 port-6000 camera, direct MQTT/FTP,
  Telegram). It compares the camera with the rendered G-code, so it would need a calibration at the P2S and an adapter
  to the bridge. A fork only for a concrete pull request, if parts that come loose stay a problem.
- **`nfc-pcsc`** (AP-30): was the only likely fork. The package depends on a native module and has not been touched
  since the end of 2024, but it builds with Node 24 on the server and runs unchanged (spike C, 2026-12-16; the
  bridge since 2026-12-18). Should that change, a small Python service with `pyscard` is an easier way out than a
  fork.
- **Bambuddy:** not forked. The reasoning with figures is in [DECISIONS.md](DECISIONS.md) (E1).
- Everything else runs unchanged as a program or a library.

If a fork does become necessary: as a repo of its own under the owner's GitHub account, used as a dependency of
the backend (Git URL in `package.json`), not as another submodule in the main folder.

## Projects at a glance

### Complete solutions

| Project | Licence | State | For us |
| --- | --- | --- | --- |
| [Bambuddy](https://github.com/maziggy/bambuddy) | AGPL-3.0 | 3,500 stars, commits daily | Covers modules 1, 2 and 4 of the [scope](PROJECT_SCOPE.md) almost completely, built for print farms. Python/FastAPI + React. Reference for behaviour only. |
| [bambu-sprout](https://github.com/joberthel/bambu-sprout) | none | new, 0 stars | The same idea as this project for the P2S (TypeScript, go2rtc, mock). No licence – look, do not copy. |
| [BambuLab-P2S-Automation](https://github.com/sowmiksudo/BambuLab-P2S-Automation) | MIT | small | Python. Documents the FTPS and JSON quirks of the P2S. Code may be reused. |
| [OctoPrint-BambuPrinter](https://github.com/jneilliii/OctoPrint-BambuPrinter) | AGPL-3.0 | active | Brings OctoPrint along, too heavy for the purpose. |
| [bambu-farm](https://github.com/TFyre/bambu-farm) | Apache-2.0 | active | Java, for several printers. Not a fit. |

### Protocol

| Project | Licence | For us |
| --- | --- | --- |
| [OpenBambuAPI](https://github.com/Doridian/OpenBambuAPI) | GFDL-1.3 | Best command reference (`mqtt.md`). |
| [ha-bambulab](https://github.com/greghesp/ha-bambulab) | MIT | Best-maintained state model (Python), plus a built copy of Bambu Lab's HMS texts (fetched at deploy, never committed: AP-43) and `filaments.json` (Bambu filament IDs). Template for AP-11 and AP-43; source the app's filament-ID defaults were checked against (AP-32). |
| [open-bamboo-networking](https://github.com/ClusterM/open-bamboo-networking) | AGPL-3.0 | Tested by its author on a P2S; also documents port 6000. Read only. |
| [bambu-printer-mcp](https://github.com/DMontgomery40/bambu-printer-mcp) | GPL-2.0 | TypeScript, FTPS and print start. Read only. |

### Filament and NFC

| Project | Licence | For us |
| --- | --- | --- |
| [OpenSpool](https://github.com/spuder/OpenSpool) | its own (see repo) | Provides the tag format. The firmware is for the ESP32 and of no use here. |
| [OpenSpoolMan](https://github.com/drndos/openspoolman) | MIT | Python. Slot assignment and usage deduction on a Bambu printer; requires Spoolman. Template for AP-33/34. |
| [SpoolEase](https://github.com/yanshay/SpoolEase) | Apache-2.0 + Commons Clause | ESP32/Rust. Model for automatic slot detection and for backing up K profiles. No code. |
| [Spoolman](https://github.com/Donkie/Spoolman) | MIT | Widely used spool inventory. Not needed, the app's inventory already is one. |
| [OpenPrintTag](https://github.com/OpenPrintTag/openprinttag-specification) | MIT | Prusa's tag standard (ISO 15693). The ACR1552U can read it – possible later. |

### Smart plug

| Project | Licence | For us |
| --- | --- | --- |
| [voltcraft-sem-6000](https://github.com/Heckie75/voltcraft-sem-6000) | MIT | Shell tool; its README is the protocol reference everyone else builds on. |
| [sem6000](https://github.com/trimm-b/sem6000) | MIT | Async Python API: switch, live power, energy. Candidate for a Python helper service; the NFC side (AP-30) needs none, it runs in the bridge. |
| [HA integration](https://github.com/Anty0/homeassistant-voltcraft_sem6000_spb012ble-integration) | MIT | Python, also covers the newer SEM6000 SE. Second reference. |
| [sem6000-mqtt](https://github.com/magcode/sem6000-mqtt) | GPL-3.0 | Java bridge to MQTT. Read only. |

No Node.js library exists for this plug. None of these is used since the decision of 2026-12-18: an MQTT bridge that
already runs on the server holds the plug's one Bluetooth connection, and the bridge reads and switches the plug over
MQTT (AP-44). They stay references for the protocol.

### Print failure detection

| Project | Licence | State | For us |
| --- | --- | --- | --- |
| [3d-print-monitor](https://github.com/kdmukAI-bot/3d-print-monitor) | MIT | active | Python 3.11+ (`numpy`, `Pillow`, `scipy`, optional `gcc`/OpenMP for `render_fast.c`). Compares chamber camera stills against G-code rendered from the camera's viewpoint, with a toolhead library and optional AI review (`--no-ai` works offline). Built for P1S; fork candidate for P2S and future printers (AP-48), with an upstream PR in mind. |

### Building blocks

| Project | Licence | For us |
| --- | --- | --- |
| [go2rtc](https://github.com/AlexxIT/go2rtc) | MIT | Camera proxy, finished program (AP-15). |
| [werift](https://github.com/shinyoshiaki/werift-webrtc) | MIT | WebRTC in TypeScript: the bridge's camera publisher to Cloudflare Realtime ([CAMERA_CHANNEL.md](CAMERA_CHANNEL.md)), as a dependency. It pulls in `mediabunny` (MPL-2.0, a file-level copyleft, not one of the licences the rule excludes; used unchanged as a package). |
| [MQTT.js](https://github.com/mqttjs/MQTT.js) | MIT | MQTT client (AP-11). |
| [basic-ftp](https://github.com/patrickjuchli/basic-ftp) | MIT | FTPS client (AP-21). |
| [nfc-pcsc](https://github.com/pokusew/nfc-pcsc) | MIT | NFC over PC/SC (AP-30), barely maintained; used unchanged, with `@pokusew/pcsclite` (ISC). |
| [yauzl](https://github.com/thejoshwolfe/yauzl) | MIT | ZIP reader with random access for `.gcode.3mf` (AP-20). |
| [fast-xml-parser](https://github.com/NaturalIntelligence/fast-xml-parser) | MIT | The XML metadata of `.gcode.3mf` (AP-20). |
| [busboy](https://github.com/mscdex/busboy) | MIT | Streams the slicer's form upload to disk (AP-25). |
| [OrcaSlicer](https://github.com/SoftFever/OrcaSlicer) | AGPL-3.0 | The desktop slicer; its command line slices on the server (AP-05, AP-60), unmodified, as a program. No fork (2026-12-15): what 2.5.4 lacks is worked around in the bridge and proposed upstream ([DECISIONS.md](DECISIONS.md#slicing-on-the-server-2026-12-15)). |
| [gcode-preview](https://github.com/remcoder/gcode-preview) | MIT | Draws G-code with three.js; a candidate for the check step of the slicing view (AP-61). |
| [orca-creality-cfs-sync](https://github.com/Ruivalim/orca-creality-cfs-sync) | MIT | An OrcaSlicer plug-in that syncs the filaments of a Klipper printer in the background; template for AP-06/AP-37. |
| [orca_spoolman_presets](https://github.com/HappyPants9999/orca_spoolman_presets) | GPL-3.0 | Does nearly the same; read for the plug-in interface only, no code taken. |
