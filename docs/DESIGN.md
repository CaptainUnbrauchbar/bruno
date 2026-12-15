# Design: "Werkbank"

The visual design of the project's user interfaces: the app (`printing-queue-app`: requests for friends, the admin
area with queue, printer and inventory) and the touch panel at the printer (`bonzai-backend`). Approved by the owner
on 2026-12-15. Every new screen follows this document; a deliberate change to it is a change here first.

- **Draft:** a design canvas in the owner's claude.ai account,
  <https://claude.ai/artifact/J1eKmKuAR1QewKfSE8j73c> (private to the owner). A copy of its files is in
  [design/canvas](design/canvas): one `.dc.html` file per screen and [werkbank.css](design/canvas/assets/werkbank.css),
  the tokens and building blocks in plain CSS.
- **Screenshots:** [design/screens](design/screens), made from the copy with
  [design/render.mjs](design/render.mjs) (headless Chrome), the way the canvas shows them.
- **Open work:** the to-do item `ui-redesign-werkbank`.

## The idea

A workshop, not a dashboard: calm, a little technical, made for one printer and a handful of friends.

- **Stone, ink, one accent.** A stone-grey ground, dark ink for text, and the accent (rust orange) only for what is
  running right now or is meant to be pressed. At most one accent button per screen.
- **Requests are queue tickets.** Each request is a ticket with a perforated stub on the left that carries its place
  in large figures ("Place 03 of 4"), like the number from a ticket machine. It is the one detail that gives the app
  its character, and it shows a friend's most important information.
- **Status as machine lights.** A small dot and a short word in capitals: waiting, printing (the dot pulses), ready,
  picked up, rejected.
- **Progress in layers.** Progress bars and the build plate in the ticket stub are made of stacked lines, as a print
  grows layer by layer.
- **Filament as spools.** A filament is drawn as a spool in its own colour: in the form, the AMS and the inventory.
- **Little decoration.** Flat surfaces with hairline borders, no shadows, no gradients, no emoji. Figures and labels
  in a monospaced face; everything else stays quiet.

![Foundations, dark](design/screens/00-foundations-dark.png)

## Colour

Light is the stone palette, dark the green-black palette. Both modes are first-class; the app follows the system
setting and the user's choice, the touch panel is always dark.

| Role | Light | Dark | Used for |
| --- | --- | --- | --- |
| Ground | `#EEEEEB` | `#161C1A` | page background |
| Surface | `#FAFAF8` | `#1F2725` | cards, fields, bars |
| Sunken | `#E4E4E0` | `#131816` | tracks, inset values, segmented controls |
| Line | `#D5D5CF` | `#2F3936` | hairline borders, dividers |
| Line, strong | `#B4B4AD` | `#4A5652` | field borders, perforation, empty slots |
| Ink | `#1C1D1F` | `#E3E2DA` | text |
| Ink, second | `#45474B` | `#C4C5BD` | secondary text, waiting status |
| Muted | `#5F6066` | `#9AA29E` | hints, labels |
| Accent | `#C2501B` | `#C2501B` | primary button, printing status, active navigation, place number |
| Accent text | accent mixed 80 % with black | accent mixed 55 % with white | accent as text and figures |
| Accent soft | accent at 13 % on surface | accent at 24 % on surface | tonal buttons, active AMS slot, unread messages |
| Ready | `#276B44` | `#8FD0AE` | ready for pickup, checks passed |
| Warning | `#8A5A00` | `#E3B55B` | due soon, pre-flight warnings |
| Rejected / danger | `#B3261E` | `#F2A49C` | rejected, overdue, low stock, cancel |
| Rail | `#1C1D1F` | `#101513` | navigation rail (desktop) and tab bar (phone), dark in both modes |

- The accent stays configurable (`accentColor` in the app's configuration); rust is the default of the design. The
  "accent text" and "accent soft" shades are derived from it, so any accent works.
- Text meets 4.5:1 against its ground in both modes, labels included; the shades above were chosen for that. Colours
  that must be told apart also differ in lightness.

## Type

| Face | Role | Weights |
| --- | --- | --- |
| [Sora](https://fonts.google.com/specimen/Sora) | headings, the app name | 600 |
| [Figtree](https://fonts.google.com/specimen/Figtree) | text and controls | 400, 500, 600 |
| [Martian Mono](https://fonts.google.com/specimen/Martian+Mono) at 87.5 % width | figures, labels, status, IDs, times, temperatures, grams | 400–600 |

- All three are under the SIL Open Font License. The app ships them itself (no font CDN at run time: it works offline
  and sends nobody's address to a third party).
- Sizes: page titles 28 px (phone) and 32 px (desktop), section titles 18–19 px, text 15–16 px, hints 13 px, labels
  11 px in capitals with 0.07 em letter spacing. The place number in a ticket: 24–30 px, in the job detail 42 px.
- Figures use tabular digits.

## Shape, space and touch

- Radii: 8 px for buttons and fields, 10 px for cards and tickets, 14 px for the panel's cards, round for chips.
- Borders are 1 px hairlines; a selected thing gets a 2 px border in ink or accent. No shadows.
- Spacing steps of 4 px; phone screens have 16 px side margins, desktop pages 40 px.
- Every control is at least 44 px high on the phone (chips included), 40 px for small buttons on the desktop; on the
  touch panel 60 px and more, the main actions 76–96 px.
- Focus: a 2 px accent outline, offset by 2 px, on everything that can be focused.

## Building blocks

The reference implementation of each is in [werkbank.css](design/canvas/assets/werkbank.css).

- **Buttons:** primary (accent, one per screen), ink (dark, the main action where accent is taken, e.g. "New item"),
  line (outlined), tonal (accent soft, quick actions in lists such as "Start print"), ghost, danger (outlined red).
  They press down by 1 px.
- **Status light:** dot plus label in the monospaced face. Colours: waiting = ink second, printing = accent (pulses),
  ready = ready green, picked up = muted, rejected = red.
- **Queue ticket:** a card with a stub (64–96 px wide) behind a dashed perforation with two notches. The stub shows
  the place ("Place 03 of 4"), a build plate filling with layers while printing, or a check when ready. The body
  shows status light, title, the facts of the request and, for admins, the quick action. Archived requests are plain
  rows, not tickets.
- **Build plate and layer bar:** the stub's plate fills with accent lines while a request prints (without a figure
  for friends, who do not see the printer); the bar is a track with accent segments. Large versions of both are on
  the printer view and the panel.
- **Spool:** a ring in the filament's colour with a hub; dashed and empty for an empty slot.
- **Fill bar:** remaining stock of a spool; red below the minimum.
- **Chips** for single choices in a row (material, colour, filters; the selected chip is ink), **segmented control**
  for exclusive modes (status filter on the desktop, print speed), **radio tiles** for the printer in the form.
- **Navigation:** on the desktop a dark rail on the left (app name, the "New job" button, the sections, the user at
  the bottom); on the phone a dark tab bar. The active entry has an accent mark, counts sit in an accent badge, the
  printer entry carries a live dot and the progress.
- **Camera frame:** 16:9 (4:3 for the plate check), a "Live" light at the top left, full screen and snapshot buttons
  at the bottom right, on a dark ground.
- **Cost comparison** (job form): directly above the submit button, the same part in each material with a bar and a
  price, the chosen material highlighted; a tap on a row chooses that material. Next to the submit button the
  estimate for the chosen material and the place the request will get.
- **Icons:** Lucide, 1.75 px stroke, 20 px (16 px small, 26 px large). Two pictograms of our own: the **3D printer**
  (a housing on a base, the toolhead on the gantry, the bed with a part) for the printer, 3D printing and the
  printing status; the **logo mark** (three layer lines on an accent square). Paper printing is secondary: it gets a
  plain document icon, never a printer symbol.

```html
<!-- 3D printer pictogram, 24 × 24, stroke: currentColor -->
<path d="M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16" /><path d="M2.5 21h19" /><path d="M4 7.5h16" />
<path d="M10.5 7.5h3l-.5 2.5h-2z" /><path d="M12 10v1" /><path d="M7 17.5h10" /><path d="M9.5 17.5v-3.5h5v3.5" />
<!-- logo mark, 32 × 32 -->
<rect width="32" height="32" rx="8" fill="accent" /><path d="M9 21.5h14M9 16.5h14M11.5 11.5h9" stroke="#fff"
  stroke-width="2.6" stroke-linecap="round" />
```

## Motion

Only where something is live: the printing light pulses (1.6 s), the build plate in a friend's ticket grows in steps
(4 s), buttons press down. Nothing moves on scroll. With reduced motion everything stands still.

## Screens

The screens show German text, the owner's language; the app has every text in English and German. The sample data is
invented, with the names of the app's seed data.

| Screen | Notes |
| --- | --- |
| [Sign-in](design/screens/10-sign-in.png) | Layer lines behind the app name; name, PIN, sign in. |
| [My jobs](design/screens/11-my-jobs.png) | Both printers at a glance, the ready notice, open requests as tickets, the archive as rows. |
| [New job](design/screens/12-new-job.png) | Printer tiles, the material with its properties, colours as spools; the cost comparison and the place above the submit button. |
| [Job detail](design/screens/13-job-detail.png) | The large ticket, the steps of a request, details, files, history with messages. |
| [Admin: queue](design/screens/20-admin-queue.png) | One lane per printer, quick actions in the tickets. |
| [Admin: printer](design/screens/21-admin-printer.png) | Status, progress, temperatures, controls, camera, AMS, the next files with their pre-flight check, energy. |
| [Admin: inventory](design/screens/22-admin-inventory.png) | A table on the desktop: spools with fill bars, parts with their count, low stock in red. |
| [Admin: queue, phone](design/screens/30-admin-queue-phone.png) | The printing ticket carries the live camera image and leads to the printer. |
| [Admin: printer, phone](design/screens/31-admin-printer-phone.png) | The camera at full width on top, then progress, controls, AMS, next files. |
| [Admin: plate clearance, phone](design/screens/32-admin-plate-clearance-phone.png) | Live image of the plate, an explicit "I have seen it" check, then "Plate is clear". |
| [Admin: inventory, phone](design/screens/33-admin-inventory-phone.png) | The inventory as a list. |
| [Panel: printing](design/screens/40-panel-printing.png) | 1280 × 800, dark, no text input: progress, temperatures, pause and cancel (hold), AMS, the next job. |
| [Panel: plate clearance](design/screens/41-panel-plate-clearance.png) | The safety gate: the large "Plate is clear" button, the checks of the next job. |
| [Foundations, light](design/screens/00-foundations-light.png) | The same foundations in the light mode. |

## Implementation

- **App** (`printing-queue-app`): the tokens live in its stylesheet as CSS variables for both modes, the fonts come
  from npm (`@fontsource`), the building blocks are its component classes and React components. Screens that need
  the bridge (printer, AMS, camera, plate clearance) follow when the bridge offers them; until then the app adopts
  the look of the screens it has. Live since v1.3.1 (printing-queue-app #38 to #46), with a sign-in page whose
  texts an instance can set (`loginTitle`, `loginTagline`, `loginFooter`).
- **Touch panel** (`bonzai-backend`): built with the bridge, from the same tokens in their dark values.
