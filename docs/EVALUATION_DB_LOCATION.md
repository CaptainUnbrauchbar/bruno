# Evaluation: where does the app's database live?

As of 2026-12-19. **Decided by the owner on 2026-12-22: it stays on Cloudflare**, as recommended below
([DECISIONS.md](DECISIONS.md#owner-decisions-of-2026-12-21-and-2026-12-22)). Facts come from the repos at the state named in
[ARCHITECTURE.md](ARCHITECTURE.md) (bruno-bridge v0.6.0, the app v1.14.0); every estimate or assumption is marked.

## The question

- **A – stay:** `bruno-workshop` keeps D1 (database `printqueue`) and R2 (`FILES`, `IMAGES`) on Cloudflare. The
  bridge keeps a read-only copy of the spools (`spool_copy`) and an outbox, and always starts the connection.
- **B – move home:** one SQLite database on the home server, no cloud storage. Friends reach it from the internet
  through Cloudflare Tunnel or Tailscale Funnel.

What "B" means in code: D1 can be reached from a Worker binding or Cloudflare's HTTP API, not as a SQLite file.
So moving the database means moving the app's backend (the Hono API, the files, the cron jobs) to the server as a
second systemd service, next to the bridge. The PWA's static files can stay on Cloudflare or come from the server
too. The rest of this page assumes that reading (assumption: no one wants a Worker that calls home for every query).

## What gets simpler, what gets harder in the code that exists

| Piece today | B: effect |
| --- | --- |
| **Spool copy** (`spool_copy`, `spool_sync`, `APP_SYNC_MINUTES`, the joined and `after` refreshes, `setQuantity`, the browser's hint `POST /api/app-access/refresh`; about 940 lines in `src/services/spools`, plus the client in `src/adapters/app`) | **Simpler.** The bridge reads the spools from the database it shares or from a loopback call. The class of bug behind to-do `spool-copy-stale-weight` (a weighing in the app not yet in the copy) cannot happen. |
| **Outbox** (`outbox`, ids as `Idempotency-Key`, the `hello` gate, the 2 s to 5 min backoff, parked entries and `POST /api/outbox/{id}/retry`; about 1,060 lines) | **Mostly idle, not gone.** A loopback call to a service on the same host rarely fails. Two processes still restart at different times, so some retry stays; a single transaction replaces "exactly once" only if bridge and app become one process or one database. |
| **Parked bookings** (`400`/`413`/`415` park a booking that is then never deducted) | **Goes away** with a direct write into one database in one transaction: a booking either deducts or fails where the code runs. |
| **Contract versions, `hello`, "the app is always released first"** | **Simpler if one deploy unit,** unchanged if two services keep a contract between them. |
| **Clock offset** (`X-Bridge-Time`, the 24 h and 5 min rules, the cap) | **Goes away:** one clock. |
| **Event inbox in the app** (`bridge_events`, `bridge_jobs`, `bridge_bookings`, `bridge_progress`; the app's `services/bridge`, about 1,780 lines) | **Mostly replaceable.** The bridge's own `print_records` could feed a request's view. The rules that move a request's status stay (requeue, `done`, a person's change wins). |
| **Bridge-records restore** (`restoreBridgeRecords`, `INSERT OR IGNORE`, links only to a request with the same `id` and `created_at`; the app's page does not call it yet) | **Goes away.** One database file is backed up and restored as a whole. Today requests and users come back through *no* import (workshop `docs/ARCHITECTURE.md`, "Retention and backups"). |
| **Auth** (name + PIN, PBKDF2 with 10,000 iterations "deliberately moderate because of the 10 ms CPU of the free plan", the cookie `pq_session`, API tokens, login attempts) | **Harder, in one way; easier in another.** The code ports as it is; the hashing can be made stronger without the 10 ms limit. But it now sits on the internet next to the printer's credentials (see security). |
| **Storage and runtime** (D1 `db.batch()`, R2 bindings, `scheduled`, Workers Static Assets, the 50-subrequest rule) | **New work:** a D1-compatible adapter over SQLite (`batch` becomes a transaction), R2 keys as files, a cron as a systemd timer, static serving, a deploy path. The services import nothing from Hono, which helps. |
| **Release path** (a tag runs `wrangler deploy` in CI; the server has no GitHub credentials, so the bridge arrives as a git bundle by hand) | **Harder.** The app releases in small steps (v1.9.0 to v1.14.0 within days); each would need the manual path or a new pull mechanism. |

Not affected by either choice: the printer, the touch panel, the queue, scanning, loading spools and a running print
(none of them waits for the app, [BRIDGE_APP_CHANNEL.md](BRIDGE_APP_CHANNEL.md) section 7).

## Availability and failure modes

| Failure | A: Cloudflare | B: home |
| --- | --- | --- |
| Home internet, power or Wi-Fi down (the server is on Wi-Fi, [DECISIONS.md](DECISIONS.md)) | Friends still sign in and file requests. The bridge's events and bookings wait in the outbox. Admins lose the printer view (VPN) but not the inventory. | **The whole app is gone,** for friends and admins alike, until the server is back. The touch panel still works. |
| Server crash, reboot for an update | The app is unaffected. | The app is down for the reboot. |
| Cloudflare incident | App down; the bridge, panel and print continue. | Tunnel: the same outage plus the home risks. Funnel: independent of Cloudflare, dependent on Tailscale. |
| Disk failure | The bridge's database is lost with the server's copies (**nightly copies stay on the same disk today**, [SETUP.md](SETUP.md) section 12). The app's data is untouched. | **Everything is on that disk.** |
| Stale data between the two sides | Possible by design (the copy, the outbox lag). Bounded and visible (`synced_at`, the outbox summary). | Not possible. |

The scope already says that the app's interface is not available without internet ([PROJECT_SCOPE.md](PROJECT_SCOPE.md)
section 2); the touch panel was built so that this does not matter for the owner. B makes the *friends'* part depend on the same home line.

## Security exposure

- **A:** no listener at home. A flaw in the app exposes the app's data (requests, users, inventory), not the
  printer: the app never calls the bridge, and the bridge's token lives in an admin's browser only.
- **B:** a listener at home reaches a service that is written to be public (friends sign in with a PIN). On the box
  that also holds the printer's access code, the admin token and the VPN endpoint, a remote-code flaw in the app is
  a way to the LAN and the printer. Hardening (a separate account, systemd sandboxing, no shared secrets) reduces it,
  not to the level of A. It also breaks the standing rules "no open ports" (E3) and "friends never reach the bridge"
  unless a tunnel hides the listener, which moves the trust to Cloudflare.
- **The decided camera path** (the bridge sends the stream out to a Durable Object so that no friend reaches the
  home server) is built on A. Under B the camera for friends has only Funnel (rejected for its unpublished bandwidth
  limit, being a beta, and being the first way in) or a tunnel, which Cloudflare's rules forbid for video on the
  free plan ([DECISIONS.md](DECISIONS.md#camera-for-friends-outside-the-vpn)). B reopens that decision.

## Backups and restore

| | A | B |
| --- | --- | --- |
| Today | Sunday JSON backup to R2 (`backups/`, the newest 5), plus `GET /api/admin/export`. Inventory and bridge records restore; **requests and users have no restore path.** The backup sits in the same Cloudflare account as the data. | The bridge's nightly SQLite online backup, 14 copies, on the server only; the restore was written but **not yet tried** (SETUP.md section 12). |
| Gap to close | A copy outside Cloudflare; a restore of requests. | A copy off the server (USB disk, second machine, or a cloud bucket, which brings a cloud back); a tried restore; files (photos, models) need copying too. |
| Point-in-time | D1 offers a restore to an earlier moment (assumption: from Cloudflare's feature list, not from the repos; verify the window on the free plan). | Only as good as the nightly copy (up to a day lost) unless a continuous replication tool is added (more to run). |

## Cost (estimates, marked)

- **A:** nothing today. The app sits in the free plans; the limits are written down (100,000 requests a day, 5 million
  D1 rows read a day, 500 MB per D1 database; ten prints a day stay under 15 MB a year, an estimate in the channel
  contract).
- **B:** no Cloudflare storage, but **not free of Cloudflare** with a tunnel: a named tunnel needs a domain on
  Cloudflare (about 10 to 15 EUR a year, estimate). Funnel needs no domain but gives only a `ts.net` name. A
  stronger home line, a UPS (about 50 to 150 EUR, estimate) and a second disk for backups are the price of the
  availability that A gets for nothing. The server's power draw hardly changes (it runs anyway).
- **Time is the bigger cost** (see below).

## Migration: steps, effort, risk (estimates)

1. A D1-compatible adapter over SQLite, R2 as a folder, `@hono/node-server`, the cron as a timer: **2 to 4 days.**
2. Ansible role and a release path from a tag to the server, health check, rollback: **2 to 3 days.**
3. Ingress (tunnel or Funnel), the domain, the sign-in's rate limits, hardening of the unit: **2 to 3 days.**
4. Data move (D1 export, R2 copy, rehearsal, cut-over): **1 to 2 days.**
5. Remove the copy, the gate, the inbox tables and their tests, and rework the contract: **4 to 6 days** and a
   new version of [BRIDGE_APP_CHANNEL.md](BRIDGE_APP_CHANNEL.md) (the contract is stated "settled" for both sides).
6. A tried restore and an off-server copy: **1 day.**

Roughly **2 to 3 weeks** of agent work and the owner's review, estimate. Risks: **the app's origin changes**, so
installed PWAs, Web Push subscriptions (bound to the origin) and sessions of friends are lost unless the old address
can redirect or keep serving (assumption: the current address is Cloudflare's; check before any move); the move is
one-way in practice once friends file requests at home; D1 stays available as a fallback only if kept in step.

## What the owner's decisions imply

- "Hosting: the PWA stays on Cloudflare" is written as a constraint. B needs it changed (at least the backend).
- E3: "no port forwarding and no open ports" and "friends never reach the bridge" hold under A and are weakened under B.
- Tailscale: Funnel is allowed only as an optional extra "with a fallback, never the only way"; B would make it the way.
- The camera for friends is decided on A's architecture.
- Scale: one printer, friends occasionally. That argues that the code's complexity (copy, outbox) is more than the
  traffic needs, and, with equal force, that the home server's availability need not be high; the second is a
  weaker argument, because the requests are the part friends see.

## Recommendation

**Stay on Cloudflare (A).** The reason is functional: the app is the only part that friends use, and it must be
reachable when the home is not (the printer off, the line down, the server updating), without a listener beside the
printer's credentials. A is the only choice that keeps that and the decided camera path. The sync machinery that B
would delete is built, tested against fakes and the app, and its failure modes are bounded and visible; B trades
it for availability, security and origin risks that are new and larger, at a price of two to three weeks.

**Do two cheap things instead,** both inside A: a **nightly pull of the app's export to the server** (an off-Cloudflare
copy; the server's disk gets an off-server copy at the same time, SETUP.md section 12) and the **restore of
requests and users**, which does not exist yet (`bridge-records-restore-in-app` covers only the bridge's rows).

**What would make me change it:**

- Friends stop mattering (only the owner uses the app): then a home app behind the VPN only is simplest and safest,
  and the copy and outbox lose their reason.
- The sync pain keeps coming back after the fixes in flight (stale weights, parked bookings, clock rules).
- Cloudflare's limits or terms bite (the camera relay is objected to, D1's 500 MB, the CPU limit).
- A wired line, a UPS and a tried off-server backup are in place, so home availability is good.

**Middle path, if the sync pain stays:** move only the **inventory** (admin-only: spools, locations, categories,
photos, the numbers) to the bridge's SQLite, and let the admin PWA read it over the VPN like the printer view. Friends'
requests, users and Web Push stay on Cloudflare. That deletes the spool copy, the refresh paths and the usage
bookings' channel, the part with the most code, and keeps friends independent of home. It reverses E4's rule that the
app owns the spools, costs the inventory off the VPN (admins already need it for the printer), and needs the requests
to hold their own spool names (they show `machine.usage` with a spool name today): about **3 to 5 weeks** (estimate),
so not now.
