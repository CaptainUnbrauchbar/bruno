# Setup guide

> **Status:** Draft – written before the hardware was touched (2026-12-14). Steps marked *not tried* are from
> documentation only. At the time of writing, every step in this guide is *not tried*.

From unboxed hardware to "the playbook has run": the printer, the server with Debian, the router. It is written
for anyone who owns the same hardware ([HARDWARE.md](HARDWARE.md)). Why the setup looks like this:
[DECISIONS.md](DECISIONS.md) and [ARCHITECTURE.md](ARCHITECTURE.md). This guide is part of work package AP-13.

Placeholders: `<server-address>` and `<printer-address>` are the fixed addresses the router gives the two devices
(section 7). `<dev-machine-address>` is the address of the Windows computer you prepare things on. `<user>` is the
account you create in the installer.

## 1. What you need

- **Printer:** Bambu Lab P2S with an AMS 2 Pro, through its own first-start setup.
- **Server:** MINIX Z150-0dB with its 12 V power adapter.
- **Touch display:** Waveshare 8DP-CAPLCD (8 inches, capacitive touch) with an HDMI cable and a USB-C cable.
  Possibly a 5 V / 1 A USB-C power adapter for it ([HARDWARE.md](HARDWARE.md#touch-display)).
- **NFC reader** ACS ACR1552U-M1, NTAG215 stickers; **smart plug** Voltcraft SEM6000, within Bluetooth range of
  the server.
- **For the installation:** a USB keyboard and an HDMI screen.
- **A development machine** with Windows 11 in the same home network, to download and write the installer and to
  serve the answer file. Python 3 on it, or Node.js.
- **USB stick 1** for the Debian installer, at least 1 GB. It is erased.
- **USB stick 2** for the printer. It stays in the printer. Bambu Lab's requirements for the P2S: USB 2.0 or
  faster, a write speed above 10 MB/s, FAT32 or exFAT, one stick only ([Bambu Lab: USB flash drives][bl-usb]).
- **A network cable** from the server to the router or a switch.
- Optional: a USB stick for a Windows recovery drive
  ([server/README.md](../server/README.md#1-before-you-wipe-windows)).

## 2. Printer

*Not tried.* The menu paths are from Bambu Lab's wiki, in the parts that name the P2S; the labels on your screen
may differ with the firmware. Why each setting is needed: [PROJECT_SCOPE.md, section 4, item
1](PROJECT_SCOPE.md#4-binding-hardware-and-protocol-constraints-must-read).

1. **Wi-Fi:** connect the printer to the home network under Settings → "Wi-Fi" ([P2S screen guide][bl-screen]).
   The printer has no Ethernet port. It must not be in a guest network that blocks traffic between devices
   ([Bambu Lab: LAN mode][bl-lan]).
2. **USB stick:** insert stick 2. Under Settings → "USB Storage" the printer shows its capacity and can format it
   ([P2S screen guide][bl-screen]); the printer formats as FAT32 only ([Bambu Lab: USB flash drives][bl-usb]).
   The bridge uploads print files to this stick; without it there is no print start.
3. **LAN-only mode:** open the Settings page from the left side of the printer screen, tap "Settings", then
   "LAN Only", and switch LAN Only mode on ([Bambu Lab: developer mode][bl-dev]).
4. **Liveview:** on the same page, switch on the LAN liveview. Bambu Lab's wiki calls it "LAN mode liveview" in
   one place and "LAN Only Liveview" in another ([Bambu Lab: LAN mode][bl-lan]); the exact label on the P2S
   screen is not confirmed. Without it the camera port stays closed.
5. **Developer mode:** on the same page, switch on "Developer Mode". Read the notice, tick "I confirm reading and
   understanding the Important Notice above" and select "Enable Developer Mode"; the button turns green
   ([Bambu Lab: developer mode][bl-dev]). Bambu Lab: this opens the MQTT channel, the live stream and FTP.
6. **Access code and address:** the LAN Only page shows the printer's IP address and the access code
   ([Bambu Lab: LAN mode][bl-lan]). The access code is the password for MQTT and FTPS.
7. **Serial number:** under the settings item that Bambu Lab's P2S screen guide calls "Device and Serial Number"
   ([P2S screen guide][bl-screen]).
8. **Firmware:** Settings → "Firmware" shows the current version; the "Update" button lights up when an update
   exists ([P2S screen guide][bl-screen]). **Do not update** until the new version is recorded as tested in
   [PROJECT_SCOPE.md, section 4, item 1](PROJECT_SCOPE.md#4-binding-hardware-and-protocol-constraints-must-read):
   Bambu changes the protocol with firmware updates. Note the version you have.

The access code and the serial number go into the bridge's `.env` on the server, and nowhere else: not into a
repository, an issue or a screenshot.

## 3. Server firmware setup

*Not tried.*

**Entering the firmware setup.** While Windows is still installed, this works on any machine: Settings → System →
Recovery → "Restart now" next to "Advanced startup" → "Troubleshoot" → "Advanced options" → "UEFI Firmware
Settings" → "Restart" ([Microsoft: Windows 11 and Secure Boot][ms-secureboot]). The key to press at power-on is
not confirmed for this model; Debian's guide names Delete or F2 as common, and the screen usually shows the key
([installation guide, 3.6.1][dg-setup]). Note the key you find in
[HARDWARE.md](HARDWARE.md#server).

What to set or check:

| Setting | What to do |
| --- | --- |
| **Power on after power loss** | AP-13 requires that the services come back by themselves after a power cut, so the server must switch on when power returns. The MINIX spec sheet lists "AC Power Loss" as a feature. Other vendors' firmware calls the setting for example "Restore AC Power Loss"; the name and menu on this machine are not confirmed. Set it to power on (not "off", and not "last state"). To be checked on the machine |
| **Boot from USB** | Use the one-time boot menu, if there is one (Debian's guide names F12, F11 and F8 as common keys; not confirmed for this model), or put the USB stick first in the boot order ([installation guide, 3.6.2][dg-setup]). If the stick appears twice, choose the entry for native UEFI, not CSM ([3.6.3][dg-setup]) |
| **Secure Boot** | Leave it on. Debian includes a "shim" boot loader signed by Microsoft, so it should work with Secure Boot enabled ([installation guide, 3.6.4][dg-setup]) |

Change nothing else. Record the firmware version in [HARDWARE.md](HARDWARE.md#server).

**Test the power-on setting** once Debian runs: pull the server's power plug while it runs, plug it back in, and
check that it starts by itself and is reachable over SSH again.

## 4. Installing Debian

*Not tried.*

The answer file, the image, the USB stick, the steps before wiping Windows and the boot parameters are described
in [server/README.md](../server/README.md). In short: [build-installer.sh](../server/build-installer.sh) builds
an installer image with [preseed.cfg](../server/preseed.cfg) inside; its boot menu entry "Install with answer
file" loads the file, which answers the impersonal questions. Without the rebuilt image, the installer loads the
file from a small web server on the development machine.

**Use the wired network port.** The printer is Wi-Fi only; the server does not have to be. A cable is the
reliable choice, and the installer fetches the answer file and every package over the network. If the installer
asks for the primary network interface, choose the wired one (its name starts with `en`).

The installer still asks for the network interface (if there is more than one), host name, domain, country,
keyboard, accounts and passwords, the time zone (if the country has more than one) and everything about the disk
– the complete list is in [server/README.md, section 5](../server/README.md#5-what-the-installer-still-asks).
Two answers matter for the rest of this guide:

- **Root password: leave it empty.** The first user then gets `sudo` ([installation guide, 6.3.2.1][dg-users]),
  which this guide and the playbook rely on.
- **Disk:** guided partitioning of the whole disk with the scheme "All files in one partition" is enough
  ([installation guide, 6.3.4.2][dg-partition]). Choose the internal 512 GB NVMe disk (usually `nvme0n1`), not
  the USB stick (usually `sda`); the size tells them apart. **Do not use encrypted LVM:** the encrypted
  partition cannot be read without its passphrase, so the server would wait for it at every boot and not come
  back by itself after a power cut. The installer shows the new partition table and asks for a confirmation
  before it writes anything – that confirmation erases Windows.

At the end, remove the installer stick and let the server reboot.

## 5. First boot

*Not tried.*

1. **Log in over SSH.** Take the server's address from the router's list of devices, or log in at the console and
   run `ip -br addr`. From the development machine: `ssh <user>@<server-address>`.
2. **Record the hardware** with the commands in [HARDWARE.md, "Recording the
   hardware"](HARDWARE.md#recording-the-hardware), and remove MAC addresses, serial numbers and host names before
   you put any of it into the repository.
3. **Check the firmware:**

   ```bash
   sudo dmesg | grep -i firmware
   grep -rn non-free-firmware /etc/apt/
   ```

   The first command must not show firmware files that failed to load; if it does, note the file names in
   [HARDWARE.md](HARDWARE.md). The second must find `non-free-firmware` in the apt sources.
4. **Update:**

   ```bash
   sudo apt update && sudo apt full-upgrade
   ```

   Reboot (`sudo reboot`) if a new kernel was installed.

## 6. Provisioning with Ansible

*Not tried.*

Everything after the installation is done by the Ansible playbook in the `bonzai-backend` repository, in
`deploy/ansible/`. It runs on the server itself: the development machine runs Windows, which cannot be an Ansible
control node. `git` and `ansible-core` are already installed by the answer file.

```bash
git clone <bonzai-backend-repository-url>
cd bonzai-backend/deploy/ansible
ansible-playbook site.yml                  # all roles
ansible-playbook site.yml --tags base,nfc  # only the roles named
```

- The repository address is in the table "Parts" of the [README](../README.md#parts). While `bonzai-backend` is
  private, cloning needs a GitHub account with access to it.
- If the playbook needs root rights and does not ask for the password itself, add `-K`
  (`--ask-become-pass`): Ansible then asks for the `sudo` password of `<user>`.
- The roles that exist today are `base` and `nfc`. The rest – the bridge and go2rtc as systemd services,
  Tailscale, the kiosk, backups – follows with work package AP-13 and the packages named in section 8. The
  documentation in `deploy/ansible/` is authoritative for options and variables.

## 7. Router

*Not tried.* The menus differ for every router; look for "DHCP reservation", "static lease" or "always assign
the same address".

- **Fixed addresses:** reserve an address for the printer (its Wi-Fi interface) and for the server (its wired
  interface). Both are identified by their MAC address: the router's list of devices shows them; on the server,
  `ip -br link` shows it in the third column. After the reservation, restart the device so it takes the new
  address. These are `<printer-address>` and `<server-address>`.
- **No port forwarding,** and nothing else opened to the internet. The bridge is reached over the VPN
  ([DECISIONS.md, E3](DECISIONS.md#e3--connectivity)).
- Printer and server must be in the same network and able to reach each other: not a guest network that isolates
  devices.

The printer's address goes into the bridge's `.env` together with the access code and the serial number.

## 8. Still to come

These parts are written when their work packages are done. Until then there are no steps for them.

- **VPN:** Tailscale on the server and the bridge published with Tailscale Serve – work package AP-13.
- **Camera:** go2rtc passing the printer's camera through without re-encoding – work package AP-15.
- **Kiosk:** `cage` with Chromium on the touch display, including orientation, touch mapping and blanking – work
  package AP-45.
- **Backup:** a backup of the bridge's database – work package AP-13.

[bl-dev]: https://wiki.bambulab.com/en/knowledge-sharing/enable-developer-mode
[bl-lan]: https://wiki.bambulab.com/en/knowledge-sharing/enable-lan-mode
[bl-screen]: https://wiki.bambulab.com/en/p2s/manual/screen-operation
[bl-usb]: https://wiki.bambulab.com/en/h2/manual/usb-pecifications-and-usage-recommendations
[ms-secureboot]: https://support.microsoft.com/en-us/windows/security/devicesecurity/windows-11-and-secure-boot
[dg-setup]: https://www.debian.org/releases/trixie/amd64/ch03s06.en.html
[dg-users]: https://www.debian.org/releases/trixie/amd64/ch06s03.en.html
[dg-partition]: https://www.debian.org/releases/trixie/amd64/ch06s03.en.html
