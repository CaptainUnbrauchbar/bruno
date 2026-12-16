# Design: "Konsole"

The visual design of the project's user interfaces: the app (`printing-queue-app`: requests for friends, the admin
area with queue, printer and inventory) and the touch panel at the printer (`bonzai-backend`). Approved by the owner
on 2026-12-16; it follows "Werkbank" (2026-12-15) with the same colours and layout and a new face, new texts and
plainer shapes. Every new screen follows this document; a deliberate change to it is a change here first.

- **Draft:** a design canvas in the owner's claude.ai account,
  <https://claude.ai/artifact/J1eKmKuAR1QewKfSE8j73c> (private to the owner). A copy of its files is in
  [design/canvas](design/canvas): one `.dc.html` file per screen and [konsole.css](design/canvas/assets/konsole.css),
  the tokens and building blocks in plain CSS. "Werkbank" is in the canvas' version history and in the git history.
- **Screenshots:** [design/screens](design/screens), made from the copy with
  [design/render.mjs](design/render.mjs) (headless Chrome), the way the canvas shows them.
- **Open work:** the to-do items `ui-redesign-konsole` and `ui-werkbank-bridge-screens`.

## The idea

Plain like a console application on Debian: one monospaced face, boxes with hairlines, states in brackets and texts
as short as a status line. Calm, technical, made for one printer and a handful of friends.

- **One face.** Every text is set in the same monospaced face; hierarchy comes from size and weight only.
- **Stone, ink, one accent.** A stone-grey ground, dark ink for text, and the accent (rust orange) only for what is
  running right now or is meant to be pressed. At most one accent button per screen.
- **States as in a boot log.** A state is a lowercase word in square brackets: `[wartet]`, `[druckt]`,
  `[abholbereit]`. While something runs, a block cursor blinks behind it.
- **Boxes, not cards.** Square corners, 1 px hairlines, no shadows, no gradients, no emoji. A button is a box with a
  word in it.
- **Short texts.** Facts in a line, no greetings, no sentences where a fragment says it (see [Texts](#texts)).
- **Kept from "Werkbank":** the place of a request in large figures on the left of its card, progress drawn as
  blocks that stack up, a filament drawn as a spool in its own colour.

![Foundations, dark](design/screens/00-foundations-dark.png)

## Colour

Unchanged from "Werkbank". Light is the stone palette, dark the green-black palette. Both modes are first-class; the
app follows the system setting and the user's choice, the touch panel is always dark.

| Role | Light | Dark | Used for |
| --- | --- | --- | --- |
| Ground | `#EEEEEB` | `#161C1A` | page background |
| Surface | `#FAFAF8` | `#1F2725` | boxes, fields, bars |
| Sunken | `#E4E4E0` | `#131816` | tracks, inset values, segmented controls |
| Line | `#D5D5CF` | `#2F3936` | hairline borders, dividers |
| Line, strong | `#B4B4AD` | `#4A5652` | field borders, table head rule, empty slots |
| Ink | `#1C1D1F` | `#E3E2DA` | text |
| Ink, second | `#45474B` | `#C4C5BD` | secondary text, waiting status |
| Muted | `#5F6066` | `#9AA29E` | hints, labels, the brackets of a state |
| Accent | `#C2501B` | `#C2501B` | primary button, printing status, the navigation cursor, place number |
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

One face: [JetBrains Mono](https://fonts.google.com/specimen/JetBrains+Mono) (SIL Open Font License), with
`'DejaVu Sans Mono', ui-monospace, Menlo, Consolas, monospace` behind it. The app ships it itself (no font CDN at run
time: it works offline and sends nobody's address to a third party). Ligatures are off, figures are tabular.

| Role | Size | Weight |
| --- | --- | --- |
| Page title | 22 px (phone), 24 px (desktop), 34 px on the touch panel | 700 |
| Section title | 16–18 px | 700 |
| Text, controls | 14 px; inputs 16 px (no zoom on iOS) | 400, 500 for controls |
| Labels, hints, facts in lists | 12–13 px | 400 |
| States | 12 px | 500 |
| Place number | 26 px in a card, 42 px in the job detail | 700 |

- The face is wider than a proportional one: sizes are a step smaller than in "Werkbank", and a line holds about
  45 characters on the phone.
- No capitals for emphasis, no letter spacing, no italics. Labels are in sentence case.

## Texts

Texts are part of the design. They read like the output of a good command-line tool: short, factual, calm.

- **Facts before sentences.** A line of facts separated by " · " where it is a list of facts: `2 vor dir · 5 Stk ·
  PLA`. A sentence only where something must be explained, and then one.
- **No talk.** No greetings, no "bitte", no exclamation marks, no ellipsis, no questions where a label does
  (`Spätester Termin`, not "Bis wann brauchst du es spätestens?"). The app says "du" where it addresses someone.
- **States** are one lowercase word: `wartet`, `druckt`, `abholbereit`, `abgeholt`, `abgelehnt`, `frei`, `fertig`,
  `live`, `verbunden`, `geprüft`; in English `queued`, `printing`, `ready`, `picked up`, `rejected`, `idle`, `done`,
  `live`, `connected`, `checked`. Further facts stand outside the brackets: `[druckt] noch 1 h 20 min`.
- **Units** with a space: `38 g`, `245 °C`, `1 h 20 min`, `5 Stk`, `64 %`; dates short: `20.12.`, `bis heute`.
- **Hints** say what to do in one line, not why: `Antippen wählt das Material.`
- **Back links** carry an arrow and the target: `← Meine Aufträge`.

| Before ("Werkbank") | Now |
| --- | --- |
| Ein Auftrag ist fertig und liegt zur Abholung bereit. | 1 Auftrag abholbereit: Konzerttickets |
| Hallo Max · 3 offen | Max · 3 offen · 2 im Archiv |
| 2 Aufträge vor dir, einer wird gerade gedruckt. | 2 vor dir, 1 davon im Druck |
| Was soll gedruckt werden? | Auftrag |
| Bis wann brauchst du es spätestens? | Spätester Termin |
| WIRD GEDRUCKT · NOCH 1 H 20 MIN | [druckt] noch 1 h 20 min |
| Keine Ahnung | weiß nicht |

## Shape, space and touch

- Square corners everywhere; the only round things are spools (they are round) and the avatar's initial.
- Borders are 1 px hairlines; a selected thing is inverted (ink ground, surface text) or gets a 1 px border in the
  accent. No shadows.
- Spacing steps of 4 px; phone screens have 16 px side margins, desktop pages 40 px.
- Every control is at least 44 px high on the phone (chips included), 40 px for small buttons on the desktop; on the
  touch panel 60 px and more, the main actions 76–96 px.
- Focus: a 2 px accent outline, offset by 2 px, on everything that can be focused.

## Building blocks

The reference implementation of each is in [konsole.css](design/canvas/assets/konsole.css).

- **Buttons:** a box with one word or a short phrase, no icon (icon-only buttons keep their icon and an
  `aria-label`). Primary (accent, one per screen), ink (dark, the main action where the accent is taken, e.g. "New
  item"), line (outlined), tonal (accent soft, quick actions in lists such as "Start print"), ghost, danger (outlined
  red). They press down by 1 px.
- **State:** the word in the state's colour between muted brackets, 12 px, weight 500. Colours: waiting = ink second,
  printing = accent (with the blinking cursor), ready = ready green, picked up = muted, rejected = red, warning =
  warning.
- **Job card:** a box with a column on the left (64–76 px, a 1 px line between). The column shows the place ("Platz /
  03 / von 4"), the build plate filling with blocks while printing, or a check when ready. The body shows the state,
  the title, the facts of the request and, for admins, the quick action. Archived requests are plain rows.
- **Build plate and progress bar:** the plate fills with accent lines while a request prints (without a figure for
  friends, who do not see the printer); the bar is a sunken track filled with accent blocks. Large versions of both
  are on the printer view and the panel.
- **Spool:** a ring in the filament's colour with a hub; an empty slot is a sunken ring with a dashed box around it.
- **Fill bar:** remaining stock of a spool, square, 6 px; red below the minimum.
- **Chips** for single choices in a row (material, colour, filters; the selected chip is inverted), **segmented
  control** for exclusive modes (status filter on the desktop, print speed; the selected segment is inverted),
  **radio tiles** for the printer in the form.
- **Section titles:** bold in ink, with the count beside it in muted figures (`Offen 3`).
- **Navigation:** on the desktop a dark rail on the left (app name, the "New job" button, the sections, the user at
  the bottom); on the phone a dark tab bar, text only. The current entry is bold with an accent `>` before it (rail)
  or an accent line above it (tab bar). Counts sit in a square accent badge, the printer entry carries the progress
  (rail) or a small accent square (tab bar).
- **Camera frame:** 16:9 (4:3 for the plate check), a `[live]` state at the top left, full screen and snapshot
  buttons at the bottom right, on a dark ground.
- **Cost comparison** (job form): directly above the submit button, the same part in each material with a bar and a
  price, the chosen material highlighted; a tap on a row chooses that material. Next to the submit button the
  estimate for the chosen material and the place the request will get.
- **Icons:** Lucide, 1.75 px stroke with square ends, 18 px (16 px small, 24 px large), only where there is no word:
  icon-only buttons, file and item rows, the checks of a job. Two pictograms of our own: the **3D printer** (a
  housing on a base, the toolhead on the gantry, the bed with a part) for the printer and 3D printing; the **logo
  mark** (three layer lines on an accent square). Paper printing gets a plain document icon, never a printer symbol.

```html
<!-- 3D printer pictogram, 24 × 24, stroke: currentColor -->
<path d="M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16" /><path d="M2.5 21h19" /><path d="M4 7.5h16" />
<path d="M10.5 7.5h3l-.5 2.5h-2z" /><path d="M12 10v1" /><path d="M7 17.5h10" /><path d="M9.5 17.5v-3.5h5v3.5" />
<!-- logo mark, 32 × 32 -->
<rect width="32" height="32" fill="accent" /><path d="M9 21.5h14M9 16.5h14M11.5 11.5h9" stroke="#fff"
  stroke-width="2.6" stroke-linecap="square" />
```

## Motion

Only where something is live: the cursor behind a running state blinks (1.1 s, in steps), the build plate in a
friend's card grows in steps (4 s), buttons press down. Nothing moves on scroll. With reduced motion everything
stands still.

## Screens

The screens show German text, the owner's language; the app has every text in English and German. The sample data is
invented, with the names of the app's seed data.

| Screen | Notes |
| --- | --- |
| [Sign-in](design/screens/10-sign-in.png) | Scan lines behind the app name; name, PIN, sign in. |
| [My jobs](design/screens/11-my-jobs.png) | Both printers at a glance, the ready notice, open requests as job cards, the archive as rows. |
| [New job](design/screens/12-new-job.png) | Printer tiles, the material with its properties, colours as spools; the cost comparison and the place above the submit button. |
| [Job detail](design/screens/13-job-detail.png) | The large card, the steps of a request, details, files, history with messages. |
| [Admin: queue](design/screens/20-admin-queue.png) | One lane per printer, quick actions in the cards. |
| [Admin: printer](design/screens/21-admin-printer.png) | Status, progress, temperatures, controls, camera, AMS, the next files with their pre-flight check, energy. |
| [Admin: inventory](design/screens/22-admin-inventory.png) | A table on the desktop: spools with fill bars, parts with their count, low stock in red. |
| [Admin: queue, phone](design/screens/30-admin-queue-phone.png) | The printing card carries the live camera image and leads to the printer. |
| [Admin: printer, phone](design/screens/31-admin-printer-phone.png) | The camera at full width on top, then progress, controls, AMS, next files. |
| [Admin: plate clearance, phone](design/screens/32-admin-plate-clearance-phone.png) | Live image of the plate, an explicit "seen it" check, then "Plate is clear". |
| [Admin: inventory, phone](design/screens/33-admin-inventory-phone.png) | The inventory as a list. |
| [Panel: printing](design/screens/40-panel-printing.png) | 1280 × 800, dark, no text input: progress, temperatures, pause and cancel (hold), AMS, the next job. |
| [Panel: plate clearance](design/screens/41-panel-plate-clearance.png) | The safety gate: the large "Plate is clear" button, the checks of the next job. |
| [Foundations, light](design/screens/00-foundations-light.png) | The same foundations in the light mode. |

## Implementation

- **App** (`printing-queue-app`): the tokens live in its stylesheet as CSS variables for both modes, the face comes
  from npm (`@fontsource-variable/jetbrains-mono`), the building blocks are its component classes and React
  components, the texts are its catalogs (`en.ts`, `de.ts`). "Konsole" is on main since printing-queue-app #49
  (look), #50 (no icons in text buttons and the navigation) and #51 (texts), not released yet: v1.3.1 still shows
  "Werkbank". The inventory's texts follow later (`ui-redesign-konsole`). Screens that need the bridge (printer,
  AMS, camera, plate clearance) follow when the bridge offers them (`ui-werkbank-bridge-screens`).
- **Touch panel** (`bonzai-backend`): built with the bridge, from the same tokens in their dark values.
