# bye-bye-bambu (main project)

Umbrella repo for the cloud-free control of a Bambu Lab P2S with AMS. It contains no runtime code, only what is
shared, and includes three repos as submodules:

- `bonzai-backend/` – bridge on the home server at the printer (toolchain skeleton, no printer code yet)
- `printing-queue-app/` – printing queue (PWA on Cloudflare, v1.0.0)
- `inventory-app/` – workshop inventory with filament spools (PWA on Cloudflare, v1.0.0)

Every submodule has its own `CLAUDE.md` with architecture and conventions. **It applies there and takes precedence
over this file.**

> **Status (2026-12-13):** planning. Scope reviewed, all decisions taken (`docs/DECISIONS.md`). `inventory-app` is
> being merged into `printing-queue-app`; that migration is coordinated from this repo (`docs/MIGRATION.md`). No
> other frontend work package starts before the merge is done.

## Where things are

- `docs/PROJECT_SCOPE.md` – the project scope (version 2): goals, binding hardware and protocol constraints
  (section 4), modules, phases with acceptance criteria
- `docs/DECISIONS.md` – decisions and the owner's constraints (language, scale, hosting, home server)
- `docs/MIGRATION.md` – plan for merging inventory-app into printing-queue-app
- `docs/SCOPE_REVIEW.md` – review of the original scope (history; its corrections are applied in the scope)
- `docs/ARCHITECTURE.md` – what belongs in which repo, data ownership, connections
- `docs/OPEN_SOURCE.md` – work packages (AP-xx) with existing open-source building blocks, licence rule
- Issues, milestones and the project board of this repo – the work packages for all parts (the label `repo:…`
  says where the work happens)

## How to work here

- **Language:** the working language is English – docs, code, comments, commit messages, issues. Every user
  interface ships in English and German. The maintainer usually writes in German; answer in the language they
  use.
- Development machine: Windows 11.
- **Existing before own:** before a work package, look up in `docs/OPEN_SOURCE.md` which building block is
  planned; for new packages search for existing projects first. Fork only where someone else's code has to be
  changed.
- **Licence:** no code from AGPL/GPL projects or from projects without a licence (details in
  `docs/OPEN_SOURCE.md`).
- **Scale:** one printer, two at most. No print-farm features.
- **Hosting:** the PWA stays on Cloudflare. The backend runs on one small fanless x86-64 home server at the
  printer, with the NFC reader, Bluetooth and the touch display attached: minimal Debian, amd64 only.
- **Changes across repo boundaries:** commit in the respective submodule, by its rules. In the two apps `main` is
  protected: branch, push and pull request only after asking. Other agents may be working in a submodule's folder
  at the same time – do not change files there without checking its state first. Afterwards move the submodule
  pointer here.
- Shared documents belong here, not in a submodule.
- No credentials, personal names or local paths in the repo.
- The two new repos (`bye-bye-bambu`, `bonzai-backend`) are private. Do not make them public without asking.
- Before finishing a change here: `node scripts/check-submodules.mjs` and `node scripts/check-links.mjs`. The CI
  workflow that would run them is switched off on GitHub while the repo is private, so the local run is the check.
