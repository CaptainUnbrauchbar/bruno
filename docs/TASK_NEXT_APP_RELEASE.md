# Task: next release of printing-queue-app (1.2.0)

Written on 2026-12-14 as a hand-over, because the usage limit stopped four agents mid-way. Work in small
increments: one pull request per item, each merged once its checks are green, and a short report after each
(the owner's wish). Everything below goes into one release at the end.

## State

- printing-queue-app is live as **v1.1.0** (the merged app; the former v2.0.0 was renumbered).
- English code comments, part 1 of 5 is merged (#8, client pages).
- Parts 2–5 were interrupted by the usage limit. Their **uncommitted** work is in Git worktrees of the work clone
  (`.work/printing-queue-app`), each on its own branch based on `main` at `d159232`:

  | Worktree | Branch | Area | Changed files |
  | --- | --- | --- | --- |
  | `.work/pq-worker-shared` | `chore/english-worker-shared` | `src/worker/**`, `src/shared/**` | 20 |
  | `.work/pq-client-core` | `chore/english-client-core` | `src/client/**` except `pages/` (incl. the UI catalogs) | 46 |
  | `.work/pq-tests` | `chore/english-tests` | `test/**` | 14 |
  | `.work/pq-rest` | `chore/english-rest` | scripts, `db/`, `public/`, config files, `.github/`, docs | 14 |

  Continue each where it stopped (do not discard the changes), then: all four checks, commit, rebase on `main`,
  pull request, merge.

### Rules for the English parts (the brief the agents had)

- Translate German comments (line, block, JSDoc, SQL/HTML/JSONC) to concise English; also non-product German
  text: log messages, developer error strings, test titles, script CLI output, placeholders.
- References to the former inventory app: rewrite to what the code does now, or drop. Keep one only where
  something of it still exists: the import accepts its export format (≤ 1.0.0, also its old weekly backups in the
  bucket), and the photo bucket `inventory-images` came from it.
- Must not change: behaviour, identifiers, API, stored values (`Sonstiges`, attribute keys like
  `nenngewicht_g`, unit `Stk`, file prefix `druckwarteschlange-`, seed names); the German catalogs
  `src/client/i18n/de.ts` and `src/shared/i18n/api/de.ts` (only their comments); assertions on German output;
  existing files in `migrations/`.
- Tests: obsolete tests that only compared the merged schema with the old app (`test/api/inventory/schema.test.ts`,
  `test/fixtures/inventory-migrations/`) may go if what matters stays covered; list each removed test.
- Docs: at most one short historical sentence about the former app in `README.md` and `CLAUDE.md`; condense
  "Coming from two apps" in `docs/DEPLOY.md` (keep the heading); `CLAUDE.md` must say comments are English.
- Checks from a path with an upper-case drive letter: `npm run format:check`, `typecheck`, `test` (497 tests
  unless obsolete ones are removed), `build`.

## New items from the owner (2026-12-14)

1. **Accent colour: a subtle blue** `oklch(62.3% 0.214 259.815)` – that is Tailwind's `blue-500`, so
   `accentColor: 'blue'` in `app.config.ts` (the live instance's `APP_CONFIG_JSON` does not override it). Run
   `npm run pwa-assets` afterwards; best done together with item 2.
2. **A custom app icon** that fits a 3D-printing app with a queue, and later printing through the backend (e.g. a
   printer or nozzle with a queue of stacked jobs). `public/icon.svg` is the source; the PNGs, favicon and
   maskable icon are generated (`npm run pwa-assets`). In the accent colour; readable at 64 px; maskable safe zone.
3. **Remove the inventory links from "More"** (`src/client/pages/MorePage.tsx`, `inventoryLinks`): categories,
   labels and the scanner are tabs of the inventory section already. Careful: today this list is the only way to
   **Import & restore** (`/more/data-transfer`) – give it a place in the inventory section first (e.g. an entry in
   the items page's header or on the categories tab), then remove the section. Update the docs that say
   "More › Inventory › Import & restore" (README, `docs/API.md`, `docs/DEPLOY.md`, CLAUDE.md).
4. **Swipe between tabs on the phone:** a horizontal swipe switches to the neighbouring tab, e.g. in the inventory
   swiping left goes from Items to Locations, and so on (`src/client/components/inventory/SectionNav.tsx` holds
   that tab row; check the other tab rows of the app too). Touch only, a clear horizontal threshold, no conflict
   with vertical scrolling, horizontally scrolling elements, text fields, sliders or the 3D preview; respects
   `prefers-reduced-motion`; unit tests for the gesture logic.
5. **New README screenshots in English** (`docs/screenshots/*.png`, today German). Take them last, after the
   colour and icon change, from a local instance with the seed data (`npm run db:reset`) in English, same eight
   views and sizes as now; update the alt texts if needed.

Then **release 1.2.0** (minor: new features), release notes in English. Afterwards delete this file.
