# Design: "Konsole" in the OrcaSlicer look

The visual design of the project's user interfaces: the app (`bruno-workshop`: requests for friends, the admin
area with queue, printer and inventory), the touch panel at the printer and the device page of the bridge
(`bruno-bridge`, shown in OrcaSlicer's Device tab). Every new screen follows this document; a deliberate change to
it is a change here first.

**Decision of 2026-12-17:** the owner approved *variant A, "OrcaSlicer look with Konsole states"*. The layout and the
short console-style texts of "Konsole" (approved 2026-12-16, after "Werkbank" of 2026-12-15) stay. Colours, typefaces
and the design language move to OrcaSlicer's, in light and dark, so that the app, the panel and the device page look
like one family with the slicer.

- **Draft:** a design canvas in the owner's claude.ai account, <https://claude.ai/artifact/TEEjkejFcVdCvkTQKhwHKt>
  (private to the owner): rationale, tokens light and dark, printer and queue screens, the device page in a suggested
  slicer window, variants. The earlier "Konsole" canvas, <https://claude.ai/artifact/J1eKmKuAR1QewKfSE8j73c>, is in its
  version history and in the git history of this file.
- **Screens:** [design/screens](design/screens), made with [design/render.mjs](design/render.mjs) (headless Chrome)
  from the canvas copy in [design/canvas](design/canvas): one `.dc.html` file per screen and
  [orca.css](design/canvas/assets/orca.css), the tokens and building blocks in plain CSS. See [Screens](#screens).
- **State (2026-12-18):** variant A is built in the app (since v1.5.0), the device page (live in OrcaSlicer's Device
  tab; `orca-device-tab-page` done, follow-up `device-camera-live-badge-red`) and the touch panel
  (`touch-panel-layout` done; next `panel-spool-dialogs`). `ui-design-like-orcaslicer`, `ui-redesign-konsole` and
  `ui-werkbank-bridge-screens` are closed.

## The idea

Konsole's character in OrcaSlicer's clothes: neutral greys instead of stone and green-black, OrcaSlicer's teal
instead of rust, a proportional face for the interface with monospace kept for what is machine data, small rounded
corners instead of square boxes. Calm, technical, made for one printer and a handful of friends.

- **Orca's greys, Orca's teal.** Flat grey surfaces with hairlines and one accent, the teal, only for what runs right
  now or is meant to be pressed. At most one filled primary button per screen.
- **Two faces, each with a job.** Inter for every text and control; JetBrains Mono only for figures, codes and the
  bracket states.
- **States as in a boot log.** A state is a lowercase word in square brackets: `[wartet]`, `[druckt]`,
  `[abholbereit]`. While something runs, a block cursor blinks behind it.
- **Flat boxes.** 1 px hairlines, radii of 4, 6 and 8 px as in OrcaSlicer's widgets, no shadows, no gradients, no
  emoji.
- **Short texts.** Facts in a line, no greetings, no sentences where a fragment says it (see [Texts](#texts)).
- **Kept from "Werkbank" and "Konsole":** the place of a request in large figures on the left of its card, a filament
  drawn as a spool in its own colour, the build plate that fills with layer lines.

Variants considered (the design brief's gate), seen on [design/variants.png](design/variants.png):

| | Variant | Gains | Costs |
| --- | --- | --- | --- |
| A (chosen) | Orca colours, radii and density; Inter for the interface; Mono for figures, codes, bracket states | Looks like one family with Orca; keeps the bracket states and mono figures the owner likes | Two faces instead of one; more CSS changes |
| B (runner-up) | Konsole as it was (all mono, square), only Orca colours | Smallest change: swap token values | Next to Orca's proportional interface it reads like a terminal inside the window |
| C (dropped) | Full Orca: Inter everywhere, pill badges, no brackets | Closest to Orca | Loses what the owner likes about Konsole |

A is the only variant that changes what makes the app look foreign next to Orca (colour, face, corners) while
keeping the app's own signature.

![Foundations, dark](design/screens/00-foundations-dark.png)

## Colour

Both modes are first-class; the app follows the system setting and the user's choice, the touch panel is always dark,
the device page follows OrcaSlicer's theme (see [Device page](#device-page)). Sources: OrcaSlicer's dark-mode colour
map and widget colours (`StateColor.cpp`, `Button.cpp`, `SwitchButton.cpp`, `GUI_App.cpp`, `WebViewHostDialog.cpp` on
GitHub `OrcaSlicer/OrcaSlicer`, main) and the theme of its own web dialogs (`resources/web/dialog/css/theme.css`,
`resources/web/homepage/css/dark.css` of the installed 2.5.4). Only values and principles are taken over (see
[Licences](#licences)).

| Role | Light | Dark | Used for |
| --- | --- | --- | --- |
| Ground | `#F1F1F1` | `#242428` | page background |
| Surface | `#FFFFFF` | `#2D2D31` | cards, fields; OrcaSlicer's window colour |
| Raised | `#EEEEEF` | `#36363B` | hover rows, ghost hover |
| Sunken | `#F3F3F4` | `#26262A` | inset values, tracks behind segments |
| Line | `#DBDBDB` | `#3E3E45` | card hairlines, dividers |
| Line, strong | `#ACACAC` | `#65656A` | dashed empty slots, radius samples |
| Field | `#8F8F94` | `#7A7A81` | input borders (3.2:1 on the surface) |
| Ink | `#262E30` | `#EFEFF0` | text |
| Ink, second | `#4A5356` | `#B3B3B5` | secondary text, waiting state |
| Muted | `#6B6B6B` | `#A3A3A8` | labels, hints, the brackets of a state |
| Accent | `#00786F` | `#00675B` | filled primary, selected segment (white text 5.4:1 / 6.8:1) |
| Accent, hover | `#005F5A` | `#008172` | hover of a filled primary |
| Accent text | `#00695C` | `#4DB6AC` | the accent as text and figures |
| Mark | `#009689` | `#009689` | progress fill, focus ring, selected border, toggle on, tab underline (non-text only) |
| Focus | `#009689` | `#26A69A` | the 2 px focus outline |
| Accent soft | `#E0F2EF` | `#223C3C` | tonal buttons, active AMS slot, selected chip |
| Ready / ok | `#137333` | `#37C871` | ready, done, checks passed |
| Warning | `#A15C00` | `#F0B45A` | paused, due soon, plate occupied |
| Rejected / danger | `#B42318` | `#FF7B72` | rejected, failed, low stock, cancel; filled danger button `#B42318` in both |
| Soft tints | ok `#E3F1E7`, warn `#F8EEDF`, bad `#F8E5E3` | ok `#263A2E`, warn `#3D3426`, bad `#40292A` | badges, notices |
| Button | `#DFDFDF` (hover `#D4D4D4`) | `#3E3E45` (hover `#4D4D54`) | secondary button; OrcaSlicer's regular button |
| Track | `#DFDFDF` | `#3E3E45` | progress and toggle track |
| Rail | `#3B4446` (active `#4B5659`) | `#1B1B1E` (active `#2C2C31`) | navigation rail and tab bar, dark in both modes |
| Rail text | `#FFFFFF`, muted `#C4C8C9` | `#EFEFF0`, muted `#B3B3B5` | |
| Rail accent / mark | `#80DBD1` / `#26A69A` | `#4DB6AC` / `#26A69A` | figures on the rail / the active-entry bar |
| Rail states | ok `#62E294`, warn `#F5C470`, bad `#FFBAB4` | ok `#37C871`, warn `#F0B45A`, bad `#FF7B72` | state words and counts on the rail; light values lighter than the page's so they keep 4.5:1 on the active entry |

- **One accent: OrcaSlicer's teal.** Orca's `#009688` carries white text at only 3.7:1, so filled controls use the
  next darker step (`#00786F` light, Orca's own `#00675B` dark) and `#009689` stays for non-text marks (progress,
  focus, selection, toggles, the active tab and rail entry), where 3:1 suffices. The Tailwind palette's `teal` gives
  exactly these steps (600 = `#009689`, 700 = `#00786F`, 800 = `#005F5A`), so `accentColor` stays configurable in
  the app; the default changes from `orange` to `teal`.
- **The accent belongs to what runs or is meant to be pressed;** at most one filled primary per screen.
- **States:** waiting = ink second, printing = accent text (with the blinking cursor), paused = warning, ready/done
  = ok, picked up/offline = muted, rejected/failed = danger, plate occupied = warning. Printing (teal) and ready
  (green) have similar lightness: the word is always written, so colour is never the only cue; the job card adds the
  plate (printing) or a check (ready) in its stub.
- **OrcaSlicer's secondary orange** (`#FF6F00` / `#D15B00`) is not used: it would clash with the warning colour.
- **Rail and tab bar stay dark in both modes.**

### Contrast (WCAG AA, computed, sRGB relative luminance)

| Pair | Light | Dark |
| --- | --- | --- |
| Ink on surface | 13.9 | 11.9 |
| Muted on ground / surface | 4.7 / 5.3 | 6.2 / 5.5 |
| Muted on raised (hover row) | – | 4.8 |
| White on accent | 5.4 | 6.8 (hover 4.8) |
| Accent text on surface / on accent soft | 6.6 / 5.7 | 5.6 / 4.8 |
| ok / warning / danger on surface | 6.0 / 5.2 / 6.6 | 6.3 / 7.4 / 5.4 |
| ok / warning / danger on their soft tint | 5.1 / 4.5 / 5.4 | 5.6 / 6.6 / 5.3 |
| Ink on secondary button | 10.4 | 9.2 |
| Field border on surface (non-text, ≥ 3) | 3.2 | 3.2 |
| Mark on surface (non-text) | 3.7 | 3.7 |
| Focus ring on ground (non-text) | 3.3 | 5.2 |
| Rail: text / muted / accent | 8.7 / 5.9 / 6.2 (4.7 on the active entry) | 15.0 / 8.2 / 7.0 |

Text meets 4.5:1 against its ground in both modes, labels included; colours that must be told apart also differ in
lightness. Card hairlines (1.4–1.6:1) are decorative: cards differ from the ground by tone too.

## Type

Two faces, both under the SIL Open Font License 1.1 and served by the app and the bridge themselves (no font CDN at
run time: it works offline and sends nobody's address to a third party):

- **Inter** (`@fontsource-variable/inter`) for every text and control, with `system-ui, 'Segoe UI', Roboto,
  sans-serif` behind it.
- **JetBrains Mono** (`@fontsource-variable/jetbrains-mono`) only for figures (temperatures, progress, times, grams,
  place numbers, layer counts), codes (firmware, hex colours, IDs, file names on the device page) and the bracket
  states, with `ui-monospace, Consolas, monospace` behind it. Ligatures are off, figures are tabular everywhere.

| Role | Face, size, weight |
| --- | --- |
| Page title | Inter 600, 22 px phone, 24 px desktop, 34 px touch panel, letter spacing -0.01em |
| Card title | Inter 600, 15 px |
| Text | Inter 400, 14 px; inputs 16 px (no zoom on iOS) |
| Controls | Inter 500, 14 px (13 px small) |
| Labels, hints, facts in lists | Inter 500, 12–13 px, muted, sentence case |
| Values (temperatures) | JetBrains Mono 600, 20 px, unit 13 px muted |
| Place number | JetBrains Mono 700, 26 px in a card, 42 px in the job detail, accent text |
| States | JetBrains Mono 500, 12 px, the lowercase word in muted brackets |

- No capitals for emphasis, no letter spacing except -0.01em on titles, no italics. Labels and card titles are in
  sentence case (the device page's former lowercase labels too). The console texts stay: short fragments, facts
  joined by " · ", states as one lowercase word.
- **Why Inter and not OrcaSlicer's own face:** OrcaSlicer bundles *HarmonyOS Sans SC* (plus NanumGothic and Sarabun
  under OFL). The HarmonyOS Sans Fonts License Agreement (Huawei) grants use, embedding and redistribution of
  **unmodified** copies with software, but forbids any modification (so no woff2 conversion or subsetting, and the SC
  file is several MB of CJK glyphs), requires a prominent notice, forbids stand-alone redistribution and is
  revocable. That is not an open licence and unfit for a PWA that serves its fonts itself. Inter has the same neutral
  grotesque skeleton and a large x-height at 13–14 px; where HarmonyOS Sans is missing, OrcaSlicer itself falls back to
  the system face (Segoe UI on Windows), and Inter sits between the two.

## Texts

Texts are part of the design. They read like the output of a good command-line tool: short, factual, calm.

- **Facts before sentences.** A line of facts separated by " · " where it is a list of facts: `2 vor dir · 5 Stk ·
  PLA`. A sentence only where something must be explained, and then one.
- **No talk.** No greetings, no "bitte", no exclamation marks, no ellipsis, no questions where a label does
  (`Spätester Termin`, not "Bis wann brauchst du es spätestens?"). The app says "du" where it addresses someone.
- **States** are one lowercase word: `wartet`, `druckt`, `abholbereit`, `abgeholt`, `abgelehnt`, `frei`, `fertig`,
  `live`, `verbunden`, `geprüft`, `filament leer`; in English `queued`, `printing`, `ready`, `picked up`, `rejected`, `idle`, `done`,
  `live`, `connected`, `checked`, `out of filament`. Further facts stand outside the brackets: `[druckt] noch 1 h 20 min`.
- **Labels and titles** in sentence case (`Platte und Drucker`, `USB stick`).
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

- **Radii** from OrcaSlicer's widgets: buttons, chips and badges 4 px (Orca `Button`); inputs and tiles 6 px (Orca
  `InputCornerRadius`); cards and the camera 8 px (Orca `StaticBox`); bottom sheets and the touch panel's large cards
  12 px; spools, toggles and progress bars round. The camera is square at full phone width.
- **Elevation:** flat. Cards are the surface on the ground with a 1 px hairline; inset values (temperatures, plate
  status) sit on the sunken tone with a hairline. No shadows and no gradients; only sheets, dialogs and menus take a
  soft shadow (`0 8px 28px rgb(0 0 0 / .18)`, dark `.5`) as OrcaSlicer's popups do.
- **Selected** things get a 1.5 px mark border and the accent-soft fill (chips, AMS slot, live job card, radio tile)
  or the filled accent (segmented control).
- **Layout** as in "Konsole": desktop rail and content, phone with 16 px side margins and a bottom tab bar, spacing
  steps of 4 px. Density follows OrcaSlicer's: 14 px text, 12–13 px labels, 12–20 px card padding.
- Every control is at least 44 px high on the phone (chips included, as a hit area), 36 px for small buttons on a
  desktop pointer; on the touch panel 60 px and more, the main actions 76–96 px.
- **Focus:** a 2 px `focus` outline, offset by 2 px, on everything that can be focused.
- **Responsive:** the rail on the desktop, the bottom tab bar on the phone, the camera at full width on top on the
  phone.

## Building blocks

The reference implementation of each is in [orca.css](design/canvas/assets/orca.css).

- **Buttons** (44 px phone, 36 px small desktop, radius 4, Inter 500): a word or a short phrase, no icon (icon-only
  buttons keep their icon and an `aria-label`). **Primary:** accent fill, white text, hover accent hover, one per
  screen. **Secondary:** OrcaSlicer's grey button (`Button`, hover `Button, hover`), ink text; it replaces the former
  "ink" and "line" buttons. **Tonal:** accent soft with accent text (quick actions in lists such as "Start print").
  **Ghost:** transparent, hover raised. **Danger:** outlined in the danger colour, the filled danger colour for
  confirmations. Pressed: down 1 px; disabled: 40 % opacity.
- **Inputs:** 44 px, radius 6, 1 px field border on the surface, 16 px text; focus = mark border and a 3 px ring of
  the mark colour at 22 % (dark 35 %); error = danger border and the message below in danger.
- **Chips** for single choices in a row (material, colour, filters): 36 px visible with an invisible hit area to
  44 px, radius 4, hairline; selected = mark border, accent soft, accent text, weight 600. **Segmented control** for
  exclusive modes (status filter on the desktop, print speed): sunken track with a hairline, radius 6, the selected
  segment accent-filled with white text (OrcaSlicer's switch button). **Radio tiles** for the printer in the form.
- **Toggle:** 36 × 20, track `Track` with a strong-line ring, on = mark, white thumb. **Tabs:** text tabs, the
  active one ink 600 with a 2 px mark underline (OrcaSlicer's selected-tab stroke).
- **Question in a card** (2026-12-22, the run-out of a print): a box inside the card it belongs to, radius 6, hairline
  and soft tint of its state (warning while something waits, ok once it fits, sunken when nothing is to do). The fact
  first with its icon, then the question as a semibold line that names what it is about ("War PLA Schwarz (F004) leer?")
  with what hangs on the answer below it in 12 px, and the two answers
  as equal secondary buttons, *no* on the left: neither is the primary, since the question may stay unanswered. Parts
  are divided by a hairline of the tint. Answered, it shrinks to one line with *Ändern*. It never covers the controls
  and never opens by itself as a sheet.
- **State:** the lowercase word in its colour between muted brackets, JetBrains Mono 12/500, a blinking block cursor
  behind a running state (`[druckt]`, `[live]`); the brackets get 0.45 ch of inner space. Colours: waiting = ink
  second, printing = accent text, ready = ok, picked up = muted, rejected = danger, warning = warning.
- **Badge:** radius 4, 20 px, Inter 12/600, the state colour on its soft tint; counts in the rail and tab bar are
  accent-filled mono figures.
- **Card:** surface, hairline, radius 8; title Inter 15/600 in sentence case, with facts right-aligned in muted mono.
- **Job card (ticket):** a box with a stub on the left (68–76 px, a hairline between), radius 8. The stub shows the
  place ("Platz / 03 / von 4"), the build plate filling with layer lines while printing, or a check when ready. The
  body shows the state, the title, the facts of the request and, for admins, the quick action; the live card gets a
  mark border and an accent-soft stub. Archived requests are plain rows.
- **Build plate and progress bar:** the plate fills with layer lines in the mark colour while a request prints
  (with the percent below it on a card, for friends as well: their request's page shows it too). The bar is round, 6–8 px, on the track colour; the
  fill is the mark colour (printing), warning (paused), ok (done) or danger (failed). The block segments of
  "Konsole" are gone. Large versions of both are on the printer view and the panel.
- **Spool and fill bar:** a spool is a ring in the filament's colour with a hub; an empty slot is a sunken ring with a
  dashed box around it. The fill bar shows the remaining stock of a spool, 4 px, round, ink second, danger below the
  minimum.
- **Empty state:** a dashed strong-line box, radius 8, an own Lucide icon at 24 px in muted, one line in ink 500, one
  hint in muted, optionally a secondary button.
- **Section titles:** Inter 600 in ink, with the count beside it in muted figures (`Offen 3`).
- **Navigation:** on the desktop a dark rail on the left (logo mark in teal, app name, the "New job" button, the
  sections, the user at the bottom), entries 40 px with radius 4; the current one on the active-rail tone, bold,
  with a 3 px rail-mark bar on its left edge; the printer entry carries its progress in rail-accent mono. On the
  phone a dark tab bar, text only; the current tab has a 3 px rail-mark bar above it. Counts sit in a small accent
  badge.
- **Camera frame:** 16:9, also in the plate check, radius 8, `[live]` at the top left on a dark chip, full screen
  and snapshot buttons at the bottom right, on a dark ground. Full screen fills the screen on the frame's dark
  ground with the picture contained, the chip and the button keeping their corners inside the safe-area insets;
  where the browser has no element full screen (the iPhone) the frame takes the screen itself in the same look.
  Only in full screen does the picture zoom: pinch, drag and double tap (wheel and drag on the desktop); the chip
  and the buttons never scale (approved by the owner on 2026-12-21).
- **Cost comparison** (job form): directly above the submit button, the same part in each material with a bar and a
  price, the chosen material highlighted; a tap on a row chooses that material. Next to the submit button the
  estimate for the chosen material and the place the request will get.
- **Icons:** the app's own Lucide set, 1.75 px stroke, 18 px (16 px small, 24 px large), only where there is no word:
  icon-only buttons, file and item rows, the checks of a job. Two pictograms of our own: the **3D printer** (a
  housing on a base, the toolhead on the gantry, the bed with a part) for the printer and 3D printing, and the
  **logo mark** (three layer lines on an accent square). Paper printing gets a plain document icon, never a printer
  symbol. Nothing from OrcaSlicer (see [Licences](#licences)).

```html
<!-- 3D printer pictogram, 24 × 24, stroke: currentColor -->
<path d="M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16" /><path d="M2.5 21h19" /><path d="M4 7.5h16" />
<path d="M10.5 7.5h3l-.5 2.5h-2z" /><path d="M12 10v1" /><path d="M7 17.5h10" /><path d="M9.5 17.5v-3.5h5v3.5" />
<!-- logo mark, 32 × 32; the accent is the teal -->
<rect width="32" height="32" rx="6" fill="accent" /><path d="M9 21.5h14M9 16.5h14M11.5 11.5h9" stroke="#fff"
  stroke-width="2.6" stroke-linecap="round" />
```

## Motion

Only where something is live: the cursor behind a running state blinks (1.1 s, in steps), the build plate in a
friend's card grows in steps (4 s), buttons press down. Nothing moves on scroll. With reduced motion everything
stands still.

## Device page

The bridge's read-only page in OrcaSlicer's Device tab (`bruno-bridge`, `public/device/`) uses the same tokens with
two differences, so that it blends into OrcaSlicer's window:

- the page ground is OrcaSlicer's window colour (`#FFFFFF` light, `#2D2D31` dark) and the boxes are outlined only (no
  fill; border `#DBDBDB` light, `#4A4A51` dark), radius 8;
- labels are in sentence case, figures, codes and states in JetBrains Mono, the progress bar is round.

![The device page in a suggested slicer window, dark](design/screens/50-device-page-dark.png)
![The device page in a suggested slicer window, light](design/screens/50-device-page-light.png)

**Theme rule.** OrcaSlicer stamps `data-orca-theme` only on its own `file:` pages (its `PrinterWebView` adds the
theme script under `location.protocol === 'file:'`), not on a remote `http:` page like ours, and WebView2 reports
`prefers-color-scheme` from Windows, which may differ from OrcaSlicer's theme switch. So, in this order:

1. `?theme=light|dark` in the Device UI URL wins (`https://<bridge>/device?theme=dark`; the owner sets it in the
   printer connection to match OrcaSlicer's theme; it may stand beside `lang`);
2. else a `data-orca-theme` attribute on `<html>`, should OrcaSlicer ever set it for remote pages;
3. else `prefers-color-scheme`.

`device.js` resolves the rule with a pure, tested function (`pickTheme` in `logic.js`) and sets `data-theme` on
`<html>`: an attribute, so the page's CSP (no `'unsafe-inline'`) stays strict. `device.css` keys its tokens on
`[data-theme]`, with the media query as the fallback for a page whose script did not run. The two faces are bundled
with the page (`font-src 'self'`) because OrcaSlicer runs on Windows, where Inter is not installed.

## Touch panel

Always dark: the dark tokens, Inter and JetBrains Mono as in the app, radius 8 for controls and 12 for the large
cards, targets of 60–96 px as before; the hold-to-cancel stays red (the filled danger colour). Built with the bridge
from the same tokens.

**Top bar:** the name and the bracket words on the left; on the right the plate type, the light and the plug button, all
of one height. While somebody watches the camera, a badge in the plug button's form stands left of them – an eye, the
number in mono, a chevron – and is gone when nobody does; the other buttons never move for it. A touch unfolds a small
list directly under it, without a dimmed ground: the names in sans, cut with an ellipsis, beside them "seit 14:03" in
mono. It has no close button; a touch anywhere else folds it up and does nothing else.

## Licences

- **OrcaSlicer is AGPL-3.0.** Only *values and principles* are taken over: colour values, radii, density, and which
  state looks how. No OrcaSlicer icons, images, SVGs, CSS or code, nothing copied from its repository; the app keeps
  its own name, logo mark and Lucide icons. The UI does not use the names, logos or branding of OrcaSlicer or Bambu
  Lab.
- **HarmonyOS Sans is ruled out** (see [Type](#type)): its licence forbids modification, so no subsetting or woff2
  conversion, and it is revocable.
- **Inter and JetBrains Mono are under the SIL OFL 1.1**: served as unchanged npm files (Latin subsets for the
  bridge's device page) with their licence texts and a notice (`public/device/vendor/NOTICE` in `bruno-bridge`;
  the app's `package.json` names the packages).

## Do's and don'ts

- Do take OrcaSlicer's colour values, radii and density; do keep the app's name, logo mark and icons.
- Do keep mono for machine data and the bracket states; don't set running text or buttons in mono.
- Do use the mark colour (`#009689`) only where 3:1 is enough (bars, rings, borders); use the accent and accent text
  for fills and text.
- Don't copy OrcaSlicer icons, images, SVGs, CSS or code, and don't bundle HarmonyOS Sans.
- Don't add shadows or gradients to cards; don't use the teal for decoration.

## Screens

The screens show German text, the owner's language; the app has every text in English and German. The sample data is
invented, with the names of the app's seed data. All of them are rendered from the canvas copy with the tokens of
[orca.css](design/canvas/assets/orca.css), dark unless named light: `node docs/design/render.mjs <artboard> <width>
<height> <name> [light]` (see the file). The foundations and the device page come from the approved draft; the other
screens are the "Konsole" layouts in the new look. Their details follow this document where they differ.

| Screen | Notes |
| --- | --- |
| [Sign-in](design/screens/10-sign-in.png) | Scan lines behind the app name; name, PIN, sign in. |
| [My jobs](design/screens/11-my-jobs.png), [light](design/screens/11-my-jobs-light.png) | Both printers at a glance, the ready notice, open requests as job cards, the archive as rows. |
| [New job](design/screens/12-new-job.png) | Printer tiles, the material with its properties, colours as spools; the cost comparison and the place above the submit button. |
| [Job detail](design/screens/13-job-detail.png) | The large card, the steps of a request, details, files, history with messages. |
| [Admin: queue](design/screens/20-admin-queue.png) | One lane per printer, quick actions in the cards. |
| [Admin: printer](design/screens/21-admin-printer.png), [light](design/screens/21-admin-printer-light.png) | Status, progress, temperatures, controls, camera, AMS, the next files with their pre-flight check, energy. The app (v1.14.0) orders the page as the owner set it: the camera at the top, centred, one status block with all controls below it, then the AMS and the rest, the plug last ([DECISIONS.md](DECISIONS.md#the-apps-printer-page-2026-12-18)). |
| [Admin: inventory](design/screens/22-admin-inventory.png) | A table on the desktop: spools with fill bars, parts with their count, low stock in red. |
| [Admin: queue, phone](design/screens/30-admin-queue-phone.png), [light](design/screens/30-admin-queue-phone-light.png) | The printing card carries the live camera image and leads to the printer. |
| [Admin: printer, phone](design/screens/31-admin-printer-phone.png) | The camera at full width on top, then progress, controls, AMS, next files. |
| [Admin: plate clearance, phone](design/screens/32-admin-plate-clearance-phone.png) | Live image of the plate, an explicit "seen it" check, then "Plate is clear". |
| [Admin: inventory, phone](design/screens/33-admin-inventory-phone.png) | The inventory as a list. |
| [Panel: printing](design/screens/40-panel-printing.png) | 1280 × 800, dark, touch only (text input only in the spool form, with a keyboard inside the page): progress, temperatures, pause and cancel (hold), AMS, the next job. |
| [Panel: plate clearance](design/screens/41-panel-plate-clearance.png) | The safety gate: the large "Plate is clear" button, confirmed on a hold of 1 s, the checks of the next job. |
| [Foundations, dark](design/screens/00-foundations-dark.png), [light](design/screens/00-foundations-light.png) | Tokens, type, radii, buttons, inputs, choices, progress, states, spools, empty state. |
| [Device page, dark](design/screens/50-device-page-dark.png), [light](design/screens/50-device-page-light.png) | A suggested slicer window with the device page in it; the slicer's chrome is only hinted at. |

## Implementation

Variant A is live in the app (`bruno-workshop`, since v1.5.0), the device page (`bruno-bridge` PR #34) and the touch
panel (`bruno-bridge` PRs #44–#52). This document remains the specification for every new screen.

- **App** (`bruno-workshop`): the tokens live in its stylesheet (`src/client/index.css`) as CSS variables for
  both modes: new values in `:root` and `.dark`, radius tokens 4/6/8 instead of 0, `--font-sans` Inter with
  `--font-mono` JetBrains Mono, and the classes `.btn-*`, `.input`, `.chip`, `.card`, `.badge-*`, the layer bar
  as a round bar, the ticket's radius. The faces come from npm (`@fontsource-variable/inter` is new,
  `@fontsource-variable/jetbrains-mono` stays). `app.config.ts` default `accentColor: 'teal'`, the PWA icons
  (`npm run pwa-assets`, the logo mark colour, raise `ICON_REVISION`), the `theme-color` metas, and a pass over the
  components that use `font-mono`, `figure` or the former ink button (`btn-ink`: it becomes the secondary button),
  so that only figures, codes and states stay mono; the rail's active mark changes from the `>` cursor to a bar. The
  texts are its catalogs (`en.ts`, `de.ts`). Screens that need the bridge (printer, AMS, camera, plate clearance)
  follow when the bridge offers them.
- **Device page and touch panel** (`bruno-bridge`): `public/device/` (CSS, the `?theme=` rule, the bundled faces,
  sentence-case labels; bonzai-backend PR 34), the panel from the same tokens in their dark values.

## Known gaps

- OrcaSlicer's colours were read from the source on GitHub `main` and the 2.5.4 web resources; the native GUI of
  2.5.4 was not screenshotted, so small differences to the installed version are possible.
- Whether WebView2 in OrcaSlicer's Device tab follows OrcaSlicer's theme or Windows was not tested at the printer;
  the theme rule above makes it independent of the answer.
- Inter was judged against HarmonyOS Sans from its known letterforms, not side by side at the device.
- The screens in `design/screens` are the "Konsole" layouts re-themed by CSS: a few small details (the file-row
  thumbnails, some inline-styled boxes) have not been reworked one by one and show the old proportions.
