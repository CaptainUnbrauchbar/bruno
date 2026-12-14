# Hardware

> **Status:** Draft – written before the hardware was touched (2026-12-14). Steps marked *not tried* are from
> documentation only.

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
| Server | MINIX Z150-0dB, fanless: Intel N150, 16 GB RAM, 512 GB NVMe; AMI UEFI firmware (spec sheet) | – | `intel-microcode` (non-free-firmware) | not tried |
| Server graphics | Intel UHD Graphics of the N150 | HDMI to the touch display | `firmware-intel-graphics` (non-free-firmware); kernel module `i915` expected | not tried |
| Server Ethernet | One 2.5 GbE port. The MINIX spec sheet names a Realtek RTL8125BG | Cable to the router | `firmware-realtek` (non-free-firmware, has `rtl_nic/rtl8125b-*.fw`); kernel module `r8169` expected | not tried |
| Server Wi-Fi | Wi-Fi 6. The spec sheet names Intel Wireless-AX101 or AX201 | Not used: the server is on a cable | `firmware-iwlwifi` (non-free-firmware); kernel module `iwlwifi` expected | not tried |
| Server Bluetooth | Bluetooth 5.2 (MINIX manual); chip not known | Internal | `bluez` 5.82. If the chip is Intel: its firmware (`intel/ibt-*`) is in `firmware-iwlwifi` | open question |
| Touch display | Waveshare 8DP-CAPLCD: 8 inches, capacitive touch, 1280 × 800, IPS, 10-point | HDMI for the picture; USB-C for touch and power | Picture: as server graphics. Touch: USB; kernel module `hid-multitouch` expected (not confirmed). Brightness: `ddcutil` 2.2.0, which needs the kernel module `i2c-dev` | not tried |
| NFC reader | ACS ACR1552U-M1, PC/SC | USB | `pcscd` 2.3.3 with a CCID driver: `libacsccid1` 1.1.12 (from ACS) or `libccid` (generic) | open question |
| Smart plug | Voltcraft SEM6000, Bluetooth LE with energy meter; the printer is plugged into it | Bluetooth LE from the server, less than a metre away | `bluez` 5.82 | not tried |
| Printer | Bambu Lab P2S with AMS 2 Pro; Wi-Fi only | Wi-Fi, home network only | Nothing on the server; ports and modes in [PROJECT_SCOPE.md, section 4](PROJECT_SCOPE.md#4-binding-hardware-and-protocol-constraints-must-read) | not tried |

"Expected" means: the usual Linux driver for this kind of device, not yet seen on this unit. The chip names from
the MINIX spec sheet are not confirmed on the unit either; the spec sheet lists two possible Wi-Fi modules.

Debian 13 ships kernel 6.12 (7.3 in backports). Package versions are those of Debian 13 on 2026-12-14.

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

*Not tried.* Run these once on the freshly installed system, before the playbook, and keep the output:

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

- Which Ethernet, Wi-Fi and Bluetooth chips the unit has. The spec sheet names a Realtek RTL8125BG and an Intel
  AX101 or AX201; the manual only says "802.11AX Dual Band Wi-Fi 6 (2.4GHz/5GHz), BT 5.2". Whether kernel 6.12
  drives all of them, or the backports kernel is needed.
- The firmware setting that switches the server on by itself after a power cut: its name and menu. The spec sheet
  lists "AC Power Loss" as a feature. AP-13 requires that the services come back after a power cut.
- The key for the firmware setup and for the boot menu (not confirmed; see
  [SETUP.md](SETUP.md#3-server-firmware-setup)).
- Secure Boot stays on. Debian should boot with it through its signed shim (installation guide, 3.6.4); to be
  seen on this unit.

Findings:

- (none yet)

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

Open questions (from [DECISIONS.md](DECISIONS.md#hardware-one-home-server-at-the-printer) and
[PROJECT_SCOPE.md, section 4 item 10](PROJECT_SCOPE.md#4-binding-hardware-and-protocol-constraints-must-read)):

- **Orientation:** its native orientation under `cage`. The vendor's table gives the display area as 107.64 mm
  (H) × 172.22 mm (V), taller than wide, while its timing table gives 1280 × 800 – whether the panel needs to be
  rotated is open.
- **Touch mapping** under `cage`: whether touch points land where the picture is, also after a rotation.
- **Blanking:** whether the display goes dark when the system blanks it. `cage` has no idle handling of its own;
  dimming or switching off may need a helper or a compositor such as `labwc`. DDC/CI brightness (above) is one
  way to dim.
- **Power from a USB port of the server.** The display needs at least 750 mA. By the USB specifications, a port
  has to supply 500 mA to a USB 2.0 device and 900 mA to a device running at USB 3 (SuperSpeed) speed
  ([USB Type-C specification, release 2.0][usb-typec], section 4.6.2.1, which cites the USB 2.0 and USB 3.2
  specifications for these values). So:
  - a USB 2.0 port of the server is not required to supply 750 mA;
  - a USB 3 port is required to supply 900 mA only to a device that runs at USB 3 speed. The display's touch
    controller is most likely a USB 2.0 device (not confirmed), and is then also only owed 500 mA there;
  - the server's USB-C port is "data only"; whether it offers more current is not confirmed.

  Many ports deliver more than the specification requires, but nothing guarantees it. Plan for the 5 V / 1 A
  adapter the vendor names, and try the USB-A 3.2 ports first. Watch for flicker.

Findings:

- (none yet)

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

- Which driver claims the reader when both are installed, and whether a kernel NFC driver takes the device
  before `pcscd` does.
- Which USB port it goes into (any; to be noted).
- Under which names `pcsc_scan` lists the two slots of the M1, so that the bridge can pick the contactless one.

Findings:

- (none yet)

## Smart plug

Voltcraft SEM6000, Bluetooth LE with energy meter, reached over the server's Bluetooth (work package AP-44). The
printer is plugged into it.

The plug stands less than a metre from the server.

Open questions:

- Whether the connection is stable at that distance all the same: the server has a metal housing and two
  external antennas (MINIX manual), and whether Bluetooth uses those antennas is not confirmed.
- The Bluetooth chip of the server (see [Server](#server)).

Findings:

- (none yet)

## Printer

Bambu Lab P2S with an AMS 2 Pro, Wi-Fi only. The AMS 2 Pro has its own power supply, so it can dry filament while
a print runs.

Firmware installed on 2026-12-14 – installed, not yet tested with the bridge:

| Part | Version |
| --- | --- |
| Printer (P2S) | 01.03.00.00 |
| AMS 2 Pro | 05.00.22.22 |
| Filament buffer | 01.01.16.19 |

Modes, ports and the tested firmware: [PROJECT_SCOPE.md, section
4](PROJECT_SCOPE.md#4-binding-hardware-and-protocol-constraints-must-read). Settings: [SETUP.md, section
2](SETUP.md#2-printer).

Findings:

- (none yet)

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
