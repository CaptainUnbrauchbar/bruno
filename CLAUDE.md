# bye-bye-bambu (main project)

Umbrella repo for the cloud-free control of a Bambu Lab P2S with AMS: shared docs, server setup and scripts, no
runtime code. Submodules, each with its own `CLAUDE.md` that applies there and takes precedence:
`bonzai-backend/` (bridge on the home server at the printer) and `printing-queue-app/` (the PWA on Cloudflare: print
requests, workshop inventory for admins).

> **Status (2026-12-18):** v0.3.1 – the bridge v0.3.1 and the app v1.7.1 are live; phases 1 (read) and 2 (print)
> are in, phase 3 (filament) has begun. Versions: tags `v0.x.y` with GitHub releases here and in `bonzai-backend`
> (the minor number follows the phase); a release here pins both submodules at their released tags.

## Where things are

`docs/`: `PROJECT_SCOPE.md` (goals, binding hardware and protocol constraints in section 4, phases),
`DECISIONS.md` (decisions, the owner's constraints), `ARCHITECTURE.md` (what belongs where, data ownership),
`OPEN_SOURCE.md` (work packages AP-xx with building blocks, licence rule), `SETUP.md`, `HARDWARE.md` (findings at
the hardware), `DESIGN.md` (the visual design of the app and the touch panel; every UI follows it), `MIGRATION.md`,
`SCOPE_REVIEW.md` (history). `server/`: the Debian installer answer file; everything after the installation is the
Ansible playbook in `bonzai-backend/deploy/ansible/`. Work packages (the roadmap) are the issues of this repo (label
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
- No credentials, personal names, local paths, MAC addresses, serial numbers or host names in any repo; the answer
  file in `server/` never gets partitioning keys, passwords, hashes or SSH keys. The private repos
  (`bye-bye-bambu`, `bonzai-backend`) stay private unless the maintainer says otherwise.
- The CI is off while the repo is private: the local checks are the gate.

<!-- agentkit:begin (written by `kit init` from .agentkit.yaml; edit those, not this block) -->
## Agent workflow (agent-kit)

- **Name:** pick a short first name no running session or recent `todo log` entry uses, say it in your first reply, record it (`mkdir -p ~/.claude/agent-names && echo <name> > ~/.claude/agent-names/$CLAUDE_CODE_SESSION_ID`) and pass `--by <name>` to every `todo`/`workshop` change.
- **One to-do list** (git ref `todo`, all branches and worktrees): `todo list|show|add|claim|release|done|reopen|log` (`todo --help`). Every open point goes there; docs only name ids. Areas: `backend`, `queue-app`, `docs`, `server`, `hardware`, `tools`.
- **One topic = one branch = one worktree:** umbrella `git worktree add .work/<slug> -b <prefix>/<slug> origin/main`; a submodule `git -C <submodule> worktree add ../.work/<submodule>-<slug> -b <prefix>/<slug> origin/main` (prefixes `feat/` `fix/` `docs/` `chore/`; `.work/` keeps a submodule's CLAUDE.md from loading twice). Never work in the main working tree (the owner's). Claim inside the worktree (`todo claim <id> --by <name>`); someone else's claim: pick another item or ask. Release what you drop. Merge to `main` once the checks pass; never commit changes you did not make.
- **Done** after the finishing commit: `todo done <id> --resolution "PR #n" --by <name>`; add what stays open.
- **Coordinate through the list;** message another session only about a file you both change. The owner watches `rec`.
- **Checks:** while working the targeted checks of the repo you change (its CLAUDE.md); before each commit umbrella `node scripts/check-submodules.mjs` and `node scripts/check-links.mjs` (the pre-commit hook runs them); a submodule the checks of its CLAUDE.md; before the merge merge `main` in, then the same checks; in the two apps push, pull request and merge only after asking the maintainer. Never bypass the pre-commit hook.
- **Skills** come from the agent-kit plugin marketplace (`enabledPlugins` in `.claude/settings.json`, `kit skills`); they are edited in agent-kit (`agentkit/skills/<name>`) and committed there.
<!-- agentkit:end -->
