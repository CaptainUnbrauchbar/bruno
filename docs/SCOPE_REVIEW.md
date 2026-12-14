# Review of the project scope

As of 2026-12-13. Reviewed: the original scope (version 1, German), then at `docs/PROJECT_SCOPE.md` in
`bonzai-backend` and since removed there; it stays in the Git history of that repo. It was reviewed against

- the two existing apps (`printing-queue-app`, `inventory-app`, both v1.0.0 on Cloudflare),
- public protocol documentation and projects that are tested on a P2S (sources at the end).

**Not checked:** the behaviour of the owner's printer, NFC reader and Pi. Everything called "confirmed" below is
backed by other people's projects, not by an experiment of our own. The spikes in phase 0 close that gap.

The decisions that followed from this review are in [DECISIONS.md](DECISIONS.md). **The current scope is
[PROJECT_SCOPE.md](PROJECT_SCOPE.md)** (version 2), which applies the corrections and closes the gaps below. This
review is kept as history; section numbers in it refer to the original.

## Verdict

| Question | Verdict |
| --- | --- |
| Does it make sense? | **Yes.** Goal, hardware constraints, plate clearance and "out of scope" are clear and right. |
| Is it feasible? | **Yes.** Every building block is backed by a public project, the most important ones on a P2S. A Pi 3 is enough for a lean bridge with camera passthrough. |
| Is it complete? | **No.** Missing above all: the path from the Cloudflare apps to the bridge, the relation to the existing data models, access control for the bridge, operation on the Pi, and acceptance criteria. Two protocol statements are wrong. |

## 1. Confirmed assumptions

| Assumption in the scope | Finding |
| --- | --- |
| LAN-only + developer mode are required for writing MQTT commands | Confirmed for the P2S. Developer mode switches off the verification of MQTT commands. |
| MQTTS 8883, user `bblp`, access code, topics `device/{SN}/request` and `/report` | Confirmed. |
| Implicit FTPS 990 with TLS session reuse | Confirmed. In addition, the printer rejects SNI on local IPs (open TLS without a server name). |
| FTPS only writes to the USB stick | Confirmed. Internal storage is reachable only through a separate protocol on port 6000. No stick, no print start over FTPS. |
| `.gcode.3mf` + `project_file` with `Metadata/plate_N.gcode` | Confirmed. With a wrong `ams_mapping` the printer does not start but pauses. |
| Camera as RTSPS on port 322 | Confirmed for the P2S (X1, P2S, H series; P1/A1 use MJPEG on port 6000 instead). |
| The AMS only reads signed Bambu tags; third-party spools are set with `ams_filament_setting` | Confirmed; OpenSpool, SpoolEase and OpenSpoolMan work exactly this way. |
| OpenSpool format on NTAG215/216 as NDEF `application/json` | Confirmed, the fields match. |
| Automatic slot detection after a scan | Feasible. SpoolEase does exactly this from the AMS reports. |
| Skip objects | Confirmed: `skip_objects` with the object IDs from `Metadata/slice_info.config`. |
| Upload from OrcaSlicer through an OctoPrint-compatible endpoint | Found in the OrcaSlicer source: printer options `bbl_use_printhost` (Bambu printer through a third-party print host) and `use_3mf` (uploads a `.gcode.3mf`). Not tried with our own profile yet → spike. |

## 2. Corrections

1. **The K factor is not part of `ams_filament_setting`.** The command only knows `ams_id`, `tray_id`,
   `tray_info_idx`, `tray_color`, `nozzle_temp_min/max`, `tray_type`. The K value (pressure advance) is a
   calibration profile stored in the printer and is assigned to a slot with `extrusion_cali_sel`. The printer can
   lose the assignment (for example after a restart), so it must be possible to set it again before a print.
2. **`tray_info_idx` is missing from the scope and the data model.** It is the Bambu filament ID (for example
   `GFL99` for generic PLA). Without a matching ID, printer and slicer do not treat the filament correctly. Every
   spool needs a mapping from material to filament ID.
3. **The camera needs "LAN Only Liveview".** That is a separate switch on the printer next to LAN-only and
   developer mode. Without it port 322 stays closed. The printer also usually allows only one camera connection,
   so go2rtc has to fan it out to several viewers.
4. **The NFC hardware contradicts itself.** Section 2 names the ACR1552U (USB, PC/SC), phase 3 and section 9 a
   PN532 over I²C.
5. **"100 % local" does not match the apps.** Both PWAs run on Cloudflare (Worker, D1, R2). What is meant is
   "without Bambu Cloud"; the scope should say so and state what must still work without internet.
6. **`Metadata/plate_1.gcode` is not fixed.** A file can contain several plates; the plate has to be chosen.
7. **`access_code` in the data model.** The `Printer` table lists the access code as a field and forbids it in the
   same breath. For one printer, configuration through `.env` is enough; a `Printer` table is not needed at first.
8. **"Arbeitsweise" does not belong in the scope.** The paragraph tells agents how to work (that is what
   `CLAUDE.md` is for) and contradicts the rules of the two apps, where `main` is protected. The local Windows
   path should go before anything is published.

## 3. Gaps

**A. How do the apps reach the bridge?** The most important gap. The PWAs are served over HTTPS by Cloudflare. A
browser may not call an unencrypted address in the home network from there (mixed content), and a Worker cannot
reach the Pi at all. The scope only says "REST / WS".

**B. Relation to the existing data.** The scope creates `Spool` and `PrintJob` from scratch although both exist:

- Spools live in the inventory app (`items` with `item_type = 'filament'`, remaining weight in `quantity`, free
  `attributes`). A second spool table in the bridge would drift apart.
- The printing queue knows "requests" from friends (`queued → printing → done → picked_up`) and already deducts
  filament in the inventory when a request is marked done. By "queue" the scope means something else: sliced files
  that run on the machine one after another. The two need separate names and a link, and only **one** place may
  deduct filament.

**C. Access control for the bridge.** Whoever reaches the bridge can heat, move axes and start prints. The scope
names no authentication at all. Needed: a token check on every request, a list of allowed origins (CORS),
`gcode_line` for the admin only.

**D. The plate clearance is modelled too weakly.** `WAITING_FOR_PLATE_CLEAR` hangs on the job. A state on the
printer (`clear` / `occupied` / `unknown`) is safer:

- After a restart of the bridge the plate is `unknown` and the queue is locked until someone confirms.
- A print started on the touchscreen or directly from the slicer occupies the plate as well.
- A failed print is never repeated automatically.

**E. The pre-flight check only looks at filaments.** The file also names printer model, nozzle diameter and plate
type. If one of them does not match the printer, the start must be blocked. For filaments: a wrong material
blocks, a different colour warns.

**F. Operation on the Pi.** Missing: installation (systemd or Docker), updates, logs, a health endpoint, backup of
the bridge database, where uploaded files are stored (SD cards do not take many writes well), limits and cleanup –
on the Pi and on the printer's USB stick.

**G. Tests and acceptance.** The mock mode is required, but not what feeds it. Proposal: record real `report`
messages of the owner's P2S once and replay them in the mock. Every phase needs acceptance criteria, as
`inventory-app/docs/PLAN.md` already shows.

**H. Firmware.** Bambu changes the protocol with firmware updates. The scope should record the tested firmware and
state that the printer is only updated after a test.

**I. The push path.** Web Push already exists in the printing queue; the keys are in its database. So the bridge
has to report events there instead of building push a second time.

**J. HMS texts.** The printer only reports error codes. Readable messages need a catalogue (for example the one in
`ha-bambulab`), in English and German.

**K. External spool and several AMS units.** The external spool has IDs of its own (`ams_id 255`, `tray_id 254`),
and so does an AMS HT. The scope only mentions `use_ams: false`.

**L. Languages.** The scope does not mention that every user interface is bilingual (English and German). That
also applies to everything the bridge produces for people to read: error messages, HMS texts, push notifications.

## 4. Recommendations

1. **Put a phase 0 first** (a few evenings, no production code): check the three hardware assumptions on the
   owner's devices – start a print by script, the NFC reader on the Pi, the upload from OrcaSlicer.
2. **Scope version 2 – done.** The scope has been rewritten in English with the corrections and gaps above and
   the decisions, and moved to the main repo, because it describes all repos, not only the backend:
   [PROJECT_SCOPE.md](PROJECT_SCOPE.md).
3. **Store nothing twice.** Spools, requests and machine state each have one owner (see
   [ARCHITECTURE.md](ARCHITECTURE.md)).
4. **Reorder the phases.** The camera (only configuration of go2rtc) and the slicer upload (about a hundred lines)
   pay off early and depend on nothing – pull them forward. NFC (phase 3) does not depend on the queue (phase 2)
   and can run in parallel.
5. **Open source as building blocks, not as forks.** Almost everything reusable is a library, a finished program
   or a specification. A fork only pays off where someone else's code has to be changed; that is likely true for
   one building block or none (see [OPEN_SOURCE.md](OPEN_SOURCE.md)).

## 5. Phases (proposal)

| Phase | Content | Acceptance (short form) |
| --- | --- | --- |
| 0 Clarify | Three hardware spikes, scope v2 | A print started by script; a tag read and written; a file received from OrcaSlicer |
| 1 Read | Bridge skeleton, MQTT state, live view in the PWA, camera, connectivity and operation | Status, AMS and camera live in the PWA; the mock runs without a printer; in sync again after a Wi-Fi dropout |
| 2 Print | File parsing, FTPS, machine queue with plate clearance, pre-flight, slicer upload, link to requests | Two jobs in a row, the second starts only after confirmation, also after a restart of the bridge |
| 3 Filament | NFC service, OpenSpool, spool data, slot assignment with K profile, deduction of usage | Scan a spool, insert it, the AMS shows material and colour; after the print the remaining weight is right |
| 4 Comfort | Push, skip objects, extended control, HMS texts | The push for "finished" arrives on the phone; an object is skipped in a running print |

The work packages are issues in the main repo and, with the open-source building block for each, in
[OPEN_SOURCE.md](OPEN_SOURCE.md).

## Sources

- Protocol: [OpenBambuAPI](https://github.com/Doridian/OpenBambuAPI) (`mqtt.md`),
  [open-bamboo-networking](https://github.com/ClusterM/open-bamboo-networking) (tested on a P2S),
  [ha-bambulab](https://github.com/greghesp/ha-bambulab)
- P2S specifics: [BambuLab-P2S-Automation](https://github.com/sowmiksudo/BambuLab-P2S-Automation),
  [bambu-sprout](https://github.com/joberthel/bambu-sprout)
- Complete solution: [Bambuddy](https://github.com/maziggy/bambuddy)
- Spools and NFC: [OpenSpool](https://github.com/spuder/OpenSpool), [SpoolEase](https://github.com/yanshay/SpoolEase),
  [OpenSpoolMan](https://github.com/drndos/openspoolman)
- Slicer: [OrcaSlicer](https://github.com/OrcaSlicer/OrcaSlicer) (`src/slic3r/GUI/Plater.cpp`, `send_gcode_legacy`;
  wiki page "printer_basic_information_advanced")
