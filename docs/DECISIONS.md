# Decisions

As of 2026-12-13. The numbers (E1–E6) come from the scope review. One decision is still open: E4.

| # | Question | Decision | Status |
| --- | --- | --- | --- |
| E1 | Build the core ourselves or use Bambuddy? | Our own lightweight bridge. Bambuddy is neither used as the engine nor forked. | decided |
| E2 | Stack of the bridge | Node.js (LTS), TypeScript, Hono, zod, SQLite, Vitest – the conventions of the two apps | decided |
| E3 | How do the apps reach the bridge? | The browser talks to the bridge directly over the VPN; the bridge reports status outbound to the app. Interim until everything is self-hosted. | decided |
| E4 | Who owns which data – and should the two apps be merged? | Recommendation: merge. Waiting for the owner. | **open** |
| E5 | Licence and visibility | MIT. The two new repos stay private for now. | decided |
| E6 | NFC reader | ACR1552U over PC/SC, nothing else | decided |

## Constraints set by the owner

- **Language:** the working language is English (code, docs, commits, issues). Every user interface ships in
  English and German.
- **Scale:** one printer today, two at most. No print-farm features: no printer groups, billing, batch orders or
  dispatch across printers.
- **Hosting:** Cloudflare hosts the apps only until a home server exists; that is not planned for the near future.
  So: keep the service layer free of Cloudflare APIs (they stay behind the thin D1/R2 adapters the apps already
  have), and add nothing that only exists on Cloudflare.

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
- **Hardware.** Images are built for the Pi 4/5, not the Pi 3.
- **Unmodified, as engine only.** Technically possible and the fastest way to a printing setup. It brings its own
  queue, spool inventory and user model next to ours, and an API that follows its own UI at a dozen commits a
  day. For one printer we would use a small fraction of it.

What Bambuddy stays good for: a reference for behaviour, and a comparison on the bench (run it next to the bridge
and look at what it sends). If its code should ever be reused piece by piece, the bridge would have to be licensed
AGPL – that is the one decision that would unlock it.

## E3 – connectivity until everything is self-hosted

- **Control and live view:** the admin's browser calls the bridge directly. The bridge is published inside the VPN
  with Tailscale Serve, which gives it an HTTPS address with a valid certificate. Only devices in the tailnet
  reach it.
- **Status outward:** the bridge reports events (started, finished, failed, progress) to the app with an API
  token. Web Push and the request status run over this channel. The connection always starts at the Pi.
- **Slicer:** OrcaSlicer uploads to the bridge inside the home network.
- **Router:** no port forwarding and no open ports. Only two fixed addresses (DHCP reservations): the printer and
  the Pi.
- **Without internet:** a running print and the queue on the bridge continue. The user interface is not reachable,
  because it is served by Cloudflare. That limitation ends with self-hosting.

## E4 – data ownership and merging the two apps (open)

**Recommendation: merge `inventory-app` into `printing-queue-app`, as a section only admins can see.**

Why:

1. **The coupling grows with the bridge.** Mapping the filaments of a job to AMS slots needs requests, spools and
   slot assignments together. Today spool data already crosses the boundary through a service binding, an API
   token, a cache and an image proxy; cost and deduction too.
2. **Everything exists twice:** login and session handling, login throttling, API tokens, backups, app
   configuration, PWA setup, dialogs, CI and release – and right now the bilingual conversion, done once per app.
3. **Hosting is interim.** One app has to move off Cloudflare later, not two. The bridge then trusts one origin,
   holds one token and reports to one endpoint.
4. **One app to install and sign in to.** Friends see the same app with fewer tabs.
5. **The repo layout becomes what was asked for:** one backend and one frontend submodule. The nested submodule
   disappears.

What it costs:

1. **A one-time migration:** inventory tables and rows into the queue database with their IDs unchanged, images
   from one R2 bucket to the other, the shared inventory password replaced by the admin account, one kind of API
   token instead of two.
2. **A larger blast radius.** Inventory data would sit behind the login that friends use. Mitigation: all inventory
   routes under one admin-only router that denies by default, plus a test that calls every inventory route as a
   non-admin. Admin accounts should get a longer secret than a short PIN.
3. **Printed QR labels** carry the old inventory address. The in-app scanner only reads the path and keeps working
   if the routes `/item/:id` and `/location/:id` stay. Scans with the phone camera need a small redirect from the
   old address, or new labels.
4. **The inventory stops being a project of its own** that others could use alone.

Restricting visibility to admins is feasible: enforced on the server, with the client only hiding the navigation.
The narrow endpoint friends already use to pick a filament (materials, colours, photos in stock) stays as it is.

**Timing:** after both bilingual branches have landed, and before any printer UI is built, so that UI is built
once. Both conversions should use the same i18n core, otherwise the merge has to reconcile two. Backend work
(phase 0 and 1) is independent and can run in parallel.

**If the apps stay separate,** the data ownership from [ARCHITECTURE.md](ARCHITECTURE.md) applies unchanged, and
the nested submodule in `printing-queue-app` should be removed there.
