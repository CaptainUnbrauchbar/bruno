# Decisions

As of 2026-12-14. The numbers (E1–E6) come from the scope review. All six are decided.

| # | Question | Decision |
| --- | --- | --- |
| E1 | Build the core ourselves or use Bambuddy? | Our own lightweight bridge. Bambuddy is neither used as the engine nor forked. |
| E2 | Stack of the bridge | Node.js (LTS), TypeScript, Hono, zod, SQLite, Vitest – the conventions of the apps |
| E3 | How does the app reach the bridge? | The browser talks to the bridge directly over the VPN; the bridge reports status outbound to the app. |
| E4 | Who owns which data – and should the two apps be merged? | Merge `inventory-app` into `printing-queue-app` as an admin-only section. Plan: [MIGRATION.md](MIGRATION.md) |
| E5 | Licence and visibility | MIT. The two new repos stay private for now. |
| E6 | NFC reader | ACR1552U over PC/SC, nothing else |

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
- **Slicer:** OrcaSlicer uploads to the bridge inside the home network.
- **Router:** no port forwarding and no open ports. Only fixed addresses (DHCP reservations) for the printer and
  the server.
- **Without internet:** a running print and the queue on the bridge continue. The user interface is not reachable,
  because it is served by Cloudflare.

## E4 – one app, and who owns which data

The inventory becomes a section of the printing queue that only admins can see. Reasons, costs and the plan are in
[MIGRATION.md](MIGRATION.md). After the merge there are two owners of data:

- **The app** owns requests, users, push subscriptions and the spools (material, colour, remaining weight, NFC
  UID, filament ID, K profile).
- **The bridge** owns machine jobs, the plate state, the AMS assignment and the print history of the machine. It
  keeps a copy of the spools so that scanning and printing work without internet.

Only the bridge deducts filament.

## Hardware: one home server at the printer

Decided by the owner on 2026-12-13 and changed on 2026-12-14: the Raspberry Pi at the printer is dropped, and
everything runs on the one server, which now stands at the printer.

| Device | Hardware | Role |
| --- | --- | --- |
| Home server | MINIX Z150-0dB, fanless: Intel N150, 16 GB RAM, 512 GB NVMe | Runs everything: the bridge (printer connection, queue, database, API), camera proxy, VPN endpoint and the kiosk for the touch panel. The NFC reader (ACR1552U, USB) and Bluetooth to the smart plug are on it |
| Touch display | Waveshare 8DP-CAPLCD, an 8-inch capacitive touch display: 1280 × 800, IPS, 10-point, toughened glass; HDMI for the picture, USB-C for touch and power | The touch panel at the printer, attached to the server |

The printer has an AMS 2 Pro with its own power supply, so it can dry filament while a print runs. The NFC reader
is the ACR1552U-M1. The server is connected to the home network by cable. What each device needs under Debian, the open questions and the findings are in
[HARDWARE.md](HARDWARE.md); the setup is in [SETUP.md](SETUP.md).

What follows for the project:

- **A minimal Debian.** Debian without a desktop (current stable, amd64) replaces the Windows 11 Pro the server
  ships with. Everything the bridge needs – `pcscd` for the NFC reader, BlueZ for Bluetooth, Tailscale, go2rtc,
  systemd – is at home there. amd64 is the only target.
- **One host, one process setup.** The bridge runs once, on this machine; reader, Bluetooth and display are
  local. There is no split into roles. Hardware access still sits behind interfaces with mocks, so development
  and tests work without the hardware.
- **Provisioning with Ansible.** The playbook lives in `bonzai-backend` and is run on the server itself: the
  development machine runs Windows, which cannot be an Ansible control node.
- **A touch panel at the printer** (work package AP-45). The kiosk is `cage`, a Wayland compositor for one
  application, running Chromium with a small page for what is done standing at the machine: confirming that the
  plate is clear, pause and cancel, loading a scanned spool into a slot, the AMS, light and power. The bridge
  serves the page on the same machine (loopback), so it works without internet and without the app on
  Cloudflare. It gets its own token with few rights: no file upload, no G-code, no settings. English and German
  like every other screen.
- **Low power draw and little heat** are the owner's aim with this setup, without giving up Chromium. No live
  camera on the panel by default (the printer is right there); it would be possible later. The camera stream is
  passed through without re-encoding, because re-encoding is not needed.
- **No containers for the bridge.** Decided by the owner on 2026-12-14: the bridge and go2rtc run as plain
  systemd services set up by Ansible. Containers would need both hardware paths (the USB reader through `pcscd`,
  Bluetooth through BlueZ) and go2rtc's networking passed through, for no gain on a single host. The owner had
  first proposed Docker as part of the stack; Docker can still be installed later for other services.

Not known yet about the display, to be checked in AP-45: its native orientation and the touch mapping under
`cage`; whether it goes dark when the system blanks it – `cage` itself has no idle handling, so dimming or
switching off when idle may need a helper or a slightly larger compositor such as `labwc`; whether a USB port of
the server can power it or it needs its own supply. The panel page must get by without text input, because `cage`
brings no on-screen keyboard.

## Smart plug (Voltcraft SEM6000)

The printer is plugged into a Voltcraft SEM6000, a Bluetooth LE plug with an energy meter. It is reached over
Bluetooth from the server. Planned as work package AP-44: switch the printer on and off from the app, and record
the energy of each print next to its filament cost. Switching off is never automatic while a print is running or
the nozzle is hot.

## Feature target and additions (2026-12-14)

Decided by the owner on 2026-12-14: together with the app, the bridge is to reach a feature level comparable to
Bambuddy for one printer – cut to the owner's needs, not a copy of it. Bambuddy stays what E1 says: a reference
for behaviour, none of its code.

The comparison, feature by feature, is in the development plan of the backend
(`bonzai-backend/docs/DEVELOPMENT_PLAN.md`, section 3). From it the owner took these additions to the scope:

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
controls and the AMS stay in the admin's printer view behind the VPN.

On the plate: the bridge cannot read which plate lies on the bed. The P2S checks the plate itself when a print
starts, with its chamber camera and a marker on the newer plates, and warns on a mismatch; its reports are not
known to say which plate it saw, and owners report plates it does not recognise. So the owner sets the plate at
the panel, and the printer's check stays a second net. According to its FAQ the printer also looks for objects
on the bed before a print; that never replaces the confirmation of a clear plate. Setting another plate leaves
the plate state as it is: it confirms nothing, and a plate that was confirmed clear does not have to be confirmed
again, because a plate that was just laid on the bed is empty.

**Declined** on the same day: a second order for the automatic slot detection (insert first, scan afterwards).
One order stays: scan the spool, then push it in.

**Noted for later,** in no phase yet: switching the printer on before a queued print and off after the cool-down;
statistics; printing again from the history and a small library of sliced files; the files and timelapse videos
on the printer's stick; diagnostics; the AMS filament backup; heat soak and a start at a set time; history
charts; maintenance reminders.

**Not wanted:** publishing the state to Home Assistant or as Prometheus metrics. The state is shown in the app.
