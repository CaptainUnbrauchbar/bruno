# Decisions

As of 2026-12-13. The numbers (E1–E6) come from the scope review. All six are decided.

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
- **Hosting:** the PWA stays on Cloudflare. The backend runs on a Raspberry Pi 3 today and moves to a fanless
  x86-64 home server; the Pi stays at the printer. See "Hardware" below.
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
  for the machine the bridge runs on.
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

## Hardware: home server and the Pi at the printer

Decided by the owner on 2026-12-13.

| Device | Hardware | Role |
| --- | --- | --- |
| Home server | MINIX Z150-0dB, fanless: Intel N150, 16 GB RAM, 512 GB NVMe | Runs the bridge: printer connection, queue, database, API, camera proxy, VPN endpoint |
| Pi at the printer | Raspberry Pi 3 with a Waveshare 7-inch DSI touch display (1280 × 800) | Satellite: NFC reader, Bluetooth to the smart plug, touch panel |

What follows for the project:

- **Linux on both.** Debian or Ubuntu Server on the home server (it ships with Windows 11 Pro, which is
  replaced), Raspberry Pi OS (64-bit) on the Pi. Everything the bridge needs – `pcscd` for the NFC reader, BlueZ
  for Bluetooth, Tailscale, go2rtc, systemd – is at home there.
- **One codebase, three roles.** `bonzai-backend` is started with a role: `all` (everything on the Pi, as long as
  there is no server), `core` (the server) or `satellite` (the Pi next to a server). The satellite only serves
  its hardware – NFC events, plug switching and readings – to the core over the home network, with a token.
  Nothing may depend on Pi-specific hardware such as GPIO; native modules must build on arm64 and amd64.
- **A touch panel at the printer** (work package AP-45). The Pi shows a small page in kiosk mode for what is done
  standing at the machine: confirming that the plate is clear, pause and cancel, loading a scanned spool into a
  slot, the AMS, light and power. It is served by the bridge inside the home network, so it works without
  internet and without the app on Cloudflare. It gets its own token with few rights: no file upload, no G-code,
  no settings. English and German like every other screen.
- **Keep the Pi light.** It has 1 GB of RAM and will run a browser. No live camera on the panel (the printer is
  right there), no bridge core once the server exists.
- **The Pi 3 limits stop being the design limit** for the bridge, but passing the camera stream through without
  re-encoding stays the right choice.

Checked for the display: Waveshare's wiki for the 7inch DSI LCD (E) lists the Pi 3B and 3B+ as compatible. It
connects with the included 15-pin cable, is powered from the Pi's 5 V pins through spring contacts and uses the
KMS driver on Raspberry Pi OS Bookworm or newer. Its power draw is not documented; the Pi, the display and the USB
NFC reader together need a strong 5 V supply.

## Smart plug (Voltcraft SEM6000)

The printer is plugged into a Voltcraft SEM6000, a Bluetooth LE plug with an energy meter. It is reached from the Pi
at the printer. Planned as work package AP-44: switch the printer on and off from the app, and record the energy of each print next to its filament
cost. Switching off is never automatic while a print is running or the nozzle is hot.
