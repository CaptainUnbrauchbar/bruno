# Task: remove the old-app integration and the switch

Written on 2026-12-14 as a hand-over. This task was started and stopped before anything was changed; it can be
given to an agent as it is. It is the next step of the app merge ([MIGRATION.md](MIGRATION.md)) and blocks the
release of printing-queue-app 2.0.0.

## Why

The owner decided that the old, separate inventory app must become completely obsolete: the merged app always
uses its own tables. During the merge a switch was built so the app could keep reading filament spools from the
old app over HTTP until the data had been imported. The switch and the whole HTTP integration go away. The JSON
import stays – it brings the old data in and doubles as "restore from backup".

This supersedes detail decision 9 ("Switch-over by flag") and the section "Way back" in MIGRATION.md.

## State when this was written

- Work clone: `.work/printing-queue-app` in the main project folder (ignored by Git), branch
  `feat/inventory-merge`, clean at commit `8b151da`. Nothing of the merge is pushed yet.
- All four checks pass there: `npm run format:check`, `npm run typecheck`, `npm run test` (48 files, 507 tests),
  `npm run build`.
- The docs of the app (`README.md`, `CLAUDE.md`, `docs/API.md`, `docs/AGENT.md`, `docs/DEPLOY.md`) already describe
  the target state without the switch. **The code does not yet. Do not release in this state.**
- On Windows, start Vitest from a path with an upper-case drive letter (`cd "C:/…"`).

## Limits

- Work only inside the work clone. Do not touch the folders `printing-queue-app/` and `inventory-app/` of the main
  project while other sessions may be working there.
- Local commits only until the checks are green: no push, no tags, no deploy, nothing that talks to Cloudflare
  (`npm run cf-typegen` is local and fine).
- Do not edit existing migration files. No new migration is needed: nothing in production has the flag.
- Follow the conventions in the clone's `CLAUDE.md`. Comments and commit messages in English.
- No personal names or real addresses of the owner's instances in any file.

## What to remove

**Worker and shared code**

- `src/worker/services/inventory/remote.ts` – the HTTP client to the old app, its cache, `inventoryConfig` and
  everything only it needs.
- The switch in `src/worker/services/inventory/switchover.ts`: the flag `inventory_migrated` in `app_settings`,
  `inventoryMigratedAt`, `setMigratedStatement`, `setInventoryMigrated`, and `spoolSource` choosing between two
  sources. The import must no longer set a flag.
- With one implementation left, remove the abstraction that existed only to have two (`SpoolSource` and the
  indirection around it) where that makes the code simpler. The filament picker (`/api/filaments`), the spool
  photo and the deduction when a request is marked done use the local tables and the `IMAGES` bucket directly.
  Keep this behaviour: an inventory without any filament item answers `connected: false`, so the form offers its
  basic materials.
- `PUT /api/admin/inventory/status` goes. `GET /api/admin/inventory/status` stays in a reduced form: `counts`,
  `sequences`, `public_base_url`. Move what is left to a file whose name fits; `switchover.ts` should not survive.
- Configuration: `INVENTORY_URL`, `INVENTORY_API_TOKEN` and the service binding `INVENTORY` – out of
  `wrangler.jsonc`, `src/worker/env.ts`, `.dev.vars.example`, `vitest.config.ts` and anywhere else. Regenerate
  `worker-configuration.d.ts` with `npm run cf-typegen`. `PUBLIC_BASE_URL` and the two R2 buckets stay.
- The error code `inventory_unavailable` (502) and its catalog texts if nothing can throw it any more; likewise
  any message, schema or helper only the remote path used.

**Client**

- The data-transfer screen (More › Inventory › Data transfer, `/more/data-transfer`,
  `src/client/pages/inventory/DataTransferPage.tsx`) keeps the row counts and "import / restore from a file" with
  preview, confirmation and result. It loses the "source of the spool data" card and both switch buttons. Adjust
  title and texts so it reads as import and restore, in English and German.
- Remove the catalog entries (both languages), types, queries and logic that only the source display and the
  switch used. `en.ts` stays the source of truth; `de.ts` must satisfy its type.

**Tests**

- Remove the tests of the remote path and of the switch, including outbound stubs for the old app and the cache
  reset in `test/api/setup.ts`.
- Keep and adapt every test of behaviour that still exists: local spools for the picker, photo, deduction, import,
  export, access control, the reduced status. The access test that walks every inventory route from the OpenAPI
  document must still pass and cover every remaining route.

**Docs of the app** – already written for the target state. Align only these known gaps: the folder list in
`CLAUDE.md` (file names after the change), `.dev.vars.example` against the README, the error tables, and the shape
of the status endpoint in `docs/API.md` and `docs/AGENT.md`.

**One small thing in `src/worker/index.ts`:** the OpenAPI document's `info.version` is hard-coded `'1.0.0'`. Make
it follow `package.json` (2.0.0) if that is simple there, otherwise set it.

Files that still mention the mechanism (search terms `INVENTORY_URL`, `INVENTORY_API_TOKEN`, `inventory_migrated`,
`remote_configured`, `inventory_unavailable`): `.dev.vars.example`, `src/client/i18n/{de,en}.ts`,
`src/client/pages/inventory/DataTransferPage.tsx`, `src/shared/i18n/api/{de,en}.ts`,
`src/shared/inventory/schemas.ts`, `src/shared/schemas.ts`, `src/worker/env.ts`, `src/worker/lib/openapi.ts`,
`src/worker/routes/inventory/transfer.ts`, `src/worker/services/inventory/{remote,switchover}.ts`,
`test/api/filaments.test.ts`, `test/api/helpers.ts`, `test/api/inventory/{access,spools}.test.ts`,
`vitest.config.ts`, `worker-configuration.d.ts`, `wrangler.jsonc`.

## Done means

- A search of the tracked files for the terms above and for the service binding finds nothing.
- All four checks pass. Note how many tests were removed and why.
- The app was started once on a free port (not 5173 or 5174). As the seed admin (`Admin` / `1234` after
  `npm run db:reset`): the data-transfer screen looked at in English and German, and one import of a self-made
  export. As a friend (`Max` / `1111`): a request created with the filament picker.
- Committed in a few logical commits; `git status` clean.

## After this task

In this order; details in [MIGRATION.md](MIGRATION.md) and in the work packages AP-51 to AP-57:

1. **English for the rest of the repository information** of printing-queue-app, with an Opus subagent as the owner
   asked: the texts of the OpenAPI document, comments in configuration files and workflows, the description in
   `package.json`, and stale comments that cite the old app's `docs/PLAN.md` or "keep identical in both apps".
   Source-code comments stay German until the code around them is rewritten.
2. **Push, pull request, merge** (`feat/inventory-merge` → `main`, as a merge commit so the inventory's history is
   kept). The owner allowed pushing, merging and deploying without asking.
3. **Before the tag:** add `"language": "de"` to the GitHub variable `APP_CONFIG_JSON` of printing-queue-app,
   otherwise the live instance turns English.
4. **Tag `v2.0.0` on `main`** – the release workflow applies the migrations and deploys. A draft of the release
   notes is in the report of the docs stage; the gist: one app, bilingual, inventory for admins, import under Data
   transfer, admins' new PINs need 8 characters. To watch: the deployment token must be allowed to use the bucket
   `inventory-images`.
5. **Move the data:** export from the old app (`GET /api/export`), import into the new one
   (`POST /api/admin/inventory/import`), compare the counts, check photos and a few spools. The owner has handed
   over admin API tokens for both apps for this; they are not stored in any repo. Expected from the export taken on
   2026-12-14: 1 location, 10 categories, 32 items, all of them filament with a photo.
6. **Retire inventory-app:** its pull request #8 (redirect Worker, version 1.1.0) is open and green. Set the GitHub
   variable `MERGED_APP_URL` there, merge, tag `v1.1.0`, close its older documentation pull requests #5 and #7,
   archive the repository. Do not delete the bucket `inventory-images`.
7. **Here:** remove the `inventory-app` submodule, update MIGRATION.md (decision 9, "Way back", the sequence),
   README, CLAUDE.md and Dependabot, close AP-51 to AP-57, delete this file.

## Also open: issues with outdated wording

On 2026-12-14 the hardware changed: no Raspberry Pi, everything on the home server at the printer, an 8-inch HDMI
touch display, minimal Debian with cage and Ansible (see [DECISIONS.md](DECISIONS.md), "Hardware"). The documents
are updated; these issues still describe the Pi, the roles or the DSI display and need their text adjusted:
AP-01 (#2), AP-02 (#3), AP-13 (#9), AP-15 (#11), AP-30 (#20), AP-35 (#25), AP-36 (#26), AP-44 (#39), AP-45 (#40).
AP-45 also lacks the new display checks (orientation and touch mapping under cage, whether the display goes dark
when blanked, whether a USB port can power it) and "no text input on the panel". AP-13 lacks Ansible and the open
question whether the bridge runs under systemd or in containers.
