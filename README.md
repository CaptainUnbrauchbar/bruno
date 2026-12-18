# bruno

Your own cloud-free control for a Bambu Lab Printer with AMS: print queue, live status, camera and filament management
over NFC – without Bambu Cloud and without the Bambu phone app (currently being developed for P2S and AMS 2 Pro, different printers planned).

This repository is the umbrella of the project. It contains no runtime code; it includes the parts as Git
submodules and holds everything that concerns more than one of them.

> **Status (2026-12-18):** v0.4.0 – the bridge v0.4.0 and the app v1.9.0 are live. Phases 1 (read) and 2 (print)
> are in: printer state and control, the machine queue with plate clearance – run from the touch panel at the
> printer, the clear plate confirmed by a hold –, the slicer upload, and the print records with an outbox to the app;
> in the app admins see the live camera, control a print and upload a sliced file. Phase 3 (filament) is under way:
> the NFC reader, the spools in the AMS slots and the bridge's access to the app's spools. The app (design
> [Konsole in the OrcaSlicer look](docs/DESIGN.md)): print requests for friends, the workshop inventory and the
> printer view for admins.

## Parts

| Folder | Repo | Role |
| --- | --- | --- |
| `bridge/` | [`bruno-bridge`](https://github.com/CaptainUnbrauchbar/bruno-bridge) | Bridge on the home server at the printer: MQTT/FTPS to the printer, NFC reader, smart plug, touch panel, API for the app |
| `workshop/` | [`bruno-workshop`](https://github.com/CaptainUnbrauchbar/bruno-workshop) | The app: print requests from API, admins, friends. For admins access to workshop inventory with filament spools, parts, and the printer view with the bridge's queue |

What belongs in which repo and who owns which data: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Clone

```bash
git clone https://github.com/CaptainUnbrauchbar/bruno.git
cd bruno
git submodule update --init
```

## Working with the submodules

Every part stays a repo of its own with its own CI and releases. Changes are made and committed in the respective
subfolder. The main repo only records which commits belong together:

```bash
git submodule update --remote          # move both to the newest commit of their main
git add bridge workshop
git commit -m "chore: update submodules"
```

Dependabot opens the same kind of update as a pull request once a week for the public app. The pin of the private
`bruno-bridge` is moved by hand.

**Versions:** this repo and `bruno-bridge` are tagged `v0.x.y`, each tag with a GitHub release, in sensible minor
steps (owner, 2026-12-18). A release here pins both submodules at released tags. The app keeps its own line
(`v1.x.y`).

## Checks

Two scripts without dependencies, run with Node 24 or newer. The CI workflow that runs them is switched off on
GitHub while the repo is private (`gh workflow enable ci.yml` turns it on again):

```bash
node scripts/check-submodules.mjs      # .gitmodules and pins are consistent, pinned commits exist on GitHub
node scripts/check-links.mjs           # relative links in the Markdown files resolve
```

## Documentation

- [docs/PROJECT_SCOPE.md](docs/PROJECT_SCOPE.md) – the project scope: goals, hardware and protocol constraints,
  modules, phases with acceptance criteria
- [docs/DECISIONS.md](docs/DECISIONS.md) – decisions and constraints
- [docs/MIGRATION.md](docs/MIGRATION.md) – how the inventory app was merged into the printing queue (done)
- [docs/SCOPE_REVIEW.md](docs/SCOPE_REVIEW.md) – review of the original scope: corrections, gaps, recommendations,
  phases (applied in the current scope)
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) – repo layout, data ownership, connections
- [docs/OPEN_SOURCE.md](docs/OPEN_SOURCE.md) – work packages and what already exists as open source
- [docs/SETUP.md](docs/SETUP.md) – setup guide: printer, server with Debian, router, VPN, the bridge with camera
  and backup (tried on the hardware; each section says what was tried)
- [docs/HARDWARE.md](docs/HARDWARE.md) – the hardware: what each device needs, open questions, findings
- [docs/DESIGN.md](docs/DESIGN.md) – the visual design of the app, the touch panel and the device page (“Konsole” in the OrcaSlicer look): colours, type, texts,
  building blocks, screens
- [server/README.md](server/README.md) – installing Debian on the server with the answer file
  [server/preseed.cfg](server/preseed.cfg)
- [Project board](https://github.com/users/CaptainUnbrauchbar/projects/1) and
  [issues](https://github.com/CaptainUnbrauchbar/bruno/issues) – the work packages, grouped into
  milestones by phase

## License

[MIT](LICENSE) © 2026 Florian Frankreiter
