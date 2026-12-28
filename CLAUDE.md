# bruno (main project)

Umbrella repo for the cloud-free control of a Bambu Lab P2S with AMS: shared docs, server setup and scripts, no
runtime code. Submodules, each with its own `CLAUDE.md` that applies there and takes precedence:
`bridge/` (repo `bruno-bridge`, bridge on the home server at the printer) and `workshop/` (repo `bruno-workshop`, the
PWA on Cloudflare: print requests, workshop inventory for admins).

> **Status (2026-12-28):** v0.10.0 – the bridge v0.17.0 and the app v1.33.0 are live; phases 1 (read) and 2 (print)
> are in (the queue is run from the touch panel), with the smart plug (AP-44), the extended printer control (AP-42,
> in the app) and slicing on the server (AP-60, AP-61: a request's STL, or 3MF project with its cut-outs, plates and
> colours (`docs/SLICING_3MF.md`), sliced on the home server from the app with OrcaSlicer's profiles for the nozzle in
> the printer, several STLs and copies on one plate, a layer preview, the result a job on hold); the app grants
> single permissions per user, friends with them watch the camera through Cloudflare Realtime
> (`docs/CAMERA_CHANNEL.md`) and slice their own requests (`docs/SLICING_CHANNEL.md`); phase 3 (filament) is under
> way, with usage bookings per spool segment switched on. Versions: tags `v0.x.y` with GitHub releases here and in `bruno-bridge`, in sensible minor steps
> (owner, 2026-12-18); a release here pins both submodules at their released tags.

## Where things are

`docs/`: `PROJECT_SCOPE.md` (goals, binding hardware and protocol constraints in section 4, phases),
`DECISIONS.md` (decisions, the owner's constraints), `ARCHITECTURE.md` (what belongs where, data ownership),
`OPEN_SOURCE.md` (work packages AP-xx with building blocks, licence rule), `SETUP.md`, `HARDWARE.md` (findings at
the hardware), `DESIGN.md` (the visual design of the app and the touch panel; every UI follows it), `MIGRATION.md`,
`SCOPE_REVIEW.md` (history). `server/`: the Debian installer answer file; everything after the installation is the
Ansible playbook in `bridge/deploy/ansible/`. Work packages (the roadmap) are the issues of this repo (label
`repo:…`); agent work (claims, findings, tasks, questions) is the to-do list below, naming its issue in `refs`.

## Rules

- English for docs, code, comments, commits, issues; every UI in English and German. Answer the maintainer in their
  language (usually German). Development machine: Windows 11.
- Existing open-source building blocks first (`docs/OPEN_SOURCE.md`); no code from AGPL/GPL or unlicensed projects.
- Scale: one printer, two at most, no print-farm features. Hosting: PWA on Cloudflare; backend on one fanless
  x86-64 home server with minimal Debian (amd64).
- Changes across repos: commit in the submodule by its rules, then move the submodule pointer here. Shared documents
  belong here. Another agent may be working in a submodule folder: never change files there; use a worktree in
  `.work/`.
- No credentials, personal names, local paths, MAC addresses, serial numbers or host names in any repo (exception:
  `bruno` is the project's name on purpose even though it is also the home server's host name; every other host name
  such as the tailnet name and all IPs stay forbidden); the answer file in `server/` never gets partitioning keys,
  passwords, hashes or SSH keys. The private repos (`bruno`, `bruno-bridge`) stay private unless the maintainer says
  otherwise.
- The CI is off while the repo is private: the local checks are the gate.

<!-- agentkit:begin (written by `kit init` from .agentkit.yaml; edit those, not this block) -->
## Agent workflow (agent-kit)

- **Name:** pick a short first name no running session or recent `todo log` entry uses, say it in your first reply, record it (`mkdir -p ~/.claude/agent-names && echo <name> > ~/.claude/agent-names/$CLAUDE_CODE_SESSION_ID`) and pass `--by <name>` to every `todo` change.
- **One to-do list** for all branches and worktrees (git ref `todo`): `todo list|show|add|claim|release|done|reopen|log`: every open point goes there, docs name only ids. Areas: `backend`, `queue-app`, `docs`, `server`, `hardware`, `tools`.
- **One topic = one branch = one worktree:** umbrella `git worktree add .work/<slug> -b <prefix>/<slug> origin/main`; a submodule (`bridge` or `workshop`) `git -C <submodule> worktree add ../.work/<submodule>-<slug> -b <prefix>/<slug> origin/main` (prefixes `feat/` `fix/` `docs/` `chore/`; `.work/` keeps a submodule's CLAUDE.md from loading twice); never work in the owner's main working tree. Claim from the worktree (`todo claim <id> --by <name>`); claimed by someone else: take another item or ask. Release what you drop. Merge to `main` once the checks pass; never commit changes you did not make.
- **Done** after the finishing commit: `todo done <id> --resolution "PR #n" --by <name>`; add what stays open.
- **Coordinate through the list;** message another session only about a file you both change.
- **Checks:** while working the targeted checks of the repo you change (its CLAUDE.md); before each commit umbrella `node scripts/check-submodules.mjs` and `node scripts/check-links.mjs` (the pre-commit hook runs them); a submodule the checks of its CLAUDE.md; before the merge: merge `main` in, then the same checks; in the two apps push, pull request and merge only after asking the maintainer. Never bypass the pre-commit hook.
- **Skills** come from agent-kit (`kit skills`); to turn a method useful beyond this project into one (`kit skills new`) or to improve one, follow the guide at `kit skills path --guide`; this project's own skills live in `.claude/skills/` (after a change: `kit skills backup`).
@~/.agentkit/owner.md
<!-- agentkit:end -->
