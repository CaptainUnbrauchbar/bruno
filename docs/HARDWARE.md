# Hardware

> **Status:** Draft – written before the hardware was touched (2026-12-14). Steps marked *not tried* are from
> documentation only. On 2026-12-16 the server was set up and the NFC reader tried on it, and the printer spikes
> began (2026-12-16 to 2026-12-18); on 2026-12-17 the touch display was tried (picture, touch, brightness, scale),
> on 2026-12-18 the kiosk's scale and standby and the bridge's NFC service, on 2026-12-19 the smart plug through
> the server's MQTT bridge and the kiosk's off after the standby limit, on 2026-12-20 a printer error during a print
> (the screen's code and texts, the refused resumes, the printer's clock); the findings are in the sections below.

One place for the facts about the hardware: what each device is, how it is attached, what Debian 13 needs for it
and what is still open. Why this hardware was chosen is in
[DECISIONS.md](DECISIONS.md#hardware-one-home-server-at-the-printer); the rules the implementation must keep are
in [PROJECT_SCOPE.md, section 4](PROJECT_SCOPE.md#4-binding-hardware-and-protocol-constraints-must-read); the
setup is in [SETUP.md](SETUP.md).

States: **not tried** – from documentation only. **works** – tried on the hardware; the finding is recorded in
the device's section. **open question** – the documentation does not answer it.

## Overview

| Device | What it is | Attached | What Debian 13 needs | State |
| --- | --- | --- | --- | --- |
| Server | MINIX Z150-0dB, fanless: Intel N150, 16 GB RAM, 512 GB NVMe (YEESTOR GMT1000, DRAM-less); AMI UEFI firmware | – | `intel-microcode` (non-free-firmware) | works |
| Server graphics | Intel UHD Graphics of the N150 (Alder Lake-N, `8086:46d4`) | HDMI to the touch display | `firmware-intel-graphics` (non-free-firmware); kernel module `i915` | works (picture on the display tried 2026-12-17) |
| Server Ethernet | One 2.5 GbE port: Realtek RTL8125 (`10ec:8125`) | Not used: the server is on Wi-Fi | `firmware-realtek` (non-free-firmware); kernel module `r8169` | driver loaded, not used |
| Server Wi-Fi | Wi-Fi 6: Intel CNVi (`8086:54f0`) | Wi-Fi to the router, 5 GHz – the server's network connection | `firmware-iwlwifi` (non-free-firmware); kernel module `iwlwifi` | works |
| Server Bluetooth | Bluetooth 5.2 (MINIX manual): Intel, on USB (`8087:0026`) | Internal | `bluez` 5.82; firmware `intel/ibt-*` from `firmware-iwlwifi` | controller found; the plug's MQTT bridge uses it, bruno does not |
| Touch display | Waveshare 8DP-CAPLCD: 8 inches, capacitive touch, 1280 × 800, IPS, 10-point | HDMI for the picture; USB-C for touch and power | Picture: as server graphics (1280 × 800 over HDMI). Touch: USB HID, kernel module `hid-multitouch`. Brightness: `ddcutil` with the kernel module `i2c-dev` (loaded at boot by the role `kiosk`) | works (tried 2026-12-17/18), dimming and switching off included |
| NFC reader | ACS ACR1552U-M1, PC/SC | USB | `pcscd` 2.3.3 with the ACS driver `libacsccid1` 1.1.12 | works |
| Smart plug | Voltcraft SEM6000, Bluetooth LE with energy meter; the printer is plugged into it | Bluetooth LE from the server's MQTT bridge for the plug, less than a metre away; bruno reads and switches it over the local MQTT broker | `bluez` 5.82; the MQTT bridge and the broker, which are not part of bruno's playbook | works (through the MQTT bridge, 2026-12-19) |
| Printer | Bambu Lab P2S with AMS 2 Pro; Wi-Fi only | Wi-Fi, home network only | Nothing on the server; ports and modes in [PROJECT_SCOPE.md, section 4](PROJECT_SCOPE.md#4-binding-hardware-and-protocol-constraints-must-read) | works (spikes from 2026-12-16; the bridge reads it since 2026-12-17) |

"Expected" means: the usual Linux driver for this kind of device, not yet seen on this unit. The chips were read
on the unit on 2026-12-16 (section [Server](#server)).

Debian 13 ships kernel 6.12 (7.3 in backports); the server runs 6.12 without the backports kernel. Package
versions are those of Debian 13 on 2026-12-14.

### Ports of the server

From the MINIX user manual and spec sheet:

| Port | Count | Note |
| --- | --- | --- |
| USB-A 3.2 Gen 2 (10 Gbit/s) | 2 | |
| USB-A 2.0 (480 Mbit/s) | 2 | |
| USB-C 3.2 Gen 2 | 1 | "Data only" (spec sheet); "only for transferring data" (manual) |
| HDMI 2.1 | 2 | |
| RJ-45, 2.5 GbE | 1 | |
| DC in, 12 V | 1 | Adapter 12 V / 3 A included; about 1 A for the server itself (manual) |

## Recording the hardware

*Tried on 2026-12-16.* Run these once on the freshly installed system, before the playbook, and keep the output:

```bash
uname -r
cat /etc/debian_version
lspci -nnk
lsusb
ip -br link
ls /sys/class/bluetooth
bluetoothctl show
sudo dmesg --level=err,warn
sudo dmesg | grep -i firmware
```

- `lspci -nnk` shows each PCI device with its vendor and device ID and the kernel driver in use – this answers
  which Ethernet, Wi-Fi and graphics chips the unit has.
- `ls /sys/class/bluetooth` lists `hci0` if the kernel found a Bluetooth controller. `bluetoothctl` comes with
  the package `bluez`; if the command is missing, install it with `sudo apt install bluez` or run it after the
  playbook.
- `dmesg` needs `sudo` here; Debian restricts the kernel log to root (not confirmed for Debian 13; with `sudo`
  it works either way).
- In `sudo dmesg | grep -i firmware`, lines saying that a firmware file failed to load name a file that is
  missing. Write the file name into the findings below.

**Before you paste anything into the repository, remove MAC addresses, serial numbers and host names.** Where
they are:

| Output | What to remove |
| --- | --- |
| `ip -br link` | The third column: the MAC address of each interface |
| `bluetoothctl show` | The `Controller` line (the Bluetooth address); the `Name` and `Alias` lines (usually the host name) |
| `dmesg` | MAC addresses in the lines of network drivers; Bluetooth addresses; `SerialNumber:` lines of USB devices; the host name |
| `lsusb` | Usually nothing. Serial numbers appear with `lsusb -v` (`iSerial`), so do not paste that output unedited |
| `lspci -nnk` | Usually nothing |

A help, not a replacement for reading the output: `sed -E 's/([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}/<mac>/g'`
replaces everything that looks like a MAC or Bluetooth address.

## Server

MINIX Z150-0dB. Setup: [SETUP.md, sections 3–5](SETUP.md#3-server-firmware-setup).

Open questions:

- The exact name and menu of the power-loss setting were not noted (it is there and works, see below).

Findings (2026-12-16, Debian 13.8, kernel 6.12):

- **Firmware:** American Megatrends, version `JLN01.060` (build date 03/24/2026). Firmware setup: **Delete** at
  power-on; one-time boot menu: **F11**. `sudo systemctl reboot --firmware-setup` restarts into the firmware setup
  (a screen is still needed to use it).
- **Secure Boot** was on and stays on; Debian boots with it.
- **Power loss:** the firmware has the setting; it was set to "Last State" first, then to **"Power On"**. Pulling
  the plug of the running server and plugging it back in starts it without the button – tried twice: at the desk,
  and at its final place without a screen and a keyboard. The firmware does not stop when no keyboard is
  attached, and a reboot without screen and keyboard works too.
- **`lspci -nnk` and `lsusb`** (the essentials):

  | Device | IDs | Driver | Firmware |
  | --- | --- | --- | --- |
  | Wi-Fi Intel CNVi | `8086:54f0` (subsystem `8086:0074`) | `iwlwifi` | `so-a0-hr-b0-89.ucode` loaded |
  | Bluetooth Intel, USB (`lsusb`: "AX201 Bluetooth") | `8087:0026` | `btusb` expected, controller `hci0` present | `intel/ibt-0040-4150.sfi` loaded |
  | Ethernet Realtek RTL8125 2.5GbE, rev 05 | `10ec:8125` | `r8169` | not used |
  | Graphics Intel Alder Lake-N | `8086:46d4` | `i915` | DMC, GuC and HuC loaded |
  | NVMe YEESTOR GMT1000 (DRAM-less) | `1d89:ef25` | – | – |

- **Firmware messages:** the only "failed to load" line is `iwl-debug-yoyo.bin`, a debug file of the Wi-Fi driver
  that Debian does not ship – harmless. The installer installed `firmware-iwlwifi`, `firmware-realtek`,
  `firmware-intel-graphics` and `intel-microcode` by itself. No backports kernel is needed.
- **Video encoding** (tried on 2026-12-18, to-do `camera-phone-stream-720p`): the graphics encodes H.264. With
  Debian's free driver `vainfo` lists decoding and low-power encoding (`VAEntrypointEncSliceLP`) for the profiles
  Main, High and Constrained Baseline on the render node `/dev/dri/renderD128`. Installed by hand for this, with
  the owner's OK and not yet by the playbook: `vainfo` 2.22.0, `intel-media-va-driver` 25.2.3 and `ffmpeg` 7.1.6
  from Debian 13 `main` (78 packages with their dependencies, none upgraded).

  The camera's stream re-encoded to 1280 × 720 at 30 frames a second, during a print, as root with `ffmpeg`
  (decoding, scaling and encoding on the graphics: `scale_vaapi`, `h264_vaapi`, VBR with a target of
  1.1 Mbit/s):

  | | Power of the processor (RAPL, package) | All four cores busy | `ffmpeg` itself |
  | --- | --- | --- | --- |
  | Idle, 60 s | 0.28 W | 1.9 % | – |
  | One viewer of the 1080p stream, passed through, 60 s | 0.31 W | 3.0 % | – |
  | 720p with the hardware encoder, 3 min | 0.46 W | 4.9 % | 8 % of one core |
  | 720p with `libx264` `veryfast` in software, 1 min | 1.48 W | 31.8 % | 118 % of one core |

  The result of the hardware encoder: 1280 × 720, 30.00 frames a second, High level 3.1, 1.17 Mbit/s; a frame
  taken from it is clean (sharp lettering, no artefacts). The processor stayed at 40 °C over the three minutes
  (42 °C at most). RAPL counts the processor with its graphics, not the machine at the wall. Since then go2rtc
  starts `ffmpeg` itself (the stream `printer_720p`, with its first viewer; its account is in the group `render`).

  **An hour of 720p during a print** (2026-12-21, the stream as deployed, started by go2rtc for one viewer on the
  server that copies it without decoding; sampled every 10 s): 10 minutes before, 60 minutes with the viewer, 10
  minutes after. Package power from RAPL, temperatures from `coretemp`, the graphics' busy share from its RC6 residency:

  | | Power of the processor (RAPL, package) | All four cores busy | Graphics busy | Package temperature |
  | --- | --- | --- | --- | --- |
  | Without a viewer, the 10 minutes after | 0.29 W | 2.2 % | 0 % | 43 °C |
  | One 720p viewer, 60 min | 0.51 W mean, 0.63 W at most | 5.6 % | 17 % | 42 °C at the start, 43.6 °C in the last 30 min, 48 °C at most |

  The transcode costs about 0.2 W and 3 % of the four cores: the encoding `ffmpeg` 7.4 % of one core, go2rtc
  3.8 % (with pulling the camera's stream, which no one else watched in that hour). The temperature rose by
  about 1.5 °C and stayed there; the peaks of 47–48 °C were single samples (the 10 minutes before reached 46 °C
  as well). The fanless case needs nothing for it. The `ffmpeg` ended within 10 s of the last viewer, and go2rtc
  let go of the camera with it.

  **The delay the transcode adds** (2026-12-21, 3 minutes during the same print): both streams pulled from go2rtc
  at once on the server, both decoded on the graphics to 64 × 36 grey thumbnails, each frame stamped on arrival;
  for every 720p frame with movement in it the matching 1080p frame was found by its picture. The 720p picture
  comes **about 70 ms later** than the 1080p one (median of 1,987 matched frames; 65–73 ms for 80 % of them); the
  movement of the two streams correlated over time gives the same 70 ms. The first 720p picture came 2.1 s after
  the first 1080p one (go2rtc starting `ffmpeg`, which waits for the camera's next key frame). What the browser
  adds is the same for both.
- **Memory and disk:** 16 GB RAM; about 452 GB for the root file system.
- **Network: Wi-Fi, not a cable** (the owner's choice). At the final place next to the router: 5 GHz (5200 MHz),
  Wi-Fi 6, link 490 Mbit/s, signal −36 dBm. 5 GHz keeps the 2.4 GHz band free for Bluetooth (the smart plug).
- **Slicing** with OrcaSlicer's command line on the N150: times and memory in the spike D notes of
  `bruno-bridge` (`spikes/README.md`).

## Touch display

Waveshare 8DP-CAPLCD, an 8-inch capacitive touch display. Vendor wiki:
<https://www.waveshare.com/wiki/8DP-CAPLCD>. What it says:

- Power: 5 V over USB-C, 4 W; input current at least 750 mA, otherwise the display may fail to start or show
  faults, and staying in that state for long may damage it.
- If the USB port supplies too little, the display flickers; a 5 V / 1 A power adapter on the display's power
  port cures it.
- Brightness from Linux over DDC/CI: `sudo ddcutil detect`, then `sudo ddcutil setvcp 10 <0-100>`.
- Touch: described for Windows (recognised automatically) and for a Raspberry Pi; nothing about touch on a Linux
  PC.
- The wiki names a touch port (USB-C) and a power port (5 V, USB-C). Whether these are one socket or two on this
  unit is not confirmed.

Questions that were open (from [DECISIONS.md](DECISIONS.md#hardware-one-home-server-at-the-printer) and
[PROJECT_SCOPE.md, section 4 item 10](PROJECT_SCOPE.md#4-binding-hardware-and-protocol-constraints-must-read)),
tried on 2026-12-17 when the display arrived:

- **Orientation:** answered, no rotation needed (see the findings). The vendor's table gives the display area as
  107.64 mm (H) × 172.22 mm (V), taller than wide, while its timing table gives 1280 × 800; the picture is
  1280 × 800 and the unit is mounted in landscape.
- **Touch mapping** under `cage`: answered, 1:1 (see the findings).
- **Blanking:** answered, by a helper of the role `kiosk` instead of a larger compositor (see the findings).
  `cage` has no idle handling of its own.
- **Power from a USB port of the server:** answered, it works without flicker (see the findings). The display
  needs at least 750 mA. By the USB specifications, a port
  has to supply 500 mA to a USB 2.0 device and 900 mA to a device running at USB 3 (SuperSpeed) speed
  ([USB Type-C specification, release 2.0][usb-typec], section 4.6.2.1, which cites the USB 2.0 and USB 3.2
  specifications for these values). So:
  - a USB 2.0 port of the server is not required to supply 750 mA;
  - a USB 3 port is required to supply 900 mA only to a device that runs at USB 3 speed. The display's touch
    controller is most likely a USB 2.0 device (not confirmed), and is then also only owed 500 mA there;
  - the server's USB-C port is "data only"; whether it offers more current is not confirmed.

  Many ports deliver more than the specification requires, but nothing guarantees it. Plan for the 5 V / 1 A
  adapter the vendor names, and try the USB-A 3.2 ports first. Watch for flicker.

Findings (tried on 2026-12-17 on the server, Debian 13, with `cage` 0.2.0 and Chromium):

- **Picture:** over HDMI at 1280 × 800; the EDID names the maker HLT and the model WaveShare.
- **Power:** from a USB port of the server alone, without flicker; the 5 V / 1 A adapter was not needed.
- **Touch:** a USB HID input device (`hid-multitouch`), axes 0 to 1280 × 0 to 800. Under `cage` it maps 1:1 to the
  picture, with no rotation or mirroring (checked with `evtest`). Scrolling and taps work. The device's name
  contains "Waveshare"; match it by that or by vendor and product, never by a `by-id` path, which holds a serial
  number.
- **Brightness:** works over DDC/CI. `ddcutil` with the kernel module `i2c-dev` (the role `kiosk` loads it at
  boot): VCP code 0x10, 0 to 100; it was at 80.
- **Orientation:** mounted in landscape; the picture is landscape too, no rotation.
- **Scale:** a UI scale of 1.5 gives about 853 × 533 CSS pixels; the owner judged it right ("like a tablet"). At
  scale 1 the text was too small. First set as the output scale (`wlr-randr --output <name> --scale 1.5`, 2026-12-17);
  that made the text blurry: `cage` 0.2 has no fractional-scale protocol, so Chromium rendered at 2 and `cage`
  scaled the picture down. **Since 2026-12-18 the output stays at scale 1 and the 1.5 is Chromium's default page
  zoom**, written into the kiosk profile before every start: sharp text, the same size (tried on the display, the
  owner: sharp, layout fine). **Chromium's `--force-device-scale-factor` is wrong under `cage`:** the page then
  filled only a quarter of the screen.
- **Hotplug:** after the display was briefly disconnected (2026-12-18), `cage` recreated the output at scale 1.
  The role's idle helper now checks the output scale every 15 s and on every wake and restores it.
- **Dimming and switching off** (the role's idle helper, `bruno-kiosk-idle`): dimmed over DDC/CI after 30 s
  without a touch; after another 60 s a standby image at about 10 % brightness while the printer is reachable, or the
  output switched off (`wlr-randr`) while it is not; after 1 h of standby the display is switched off as well. A
  touch wakes it. DDC/CI's own power-off (VCP `0xD6`) alone did not hold: the display woke after about a second
  while HDMI stayed active. The standby image is part of the role.
- **What darkens the display** (2026-12-19, DDC/CI on the I²C bus `/dev/i2c-1`): the display accepts VCP `0xD6` = 4
  but reads back "On". It goes fully dark all the same, because it sleeps on the lost HDMI signal once the Wayland
  output is switched off (`wlr-randr`).
- **The backlight that stayed on after the one-hour standby limit** (to-do `kiosk-backlight-not-dark`, found
  2026-12-18/19, also with the printer connected): the idle helper had switched the display off, and a restart of
  the kiosk (`cage`, for example by a deploy) switched the output back on while the helper still counted the display
  as off. Since bruno-bridge PR 105 (v0.6.1) the helper reads the output every 15 s while the display is off and
  switches it off again when it came back. Tried on the server: dark again within 3 s after a kiosk restart.
- **Memory and load** (measured over SSH on 2026-12-18, the display in standby, the printer idle, the bridge a few
  fixes after v0.3.3): the kiosk account's session takes about 600 MiB (proportional set size summed over its
  processes: Chromium about 485 MiB in 10 processes, `cage` 45 MiB). `systemctl` shows almost nothing for the unit
  `bruno-kiosk` itself, because Chromium runs in the account's login session and not in the unit's control group.
  Beside it: the bridge 78 MiB, go2rtc 57 MiB, the idle helper 40 MiB, the kiosk proxy 30 MiB, Tailscale 88 MiB.
  The machine used 3.6 of 15.4 GiB with nothing swapped, the load average was 0.1 on four threads, the CPU package
  stood at 42 °C and drew about 0.4 W over 10 s by its own counter (RAPL). That counter covers the CPU package
  only: what the server draws at the wall socket is not measured yet (it needs a meter).
- **Chromium offered to translate** the German page: a managed policy (`TranslateEnabled` false) and
  `--disable-features=Translate,TranslateUI` switch it off.
- **Setup:** first by hand, then as the Ansible role `kiosk` (`bruno-bridge`, `deploy/ansible/README.md`): the
  panel token stays in a loopback proxy, the page never holds it.
- **The panel's own page** (`/panel`, AP-45) runs on the display since 2026-12-17; what it still lacks is in issue
  #40.

## NFC reader

ACS ACR1552U-M1 over USB and PC/SC, served by `pcscd` (decision E6 in [DECISIONS.md](DECISIONS.md)). Spike:
AP-02.

- The release notes of the ACS driver say that it treats the ACR1552U-M1 as a reader with several slots and
  shows its second interface as a SAM slot ([acsccid][acsccid]). Software then sees two readers and has to pick
  the contactless one.
- ACS publishes its own CCID driver, packaged in Debian as `libacsccid1`.
- The generic CCID driver (`libccid`) lists the "ACS ACR1552 CL Reader" and "ACS ACR1552 1S CL Reader" as
  "should work" ([CCID driver: readers that should work][ccid-shouldwork]).
- Debian's `pcscd` depends on `libccid` or on another PC/SC driver such as `libacsccid1`
  ([packages.debian.org][pkg-pcscd]).

Open questions:

- Whether the `tray_uuid` of a Bambu spool is the same on both of its tags: the AMS reads only one of them (a
  spool fits one way), so the bridge does not depend on it.

Findings (2026-12-16, on the server; the details and the Windows pre-run are in the spike C notes of
`bruno-bridge`, `spikes/README.md`):

- `lsusb`: `072f:2303` "ACR1552". pcscd uses `ifd-acsccid.bundle` – the only driver the Ansible role `nfc`
  installs. No kernel NFC module is loaded; nothing takes the reader before pcscd.
- `pcsc_scan` lists **two readers**: `ACS ACR1552 1S CL Reader [ACR1552 1S CL Reader PICC] (<serial>) 00 00` and
  `ACS ACR1552 1S CL Reader [ACR1552 1S CL Reader SAM] (<serial>) 01 00`. pcscd logs "PowerUp failed" for the SAM
  slot, because no SAM is inserted – expected.
- ATR of an NTAG215: `3B 8F 80 01 80 4F 0C A0 00 00 03 06 03 00 03 00 00 00 00 68`; UID 7 bytes.
- **After unplugging and replugging, the two slots swapped their numbers** (PICC `01 00`, SAM `00 00`); the reader
  came back without a restart. So the contactless slot is chosen by its name ("PICC"), never by its index –
  [PROJECT_SCOPE.md, section 4 item 8](PROJECT_SCOPE.md#4-binding-hardware-and-protocol-constraints-must-read).
- Both libraries work: Python with `python3-pyscard` 2.2.2 from Debian (readers, UID, reading the record written
  on Windows) and Node 24 with `nfc-pcsc` (readers, UID, writing and reading); a record written with Node read
  back correctly with Python. `nfc-pcsc` builds after `apt install build-essential python3 libpcsclite-dev`.
  The bridge uses `nfc-pcsc` (AP-30, bonzai-backend PR 48).

Findings (2026-12-18, the bridge's NFC service on the server with the real reader, `bonzai-backend` PR 48):

- Tags of original Bambu spools are reported as foreign (MIFARE Classic) with their UID; nothing else is read.
- OpenSpool data and a blank NTAG215 are read; an OpenSpool record is written and read back (about 0.3 s), and the
  tag stays writable.
- Unplugging and replugging the reader, and restarting `pcscd`, recover without restarting the bridge.

Findings (2026-12-18, original Bambu spools at the reader, `openspool.py watch` of spike C, with a recording of the
printer's reports alongside):

- **The tags of a Bambu spool are readable:** ATR `3B 8F 80 01 80 4F 0C A0 00 00 03 06 03 00 01 00 00 00 00 6A`
  (MIFARE Classic 1K), UID 4 bytes through the usual GET DATA command. Only the UID was read; the protected sectors
  were not touched.
- **Two tags per spool**, one in each side of the hub, with different UIDs.
- **The UID matches the AMS:** one side of the PETG spool in slot 4 gave the UID whose 4 bytes the AMS reports as
  `tag_uid` (followed by `00000100`). Pulled, scanned and pushed back in, the AMS read the same tag again;
  `tray_uuid` stayed the same, `remain` went from -1 to the fill level after about 20 s. A spool cannot be turned
  round in a slot (the filament would not feed), so the AMS always reads the same one of its tags.
- A connect sometimes failed with "card is unpowered" (`0x80100067`), more often while two PC/SC clients watched
  the reader at once; the next placement read the tag.

## Smart plug

Voltcraft SEM6000, Bluetooth LE with energy meter (work package AP-44). The printer is plugged into it. An MQTT
bridge that already runs on the server holds the plug's one Bluetooth connection (Home Assistant uses the plug too);
bruno reads and switches it over the server's local MQTT broker and never connects to it over Bluetooth
([decision](DECISIONS.md#the-smart-plug-through-the-existing-mqtt-bridge-2026-12-18)). The open question and the
notes on the controller below are from the time a direct Bluetooth connection was planned; the link to the plug is
now the MQTT bridge's.

The plug stands less than a metre from the server.

Open questions:

- Whether the connection is stable at that distance all the same: the server has a metal housing and two
  external antennas (MINIX manual), and whether Bluetooth uses those antennas is not confirmed.

The server's Bluetooth is an Intel USB controller (`8087:0026`); Debian finds it as `hci0` (see
[Server](#server)). Its Wi-Fi runs on 5 GHz, which leaves 2.4 GHz to Bluetooth.

Findings (2026-12-19, on the server, with bruno-bridge v0.6.0):

- **The server's local broker** takes an anonymous client, so the bridge needs no broker login.
- **Retained as the contract says:** `sem6000/bridge/status`, `sem6000/printer/availability`,
  `sem6000/printer/state` and `sem6000/printer/energy`. **Nothing is retained on `sem6000/printer/set`**, so a
  reconnect of the MQTT bridge switches nothing.
- **Power:** the printer, switched on and idle, draws about 13 W.

## Printer

Bambu Lab P2S with an AMS 2 Pro, Wi-Fi only. The AMS 2 Pro has its own power supply, so it can dry filament while
a print runs.

Firmware installed on 2026-12-14, confirmed by `get-version` on 2026-12-16:

| Part | Version |
| --- | --- |
| Printer (P2S) | 01.03.00.00 |
| AMS 2 Pro | 05.00.22.22 |
| Filament buffer | 01.01.16.19 |

Modes, ports and the tested firmware: [PROJECT_SCOPE.md, section
4](PROJECT_SCOPE.md#4-binding-hardware-and-protocol-constraints-must-read). Settings: [SETUP.md, section
2](SETUP.md#2-printer).

Findings (2026-12-16, spike B on the server, Debian 13 and Node 24; the findings list is in `spikes/README.md` of
`bruno-bridge`):

- **Settings:** LAN Only, developer mode and LAN Only Liveview are on. The access code did not change when LAN Only
  was switched on.
- **Stick:** FAT32, about 115 GiB, formatted by the printer itself.
- **MQTT:** TLS without verification and without SNI works with MQTT.js; no reconnect was seen. The printer sends
  full reports, about one per second; no partial ones were seen in about an hour. `pushall` returns 99 keys in
  `print`. With developer mode the printer takes writing commands: `ledctrl` for `chamber_light` answered success
  for off and on.
- **FTPS** with `basic-ftp`: the control channel uses TLSv1.2 (vsFTPd 3.0.5), the data channel TLSv1.3; the session
  was not reused and the transfer worked all the same. 708 KiB took 0.2 s, and the size check passed. The printer
  does not know `AVBL` (answer `500`); the free space of the stick is in the report (`ipcam.tl_external_free_kb`
  and `tl_external_total_kb`). A path outside the root of the stick gives `553 Could not create file`.
- **Print start:** `project_file` with the URL `ftp:///<name>`, the `md5` from `Metadata/plate_1.gcode.md5`,
  `ams_mapping` `[0]` plus `ams_mapping2` with `ams_id 0` and `slot_id 0`, and `bed_type` `textured_plate` was
  answered with success; the state was `RUNNING` within seconds. The print finished after about 15 minutes (the
  slicer said 17) and was fine. Whether the `md5` is needed is not known yet.
- **AMS:** `extrusion_cali_get` is answered (one profile, `cali_idx` 0, `GFG00`). `ams_filament_setting` with the
  seven fields only (no `slot_id`, no `setting_id`) was answered with success and the next report showed the new
  values; written back the same way, `cali_idx` stayed -1. A third-party spool pushed into slot 1 changed
  `tray_exist_bits` from `c` to `d` and showed `tag_uid` all zeros and `remain` -1. `xcam.buildplate_marker_detector`
  is `true`.
- **Camera:** `rtsps` on port 322, path `/streaming/live/1`, through go2rtc 1.10.0 (`rtspx`). H.264 High 4.1, 1080p,
  about 1.8 Mbit/s, passed through without transcoding; WebRTC and MSE are both smooth with minimal delay in the
  browser. The load of go2rtc on the N150: about 3 % of one core idle, 4 % with one viewer, 6 % with two; 40 MB of
  memory. The report names the stream address itself (`ipcam.rtsp_url`). Measured on the server on 2026-12-18
  from 14 s of go2rtc's MP4 output: 1920 × 1080, 30 frames a second, a keyframe every 30 frames (1 s), about
  2.0 Mbit/s; a keyframe is about 64 kB, another frame about 6 kB. What the printer was doing then was not noted.
- **Unexplained (resolved 2026-12-17/18):** during the print the reports carried `ledctrl` answers with `fail` for
  `chamber_light2` and `column_light`. The plate-detection spike showed these come from the P2S's own camera
  subsystem (`sequence_id` `"2209"`) switching chamber lights on before `M972` checks.
- **Still open:** `extrusion_cali_sel` with a K profile of a third-party spool (and whether `cali_idx` -1 can be set
  back), whether the `md5` is needed, what the screen says during pause, resume and stop.

Findings (2026-12-16/17, run 2 of spike B; the recordings are on the server, unscrubbed):

- **Pause, resume, stop:** all three were answered with success. After a pause the state is `PAUSE` within about
  1.2 s and the nozzle target drops to 40 after 2.5 s while the bed stays heated; after a resume the state is
  `RUNNING` within 0.8 s and the nozzle target is back at 255 after about 5 s. After a stop the state is `FAILED`
  within 2.3 s, the heaters go off only after about 18 s, and after about 19 s `mc_percent` and `layer_num` are 0;
  `print_error` and `fail_reason` then carry 50348044, the code of a stopped print. The filament stays loaded. A
  transient `hms` entry during the nozzle cleaning stage cleared itself after about a minute.
- **Filament change on the screen:** the normal load and unload assistant. Unloading slot 0 took about 65 s
  (`ams_status` 258 to 260, then 0; `tray_now` 255), loading slot 3 about 155 s (261 to 263, then 768).
  `ams_change_filament` answered success for the unload and `fail` for the load, which went on anyway. The print
  state stayed `FAILED`.
- **A spool pushed into a slot:** the tray's `state` runs 10 (empty), 1 or 17 (inserted), 5 or 21 (reading), 27
  (read; the AMS rotates the spool to estimate the fill level), 11 (ready). A pulled slot is cleared at once. With
  the extruder empty the read starts about 2.5 s after the push: a third-party spool is done after about 21 s and
  keeps its manual settings (`tag_uid` zeros, `remain` -1); a Bambu spool is done after about 16 s with `tag_uid`,
  `tray_uuid` and the filament filled in, `remain` stays -1 while the fill level is estimated and is 73 after about
  34 s, `state` 11 after about 36 s. While another slot is loaded in the extruder, or while a print runs, no RFID
  read happens at all: the slot is back with its old settings after about 1 s and `remain` is -1 after a few seconds;
  the screen refuses a manual re-read. `tray_is_bbl_bits` mirrors `tray_read_done_bits` and is 1 for third-party
  spools too, so only a non-zero `tag_uid` or `tray_uuid` tells a Bambu spool. Our NTAG215 tag on the flange is
  invisible to the AMS in both orientations (0 and 180 degrees): the same as a spool without a tag.
- **AMS slot feed check (`ams_select_slot`) and manual RFID re-read (`ams_get_rfid`), confirmed on 2026-12-18:**
  - **Slot feed check / wiggle:** `{"print":{"sequence_id":"…","command":"ams_select_slot","ams_id":0,"slot_id":<0–3>}}`
    answers `result: "success"` (~66 ms) and causes the P2S to execute its own internal `gcode_line` afterwards. On a
    loaded slot, ~2.2 s later `tray[slot].state` switches `11 → 27 → 11` and **`ams.tray_hall_out_bits`** sets the
    slot's bit (`1 << slot`, e.g. `"2"` for slot 1, `"8"` for slot 3) for ~1.3 s before returning to `"0"` (~3.6 s
    total). On an empty slot, `ams_select_slot` still returns `success`, but no motor motion or hall-sensor change
    occurs (`state` stays `0`, `tray_hall_out_bits` stays `"0"`). Works even while filament is loaded in the
    extruder; confirmed both from the touchscreen and over MQTT (`slot_id: 1`).
  - **Manual RFID re-read:** `{"print":{"sequence_id":"…","command":"ams_get_rfid","ams_id":0,"slot_id":<0–3>}}`
    answers `result: "success"` (~45 ms) and triggers the same read cycle as inserting a spool — only while no
    filament is loaded in the extruder (`device.extruder.info[0].snow === 65535`, `ams.tray_now === "255"`; refused
    while a spool, including the external spool `snow === 65280`, is loaded). A Bambu spool finishes in ~37 s and
    re-estimates `remain` (`73 → 69` observed); a third-party spool finishes in ~21 s and preserves its manual
    filament settings (`PCTG` kept; confirmed both from the touchscreen and over MQTT on `slot_id: 1`).
  - **Side effect during `ams_get_rfid`:** while the AMS feeds and reads a slot (`tray_reading_bits` set or
    `tray.state` in `{1, 5, 21, 27}`), the P2S temporarily sets `device.extruder.info[0].snow` and `ams.tray_now` to
    that slot index before returning to `65535` / `"255"`. Readers must not mistake this transient state for an
    active print feed.
- **Slots that stand in for each other (`filam_bak`), read from the recordings on 2026-12-22:**
  `print.device.extruder.info[].filam_bak` is a list of bit masks, one per group of slots the printer takes for
  interchangeable. In `slot-insert` it is `[]` until slot 2 (`tray_id` 1) gets the same `tray_info_idx` (`GFG97`)
  and `tray_color` as slot 1, then `[3]` (bits 0 and 1), goes back to `[]` for 43 s while the slot is pulled and
  pushed in again, and is `[3]` afterwards, also while the printer prints (`plate-check`, `print-external`, there
  with one gap of 9 s). A slot with the same colour but another filament ID (`GFU98` beside `GFG97`) was never
  grouped. So the P2S groups slots by filament ID and colour, in LAN-only mode, whoever wrote the settings (screen,
  AMS or `ams_filament_setting`). The bridge shows it as `stand_in_slots` of its snapshot and decides nothing by it.
  - **The switch "AMS auto refill":** bit 10 (`0x400`) of `home_flag` and bit 18 of `cfg` are 1 in all 26 recordings.
    pybambu (ha-bambulab, MIT) names the first one `AMS_AUTO_SWITCH`; for the second there is no source. Nobody has
    switched it yet while recording: likely, not proven (test 1 of the bridge's `docs/DETECTION_TESTS.md`).
  - **Never recorded:** a run-out, its `print_error` and HMS entry, and a print that goes on from another slot, by
    itself or by a person's choice. The steps are in the bridge's `docs/PRINTER_TESTS.md`, "The filament runs out
    during a print".
- **AMS drying (read-only recording, 2026-12-19, PETG at 65 °C for 12 h, started on the printer's screen):** the
  recording holds only 27 minutes of the run (00:44:45–01:11:11 UTC; gaps 01:11–01:24 and 01:54–09:01), neither its
  start (about 00:10) nor its end; at 01:24 the unit is idle at 42 °C. Each AMS unit in `print.ams.ams[]` carries:
  - `dry_time`: minutes left, counting down one a minute (`685` → `659`); `0` outside a run. After the run
    `dry_setting` is back to `{-1, "", -1}`, never kept.
  - `dry_setting`: `dry_duration` in hours, `dry_filament`, `dry_temperature` in °C.
  - `dry_sf_reason`: `[6]` in all 1403 drying reports; `[2]` and `[3]` flicker for 1–2 s in an idle unit after a
    print or a run. Not decoded.
  - `info`: `"10402023"` while drying, `"10002003"` in all 13284 idle reports: bits `0x400000` and `0x20` are set
    exactly while `dry_time > 0` (probably a drying flag). The first report after a gap shows `"20002003"` for a moment.
  - `temp`: climbs from 59.2 to 63.2 °C during the run (setting 65 °C), falls to 42 °C within 13 minutes after it.
  - `humidity` (a level 1–5) follows the temperature, not the percent: 1–2 at 55–63 °C and 18–19 %, 3 at about
    40 °C, 4 at 30–38 °C, 5 at 25 °C and below at 20 %; probably an absolute humidity, so no use as a humidity limit.
    `humidity_raw` is the percent.
  - Per tray, `drying_temp` and `drying_time` look like the filament's recommended drying settings (PETG `"65"`, `"8"`).

  The plug read about 91 W instead of the idle 13 W. bruno-bridge (PR 131) reports `humidity_level` and `drying` on
  each unit, with `active` from the countdown; starting and stopping a run waits for a recording of both
  (to-do `ams-drying-ap46`).
- **Plate check (spike B run 2 + plate-detection spike on 2026-12-17/18, three original Bambu plates):**
  `xcam.buildplate_marker_detector` is a plain on/off checkbox on the screen (`true` here). The camera reads a
  front-left edge marker and compares it with the plate in the sliced G-code (not `project_file.bed_type`, which
  explains why run 2's `--bed-type cool_plate` override on a Textured PEI file did not trigger a mismatch).
  - **Detected `device.plate` values (`tar_id` and `cali2d_id` stayed `""` throughout):**
    - Textured PEI Plate: `cur_id` `"P0101"`, `base` `4`, `mat` `1`.
    - Engineering Plate: `cur_id` `"P0501"`, `base` `11`, `mat` `1`.
    - Cool Plate SuperTack (also tried with a high-contrast sticker on the marker): `cur_id` `"00000"`, `base` `0`,
      `mat` `0` (not recognised).
  - **Idle behaviour:** swapping the plate and opening/closing the door while idle never updates `device.plate` on
    its own.
  - **Real mismatch (file sliced for Textured PEI, Engineering Plate on the bed):** at `stg_cur` `11` (*Identifying
    build plate type*) the printer pauses (`gcode_state` `PAUSE`, `mc_print_stage` `"3"`, nozzle target `0`, bed
    stays heated) and shows `Warning [0500-8051 202917]` (*Build plate mismatch with slicer settings*, buttons *Stop*,
    *Ignore this Issue*, *Resume – Problem Solved*). **`hms` stays empty (`[]`)**; the code is reported only in
    `print_error` and `fail_reason` as **`83918929`** (`0x05008051`). Stopping via hold-to-cancel on the touch panel
    dismisses the popup and cancels cleanly.
  - **Unrecognised plate (Cool Plate SuperTack):** resets `device.plate` to `cur_id` `"00000"` (`base` `0`, `mat` `0`),
    pauses at `stg_cur` `11` with `Warning [0500-8062 203817]` (*The print plate marker was not detected*, buttons
    *Resume – Problem Solved*, *Ignore this Issue*) and `print_error` / `fail_reason` **`83918946`** (`0x05008062`),
    again with `hms` empty. *Resume* (`command: "resume"`) re-runs detection; *Ignore this Issue* sends
    **`command: "ignore"`** (clears `print_error`, switches to `RUNNING` within `0.6 s`, moves on to `stg_cur` `4`,
    leaves `buildplate_marker_detector` `true`).
  - **Idle detection via `gcode_line`:** the P2S's own detection macro (captured from `source` `3072`) switches
    `chamber_light` on and runs `G28 A`, `G90`, `M83`, `G1 Z50 F1800`, `M400 P400`, `M972 S19 P1 T50000`. Sending
    `M972 S19 P1 T50000` alone over MQTT `gcode_line` updates `device.plate` in `2.5 s` only when the bed is already
    near `Z = 50 mm`; lower down the marker lies outside the camera's field of view and `M972` returns `"00000"`.
    Sending the full 6-line macro from halfway down homed and updated `device.plate` cleanly (`46 s`, `"00000"` →
    `"P0501"`), so an idle scan must only ever run when the plate is confirmed `clear`.
- **External spool:** with the external spool loaded `ams.tray_now` shows `"0"` and `device.extruder.info[0].snow`
  is `65280` (0xFF00). `project_file` with `use_ams` false, `ams_mapping` `[-1]` and `ams_mapping2` `{255, 0}` was
  answered with success, `RUNNING` after 1.5 s; the print ran from the external spool. A start sent during the load
  purge was refused (`result` FAIL, `reason` "ERROR STATE", `err_code` 84033549); the same start after the purge
  worked.
- **Air purification:** with "purify air at print end" on, the state stays `RUNNING` at 64 % for about 3 min
  (`stg_cur` 66) after the heaters are off, and only then turns `FINISH` at 100 %.
- **Print stages (`stg_cur`, from the 26 recordings of 2026-12-16/17 in `test/fixtures/printer/` of `bruno-bridge`):**
  exactly 14 values occur; the bridge reports each as `stage` with a stable `name` and a coarse `phase` (its
  `docs/ARCHITECTURE.md`, "Printer stages"). A whole print from the AMS runs -1, 13, 11, 4, 8, 14, 3, 54, 1, 13, 7,
  51, 0, -1; the printer's own plan list `p.stg` varies per print and is not used.

  | `stg_cur` | Name | Phase | Seen |
  |---|---|---|---|
  | -1 | none | idle | Every report outside a print; about 1 s with `RUNNING` at a stop (`mc_print_stage` 1, sub 5) |
  | 13 | homing_toolhead | preparing | First stage at a start while the bed heats; again after the levelling |
  | 2 | heatbed_preheating | preparing | About 1 s at the start, bed target just set |
  | 11 | identifying_build_plate_type | preparing | Plate marker check, about 6 s; a mismatch pauses here (above) |
  | 4 | changing_filament | changing_filament | Loading the slot at a start (`ams_status` 261–263), about 2 min; never seen mid-print |
  | 8 | calibrating_extrusion | preparing | About 10 s, only when the print's plan has it |
  | 14 | cleaning_nozzle_tip | preparing | Nozzle cooling from 180 to 140 °C, about 200 s |
  | 3 | sweeping_xy_mech_mode | preparing | About 8 s |
  | 54 | waiting_for_heatbed_temperature | preparing | About 6 s |
  | 1 | auto_bed_leveling | preparing | About 40 s, only when the print's plan has it |
  | 7 | heating_hotend | preparing | Nozzle heating to print temperature |
  | 51 | print_calibration_lines | preparing | Right before the first layer |
  | 0 | printing | printing | The layers; stays 0 while paused (`PAUSE`, `mc_print_stage` "3") |
  | 66 | purifying_chamber_air | finishing | `RUNNING` at 64 %, heaters off, chamber fan 100 %, about 3 min, then `FINISH` |

  Not recorded yet: a filament change in the middle of a multi-colour print, the cooling after a print, and a pause
  in any stage other than 11 and 0.
- **Failure detection in LAN-only mode (2026-12-18, from the 25 recordings; the tests are `docs/DETECTION_TESTS.md`
  of `bruno-bridge`):** every report carries `xcam` with `spaghetti_detector`, `printing_monitor`, `print_halt`,
  `first_layer_inspector` and `buildplate_marker_detector` `true`, `halt_print_sensitivity` `"medium"`,
  `allow_skip_parts` `false`, `xcam.cfg` 8089015 and `xcam_status` `"0"`, unchanged when a print is started over
  MQTT. Of these, `project_file` sends only `layer_inspect: true` and `timelapse: false`. The camera's own vision works
  in LAN-only mode (the plate check above). **The P2S catches
  spaghetti in a print the bridge started and pauses by itself (2026-12-23, a real failure at layer 27 of 152):** `hms`
  0C00-0300-0003-0008, `PAUSE` about a second later, `print_error` 0300-8003 within 3 s. How long the spaghetti had
  been there was not recorded; no other camera alarm was seen yet. The HMS catalogue names spaghetti as `hms`
  0C00-0300-0003-0008/-001B and `print_error` 0300-8003, 0C00-8042 and 0C00-C004, and a loose part as 0500-8099. The
  P2S has a 2 TOPS neural processor (published specifications). **The printer prepares its camera checks for prints
  started over MQTT** (2026-12-22, read again in the recordings): its own G-code lines (`gcode_line` with `source` 3072)
  hold `M972 S26`, `S42` and `S19` before the levelling and, in all three recorded prints that reached the first layer,
  `M981 S14` right before it. OpenBambuAPI documents `M981` as the spaghetti detector's switch (`S1` on, `S0` off);
  what `S14` means on the P2S is not known.
- **A printer error during a print (2026-12-20, a PCTG print from the queue at 63 %, layer 19 of 31; the bridge's
  outbox and log, and 90 s of the pause recorded as `hms-extruder-overload` in `test/fixtures/printer/` of
  `bruno-bridge`):** the P2S paused with `Warning [0300-801e 042819] The extrusion motor is overloaded, please check
  the Assistant for details.` The right side read *The extrusion motor is overloaded. The extruder may be clogged or
  the filament may be stuck in the tool head*, with the buttons *Troubleshooting Assistant* and *Resume / Problem
  Solved*.
  - **What the screen shows, and where the bridge has it:**

    | On the screen | In the report | In the bridge |
    | --- | --- | --- |
    | The code in the title, `0300-801e` | `print_error` 50364446 (`0x0300801E`), as `fail_reason` too | `print_error` of the snapshot with its catalogue text; `print_paused` with cause `error` |
    | The text on the right | the HMS entry `0300-0900-0002-0001` (`attr` 0x03000900, `code` 0x00020001) | `hms[]` of the snapshot with its text; `hms_error` |
    | The number after the code, `042819` | the printer's clock, HH:MM:SS of the error (`ts_unix` of the HMS entry is 04:28:14, five seconds earlier) | not used: it is no code |

  - **The sequence** (UTC, the bridge's clock): 14:04:10 the HMS entry `0300-0900-0002-0001` while the print still
    ran (`hms_error`); 14:04:11 `PAUSE` with `print_error` `0300-801E` (`print_paused`, cause `error`, the text in
    English and German). The tool head opened: 14:06:19 `0300-1200-0002-0001` (the front cover fell off) and
    14:06:53 `0300-0200-0001-0009` (nozzle temperature control abnormal, the hot end unplugged), both `hms_error`.
    From about 14:07 still `PAUSE`, now with `print_error` `0300-8008` (nozzle temperature malfunction;
    `mc_print_error_code` "32776" = 0x8008); the hot end's HMS entry left by 14:08:22. All five codes have texts in
    English and German in the HMS catalogue on the server.
  - **A refused resume:** the printer goes `RUNNING` for about a second, then `PAUSE` with an error again. Resumes at
    14:09:35 and 14:09:51 came back after 1 s with `0300-801E`; the one at 14:10:04 came back after 3 s with
    `0300-8005` (the tool head's front cover fell off); the one at 14:10:17 held, and the print went on. Each
    refused resume sent a `print_paused` (three in 31 s); bruno-bridge PR 165 sends none for a pause with the same
    cause and code as the print's last one after a run of less than a minute (`BRIDGE_APP_CHANNEL.md`, 4.3).
  - **The printer's clock is wrong:** each of the three HMS `ts_unix` values (`"20261219042814"` and so on, a local
    time stamp, not Unix seconds) lags the bridge's time of the same event by 1 day 9 h 35 min 57 s, to within a
    second – presumably because the printer has no time source while cloud-free. So `ts_unix` and the time on the
    screen are never a time to use: the bridge takes its own clock (`occurred_at`).
  - **The app's gap:** the app's schema of `print_paused` drops `message`, so the push said only *Fehler 0300-801E.
    Der Drucker wartet auf dich.*; and it shares the tag `print-<job>` with the `hms_error` push a second before and
    replaces it. Workshop PR 125 (open) keeps `message` and shows it in the push.

## Sources

- MINIX NEO Z150-0dB / Z350-0dB user manual (English part), from the MINIX forum file server:
  <https://files.theminixforum.com/shared/user_guide/>
- MINIX NEO Z150-0dB spec sheet, as hosted by a retailer:
  <https://cdn.abicart.com/shop/ws51/144051/art11/221103411-a95335-Z150-0dB-Spec_Sheet.pdf>
- Waveshare wiki, 8DP-CAPLCD: <https://www.waveshare.com/wiki/8DP-CAPLCD>
- ddcutil, kernel module `i2c-dev`: <https://www.ddcutil.com/kernel_module/>
- Debian packages (trixie): <https://packages.debian.org/trixie/firmware-iwlwifi>,
  <https://packages.debian.org/trixie/firmware-realtek>, [pcscd][pkg-pcscd]
- [CCID driver: readers that should work][ccid-shouldwork]; [ACS CCID driver][acsccid]
- [USB Type-C specification, release 2.0][usb-typec]
- Debian 13 installation guide, 3.6.4 Secure Boot: <https://www.debian.org/releases/trixie/amd64/ch03s06.en.html>

[usb-typec]: https://www.usb.org/sites/default/files/USB%20Type-C%20Spec%20R2.0%20-%20August%202019.pdf
[ccid-shouldwork]: https://ccid.apdu.fr/ccid/shouldwork.html
[pkg-pcscd]: https://packages.debian.org/trixie/pcscd
[acsccid]: https://github.com/acshk/acsccid
