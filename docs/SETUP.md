# Setup guide

> **Status:** Draft – written before the hardware was touched (2026-12-14). Steps marked *not tried* are from
> documentation only. *Tried on 2026-12-16* means: done on the owner's server – the firmware setup, the
> installation with the answer file built into the image, the first boot, the playbook, the router and the VPN
> (sections 3 to 8). The printer settings (section 2) were made for the printer spike on 2026-12-16. Sections 9 to
> 12 (the bridge, Tailscale Serve, the camera, the backup) were written on 2026-12-17 with the roles of steps 1.11
> and 1.12 of `bonzai-backend` and *tried on the server on 2026-12-17*; untried are a reboot with the new services
> and restoring a backup.

From unboxed hardware to a running bridge: the printer, the server with Debian, the router, the VPN, the bridge
with its camera. It is written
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

*Tried on 2026-12-16* (for the printer spike: LAN Only, developer mode and the liveview on, a stick formatted by
the printer, [HARDWARE.md](HARDWARE.md#printer)). The menu paths are from Bambu Lab's wiki, in the parts that name
the P2S; the labels on your screen may differ with the firmware. Why each setting is needed: [PROJECT_SCOPE.md, section 4, item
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
lines), the real run without failures, a second run with `changed=0`. The roles `node`, `bridge`,
`tailscale_serve`, `backup` and `go2rtc` were *tried on the server on 2026-12-17*: the whole playbook in check
mode `failed=0`, then run by tag, then twice more with `changed=0`.

Everything after the installation is done by the Ansible playbook in the `bruno-bridge` repository, in
`deploy/ansible/`. It runs on the server itself: the development machine runs Windows, which cannot be an Ansible
control node. `git` and `ansible-core` are already installed by the answer file.

```bash
cd ~/bruno-bridge/deploy/ansible
ansible-playbook site.yml --check --diff   # look first, change nothing
ansible-playbook site.yml                  # all roles
ansible-playbook site.yml --tags base,nfc  # only the roles named
```

- **Getting the repository onto the server.** The repository address is in the table "Parts" of the
  [README](../README.md#parts). While `bruno-bridge` is private, cloning needs a GitHub account with access to
  it, and the server gets no GitHub credentials. Bring the repository over as a git bundle instead. On the
  development machine, in a clone of this repository:

  ```bash
  git -C bridge fetch origin
  git -C bridge bundle create bb.bundle origin/main
  scp bridge/bb.bundle <user>@<server-address>:/tmp/
  ```

  On the server, the first time:

  ```bash
  git init -b main ~/bruno-bridge
  git -C ~/bruno-bridge fetch --update-head-ok /tmp/bb.bundle refs/remotes/origin/main:refs/heads/main
  git -C ~/bruno-bridge reset --hard main
  ```

  **For every update** the same: a new bundle, then on the server only the `fetch` and the `reset`, then the
  playbook. The bridge is built from this checkout (decision B11 in `bruno-bridge`): the version installed is
  the commit the checkout stands on, unless `-e bridge_version=<commit or tag>` names another.
- If the playbook needs root rights and does not ask for the password itself, add `-K`
  (`--ask-become-pass`): Ansible then asks for the `sudo` password of `<user>`.
- The roles: `base`, `nfc`, `node` (Node.js 24 from NodeSource's package source), `bridge` (the bridge as a
  systemd service), `orcaslicer` (slicing on the server, AP-60: OrcaSlicer at the desktop's version, the base
  presets, the profile repository the desktop's OrcaSlicer profiles are pushed to, and the sandboxed slicing unit
  the bridge starts; `--tags orcaslicer`. **When the desktop's OrcaSlicer is updated, update the server's with it**:
  version and checksum in the role's defaults, as its section in `deploy/ansible/README.md` says), `tailscale_serve`, `backup`, `go2rtc` (the camera) and `kiosk` (the touch display: `cage`, Chromium and a loopback proxy that holds
  the panel token; scale, console and details in the role's section of `deploy/ansible/README.md`; findings in
  [HARDWARE.md](HARDWARE.md#touch-display)); it shows the bridge's panel page (`/panel`, AP-45). The documentation in `deploy/ansible/README.md` is authoritative for options, variables, what each role
  changes and how to undo it.
- **Node.js:** Debian 13 ships Node 20, the bridge needs 24 or newer. For the spikes, Node 24 was installed by hand
  on 2026-12-16 from the nodejs.org archive into `/opt/node`, with links in `/usr/local/bin`. The role `node`
  installs Node 24 from NodeSource instead and removes `/opt/node` and those links. Afterwards `node --version`
  shows `v24.…` and `command -v node` shows `/usr/bin/node`.
- **Order on a server set up before 2026-12-17** (`base` and `nfc` applied, Node in `/opt/node`, Tailscale
  logged in): `--tags node`, then `--tags bridge` and the printer's values (section 9), then
  `--tags tailscale_serve` (section 10), then `--tags backup,go2rtc` (sections 11 and 12), then the whole playbook
  once more – it must report `changed=0`.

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
([DECISIONS.md, E3](DECISIONS.md#e3--connectivity)). This section only brings the server into the tailnet;
section 10 publishes the bridge there with Tailscale Serve.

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

## 9. The bridge

*Tried on the server on 2026-12-17* (also in a Debian 13 container). The journal showed "Printer connected" at attempt 1 and `/api/printer` answered with the live state of the printer.

The role `bridge` installs the bridge as the systemd service `bruno-bridge`, running as the account `bruno` and
listening on `127.0.0.1:8787` only. On its first run it creates the configuration file
`/etc/bruno-bridge/bridge.env` with three random tokens and `MOCK_HARDWARE=true`, so the bridge starts with a
simulated printer. It never overwrites the file afterwards.

1. **Enter the printer's values** – the address, the serial number and the access code from section 2 and the
   fixed address from section 7 – and the app's origin:

   ```bash
   sudo nano /etc/bruno-bridge/bridge.env
   ```

   Set `MOCK_HARDWARE=false`, `PRINTER_HOST=<printer-address>` (the IP address, not a name), `PRINTER_SERIAL=…`,
   `PRINTER_ACCESS_CODE=…`, and `APP_ORIGINS=https://<app-domain>`. One `KEY=value` per line, without spaces
   around `=`. Leave `HOST`, `PORT` and `DATA_DIR` as they are: the playbook keeps them. The file is readable by
   root and the bridge only; its values go nowhere else – not into a repository, an issue or a screenshot.
2. **Restart and check:**

   ```bash
   sudo systemctl restart bruno-bridge
   systemctl status bruno-bridge
   journalctl -u bruno-bridge -n 20
   ```

   The journal shows `"msg":"Listening"`. A wrong or missing value stops the start with a message that names the
   variable; systemd tries again every minute until the file is fixed.
3. **The tokens** for the app (admin), the touch panel and OrcaSlicer are in the same file:
   `sudo grep _TOKEN= /etc/bruno-bridge/bridge.env`. A quick test on the server:

   ```bash
   curl -s -H "Authorization: Bearer $(sudo sed -n 's/^ADMIN_TOKEN=//p' /etc/bruno-bridge/bridge.env)" http://127.0.0.1:8787/api/health
   ```

   answers `{"status":"ok",…}`.
4. **The app's spools** (optional, for the NFC spool flow): the bridge reads and creates spools in the app with an
   admin API token of the app. Create the token in the app, then run `sudo bash set-app-access.sh` in
   `deploy/ansible/` on the server; it asks for the app's address and the token and never shows the token. Steps
   and check: `deploy/ansible/README.md` of `bruno-bridge`, "Connect the bridge to the app". Tried on 2026-12-18:
   the first sync read the spools.
5. **The smart plug** (AP-44): the role writes `PLUG_MQTT_URL`, the server's local MQTT broker, through which the
   MQTT bridge that owns the plug reports it and takes a switch. Enter the price per kWh for the energy cost of a
   print, `PLUG_EUR_PER_KWH=0.32` for now (to-do `plug-real-power-price`); the broker takes an anonymous client, so
   no login is needed. Leave `PLUG_AUTO_OFF_MINUTES` unset: nothing switches the printer off by idle time on this
   server ([DECISIONS.md](DECISIONS.md#no-automatic-off-by-idle-time-power-off-after-the-print-2026-12-19)).
   Check after a restart: `GET /api/plug` with the admin token shows `"configured":true` and the plug's state.
   The broker and its topics were checked on the server on 2026-12-19 ([HARDWARE.md](HARDWARE.md#smart-plug)).

The bridge comes back by itself after a power cut (the service is enabled), and so do Tailscale Serve, the camera
and the backup timer. **Update:** a new bundle (section 6), then `ansible-playbook site.yml --tags bridge`.
**Back to the previous version:** `ansible-playbook site.yml --tags bridge -e bridge_version=<commit>`; the
release is still on the server and is only switched back. If the newer version changed the database, restore the
backup from before the update (section 12).

## 10. The bridge in the tailnet (Tailscale Serve)

*Tried on the server on 2026-12-17.* `tailscale serve status` showed the name proxying `/` to the bridge; over HTTPS from another machine `/api/health` without a token answered 401 and `/api/printer` with the admin token the live state.

Needs section 8: Tailscale logged in, MagicDNS and HTTPS certificates on. The role `tailscale_serve` checks that
and publishes the bridge with Tailscale Serve, which terminates HTTPS with a valid certificate on the server's
tailnet name and passes requests to `127.0.0.1:8787`. No auth key is needed, and nothing is opened to the internet.

1. `ansible-playbook site.yml --tags tailscale_serve` prints the address, `https://<server>.<tailnet>.ts.net/`.
2. Check on the server: `tailscale serve status` shows the address pointing to `http://127.0.0.1:8787`.
3. Check from the development machine, with Tailscale running there: the address with `/api/health` answers 401
   without a token, and with the admin token (as in section 9) `{"status":"ok",…}`. The first request after the
   setup may take a few seconds while Tailscale fetches the certificate.

This address is the one the app is given for the bridge; it is reachable only from devices in the tailnet. To stop
publishing: `sudo tailscale serve --https=443 off`.

## 11. Camera

*Tried on the server on 2026-12-17:* go2rtc listed the stream `printer` with the credentials hidden and 8 s of `stream.mp4` gave about 1.8 MB; the same day the camera played through the bridge's relay route (MSE). go2rtc itself was tried at the printer on 2026-12-16 ([HARDWARE.md](HARDWARE.md#printer)). The app's printer view shows the camera since the app v1.9.0 (AP-15).

The role `go2rtc` installs go2rtc 1.10.0 as the service `go2rtc`. It passes the printer's camera through without
re-encoding. It takes the printer's address and access code from the bridge's file of section 9 – enter them there
first. The printer needs "LAN Only Liveview" (section 2).

1. `ansible-playbook site.yml --tags go2rtc`. Run it again whenever the printer's address or access code changes
   in the bridge's file.
2. Check on the server: `systemctl status go2rtc`, and `curl -s http://127.0.0.1:1984/api/streams` lists the
   stream `printer`.
3. See the picture from the development machine: `ssh -L 1984:127.0.0.1:1984 <user>@<server-address>`, then open
   `http://localhost:1984/stream.html?src=printer` in the browser. The video comes over WebRTC on port 8555 of the
   server.

go2rtc's own web page and API (port 1984) have no password, so they listen on the server itself only; never open
that port to the network. The app reaches the camera only through the bridge's relay route, with the bridge's token
check (`bruno-bridge`, `docs/ARCHITECTURE.md`, "Camera relay").

## 12. Backup

*Tried on the server on 2026-12-17:* a backup started by hand wrote `bridge-<time>.sqlite.gz` into `/var/backups/bonzai-bridge`. *Not yet tried:* restoring a backup.

The role `backup` copies the bridge's database every night at about 03:30 into `/var/backups/bruno-bridge` and
keeps the last 14 copies. If the server was off at that time, the copy is made at the next start.

- Make one now and look at it: `sudo systemctl start bruno-bridge-backup`, then
  `journalctl -u bruno-bridge-backup -n 5` and `sudo ls /var/backups/bruno-bridge`.
- Restore: the steps are in `deploy/ansible/README.md` of `bruno-bridge`, role `backup`.

**The copies stay on the server.** If its disk fails, they are gone with it. A copy to another place (a USB disk, a
second machine) is not set up yet.

## 13. Still to come

These parts are written when their work packages are done. Until then there are no steps for them.

- **Touch panel:** the kiosk runs with the panel's own page, dimming and standby (role `kiosk`), loading a scanned
  spool and the power switch; still to come there are the spool dialogs for a blank tag and a new Bambu spool
  (to-do `panel-spool-dialogs`) – work package AP-45.
- **Backup off the server:** a copy of the backups to another place.

[bl-dev]: https://wiki.bambulab.com/en/knowledge-sharing/enable-developer-mode
[bl-lan]: https://wiki.bambulab.com/en/knowledge-sharing/enable-lan-mode
[bl-screen]: https://wiki.bambulab.com/en/p2s/manual/screen-operation
[bl-usb]: https://wiki.bambulab.com/en/h2/manual/usb-pecifications-and-usage-recommendations
[ms-secureboot]: https://support.microsoft.com/en-us/windows/security/devicesecurity/windows-11-and-secure-boot
[dg-setup]: https://www.debian.org/releases/trixie/amd64/ch03s06.en.html
[dg-users]: https://www.debian.org/releases/trixie/amd64/ch06s03.en.html
[dg-partition]: https://www.debian.org/releases/trixie/amd64/ch06s03.en.html
