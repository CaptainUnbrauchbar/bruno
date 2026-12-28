# Slicing 3MF projects on the server: cut-outs, several objects and plates, several colours

As of 2026-12-22. Design, decided by the owner on 2026-12-22 ([DECISIONS.md](DECISIONS.md#slicing-3mf-projects-and-several-colours-2026-12-22));
to-do `slicing-3mf-projects`. Live since the app v1.28.0 and the bridge v0.13.0; nothing was printed with it before that. It extends the slicing of an STL (AP-60, AP-61,
[SLICING_CHANNEL.md](SLICING_CHANNEL.md)) for admins and for people with `slicing.own`.

## 1. What it is for

Many models are offered as an unsliced project of Bambu Studio or OrcaSlicer (`.3mf`, often named `.stl.3mf`). They
cannot be printed as an STL: their cut-outs are parts of their own that the slicer subtracts, they hold several
objects or plates, and their colours belong to parts or are painted on. Of 61 such files at the owner's, none was
sliced, 41 held several objects, 20 several plates, 10 painted colours, 10 parts in several colours, 10 cut-outs.

## 2. Principles

- **The project goes to OrcaSlicer as a 3MF, never through an STL.** The slicer subtracts the cut-outs itself.
- **Only the shape is taken from a stranger's file:** meshes, the kind of each part, positions, plates and which
  colour goes where. No setting, script, G-code, picture or preset of the project reaches OrcaSlicer; the chosen
  profile and the chosen filaments hold. The bridge writes a **new** 3MF rather than deleting from the old one.
- **Nothing is replaced silently.** What the project wanted and does not get (its settings, a colour change by layer,
  a colour merged with another) is said before slicing.
- **Everything behind the slicer stays as it is:** the result is a job on hold; pre-flight, AMS mapping, plate
  confirmation and release are the ones of every job.
- **STL keeps working unchanged**, also between an app and a bridge of different versions.

## 3. What was measured (2026-12-22)

OrcaSlicer 2.5.4's command line on Windows with the server's presets; not yet on the server, and nothing was printed.

| Case | Result |
| --- | --- |
| A block with a negative part through it | The hole stays empty; 10.4 g instead of 11.4 g |
| The same, turned by 90° | Sliced, 40 × 20 mm on the bed |
| A modifier part with its own infill | Applied |
| Two plates, `--slice 2` | Only plate 2. **`--slice 0` with `--arrange 1` puts all plates onto one** |
| Embedded layer height, walls, G-code with a `post_process` script | Refused, exit −19; the script did not run |
| A file of a newer Bambu Studio | Exit −24; sliced with `--allow-newer-file` |
| Painted colours, one filament | Exit −21; sliced once `paint_color` was taken out of the triangles |
| A part in colour 2, painted sides in colours 2 and 3, a cut-out beside colour 3 | Sliced with a prime tower and the purge volumes of the colours |
| **A part in colour 3 with only two filaments given** | **Exit 0: printed in colour 1 without a word** |
| 12 real projects as cleaned copies | 10 sliced; one ran into the test's 50 s limit, one holds tilted objects above the bed and needs supports |

**As built, with the bridge's own clean copies (2026-12-22, the same OrcaSlicer on Windows):** the examples and copies
of about 45 real projects up to 21 MB were sliced. Three failed, and their originals fail with the same code. In the
eleven compared with their originals the filaments and the number of changes are the same, and in the three looked at in
detail the model's own weight as well. Found on the way, and handled by the bridge (`bruno-bridge` `docs/ARCHITECTURE.md`,
"3MF projects"): OrcaSlicer leaves out an object beside the bed without a word, takes the colour of an object with one
part from the object only, and stops when the prime tower meets the author's arrangement.

**Purge volumes (measured, OrcaSlicer 2.5.4):** the command line works them out of the filaments' colours as the desktop
version does, but takes only 0.3 of them (`flush_multiplier`), where the real projects looked at have 1. The server
slices a job with several filaments with `--flush-multiplier 1` (`FLUSH_MULTIPLIER` in the wrapper `slice`, role
`orcaslicer`), because too little leaves the old colour in the new one. mm³ per change:

| Change | 0.3 | 1 (used) |
|---|---|---|
| white to black | 57 | 190 |
| black to white | 201 | 670 |
| white to red | 112 | 372 |
| red to white | 209 | 696 |
| yellow to blue | 113 | 376 |
| blue to yellow | 229 | 763 |

With 1, a change from white to black and back takes about 0.76 g more, and each change about 18 s more. Nobody has
tested 0.3 on the P2S; a lower value may be tried once the first print in two colours is clean (to-do
`slicing-first-two-colour-print`).

A cube painted in three colours took 196 changes, 58 g and 5 h instead of 11 g and 28 min in one colour. That was
with 0.3; with 1 a painted example in four colours takes 199 changes, 116 g and 6 h (sliced on the server).

## 4. Reading a project

The app reads the file in the browser to show it, the bridge reads it again and **decides**; what the browser says is
never trusted. Both follow these rules, and both are tested against the same self-made example files.

- **Plates** are `<plate>` of `Metadata/model_settings.config`, by `plater_id`, with the objects its
  `model_instance` entries name. Without that file there is one plate with every item of `<build>`. Items with
  `printable="0"` are left out. A plate without objects is not offered. The settings file is found whatever the case
  of its name. An object without a triangle is left out; a plate with nothing else is refused.
- **Bodies on each other in a plain 3MF** (no `model_settings.config`; CAD programs and Blender write one item per
  body): when an item floats above the lowest one, or is tilted so that its height cannot be told, all items become
  **one object with several parts**, as the desktop slicers offer. Items that all stand at one height stay objects of
  their own. In a project with settings every object stays its own; OrcaSlicer prints none in the air, so one above or
  below the bed is set onto it, and the slicing says so (warning `objects_set_down`).
- **Parts** are `<part subtype=…>`: `normal_part`, `negative_part`, `modifier_part`, `support_blocker`,
  `support_enforcer`. An unknown kind is refused (`project_unsupported`), not guessed.
  An entry that matches no part of the model makes the project invalid: a cut-out would be printed filled.
  A mesh used several times in an object has an entry per use with the same id, in the order of the components; a
  single entry speaks for every use.
- **PrusaSlicer** says in its own `Metadata/*slic*_model.config` what the volumes of a mesh are. A project of it is read
  as a plain 3MF (one plate, every item) unless a volume is a cut-out, a modifier or a support part, the volumes have
  different extruders, or a triangle is painted (`mmu_segmentation`, `custom_supports`): then `project_unsupported`.
- **Colours** are the project's filament numbers, from 1. A plate uses the number of every normal and modifier part
  (its own `extruder`, else its object's, else 1) and every state in `paint_color` of its triangles. A `paint_color`
  that cannot be read makes the plate use every colour of the project. Their look comes from `filament_colour` and
  `filament_type` of `Metadata/project_settings.config`, for display only.
- **The author's settings**, for a hint only: layer height, walls, infill, supports, brim and the printer, from the
  same file.
- **Not taken, and said so:** settings per object, part or height range; a colour change or a pause by layer
  (`custom_gcode_per_layer.xml`); colours in the general 3MF form (`colorgroup`, `basematerials`).
- **A sliced file** (`Metadata/plate_N.gcode`) is refused with its own message: it is made for one printer and one
  filament, and belongs in the queue's upload.

**Limits** at the bridge, checked while reading, before anything is held in memory: the archive as today
(`max_model_bytes`), 2000 entries with names of at most 255 characters, 400 MB unpacked in all, 4 MB for
`model_settings.config` and `project_settings.config` each, no encrypted entry, no path outside the archive, no
`DOCTYPE` in any XML, 256 KiB per XML element, and over the whole project 5000 parts, 20,000 components and 50,000
parts times their places. The bridge reads and writes in a process of its own (192 MB of heap, three minutes, one at a
time), so that no file can hold up or end it; what goes beyond is `project_too_large`.

## 5. The clean copy

The bridge writes `in/model.3mf` with exactly: its own `[Content_Types].xml` and relationships; the `.model` files
the root model names, streamed; and its own `Metadata/model_settings.config` with the objects of the chosen plate,
their parts (id, kind, matrix, filament number) and that one plate. `paint_supports` and seam painting stay;
`paint_color` is rewritten (section 6) or removed. The wrapper on the server takes `model.3mf` beside `model.stl`
and passes `--allow-newer-file`.

The author's arrangement on the plate is kept when it fits the bed and the prime tower; otherwise OrcaSlicer arranges
the objects, and the slicing says so (warning `objects_arranged`). **Several copies** (`copies` of a start) are the whole
plate several times, always arranged by OrcaSlicer, without that warning. The copy then holds an object the plate has
in several places once for each of them: 2.5.4 would otherwise make too many (docs/ARCHITECTURE.md of the bridge).
Several files on one plate (`others`) are for STLs only; a project is sliced by itself.
Turning and laying down are offered only for a plate with a single object. **The person's turn comes after the
author's**, about x, then y, then z, as the app shows it. The copy holds both in its vertices and OrcaSlicer is given
no angles: it would apply them before the author's turn, or add them to the angles of a part.

## 6. Colours

- **Every colour the plate uses is given a filament** by the person: a spool of the inventory or, as today, a
  material with a colour. The app proposes the nearest colour, spools in the AMS first. The bridge **refuses a start
  that leaves a used colour open** (`colours_missing`): OrcaSlicer would print it in colour 1.
- **"Print in one colour"** is one switch: everything in one filament, no change, no tower.
- **Two colours may get the same filament.** They become one for OrcaSlicer, so that nothing is purged between them.
- **At most as many filaments as the AMS has slots** (4 with one AMS). A project with more colours needs some merged.
- **One material per print:** all filaments of a print have the same material. Others are refused
  (`materials_mixed`); support material of another kind is a later step.
- **The external spool holder** takes part only in a print of one colour.
- **The cost is shown before the release:** grams per filament, how much of it is purged and in the tower, the number
  of changes and the time – on the result, in the queue and to the friend.

## 7. The interfaces

All additive. An older app never sends the new fields; an older bridge does not announce them, and the app then
offers slicing for STL only.

**The catalog** (`slicing.catalog` and the bridge's `GET /api/slicing/profiles`) gets
`model_formats` (`["stl", "3mf"]`; absent: `["stl"]`) and `max_filaments` (absent: 1).

**A start** (`slicing.start` and `POST /api/slicings`) gets:

| Field | Meaning |
| --- | --- |
| `plate` | The plate's number in the project; `null` or absent: the only one. Several and none given: refused (`plate_missing`) |
| `filament` | As today: everything in this filament, whatever the project's colours |
| `filaments` | Instead of `filament`: `[{ "colour": 1, "filament": { "kind": "spool", "spool_id": 7 } }, …]`, each used colour once. Exactly one of the two is given |

**The result** (`slicing_ended`, the slicing in the bridge's API) gets `plate`, `filaments` (`colours`, material,
colour, `spool_id`, `grams`, `purged_grams`), `filament_changes`, and keeps `filament` with the first one for older
readers. New failure codes: `project_invalid`, `project_unsupported`, `project_sliced`, `project_too_large`,
`plate_missing`, `plate_unknown_in_project`, `colours_missing`, `materials_mixed`, `too_many_filaments`,
and `colours_lost`: the result does not use exactly the filaments given to visible colours; its detail names the
project's colours (`"2, 3"`), and the way out for a speck of paint or a hidden part is the filament of the colour
beside it. New warnings: `objects_set_down`, `objects_arranged`.

One slicing per request and file, as today – with several plates: **per request, file and plate**. So a friend can
have every plate of a project sliced, one after the other, and slicing plate 2 never replaces the job of plate 1.

## 8. The app

By [DESIGN.md](DESIGN.md), the slicing pages of the admin and of the friend alike, German and English:

1. **Plate:** the plates of the project with their picture from the file and the number of objects; only when there
   are several.
2. **Model:** cut-outs are drawn see-through in the warning colour, so that nobody takes them for material; the
   colours are those of the chosen filaments, painted ones included where the browser can show them.
3. **Colours:** a row per colour with its proposed filament, the switch "Print in one colour", and what is missing.
4. **Hint** with the author's settings, and with what is not taken.
5. **Result:** the layer preview in the colours, grams with the purged part, changes and time.

## 9. Order of work

The two halves may be built apart, but **are released together** (owner, 2026-12-22).

1. The bridge: reading, the clean copy, the wrapper, one plate, one colour; then the colours.
2. The app: reading in the browser, plates and cut-outs; then the colours.
3. Together: both sides running against each other with the example files, then on the server with the real
   OrcaSlicer (time and memory of a large project), then one print with a cut-out and one in two colours by the owner.

Example files are made by a script in the repository. Models of other people never go into a repository.
