# Setup guide

> **Status:** Draft – written before the hardware was touched (2026-12-14). Steps marked *not tried* are from
> documentation only. *Tried on 2026-12-16* means: done on the owner's server – the firmware setup, the
> installation with the answer file built into the image, the first boot, the playbook, the router and the VPN
> (sections 3 to 8). The printer settings (section 2) are not tried yet.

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
- **For the installation:** a USB keyboard and an HDMI screen. Afterwards the server runs without them: it starts
  by itself without a screen and a keyboard (section 3).
- **A development machine** with Windows 11 in the same home network, to download and write the installer and to
  serve the answer file. Python 3 on it, or Node.js.
- **USB stick 1** for the Debian installer, at least 1 GB. It is erased.
- **USB stick 2** for the printer. It stays in the printer. Bambu Lab's requirements for the P2S: USB 2.0 or
  faster, a write speed above 10 MB/s, FAT32 or exFAT, one stick only ([Bambu Lab: USB flash drives][bl-usb]).
- **The home network's Wi-Fi** (name and passphrase) for the server – or a network cable to the router; see
  section 4.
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

*Tried on 2026-12-16* (firmware American Megatrends `JLN01.060`).

**Entering the firmware setup:** press **Delete** at power-on. **F11** opens the one-time boot menu. While Windows
is still installed, this also works: Settings → System → Recovery → "Restart now" next to "Advanced startup" →
"Troubleshoot" → "Advanced options" → "UEFI Firmware Settings" → "Restart"
([Microsoft: Windows 11 and Secure Boot][ms-secureboot]); not tried. Once Debian runs,
`sudo systemctl reboot --firmware-setup` restarts straight into the firmware setup – useful when the server stands
without a keyboard, but a screen is still needed to use the setup.

What to set or check:

| Setting | What to do |
| --- | --- |
| **Power on after power loss** | AP-13 requires that the services come back by themselves after a power cut, so the server must switch on when power returns. The firmware has this setting (the MINIX spec sheet calls the feature "AC Power Loss"; its exact name and menu on the screen were not noted). Set it to **"Power On"** – not "off", and not "Last State" |
| **Boot from USB** | Press **F11** at power-on and choose the stick. If the stick appears twice, choose the entry for native UEFI, not CSM ([installation guide, 3.6.3][dg-setup]) |
| **Secure Boot** | Leave it on. Debian boots with it through its "shim" boot loader signed by Microsoft ([installation guide, 3.6.4][dg-setup]) – seen on this server |

Change nothing else. The firmware version is recorded in [HARDWARE.md](HARDWARE.md#server).

**Test the power-on setting** once Debian runs: pull the server's power plug while it runs, plug it back in, and
check that it starts by itself and is reachable over SSH again. On 2026-12-16 this worked twice: once at the desk,
once at the server's final place without a screen and a keyboard – the firmware does not stop at a missing
keyboard, and a reboot without them works too.

## 4. Installing Debian

*Tried on 2026-12-16* with the image of [server/README.md, section 3a](../server/README.md) (the answer file
built in).

The answer file, the image, the USB stick, the steps before wiping Windows and the boot parameters are described
in [server/README.md](../server/README.md). In short: [build-installer.sh](../server/build-installer.sh) builds
an installer image with [preseed.cfg](../server/preseed.cfg) inside; its boot menu entry "Install with answer
file" loads the file, which answers the impersonal questions. Without the rebuilt image, the installer loads the
file from a small web server on the development machine.

**Network: Wi-Fi or cable.** The installer fetches every package over the network, so it has to be up during
the installation. The owner's server runs on **Wi-Fi**, next to the router:

- When the installer asks for the primary network interface, choose the Wi-Fi one (its name starts with `wl`),
  then the network name (SSID) and the WPA2 passphrase. The netinst image brings the Wi-Fi firmware, so no extra
  media is needed.
- Debian keeps the network name and passphrase in `/etc/network/interfaces` (ifupdown with `wpasupplicant`).
- **Prefer the 5 GHz band:** it keeps 2.4 GHz free for Bluetooth, which the server needs for the smart plug. At
  the final place the server got 5 GHz, Wi-Fi 6, a link of 490 Mbit/s and a signal of −36 dBm.

A cable works as well – choose the wired interface (its name starts with `en`); *not tried*.

The installer still asks for the network interface (if there is more than one), host name, domain, country,
keyboard, accounts and passwords, the time zone (if the country has more than one) and everything about the disk
– the complete list is in [server/README.md, section 5](../server/README.md#5-what-the-installer-still-asks).
Two answers matter for the rest of this guide:

- **Root password: leave it empty.** The first user then gets `sudo` ([installation guide, 6.3.2.1][dg-users]),
  which this guide and the playbook rely on. **Seen on 2026-12-16:** with a root password entered, Debian
  installs no `sudo` and the first user is not in the group `sudo` – `sudo` then answers "command not found".
  The fix, as root (`su -` with the root password):

  ```bash
  apt install sudo
  usermod -aG sudo <user>
  ```

  Then log out and in again.
- **Disk:** guided partitioning of the whole disk with the scheme "All files in one partition" is enough
  ([installation guide, 6.3.4.2][dg-partition]). Choose the internal 512 GB NVMe disk (usually `nvme0n1`), not
  the USB stick (usually `sda`); the size tells them apart. **Do not use encrypted LVM:** the encrypted
  partition cannot be read without its passphrase, so the server would wait for it at every boot and not come
  back by itself after a power cut. The installer shows the new partition table and asks for a confirmation
  before it writes anything – that confirmation erases Windows.

At the end, remove the installer stick and let the server reboot.

## 5. First boot

*Tried on 2026-12-16.*

1. **Log in over SSH.** Take the server's address from the router's list of devices, or log in at the console and
   run `ip -br addr`. From the development machine: `ssh <user>@<server-address>`.

   **Log in with a key instead of the password.** Windows has no `ssh-copy-id`; in PowerShell, with your public
   key (`id_ed25519.pub` or similar, created with `ssh-keygen` if there is none):

   ```powershell
   type $env:USERPROFILE\.ssh\id_<type>.pub | ssh <user>@<server-address> "mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys"
   ```

   After that `ssh <user>@<server-address>` asks for no password.
2. **Record the hardware** with the commands in [HARDWARE.md, "Recording the
   hardware"](HARDWARE.md#recording-the-hardware), and remove MAC addresses, serial numbers and host names before
   you put any of it into the repository.
3. **Check the firmware:**

   ```bash
   sudo dmesg | grep -i firmware
   grep -rn non-free-firmware /etc/apt/
   ```

   The first command must not show firmware files that failed to load; if it does, note the file names in
   [HARDWARE.md](HARDWARE.md). One line is harmless: `iwl-debug-yoyo.bin` is a debug file of the Wi-Fi driver
   that Debian does not ship. The second must find `non-free-firmware` in the apt sources.
4. **Update:**

   ```bash
   sudo apt update && sudo apt full-upgrade
   ```

   Reboot (`sudo reboot`) if a new kernel was installed. Right after the installation on 2026-12-16 there was
   nothing to reboot for.

## 6. Provisioning with Ansible

*Tried on 2026-12-16* with the roles `base` and `nfc`: check mode without failures (two expected "ignoring"
lines), the real run without failures, a second run with `changed=0`.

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
  private, cloning needs a GitHub account with access to it. **Without a token on the server,** bring the
  repository over as a git bundle. On the development machine, in a clone:

  ```bash
  git -C bonzai-backend bundle create bb.bundle origin/main
  scp bb.bundle <user>@<server-address>:/tmp/
  ```

  On the server:

  ```bash
  git init -b main bonzai-backend
  git -C bonzai-backend fetch --update-head-ok /tmp/bb.bundle refs/remotes/origin/main:refs/heads/main
  git -C bonzai-backend reset --hard main
  ```
- If the playbook needs root rights and does not ask for the password itself, add `-K`
  (`--ask-become-pass`): Ansible then asks for the `sudo` password of `<user>`.
- The roles that exist today are `base` and `nfc`. The rest – the bridge and go2rtc as systemd services,
  Tailscale, the kiosk, backups – follows with work package AP-13 and the packages named in section 9. The
  documentation in `deploy/ansible/` is authoritative for options and variables.
- **Node.js for the spikes (provisional):** Debian 13 ships Node 20, the spikes and the bridge need 24 or newer.
  On 2026-12-16 Node 24 was installed by hand from the official archive of nodejs.org (the SHA-256 checksum
  checked) into `/opt/node`, with links in `/usr/local/bin`. The Ansible role for Node replaces this (step 1.11
  of the development plan in `bonzai-backend`).

## 7. Router

*Tried on 2026-12-16* with a FRITZ!Box 6660 Cable. The menus differ for every router; look for "DHCP
reservation", "static lease" or "always assign the same address".

- **Fixed addresses:** reserve an address for the printer (its Wi-Fi interface) and for the server (the interface
  it uses – Wi-Fi on the owner's server). Both are identified by their MAC address: the router's list of devices
  shows them; on the server, `ip -br link` shows it in the third column. After the reservation, restart the
  device so it takes the new address. These are `<printer-address>` and `<server-address>`.
  - On a FRITZ!Box: Heimnetz → Netzwerk → Netzwerkverbindungen → the device → tick "Diesem Netzwerkgerät immer
    die gleiche IPv4-Adresse zuweisen".
- **No port forwarding,** and nothing else opened to the internet. The bridge is reached over the VPN
  ([DECISIONS.md, E3](DECISIONS.md#e3--connectivity)).
- Printer and server must be in the same network and able to reach each other: not a guest network that isolates
  devices. The printer must not be in the guest Wi-Fi.

The printer's address goes into the bridge's `.env` together with the access code and the serial number.

## 8. VPN (Tailscale)

*Tried on 2026-12-16* with Tailscale 1.106.6. The bridge is reached over the VPN only
([DECISIONS.md, E3](DECISIONS.md#e3--connectivity)). Publishing the bridge with Tailscale Serve comes with the
bridge's role (work package AP-13); this section only brings the server into the tailnet.

1. **Install Tailscale from its package source for Debian 13 ("trixie")** – Debian has no package of it. On the
   server:

   ```bash
   curl -fsSL https://pkgs.tailscale.com/stable/debian/trixie.noarmor.gpg | sudo tee /usr/share/keyrings/tailscale-archive-keyring.gpg >/dev/null
   curl -fsSL https://pkgs.tailscale.com/stable/debian/trixie.tailscale-keyring.list | sudo tee /etc/apt/sources.list.d/tailscale.list
   sudo apt update && sudo apt install tailscale
   ```

   The two files are those of Tailscale's install instructions for Debian trixie; the list file names the keyring
   path. If `curl` is missing: `sudo apt install curl`.
2. **Sign in:** `sudo tailscale up` prints a login URL. Open it on the development machine and sign in there – no
   auth key is needed on the server.
3. **In the Tailscale admin console:**
   - the server's machine: **Disable key expiry**, so the server does not drop out of the tailnet after the key's
     lifetime;
   - DNS: **MagicDNS** on, and **HTTPS certificates** enabled (Tailscale Serve needs them later).
4. **Check:** from the development machine (with Tailscale running) reach the server by its tailnet name or
   address, for example with `ssh`. `tailscale status` on either side shows the connection; on 2026-12-16 it was
   a direct connection, not relayed.

## 9. Still to come

These parts are written when their work packages are done. Until then there are no steps for them.

- **VPN, the bridge:** the bridge published with Tailscale Serve (HTTPS with a valid certificate) – work package
  AP-13.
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
