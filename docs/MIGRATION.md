# Merging inventory-app into printing-queue-app

Decided by the owner on 2026-12-13. The migration is coordinated from this repo; the detail decisions below are
taken here. Work packages: AP-50 to AP-57 (milestone "App merge").

> **Done on 2026-12-14.** printing-queue-app 1.1.0 is live with the inventory as an admin section, the data is
> imported (1 location, 10 categories, 32 items; IDs, photos and spools checked), the old address redirects
> (inventory-app 1.1.0) and the inventory-app repo is archived. The rest of this document is kept as the record of
> how it was done; [What happened](#what-happened) has the actual sequence.

## Target

One app instead of two: the repo and the Worker `printing-queue-app`, at the address it has today. The inventory
becomes a section of it that only admins can see and call. The main repo then has two submodules, one backend and
one frontend, and the nested submodule is gone.

## State of the two apps (2026-12-13)

Both apps are being converted to English and German by one agent each, on a branch `feat/mehrsprachigkeit`. The
two conversions share the same core (`src/shared/i18n/core.ts`, `src/client/i18n/store.ts`, byte-identical) and
the same design: typed catalogs per language, keys namespaced per feature, API errors translated on the server
from `Accept-Language`, a language setting on the account. That makes the catalogs mergeable as they are.

**The merge starts only after both conversions are on `main`** (in inventory-app that also means pull request #4,
on which its branch is based).

## Detail decisions

1. **Code with history.** The inventory code is brought into `printing-queue-app` with its Git history (subtree
   merge) and then moved into place, so `git log` and `git blame` keep working.
2. **Layout.** Inventory code lives in subfolders named `inventory`: `src/shared/inventory/`,
   `src/worker/routes/inventory/`, `src/worker/services/inventory/`, `src/client/pages/inventory/`,
   `src/client/components/inventory/`, `test/api/inventory/`, `test/unit/inventory/`. Building blocks both apps
   have (dialogs, form fields, shell, toasts, theme, token settings) exist once; the version of the printing queue
   stays and differences are ported into it.
3. **API under the admin prefix.** Every inventory endpoint moves under `/api/admin/inventory/…`. The printing
   queue already protects `/api/admin/*` with one rule, so nothing new can be forgotten. A test calls every
   inventory route as a non-admin and expects a refusal.

   | Today (inventory-app) | After the merge |
   | --- | --- |
   | `/api/items…`, `/api/locations…`, `/api/categories…` | `/api/admin/inventory/items…`, `…/locations…`, `…/categories…` |
   | `/api/images/:key` | `/api/admin/inventory/images/:key` |
   | `/api/export`, `/api/backups…` | part of the existing `/api/admin/export` and `/api/admin/backups…` |
   | `/api/auth/*`, `/api/tokens*` | the printing queue's own, unchanged |

   The narrow endpoint friends use to pick a filament (`/api/filaments` and the spool photo) stays and reads the
   database directly instead of calling the other app.
4. **One login.** The accounts of the printing queue. The shared inventory password, its sessions and the tables
   `app_password`, `account_settings` and the inventory variants of `login_attempts` and `api_tokens` are not
   carried over. Scripts and agents use a `pq_` token of an admin account. Admin accounts need a secret of at
   least 8 characters; friends keep their short PIN.
5. **One database.** The inventory tables `locations`, `categories` and `items` are added to the D1 database
   `printqueue` by a new migration, in their final form. The rows come over through the inventory app's own JSON
   export and a new import endpoint for admins that keeps IDs and timestamps. IDs must not change: printed QR
   labels and `jobs.spool_id` point to them. The import stays in the app as "restore from backup".

   What the import has to get right (checked against the export by the agent working in inventory-app):

   - **IDs are never reused.** The export carries every column of the three tables but not the AUTOINCREMENT
     high-water mark. If the newest items were deleted before the export, a plain insert would hand their IDs out
     again and an old label would open the wrong item. So after inserting, the import raises the counter of each
     table to at least 1,000 above the highest imported ID. If the file carries explicit counters (`sequences`),
     the higher value wins. The export is not changed for this.
   - **It replaces, it does not merge.** An import overwrites the three inventory tables as a whole, in one
     transaction, and asks for an explicit confirmation when they are not empty.
   - **Categories are linked by name**, case-insensitively. The built-in categories "Filament" and "Sonstiges" must
     exist afterwards; "Sonstiges" stays the stored value in both languages.
   - **Locations form a tree:** parents are inserted before their children.
   - Derived fields in the export (`path`, `depth`, counts, `location_path`, `is_low`) are ignored.
6. **Images stay where they are.** The existing R2 bucket `inventory-images` is bound to the merged Worker as a
   second bucket. No object is copied and the stored keys stay valid.
7. **Page addresses.** The inventory list moves from `/` to `/inventory`. All other inventory pages keep their
   paths (`/item/:id`, `/location/:id`, `/scan`, `/print-labels`, `/categories…`); none collides with a page of
   the printing queue. Printed QR labels therefore keep working in the in-app scanner.
8. **Languages.** The inventory catalogs move in under their own namespaces. Where both apps have the same
   namespace (`common`, `nav`, `login`, `more`, `tokens`), the printing queue's entries stay and missing ones are
   added.
9. **No switch-over flag.** *Superseded on 2026-12-14.* The first plan kept reading spools from the old app
   over HTTP until a flag was set by the import, and removed that integration one release later. The owner
   decided that the old app must become completely obsolete, so the switch and the whole HTTP integration were
   removed before the release: the merged app always uses its own tables. The JSON import stays as "Import &
   restore" – it brought the old data in and doubles as "restore from backup".
10. **The old address.** The last release of inventory-app is a redirect to the merged app, together with a
    service worker that unregisters itself and clears its caches – otherwise installed copies of the old PWA keep
    showing the old app from cache. After that the repo is archived.
11. **Backups and cron.** One weekly backup covers requests and inventory. The inventory's own cron entry is
    dropped; the printing queue already runs daily.

## What happened

All on 2026-12-14:

| Step | What |
| --- | --- |
| 0 | Both bilingual conversions on `main` (printing-queue-app #4, inventory-app #4 and #6) |
| 1 | Branch `feat/inventory-merge`: inventory code with its history (subtree), backend, UI, docs; then the HTTP integration and the switch removed (decision 9) and the remaining repo texts switched to English |
| 2 | printing-queue-app #5 merged as a merge commit; tag `v2.0.0` – the release workflow applied migration `0005_inventory` and deployed; on the owner's wish for small increments the release was renumbered right after to `v1.1.0` (#7, same code). `APP_CONFIG_JSON` got `"language": "de"` first, so the instance stays German |
| 3 | Data moved with the owner's admin API tokens: export from the old app, `POST /api/admin/inventory/import` into the merged one. Checked: counts 1/10/32 equal, all 32 items equal in ID, name, quantity and photo key, all 32 photos served, the filament picker lists the 32 spools with photos |
| 4 | inventory-app #8 merged, tag `v1.1.0`: pages redirect with 308 to the same path, the API answers 410, installed copies remove their service worker. Repo archived |
| 5 | Here: submodule `inventory-app` removed, docs updated, AP-51 to AP-57 closed |

Untouched and kept: the old D1 database `inventory` and the bucket `inventory-images`, which the merged app now
serves the photos from. The owner can delete the old database by hand once sure, and should revoke the two admin
API tokens that were handed over for the move.

## Way back

The old database is untouched. To go back, the old app's code (tag `v1.0.0` of inventory-app) can be deployed
again after un-archiving the repo; the merged app's inventory can be restored from any export or backup with the
import.

## Cloudflare: what is needed

No new permissions are expected:

- Deployments run through the existing release workflow of printing-queue-app.
- No data is moved with Wrangler; the rows travel through export and import inside the apps, the images stay in
  their bucket.

To be confirmed at the first deployment: the API token stored in the printing-queue-app repo must be allowed to
use the bucket `inventory-images`. If that token is limited to single buckets, the deployment fails with a clear
message and the token needs that bucket added.

Confirmed at the release: the token may use the bucket; the deployment bound it without complaint.

Pull requests were merged by the umbrella session once their checks were green (the owner's go-ahead of
2026-12-13), and it pushed and released once the work was finished and verified (go-ahead of 2026-12-14). The
data move used admin API tokens the owner handed over. What stays with the owner: deleting the old database and
the old secrets and tokens.

## What changes for scripts and agents

| | Before | After |
| --- | --- | --- |
| Address | the inventory app's own | the printing queue's |
| Token | `inv_…` | `pq_…` of an admin account |
| Paths | `/api/items…` | `/api/admin/inventory/items…` |
| Docs | `inventory-app/docs/AGENT.md`, `API.md` | merged into the printing queue's |

## Details settled during the work

- **Admin secret:** the forms tell admins about the 8 characters and check them; the login screen itself is
  unchanged and takes letters as well as digits. A user who is promoted to admin needs a new secret in the same
  step.
- **Navigation:** friends keep three entries (My jobs, New, More). Admins have five: Queue, Mine, Inventory, Users,
  More. Inside the inventory a row of tabs leads to items, locations, scan, categories and labels. The printer
  section will need a place; moving Users under More is the obvious way.
- **Offline:** the old inventory app could be opened without a connection. To keep that for admins without
  changing what friends see, an admin's last sign-in status is remembered on the device and used only when the
  server gives no answer.
- **What friends download:** the inventory screens are separate chunks that are left out of the precache; an
  admin's device fetches them in the background.
- **"Not empty" for the import:** untouched starter categories do not count as data, so the first import needs no
  extra confirmation.
