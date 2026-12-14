# bye-bye-bambu

Our own cloud-free control for a Bambu Lab P2S with AMS: print queue, live status, camera and filament management
over NFC – without Bambu Cloud and without the Bambu phone app.

This repository is the umbrella of the project. It contains no runtime code; it includes the parts as Git
submodules and holds everything that concerns more than one of them.

> **Status:** planning. The two apps are live (v1.0.0) and are being merged into one
> ([docs/MIGRATION.md](docs/MIGRATION.md)); the backend is a toolchain skeleton. The scope has been reviewed and
> rewritten ([docs/PROJECT_SCOPE.md](docs/PROJECT_SCOPE.md)), and the decisions are taken:
> [docs/DECISIONS.md](docs/DECISIONS.md).

## Parts

| Folder | Repo | Role |
| --- | --- | --- |
| [`bonzai-backend/`](https://github.com/CaptainUnbrauchbar/bonzai-backend) | Backend | Bridge in the home network (home server, plus a Raspberry Pi at the printer): MQTT/FTPS to the printer, NFC reader, smart plug, touch panel, API for the app |
| [`printing-queue-app/`](https://github.com/CaptainUnbrauchbar/printing-queue-app) | Frontend | Print requests from friends, later also the printer view |
| [`inventory-app/`](https://github.com/CaptainUnbrauchbar/inventory-app) | Frontend | Workshop inventory with the filament spools – being merged into the printing queue |

What belongs in which repo and who owns which data: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Clone

```bash
git clone https://github.com/CaptainUnbrauchbar/bye-bye-bambu.git
cd bye-bye-bambu
git submodule update --init
```

Without `--recursive`: the printing queue includes the inventory app once more as a submodule of its own, which is
not needed here.

## Working with the submodules

Every part stays a repo of its own with its own CI and releases. Changes are made and committed in the respective
subfolder. The main repo only records which commits belong together:

```bash
git submodule update --remote          # move all three to the newest commit of their main
git add bonzai-backend inventory-app printing-queue-app
git commit -m "chore: update submodules"
```

Dependabot opens the same kind of update as a pull request once a week for the public apps. The pin of the private
`bonzai-backend` is moved by hand.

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
- [docs/MIGRATION.md](docs/MIGRATION.md) – plan for merging the inventory app into the printing queue
- [docs/SCOPE_REVIEW.md](docs/SCOPE_REVIEW.md) – review of the original scope: corrections, gaps, recommendations,
  phases (applied in the current scope)
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) – repo layout, data ownership, connections
- [docs/OPEN_SOURCE.md](docs/OPEN_SOURCE.md) – work packages and what already exists as open source
- [Project board](https://github.com/users/CaptainUnbrauchbar/projects/1) and
  [issues](https://github.com/CaptainUnbrauchbar/bye-bye-bambu/issues) – the work packages, grouped into
  milestones by phase

## License

[MIT](LICENSE) © 2026 Florian Frankreiter
