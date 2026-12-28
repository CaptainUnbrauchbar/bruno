# Project scope

Cloud-free print queue, printer control and filament management for one Bambu Lab P2S with AMS.

Version 2, as of 2026-12-14; slicing on the server (module 8) added on 2026-12-15. It replaces the German original
(version 1, kept in the Git history of `bruno-bridge`) and applies the corrections and gaps of
[SCOPE_REVIEW.md](SCOPE_REVIEW.md) with the decisions in [DECISIONS.md](DECISIONS.md). In more detail: repos, data
ownership and connections in [ARCHITECTURE.md](ARCHITECTURE.md); work packages (AP-xx, the issues of this repo) and
their building blocks in [OPEN_SOURCE.md](OPEN_SOURCE.md); the app merge in [MIGRATION.md](MIGRATION.md).

**Tested on the owner's hardware in part.** The hardware and protocol statements were first backed by public
documentation and by other people's projects, several of them tested on a P2S. Since 2026-12-16 the spikes and the
bridge have checked many of them on the owner's printer, reader, server and display; an item says so where it was
confirmed. Section 4 names the work package that checks each item; the smart plug runs on the server since
2026-12-19.

## 1. Vision and goals

The existing web app for print requests becomes the control centre for one Bambu Lab P2S with AMS and OrcaSlicer –
without Bambu Cloud and without the Bambu Handy app. "Cloud-free" means free of Bambu's cloud: everything that
talks to the printer stays in the home network, while the user interface stays a PWA on Cloudflare (section 2
lists what works without internet).

- Complete independence from Bambu Cloud and the Bambu Handy app.
- A reliable machine queue: upload, live telemetry and a mandatory plate clearance between two prints.
- NFC-based management of third-party spools and their remaining weight, synchronised into the AMS.
- A direct path from OrcaSlicer into the machine queue.
- Operation at the machine: a touch panel next to the printer, a smart plug for power and energy.
- Friends' print requests in the app follow what happens on the machine.

Scale: one printer, two at most. All repos are MIT-licensed.

## 2. System architecture and hardware

Browsers cannot open raw TCP/TLS connections, so a PWA cannot speak MQTTS (8883) or implicit FTPS (990) with the
printer's self-signed certificate. A Cloudflare Worker cannot reach the home network, and an HTTPS page may not
call an unencrypted address in it (mixed content). So a **bridge** in the home network does all communication with
the printer, and the admin's browser reaches it through the VPN at an HTTPS address with a valid certificate.

**Repos:** `bruno-bridge` is the bridge, including the touch-panel page. `bruno-workshop` is the one app on
Cloudflare: requests (friends and admins), inventory and printer view (admins only). The former `inventory-app`
is merged into it (version 1.1.0) and archived. The umbrella `bruno` holds the shared documents and the
work packages.

| Device | Hardware | Role |
| --- | --- | --- |
| Printer | Bambu Lab P2S with an AMS 2 Pro | Wi-Fi only (no Ethernet port), fixed address, a USB stick inserted. The AMS 2 Pro has its own power supply |
| Home server, at the printer | MINIX Z150-0dB, fanless: Intel N150, 16 GB RAM, 512 GB NVMe; minimal Debian without a desktop (section 3) | Runs everything: the bridge (printer connection, queue, database, API, slicer upload, slicing), go2rtc, Tailscale, the kiosk for the touch panel |
| Touch display | Waveshare 8DP-CAPLCD, an 8-inch capacitive touch display: 1280 × 800, IPS, 10-point, toughened glass; HDMI for the picture, USB-C for touch and power | The touch panel at the printer, attached to the server |
| NFC | ACR1552U-M1 reader (USB, PC/SC) on the server; writable NTAG215 stickers on third-party spools | Tag UID → spool; OpenSpool data on the tag |
| Smart plug | Voltcraft SEM6000, Bluetooth LE with energy meter; an MQTT bridge on the server holds its one Bluetooth connection, and bruno reads and switches it over the server's local MQTT broker | The printer is plugged into it |

**One host:** there is no second machine and no split into roles. The bridge runs once, on the server, with the
reader, Bluetooth and the display attached locally. The owner's aim with this setup: low power draw and little
heat without giving up Chromium.

```text
   ┌─ Cloudflare ───────────────────────────────────┐
   │  bruno-workshop                                │
   │  requests · inventory (admins) · printer view  │
   └────────────────────▲───────────────────────────┘
                        │ (3) HTTPS + API token, always started by the bridge
   ┌────────────────────┴───────────────────────────┐
   │  Home server, at the printer                   │◄─(1) HTTPS + token over the VPN ── admin's browser
   │  bridge · go2rtc · Tailscale Serve             │◄─(2) HTTP in the home network ── OrcaSlicer
   │  kiosk: cage + Chromium → touch display        │
   │  NFC reader (USB) · Bluetooth                  │
   └───┬────────────────────────────┬───────────────┘
       │ (4) MQTTS 8883             │ Bluetooth LE
       │     FTPS 990               │
       │     RTSPS 322              │
       ▼                            ▼
   [Bambu Lab P2S + AMS] ◄─power── [smart plug]
```

1. **Admin's browser → bridge:** REST, WebSocket and camera over HTTPS with a valid certificate (Tailscale Serve)
   and a token. Only devices in the owner's tailnet get there.
2. **OrcaSlicer → bridge:** upload inside the home network with an upload key. A file becomes a job and never
   starts by itself.
3. **Bridge → app:** events (started, finished, failed, progress), request status and usage per spool, with an API
   token of the app; the bridge also fetches the spools from there, and the model files it slices (module 8). The
   connection always starts at the bridge.
4. **Bridge → printer:** MQTTS, FTPS and RTSPS (section 4).

On the machine itself, the kiosk shows the panel page that the bridge serves over loopback; the reader is on USB,
the plug is reached through the local MQTT broker, whose MQTT bridge holds the Bluetooth LE connection. The router
opens no ports; it only gives fixed addresses (DHCP reservations) to the printer and the server. Friends never reach
the printer or the bridge.

**Without internet** a running print, the machine queue, the touch panel, the slicer upload and scanning and
loading spools keep working (the bridge keeps a copy of the spools). Events and usage bookings for the app wait
and are sent later, exactly once. The app's user interface, served by Cloudflare, and with it Web Push are not
available.

## 3. Tech stack

| Part | Choice |
| --- | --- |
| App (PWA) | `bruno-workshop`: Cloudflare Worker with a Hono API and a React SPA, D1 and R2. Stays on Cloudflare |
| Bridge | Node.js LTS (24 or newer), TypeScript (strict), Hono, zod, SQLite with migrations, Vitest – the conventions of the app. REST and WebSocket API, described by OpenAPI from the zod schemas |
| Printer protocols | `mqtt` (MQTT.js), `basic-ftp`; a ZIP reader with random access and `fast-xml-parser` for `.gcode.3mf` |
| NFC | `pcscd` with the ACS driver `acsccid`; from Node with `nfc-pcsc` in the bridge's own process (decided in AP-30, 2026-12-18; `bruno-bridge` choice B8) |
| Smart plug | The MQTT bridge that already runs on the server for the plug (Home Assistant uses it too); bruno is an MQTT client of the local broker with `mqtt` (MQTT.js) – decided 2026-12-18 ([decision](DECISIONS.md#the-smart-plug-through-the-existing-mqtt-bridge-2026-12-18)) |
| Camera proxy | go2rtc, unmodified |
| Operating system | Minimal Debian without a desktop, current stable, amd64 – the only target. It replaces the Windows 11 Pro the server ships with |
| Touch panel | `cage` (a Wayland compositor for one application) running Chromium, which shows the panel page served by the bridge |
| Provisioning | Ansible; the playbook lives in `bruno-bridge` and is run on the server itself (the development machine runs Windows, which cannot be an Ansible control node) |
| Operation | systemd, Tailscale Serve |
| Containers | None for the bridge: bridge and go2rtc are plain systemd services ([DECISIONS.md](DECISIONS.md)) |
| Slicer | OrcaSlicer on the desktop; its command line, unmodified, on the server for the slicing view (module 8) |

Licence: MIT. No code from AGPL/GPL projects or from projects without a licence ([OPEN_SOURCE.md](OPEN_SOURCE.md)).

## 4. Binding hardware and protocol constraints (must read)

Every implementation must keep to these rules; breaking one makes the real printer misbehave. Each item names the
work package that checks it on the owner's hardware; until then it is the best available knowledge. A deviation
found in a check is written back here.

1. **Printer mode and firmware**
   - **LAN-only mode with developer mode.** Without developer mode the P2S rejects every writing MQTT command.
   - **"LAN Only Liveview"** switched on as well – a separate switch; without it port 322 stays closed.
   - A **USB stick** inserted (item 3).
   - **Firmware:** Bambu changes the protocol with firmware updates. The tested firmware is recorded here; the
     printer is updated only after the new version has been tested with the bridge. Tested firmware: printer
     01.03.00.00, AMS 2 Pro 05.00.22.22, filament buffer 01.01.16.19 (installed on 2026-12-14; confirmed by spike B on
     2026-12-16).
   - *Check: AP-01.*
2. **MQTT (port 8883)**
   - MQTTS (TLS) on `8883`, user `bblp`, password = access code; the self-signed certificate is not verified.
   - Commands to `device/{SERIAL_NUMBER}/request`, state from `device/{SERIAL_NUMBER}/report`.
   - Commands are sent as **JSON without whitespace** (a P2S quirk documented by BambuLab-P2S-Automation).
   - Reports can be partial; the bridge merges them into one state and asks for everything with `pushall` after
     every (re)connect. Spike B on 2026-12-16 saw only full reports, about one per second; the bridge still has to
     cope with both.
   - A command counts as done only when a report shows the new state; otherwise a timeout with a message.
   - *Check: AP-01.*
3. **FTPS upload (port 990)**
   - **Implicit FTPS** (TLS) on `990`, user `bblp`, password = access code, self-signed certificate.
   - **TLS session reuse** is mandatory for the data channel; clients without it fail.
   - **No SNI:** the printer rejects SNI on local IP addresses; TLS is opened without a server name.
   - **USB stick only:** FTPS writes only to the inserted stick (root directory), never to the internal storage
     (FTP error `553`). The internal storage is reachable only through a separate protocol on port 6000, which is
     not used. No stick, no print start.
   - Streamed, never held in memory as a whole; free space checked before, size verified after, old files on the
     stick cleaned up. The printer does not know the FTP command `AVBL` (confirmed by spike B on 2026-12-16): the
     free space comes from the report (`ipcam.tl_external_free_kb`, `tl_external_total_kb`).
   - *Check: AP-01; implementation AP-21.*
4. **File format and print start**
   - Jobs are **`.gcode.3mf`** files sliced in OrcaSlicer, started with MQTT `project_file`:
     `param: "Metadata/plate_N.gcode"`, `url: "ftp:///<file name>.gcode.3mf"` (URL form from version 1; confirmed by spike B on 2026-12-16: a print with the AMS started this way).
   - **The plate is chosen, not fixed:** a file can hold several plates; `N` is the plate of the job. An upload
     from OrcaSlicer carries the G-code of one plate only (the thumbnails of all), and names it in the form field
     `plateindex`; the bridge takes `N` from there and from the file, never assumes plate 1 (AP-03, 2026-12-16).
   - The command carries `ams_mapping` (or `use_ams: false` for the external spool) and the options bed levelling,
     flow calibration and timelapse. With a **wrong `ams_mapping`** the printer pauses instead of starting, so the
     mapping comes from the pre-flight check.
   - **External spool:** `use_ams: false`, `ams_mapping: [-1]`, `ams_mapping2: [{ams_id: 255, slot_id: 0}]` (confirmed
     by spike B on 2026-12-16/17: accepted, the print ran).
   - **No start during a filament load:** a `project_file` sent while a load purge was still running was refused
     with `result` FAIL, `reason` "ERROR STATE" (confirmed by spike B on 2026-12-16/17); the same start worked once
     the purge was over (`ams.ams_status` 768).
   - Raw `.gcode` (`gcode_file`) is not used: current firmware often ignores it, and it has no AMS mapping.
   - Single G-code lines: `gcode_line`, admin only. Skip objects: `skip_objects` with the object IDs from
     `Metadata/slice_info.config`.
   - *Check: AP-01 (one start with the AMS, one with the external spool).*
5. **AMS, external spool and filament data**
   - The AMS's RFID reader accepts only signed Bambu tags (RSA-2048) and ignores others (`tag_uid` stays empty).
     Third-party spools are identified only by the NFC reader on the server. Confirmed by spike B on 2026-12-16/17:
     our NTAG215 tag on a spool's flange is invisible to the AMS, in both orientations.
   - **Telling a Bambu spool from another in the reports:** a non-zero `tag_uid` (and `tray_uuid`) does.
     `tray_is_bbl_bits` does not: it mirrors `tray_read_done_bits` and is 1 for third-party spools too (confirmed by
     spike B on 2026-12-16/17).
   - **A Bambu spool carries two tags**, one in each side of its hub, each with its own UID. `tag_uid` is the
     4-byte UID of the tag facing the AMS's reader followed by `00000100` (16 hex digits); the NFC reader on the
     server reads the same 4 bytes (confirmed with one spool on 2026-12-18). A spool fits into a slot one way only,
     so the AMS always reads the same one of its two tags. `tray_uuid` identifies the spool and stayed the same
     after reinserting it; the bridge keys Bambu spools on it, not on a tag UID.
   - **External spool in the reports:** `ams.tray_now` shows `"0"` while it is loaded; `device.extruder.info[0].snow`
     `65280` (0xFF00) identifies it (confirmed by spike B on 2026-12-16/17).
   - **Slot feed check and manual RFID re-read (confirmed on the P2S + AMS 2 Pro on 2026-12-18):**
     `{"print":{"command":"ams_select_slot","ams_id":<n>,"slot_id":<0–3>}}` runs a brief ~3.6 s feeder check/wiggle
     on a loaded slot (`tray.state` `11 → 27 → 11` and `ams.tray_hall_out_bits` pulsing `1 << slot`, no motion on an
     empty slot; works even with filament in the extruder). `{"print":{"command":"ams_get_rfid","ams_id":<n>,"slot_id":<0–3>}}`
     re-reads the RFID tag and re-estimates `remain` on Bambu spools (~37 s; third-party spools take ~21 s and keep
     their manual settings), only when the extruder is empty (`snow === 65535`). During `ams_get_rfid`, `snow` and
     `ams.tray_now` temporarily point to the slot being read — not an active print feed (see `todo`
     `ams-slot-check-and-reread`).
   - **`ams_filament_setting`** writes a slot. Its fields: `ams_id`, `tray_id`, `tray_info_idx`, `tray_color`
     (`RRGGBBAA`), `nozzle_temp_min`, `nozzle_temp_max`, `tray_type`. Nothing else.
   - **`tray_info_idx` is the Bambu filament ID** (for example `GFL99`, generic PLA). Without a matching ID printer
     and slicer mistreat the filament, so every spool carries one, by default derived from its material.
   - **The K factor is not part of `ams_filament_setting`.** The K value (pressure advance) is a calibration
     profile stored in the printer, assigned to a slot with **`extrusion_cali_sel`**. The printer can lose the
     assignment (for example after a restart), so the bridge sets it again before a print. Which profile: the one
     of `extrusion_cali_get` with the spool's filament ID and the current nozzle; none or several → the default
     (`cali_idx` -1) (decided 2026-12-18).
   - The bridge reads back whether the printer took the data. Slots with original Bambu spools are never
     overwritten.
   - **Addressing:** a slot is `ams_id` + `tray_id`. External spool: `ams_id 255`, `tray_id 254`. An AMS HT has
     IDs of its own (to be taken from the protocol reference when one is added). Never assume a single AMS.
   - *Check: AP-01 (`ams_filament_setting` and `extrusion_cali_sel` on one slot).*
6. **Camera (port 322)**
   - RTSPS on `322`, only with "LAN Only Liveview". The printer usually allows one camera connection: go2rtc holds
     it and fans it out to every viewer.
   - **No transcoding** (no FFmpeg re-encoding) of the 1080p stream: passthrough as WebRTC, MSE as fallback.
   - **One exception,** set by the owner on 2026-12-18: the phone layout of the app gets a 720p stream at 30
     frames a second. It is re-encoded with the hardware encoder of the server's graphics, never in software, and
     only while someone watches it. The encoder was tried that day ([HARDWARE.md](HARDWARE.md#server)); the stream
     is in use since 2026-12-21 ([DECISIONS.md](DECISIONS.md#camera-for-friends-outside-the-vpn)).
   - *Check: AP-01; implementation AP-15.*
7. **Plate clearance (safety gate)**
   - The bridge keeps a **plate state per printer**: `clear`, `occupied` or `unknown`.
   - Every print occupies the plate – from the queue, from the printer's touchscreen or directly from a slicer.
   - When `print.gcode_state` turns `FINISH` or `FAILED` the plate stays `occupied`; the queue **never** starts the
     next job by itself. Only a person's explicit, deliberate confirmation (in the app or on the touch panel, not a
     single accidental tap) sets `clear`.
   - In the app the admin can confirm from afar: the confirmation dialog shows the live camera image (decided on
     2026-12-15) and asks in two steps. On the touch panel, which stands at the printer, holding the button for
     1 s is the confirmation, without a second question (decided on 2026-12-18; 2 s until bruno-bridge v0.6.0). The
     bridge still refuses a confirmation while it cannot see the printer.
   - After a restart of the bridge the plate is `unknown` and the queue is locked until someone confirms.
   - The next job starts only if the plate is `clear`, the printer is ready and the pre-flight check passed. A
     failed print is never repeated automatically. Nothing bypasses this, not even a slicer upload asking for
     "print now".
   - **Which plate lies on the bed** (textured PEI, engineering, super tack …) is a second fact the bridge keeps per
     printer, next to the plate state. A person can always set it on the touch panel or in the app (module 6), and
     it survives a restart. The P2S also checks the front-left plate marker with its chamber camera at every print
     start (`stg_cur` `11`) and reports `device.plate.cur_id` (`"P0101"` Textured PEI, `"P0501"` Engineering Plate,
     `"00000"` when unreadable such as Cool Plate SuperTack; `plate-detection-spike`, 2026-12-17/18). Swapping the
     plate while idle never updates `device.plate` by itself, though an explicit idle scan (`G28 A` + `G1 Z50` +
     `M972 S19 P1 T50000`, allowed only when the plate is `clear`) does. **Design (decided 2026-12-18):**
     1. When the printer reports a fresh known `cur_id` (not `"00000"`), the bridge updates `plate_type` from it;
        the manual selection remains authoritative for unrecognised / third-party plates (like Cool Plate SuperTack).
        Neither changes `plate.state` (setting or detecting the plate type is never a `clear` confirmation and never
        revokes one).
     2. On a plate mismatch (`print_error` `0x05008051` / `83918929`) or unread marker (`0x05008062` / `83918946`),
        the P2S pauses (`gcode_state` `PAUSE`, `hms` empty) as a second safety net; the bridge surfaces `print_error`
        and exposes `ignore` (`command: "ignore"`) alongside `resume` (re-check) and `stop`.
   - *Check: AP-22, with a test for every transition; AP-01 / `plate-detection-spike` for what the printer's own plate check reports.*
8. **NFC reader and tags**
   - **ACR1552U** over USB and PC/SC on the server. No other reader, no second driver (no PN532). The owner's
     reader is the ACR1552U-M1, which the ACS driver shows as two slots; the bridge uses the contactless one.
   - **The contactless slot is chosen by its name** (it contains "PICC"), **never by its index** or the number at
     the end of the name: after unplugging and replugging, the two slots swapped their numbers (AP-02 on Debian,
     2026-12-16). The SAM slot is never watched.
   - Writable **NTAG215** stickers (NTAG216 alike). The **UID** identifies the spool; the master data is also on
     the tag as NDEF `application/json` in the **OpenSpool** format (`protocol`, `version`, `type`, `color_hex`,
     `brand`, `min_temp`, `max_temp`). Tags are **never locked**.
   - **Tags of original Bambu spools** (MIFARE Classic 1K, 4-byte UID) are read for their UID only: never written,
     never authenticated, no keys. A connect can fail once ("card is unpowered"); the next placement reads it.
   - *Check: AP-02; the Bambu tags on 2026-12-18.*
9. **Smart plug**
   - Voltcraft SEM6000. It takes one Bluetooth LE connection at a time, and an MQTT bridge on the server holds it
     (Home Assistant uses the plug too), so **bruno never connects to the plug over Bluetooth**: it is a client of
     the server's local MQTT broker. The topics are in
     [DECISIONS.md](DECISIONS.md#the-smart-plug-through-the-existing-mqtt-bridge-2026-12-18); a switch (`set`) is
     never retained, or the plug would switch again whenever the MQTT bridge reconnects (confirmed on the server on
     2026-12-19).
   - **A person's off is never refused** (decided on 2026-12-19): a hot nozzle or bed, high power, an active job or
     too few readings are hints below the button. While the printer may be printing (it prepares, prints or is
     paused, or a queue job is uploading, starting, printing or paused) the off is an emergency stop: a 10 s hold,
     and `"emergency": true` in the API. Otherwise switching on and off is a hold of 2 s.
   - **Nothing switches off by idle time on the server.** The only automatic off is a job's "Power off after the
     print": after a completed job, once the nozzle is below 50 °C or 15 minutes have passed, and not while another
     released job waits ([module 7](#module-7-smart-plug-and-energy-new)).
   - *Check: AP-44; on the server since 2026-12-19 (bruno-bridge v0.6.0).*
10. **Server and touch display**
    - One server, minimal Debian on **amd64**. Native modules only have to build there.
    - Low power draw and little heat are the aim: no transcoding (item 6), and no live camera on the panel by
      default (possible later).
    - `cage` brings **no on-screen keyboard**: the panel page needs no text input, except where a keyboard inside
      the page covers it (the spool form of module 3, decided 2026-12-18).
    - The display under `cage` (tried 2026-12-17/18, [HARDWARE.md](HARDWARE.md#touch-display)): landscape, touch
      maps 1:1, a USB port of the server powers it. `cage` has no idle handling; the kiosk role's own helper dims and
      switches it off (DDC/CI and `wlr-randr`), no larger compositor needed. The display goes dark on the lost HDMI
      signal once the output is off, not on DDC/CI's power-off, and the helper switches the output off again when a
      restart of `cage` brings it back (2026-12-19).
    - **The size of the UI comes from Chromium's page zoom** (1.5), the output scale stays 1: `cage` 0.2 has no
      fractional-scale protocol, so a fractional output scale gives blurry text. `cage` resets the output scale
      after an HDMI hotplug, so the kiosk role checks and restores it.
    - *Check: AP-13 (provisioning and operation on the server), AP-45 (display, kiosk and the open points above).*

## 5. Functional scope (modules)

Underneath all modules: the bridge skeleton (AP-10) and connectivity and operation (AP-13), see section 9. Every
screen and every text for people is in English and German.

### Module 1: Printer bridge and live telemetry

AP-11, AP-12, AP-14, AP-24, AP-41, AP-42, AP-43.

- A stable MQTTS connection that reconnects by itself and resynchronises; the app sees whether the bridge reaches
  the printer, and since when it does not.
- Live telemetry over WebSocket, a snapshot over REST: `gcode_state` (`IDLE`, `PREPARE`, `RUNNING`, `PAUSE`,
  `FINISH`, `FAILED`); progress `mc_percent`, remaining time `mc_remaining_time`, layers; temperatures (nozzle,
  bed, chamber) and fans; every AMS unit and slot including the external spool (filament, colour, material,
  temperature, humidity, active slot); HMS messages.
- **HMS texts:** the printer reports codes only. A catalogue turns them into English and German text; unknown codes
  are shown as the code (AP-43). The texts are Bambu Lab's, without a licence, so **no repo holds them**: every
  deploy fetches a built copy from ha-bambulab at a pinned commit into the bridge's data folder
  (`/var/lib/bruno-bridge/hms-catalogue.json`), retries, and reports a bridge left without texts; the bridge then
  shows the codes alone. `GET /api/health` shows `hms_texts`; the tests use made-up texts
  ([DECISIONS.md](DECISIONS.md#hms-texts-fetched-never-committed-2026-12-19)).
- Control: pause, resume, cancel, speed level (Silent, Standard, Sport, Ludicrous), light (AP-24); **skip
  objects** in a running print (AP-41).
- **Extended control** for the admin (AP-42, in the bridge since bruno-bridge v0.5.0): temperatures, set back to 0
  by the bridge after 30 minutes; the part cooling fan; the air duct mode; loading and unloading an AMS slot; one
  `gcode_line` from an allowlist that neither moves nor heats. Refused during a print, a filament change and a
  queue job; heating needs the plate `clear`. Axis moves and homing wait for a recording (to-do
  `extended-control-moves-after-recording`).
- The section "Printer" in the app, admins only (AP-14).

### Module 2: Machine queue and file pipeline

AP-20, AP-21, AP-22, AP-23, AP-24, AP-26, AP-27.

- **Terms:** a *job* is one plate of a `.gcode.3mf` on the machine, owned by the bridge. A *request* is a friend's
  print wish, owned by the app. A job can point to a request; a request can have several jobs. (The app's code
  keeps requests in a table named `jobs`; in this scope "job" always means the machine job.)
- Jobs are uploaded, reordered, held, deleted and re-queued. A job on hold can be edited: slots chosen by hand and
  the print options (bruno-bridge v0.5.0; a release runs the pre-flight again).
- **Metadata** from the file, read without loading it whole: per plate thumbnail, print time, filaments (material,
  colour, grams) and objects; printer model, nozzle diameter, plate type.
- **Pre-flight check:** printer model, nozzle and plate type must match, otherwise no start. A proposed mapping
  filament → slot, changeable by hand: a wrong material blocks and cannot be waved through; a colour of the same
  family fits (a dark green for a green), a strongly different colour (blue for white) or too little filament
  warns ([decision](DECISIONS.md#filament-colour-in-the-pre-flight-2026-12-18)).
  Result: the `ams_mapping` or a start with the external spool.
- **The plate type** of the file is compared with the plate set on the touch panel (section 4, item 7). While
  none is set the check fails and says so. The printer's own plate check stays a second net, as far as it knows
  the plates in use; whether the bridge passes the plate type on with the start is decided after AP-01.
- **Execution:** FTPS upload → `project_file` with the chosen plate → monitoring → plate `occupied` until
  confirmed (section 4, item 7).
- **Reports to the app** (started, finished, failed; idempotent): the request status follows, and the app marks a
  request done without a deduction of its own (AP-27).
- **Print history** in the bridge: duration, result, usage per spool, energy and its cost (module 7).
- In the app: job list, mapping dialog, plate clearance, linking a job to a request (AP-26). On the touch panel:
  the same queue without the upload and the link to a request (module 6).

### Module 3: NFC spools and filament

AP-30, AP-31, AP-32, AP-33, AP-34, AP-35 (AP-36 not planned).

- **Spools belong to the app** (inventory items of type filament). The bridge keeps a read-only copy so that
  scanning and printing work without internet; it has no spool model of its own.
- **New spool fields in the app** (AP-32): NFC UID (unique), the Bambu spool ID (`tray_uuid`, unique, Bambu spools
  only), filament ID (default from the material, changeable), nozzle temperature from/to. No K profile: the bridge
  selects the printer's K profile for the spool's filament ID and the nozzle (decided 2026-12-18).
- **Tags:** the UID points to one spool (identical spools stay apart, each with its own remaining weight); the
  master data is also on the tag in the OpenSpool format.
- **Scans are handled on the touch panel only** (decided 2026-12-18): the owner stands at the printer anyway. The
  app does not react to scans and does not write tags.
- **A blank tag on the reader:** the panel asks whether to create a new spool, or to link a spool the inventory
  already has (search). Creating uses a form like the app's, built for little typing: "like spool …" copies an
  existing spool, material, maker and colour are choices, the name is built from them, and a keyboard inside the
  page covers the rest. On confirm the bridge creates the spool in the app's inventory (with the tag's UID),
  then asks for the tag again – or uses it at once if it still lies on the reader – and writes it. Needs the
  internet; without it the panel says so.
- **A known tag on the reader:** the panel shows the spool and a dialog that waits 60 s for it to be pushed into
  a slot, with a cancel button. A slot can also be chosen on the panel; the external spool only that way (it
  reports no insertion). After 60 s without an insertion the spool counts as put aside.
- **Automatic slot detection:** if the AMS reports filament pushed into a slot during the 60 s, the bridge assigns
  the spool there, waits until the AMS has finished reading the slot, sends `ams_filament_setting`, selects the K
  profile and reads both back. The assignment survives a restart; an emptied slot releases it.
- **Original Bambu spools** need no scan and are never written (neither tag nor slot): the AMS reads them and the
  bridge keys them on `tray_uuid`. The first time an unknown one shows up in a slot, the panel offers to create it
  in the inventory – prefilled with what the AMS reports (material, colour, filament ID, weight, fill level) – or
  to link an existing spool. Scanning one at the reader shows the spool if its tag UID is known, otherwise asks to
  push it into the AMS; a scan followed by an insertion within the window teaches the bridge that tag UID.
- **Usage:** after each print the grams per filament from the file are deducted from the spools in the assigned
  slots, proportionally after a cancel. **Only the bridge deducts**, by a booking in the app that waits while the
  internet is down and is never made twice. A slot without a spool gives a visible hint.
- In the app's inventory section: the spool fields and an AMS view – which spool is in which slot (AP-35). Web NFC
  on Android (AP-36) is not planned (2026-12-18): scans belong to the touch panel.

### Module 4: OrcaSlicer integration

AP-03 (spike), AP-25, AP-06 (spike), AP-37.

- An upload endpoint in the bridge: a subset of the OctoPrint API (`GET /api/version`, `POST /api/files/local`)
  with its own key. A copy of the P2S profile in OrcaSlicer uses `bbl_use_printhost` and `use_3mf`, so "Upload"
  sends a `.gcode.3mf`.
- The file is written to disk (size limit), parsed and queued. It **never starts by itself**, even if the slicer
  asks for "print now".
- **AP-03 tried it on 2026-12-16** (OrcaSlicer 2.5.4): both options work; the key arrives as `X-Api-Key`; the
  upload carries one plate, named in the form field `plateindex` (section 4 item 4). The slicer shows no AMS or
  device information this way.
- **The filament list follows the AMS** (decided on 2026-12-16, [DECISIONS.md](DECISIONS.md#orcaslicer-without-bambus-network-plug-in-the-filament-list-through-our-own-plug-in-2026-12-16)):
  picking the filaments by hand is too cumbersome for the owner, and Bambu's network plug-in and a "virtual printer"
  are ruled out. Instead an own OrcaSlicer plug-in (Python, AP-37) registers a printer agent that reports the bridge's
  slots, so OrcaSlicer's own AMS sync button sets the slot count and colours for the bridge's printer preset (live
  test 2026-12-17: one entry per spool, an empty slot skipped, duplicates accepted by the owner), and its script part
  upgrades the filament presets per slot (not yet tested). The list follows when the button is pressed and, for the
  script part, when the printer preset is selected, a new project starts and the AMS changes. A filament type in the
  inventory carries the name of the OrcaSlicer filament preset for third-party spools (`inventory-orca-preset-name`,
  `bridge-orca-preset-per-slot`). Spike AP-06 passed the native AMS sync test on 2026-12-17 (remaining user-preset
  upgrade checks belong to AP-37); the `OrcaSlicer.conf` helper stays as fallback. The pre-flight (AP-23) stays the
  safety net.
- **A page of the bridge in OrcaSlicer's Device tab** (`GET /device`, `orca-device-tab-page` done 2026-12-18): the
  print host's "Device UI" field turns the Device tab into a web view of that URL (live in OrcaSlicer; follow-up
  `device-camera-live-badge-red`). The top-level page load carries no API key; OrcaSlicer adds the preset's key only
  to the requests the page itself makes, as the header `X-API-Key`. The AMS sync keeps working with "Device UI" set.

### Module 5: Camera and push notifications

AP-15, AP-40 (channel: AP-27).

- **Camera:** go2rtc passes the stream through into the app's printer view, over the VPN; it ends when the view
  closes.
- **Camera for friends** (set by the owner on 2026-12-18): a user with the camera permission sees live video
  while a request of their own prints, without the VPN. The bridge sends the video out to the app; no friend
  reaches the bridge ([DECISIONS.md](DECISIONS.md#camera-for-friends-outside-the-vpn)).
- **The size follows the layout** (set by the owner on 2026-12-18): 1080p as the camera sends it in the desktop
  layout and in OrcaSlicer's Device tab, 720p in the phone layout (section 4, item 6).
- **Push:** the bridge reports events, the app sends Web Push with the keys and subscriptions it already has; the
  bridge builds no push of its own. Events: print finished (with the request to clear the plate), pause or
  filament change, HMS error. Recipients: the admin, for "finished" also the owner of the request. Texts in the
  recipient's language.

### Module 6: Touch panel at the printer (new)

AP-45.

- A page on the server's touch display, shown by Chromium in `cage` and served by the bridge on the same machine
  (loopback); works without internet and without the app.
- Shows status and progress, AMS slots, current and next job, plate state. Actions: "plate is clear" (deliberate),
  pause, resume, cancel, light, power (module 7), loading a scanned spool into a slot, creating or linking a spool
  for a blank tag and for a new Bambu spool (module 3).
- **The queue is run from the panel** (decided by the owner on 2026-12-18: it is where the queue is used most of
  the time): releasing a job – which starts it once the plate is clear –, putting it on hold, moving it, deleting
  it, and queueing an ended job again from a short history. The rules are the queue's own (module 2, section 4
  item 7): a release needs a passed pre-flight and shows its filament mapping and warnings first, and nothing
  starts unless the plate is confirmed clear. Files still come from OrcaSlicer or the app, never from the panel.
  The panel's token may also edit a job on hold (module 2); the panel has no screen for it yet.
- **"Plate is clear" is a hold of 1 s**, without a second question (section 4 item 7); after a print of the queue
  "Print failed" beside it records the outcome.
- **Power** (module 7): the plug's reading in the top bar, switching on and off on a hold, and each job's switch
  "Power off after the print" in its details and in the running job's view.
- **The plate on the bed** is a field of the start screen, always visible. A tap opens the list of plate types:
  that is how the owner tells the bridge about a plate change. It is a fact like the plate state, not a setting,
  so the panel's token may write it. The app's printer view shows it and can set it as well. Plate types keep their
  English original names in both languages, on the panel and in the app (decided on 2026-12-19).
- Its own token: the queue and the plate, but no file upload, no G-code, no settings. No on-screen keyboard in
  `cage`: text only through a keyboard inside the page (the spool form of module 3).
- No live camera by default, for power and heat (the printer is right there); possible later.
- The status parts can come with phase 1; the plate clearance needs AP-22.

### Module 7: Smart plug and energy (new)

AP-44, done in bruno-bridge v0.6.0 and the app v1.14.0 (2026-12-19).

- The bridge reads and switches the SEM6000 through the MQTT bridge that already holds the plug's Bluetooth
  connection on the server ([decision](DECISIONS.md#the-smart-plug-through-the-existing-mqtt-bridge-2026-12-18)).
- The printer is switched on and off from the app's printer view and the touch panel, on a hold of 2 s; state,
  power, voltage, current, frequency and today's energy are shown, stale values marked. A person's off is never
  refused; while the printer may be printing it is the emergency stop on a 10 s hold (section 4, item 9).
- **The energy of each print** – from the plug's counter, with the summed power as a cross-check – is kept on its
  print record and sent in the job's end event to the app, with its cost at `PLUG_EUR_PER_KWH` (0.32 €/kWh). The app shows it next to the filament cost.
- **"Power off after the print"**, a switch per job, set with the release and changeable until the job ends, in
  the app and on the panel: after a completed job the bridge waits for the nozzle to cool below 50 °C, at most 15
  minutes, and switches the plug off; not after a failed or cancelled job, and not while another released job waits.
- **No automatic off by idle time on the server** (decided on 2026-12-19): the bridge's `PLUG_AUTO_OFF_MINUTES`
  stays unset there.

### Module 8: Slicing on the server (new, 2026-12-15)

AP-05 (spike), AP-60, AP-61, AP-62. Decided by the owner on 2026-12-15
([DECISIONS.md](DECISIONS.md#slicing-on-the-server-2026-12-15)).

- **The flow:** on a request with an STL the admin presses "Print now" – also from a phone, over the VPN. The
  printer is switched on through the plug at once (module 7). The app opens a slicing view in two steps:
  1. *Set up:* a 3D view of the model, turned in steps of 15°, 30°, 45° or 90° about each axis, laid on a face
     that is tapped, or oriented by the slicer; a spool from the AMS or the external spool; one of the owner's
     process profiles, for example one with tree supports. The plate type is the plate on the bed (module 6).
  2. *Check:* the sliced result as model and supports, not every layer; print time and grams, with a warning when
     the spool's remaining weight is too low; the plate confirmation with the live camera image; the start.
- **Slicing:** the bridge fetches the model file from the app, slices it with OrcaSlicer's command line and makes a
  job of the result. From there it is an ordinary job – queue, pre-flight, upload, start (modules 1 and 2);
  nothing is bypassed.
- **Limits:** an STL or, since 2026-12-22, an unsliced 3MF project with its cut-outs and colours
  ([SLICING_3MF.md](SLICING_3MF.md)); one plate, the existing profiles, turning only. No painting in
  the app, no editing of supports, none of a project's own settings, no STEP.
- **Profiles:** the owner's OrcaSlicer profiles (the desktop runs in stealth mode, without a cloud) are kept in a
  git repository on the server; the bridge slices with a copy and never edits them. Server and desktop run the
  same OrcaSlicer version.
- **OrcaSlicer on the server:** unmodified, at a pinned version, as a separate process (AGPL-3.0, used as a
  program). Its own user, no network, writes only to a temporary folder, limits on memory and CPU, one slicing at
  a time.
- **Cancelling** the flow switches the printer off again – never while printing or with a hot nozzle. That off is
  automatic, not a person's, so it keeps the strict rule; only a person's off is never refused (2026-12-19,
  [decision](DECISIONS.md#switching-by-a-hold-a-persons-off-is-never-refused-2026-1218-19)).
- *Check: AP-05 – the command line without a display on Debian 13, the time on the N150, profiles that inherit
  from system presets, and that the printer starts the result.*

### Additions decided on 2026-12-14

The owner set the feature target – a level comparable to Bambuddy for one printer – and took the additions
below. The table with what each one extends, and the list of what is noted for later, is in
[DECISIONS.md](DECISIONS.md#feature-target-and-additions-2026-12-14).

- Module 1: the USB stick and the door in the printer state; a firmware guard; loading and unloading a slot; the
  airduct mode; HMS actions and a history of HMS messages.
- Module 2: no start without a stick; the outcome of a print asked with the plate clearance; **live progress for
  the owner of a request** (AP-47) – progress, layer, remaining time and state of their own print, served by the
  app from a snapshot the bridge sends. Friends still never reach the bridge.
- Module 3: the automatic slot detection keeps its one order, scan first and insert afterwards. A second order
  (insert first, scan afterwards) was considered and declined.
- Module 5: push events that can be switched per event.
- Module 6: the plate on the bed as a field of the touch panel's start screen; the pre-flight check compares the
  plate type of the file with it.
- Module 7: the electricity cost of each print from its energy and a price per kWh.
- New: AMS drying (AP-46) – start, stop, state and a humidity warning.

## 6. Data ownership and conceptual data model

Every kind of data has exactly one owner; the other side queries it or keeps at most a copy for lookups.

| Entity | Owner | Core fields / note |
| --- | --- | --- |
| **Request** | App | Unchanged, `queued → printing → done → picked_up`; follows the reports of its jobs and keeps the latest progress snapshot of its running job. Users and push subscriptions stay in the app too. Its model files stay in the app; the bridge fetches a copy to slice one (module 8) |
| **Spool** | App | Inventory item of type filament: material, colour, remaining weight (`quantity`). New in its `attributes` (AP-32): `nfc_uid` (unique), `bambu_tray_uuid` (unique, Bambu spools), filament ID (`tray_info_idx`), nozzle temperature from/to. Like every inventory item and location it has a `code`, the number people read and print (`F001`; `T001` parts and tools, `O001` locations; since the app v1.13.0) |
| **`Job`** | Bridge | `id`, `request_id` (nullable), `filename`, `file_path`, `plate`, `thumbnail_path`, `queue_position`, `status` (`QUEUED`, `UPLOADING`, `PRINTING`, `PAUSED`, `COMPLETED`, `FAILED`, `CANCELLED`; the full state machine is AP-22's), `estimated_time_s`, `required_filaments_json`, `ams_mapping_json`, `filament_overrides` (slots chosen by hand), `bed_leveling`, `flow_cali`, `timelapse`, `power_off_after` (module 7), `created_at`, `started_at`, `finished_at` |
| **`PlateState`** | Bridge | `state` (`clear`, `occupied`, `unknown`), `since`; one per printer, `unknown` after every start of the bridge. Next to it the plate on the bed (`plate_type`, unset until set on the touch panel or in the app, or taken from the printer's plate detection – section 4 item 7), which a start of the bridge keeps |
| **`AmsAssignment`** | Bridge | `ams_id`, `tray_id` (external spool `255` / `254`), `spool_id` (→ spool in the app) |
| **`PrintRecord`** | Bridge | `job_id`, `started_at`, `finished_at`, `result`, grams per spool, energy (`energy_wh`, how it was measured) and the price per kWh it was costed at; the energy and its cost reach the app in the job's end event |
| **`SpoolCopy`** | Bridge (copy) | What scanning and printing need from the app's spools; refreshed from the app, never edited in the bridge |
| **Outbox** | Bridge | Events and usage bookings waiting for the app; each delivered exactly once |
| Slicing profiles | The owner's OrcaSlicer | Machine, process and filament presets, kept in a git repository on the server; the bridge slices with a copy and never edits them (module 8) |
| Printer state | Printer | In the bridge's memory only, including what the printer reports for each slot |
| Credentials, tokens | `.env` | Never in a database or a repo |

Changed against version 1: no `Printer` table (one printer is configured in `.env`), no
`WAITING_FOR_PLATE_CLEAR` job status (the gate is the plate state), no `Spool` table in the bridge.

## 7. Phases and acceptance criteria

Work incrementally along these phases and do not build later phases in advance. Against version 1 there is a
phase 0, the camera and the slicer upload come earlier (they depend on nothing), and the filament phase can run
alongside the print phase.

| Phase (milestone) | Work packages | Depends on |
| --- | --- | --- |
| 0 – Clarify | AP-00 to AP-03 (AP-04 dropped), AP-05, AP-06 | – |
| App merge | AP-50 to AP-57 – done on 2026-12-14 | Both apps bilingual on `main`; runs alongside phase 0 |
| 1 – Read | AP-10 to AP-15 | Phase 0, except AP-05 |
| 2 – Print | AP-20 to AP-27, AP-45, AP-47 | Phase 1; AP-25 also on AP-03 |
| 3 – Filament | AP-30 to AP-37 | Phase 1; the deduction (AP-34) needs the jobs of phase 2; AP-37 also on AP-06 |
| 4 – Comfort | AP-40 to AP-44, AP-46 | Phase 2 |
| 5 – Slice | AP-60 to AP-62 | Phase 4, and of phase 3 the spools in the slots (AP-33); AP-05 |

State on 2026-12-19 (bruno-bridge v0.6.0, the app v1.14.0): phases 1 and 2 are in, with the queue run from the
touch panel; phase 3 is under way. Of phase 4 the smart plug (AP-44) is done; the push per printer event (AP-40),
the extended control in the bridge (AP-42, without axis moves and homing) and the HMS catalogue in the bridge (the
first step of AP-43) are built; skip objects (AP-41) and AMS drying (AP-46) are not.

**No frontend work starts before the app merge is done:** the app parts of AP-14, AP-15, AP-26, AP-27, AP-32,
AP-35, AP-36, AP-40, AP-41, AP-42 and AP-44 wait for it. Each package has its own acceptance criteria in its issue;
a phase is done when the following holds.

**Phase 0 – Clarify** (no production code)

- On the owner's P2S, by script: a `.gcode.3mf` uploaded and started, once with the AMS and once with the
  external spool; `ams_filament_setting` and `extrusion_cali_sel` tried; the camera seen through go2rtc; a whole
  print and a filament change recorded for the mock; the firmware recorded in section 4.
- On the server: the ACR1552U reads an NTAG215 UID and writes OpenSpool data that a phone reads back; the NFC
  library is chosen.
- OrcaSlicer uploads a `.gcode.3mf` to a test endpoint.
- For the filament list in OrcaSlicer, not holding up phase 1 (AP-06): an OrcaSlicer plug-in sets the filament preset
  (and, if possible, the colour) per slot of the bridge's printer preset from the bridge's slot data, with a Bambu
  preset that uses a third-party print host and in stealth mode; otherwise the helper for `OrcaSlicer.conf` is built.
- This scope exists (AP-00), and deviations found above are written back into it.
- For phase 5, not holding up phase 1 (AP-05): OrcaSlicer's command line slices an STL with the owner's profiles
  on Debian 13 without a display, its time on the server is known, and the printer starts the result.

**App merge** – met on 2026-12-14 ([MIGRATION.md](MIGRATION.md))

- The inventory is an admin-only section of `printing-queue-app`; a test calls every inventory route as a
  non-admin and gets a refusal.
- The data has moved with its IDs: counts match, photos and printed QR labels still work.
- The old address redirects; `inventory-app` is archived and no longer a submodule anywhere.

**Phase 1 – Read**

- Status, AMS and camera are live in the app's printer view.
- The bridge is reachable only from the tailnet (HTTPS) and the home network, and answers only with a valid token
  and only to the app's origins.
- With `MOCK_HARDWARE=true` everything runs without printer and reader, replaying the recordings of phase 0; the
  tests run against them.
- After a Wi-Fi dropout or a printer restart the bridge is back in sync by itself.
- The server is set up by the Ansible playbook; bridge and go2rtc come back by themselves after a power cut.

**Phase 2 – Print**

- Two jobs in a row: the second starts only after the plate is confirmed clear – also after a restart of the
  bridge, and also when the first print was started at the printer.
- A file from OrcaSlicer becomes a job and does not start by itself.
- A file for another printer model, nozzle or plate type is blocked; a wrong material blocks.
- A linked request follows its job in the app.
- The touch panel shows the state and confirms the plate without internet; its token cannot upload or send G-code.
- A job is released at the touch panel and starts once the plate is clear; the panel also holds, moves, deletes
  and queues a job again.
- The plate on the bed is set on the touch panel's start screen; a job whose file asks for another plate does not
  start and says which plate it needs.

**Phase 3 – Filament**

- Scan a spool, push it into a slot: the AMS shows material and colour, and the K profile is selected.
- An unknown tag leads to a new spool; a written tag reads back as OpenSpool.
- In OrcaSlicer the filament list of the bridge's printer preset follows the AMS (AP-37).
- After a print the remaining weight of each spool used is right (after a cancel, proportionally); a booking made
  while the internet was down arrives later, exactly once.

**Phase 4 – Comfort**

- The push for "finished" arrives on a real phone, in the recipient's language.
- An object is skipped in a running print; HMS codes appear as English and German text.
- The plug switches the printer and records the energy per print; while printing, switching off needs the 10 s
  emergency hold (section 4 item 9).

**Phase 5 – Slice**

- From a phone over the VPN: an STL on a request is turned, given a spool and a profile with tree supports,
  sliced on the server, checked as model and supports, and started. The printer was switched on by the plug when
  the slicing view opened.
- The start needs the plate confirmed clear; the confirmation dialog shows the live camera image.
- OrcaSlicer runs without network and within its limits; a model it cannot slice ends with a message, not a hang.
- Cancelling the slicing view switches the printer off again.

## 8. Out of scope

- No Bambu Cloud APIs, no Bambu Connect, no MakerWorld.
- No attempt to break Bambu Lab's RSA signatures or to clone original tags.
- No slicing on the bridge beyond module 8: STLs of one request or an unsliced 3MF project, one plate at a time, the existing
  profiles, turning and the number of copies only. No painting, no editing of supports, none of a project's own settings, no STEP.
- No video transcoding.
- No automatic continuation of the queue without a manual confirmation of a clear plate; no automatic repeat of a
  failed print.
- No print-farm features: no printer groups, billing, batch orders or dispatch across printers; nothing for more
  than two printers.
- No Bambuddy: not as the engine behind our interface, not as a fork, none of its code (AGPL). It stays a
  reference for behaviour and a comparison on the bench.
- No second NFC reader or driver: the ACR1552U over PC/SC only.
- No second owner for data: no spool or request model and no Web Push in the bridge, no filament deduction in the
  app.
- No port forwarding or other exposure of the bridge to the internet.

## 9. Binding rules for the implementation

- **Layers and adapters:** `routes/` (HTTP, zod) → `services/` (logic) → hardware adapters and SQLite; services do
  not import from Hono. Hardware sits behind exchangeable interfaces – `PrinterService` (MQTT, FTPS),
  `QueueService`, `NfcService` (PC/SC), `PowerService` (the plug, over the server's MQTT broker).
- **Mocks and tests:** every hardware service has a mock, switched by `MOCK_HARDWARE=true`, so app, queue and panel
  can be developed on the development machine without printer, reader, plug or server. The printer mock replays
  `report` messages recorded on the owner's P2S (AP-01), and the tests run against these recordings. The queue's
  state machine has a test for every transition.
- **Access control:** the bridge is reachable from the tailnet (Tailscale Serve), the home network and, for the
  panel, loopback – never from the internet. Every request needs a token; CORS admits only the app's origins.
  Tokens by purpose: admin (app), touch panel (the queue and the plate; no file upload, no G-code, no settings),
  OrcaSlicer upload. A free `gcode_line` is for the admin only.
- **Secrets:** printer address, serial number, access code and all tokens come from `.env` only (with a
  `.env.example` in the repo), never from code, a repo or a database.
- **Resilience:** after a Wi-Fi dropout or a printer restart the bridge reconnects with a growing delay and
  resynchronises with `pushall`. The queue state survives a restart of the bridge, also in the middle of a print;
  the plate is then `unknown`. Reports and bookings to the app are buffered and idempotent.
- **Resources:** `.gcode.3mf` files are streamed for parsing and upload. Uploaded files and the database live on
  the server's NVMe. Low power draw and little heat stay the aim (section 4, item 10).
- **Languages:** every user interface (app, touch panel) and everything the bridge produces for people – API error
  messages, HMS texts, push notifications – exists in English and German. Code and documentation are in English.
- **Operation (AP-13):** the server – minimal Debian, `cage` with Chromium for the panel, systemd, Tailscale
  Serve – is provisioned by the Ansible playbook in `bruno-bridge`, run on the server itself. Bridge, go2rtc and
  the kiosk come back by themselves after a power cut; `GET /api/health`; rotated logs; a backup of the bridge
  database; size limits and cleanup for uploaded files on the server and on the printer's USB stick; a setup guide
  for printer, server and VPN in this repo (`docs/SETUP.md`). Bridge and go2rtc run as systemd services, without
  containers (section 3). The bridge is updated by the playbook, which builds the commit of a checkout brought to
the server as a git bundle (`bruno-bridge` choice B11, [SETUP.md](SETUP.md#6-provisioning-with-ansible)).
