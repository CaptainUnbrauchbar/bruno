# Installing Debian on the server

> **Status:** Draft – written before the hardware was touched (2026-12-14). Steps marked *not tried* are from
> documentation only. At the time of writing, every step on this page is *not tried*.

This folder holds the answer file for the Debian 13 installer, [preseed.cfg](preseed.cfg), and explains how to
use it from a Windows 11 computer. It is one step of the [setup guide](../docs/SETUP.md) (section 4); the
hardware is described in [HARDWARE.md](../docs/HARDWARE.md).

## What the answer file does

It answers the repetitive, impersonal questions and leaves everything personal or destructive to the person at
the keyboard.

| Answered by the file | Asked by the installer |
| --- | --- |
| Language and locale: English, `en_US.UTF-8` | Network interface (if there is more than one), host name, domain name |
| Mirror: `deb.debian.org`, no proxy | Country, and with it the time zone |
| Apt sections: `non-free-firmware` added; security and stable updates | Keyboard layout |
| Hardware clock in UTC, time from NTP | Root password, user account, all passwords |
| Software: standard system utilities, SSH server, no desktop; plus `git`, `ansible-core`, `pciutils`, `usbutils` | **Everything about disks**, including the confirmation before anything is written |
| No package popularity contest | Boot loader questions, if any; the final "installation complete" message |

The file contains no partitioning keys. It cannot erase a disk without a person confirming it on the screen.

## 1. Before you wipe Windows

*Not tried.*

- **What is lost:** everything on the internal NVMe disk – Windows 11 Pro, its recovery partition and all files.
- **To keep a way back:** create a Windows recovery drive before you start. In Windows, search for "Recovery
  Drive", tick "Back up system files to the recovery drive" and follow the steps. Microsoft says the drive must
  be empty and will be erased, that it can restore the device to its factory settings, and that it does not
  contain personal files ([Microsoft: Create a recovery drive][ms-recovery]). This needs a USB stick of its own;
  Microsoft's article does not state the size.
- **Windows licence:** in Microsoft's OEM Activation 3.0 process, the manufacturer injects the Windows product
  key into the firmware of the computer ([Microsoft: OA 3.0 on the factory floor][ms-oa3]), not onto the disk.
  Whether this model was activated that way is not confirmed.
- **Record the hardware while Windows still runs (optional):** the Device Manager lists the network and
  Bluetooth adapters. In PowerShell:
  `Get-PnpDevice -PresentOnly -Class Net,Bluetooth | Select-Object FriendlyName`. This helps to answer the open
  questions in [HARDWARE.md](../docs/HARDWARE.md#server). Remove MAC addresses and serial numbers before you
  paste anything into the repository.

## 2. Download the image and check it

*Not tried.*

Use the **netinst** image for **amd64**: it is small and fetches the rest of the system from the mirror. Since
Debian 12, the official images include the non-free firmware packages
([installation guide, 6.4][dg-firmware]).

1. Open <https://cdimage.debian.org/debian-cd/current/amd64/iso-cd/> and download
   `debian-13.<x>.<y>-amd64-netinst.iso` (on 2026-12-14: `debian-13.8.0-amd64-netinst.iso`, about 800 MB) and
   the file `SHA512SUMS` from the same folder.
2. Check the checksum in PowerShell, in the download folder (replace the file name with yours):

   ```powershell
   $iso = 'debian-13.8.0-amd64-netinst.iso'
   $expected = (Select-String -Path .\SHA512SUMS -SimpleMatch "  $iso").Line.Split(' ')[0]
   (Get-FileHash ".\$iso" -Algorithm SHA512).Hash -eq $expected
   ```

   The last line must print `True`. If it prints `False`, download the image again.
3. Optional: the checksum file is signed (`SHA512SUMS.sign`). How to check the signature and the fingerprints of
   Debian's signing keys: [Verifying authenticity of Debian images][dg-verify].

## 3. Write the image to a USB stick

*Not tried.*

The image is written to the stick as a whole; everything on the stick is erased. For Windows, Debian recommends
**USBImager** or **balenaEtcher** ([Debian CD FAQ][dg-faq]): select the image, select the stick, write. Do not
use tools that change the image, such as UNetbootin ([installation guide, 4.3.1][dg-usb]).

A stick written this way holds a read-only ISO 9660 file system. A file cannot simply be added to it – which
decides how the installer gets the answer file.

## 4. How the installer gets the answer file

| Method | Boot parameter | What it needs | Limits |
| --- | --- | --- | --- |
| **Network** (recommended) | `url=http://…/preseed.cfg` | A web server in the home network; the server on a network cable | Read only after the network is configured, so the questions before it cannot be preseeded; `auto=true` moves the language and keyboard questions after it |
| File on the installer image | `preseed/file=/cdrom/preseed.cfg` | A remastered image with the file added | Rebuilding the ISO is extra work, and the stick is read-only |
| File on an hd-media stick | `preseed/file=/hd-media/preseed.cfg` | The hd-media installation method: installer boot files and an ISO on a writable stick (guide, section 4.4) | More preparation; not the image-as-a-whole stick of section 3 |
| Inside the initrd | none: a `preseed.cfg` in the root of the initrd is read automatically | A rebuilt initrd | The most preparation; the guide calls it out of its scope |
| DHCP | none | A DHCP server that can hand out a file name | Not covered here |

All of these are from [appendix B.1 and B.2 of the installation guide][dg-apb2].

**Recommendation: the network.** The development machine serves the file with a tiny web server for the few
minutes of the installation.

While the repository is private, a raw GitHub address of the file does not work without a token. Once the
repository is public, loading the file over HTTPS straight from GitHub may work, but is not confirmed; this
guide uses plain HTTP in the home network. The installer guide warns that preseeding is not secure and that
answer files should come only from trusted locations ([B.5.1][dg-apb5]); this file contains nothing secret.

### 4.1 Serve the file from the development machine

*Not tried.*

1. You need the file on the development machine: a clone of this repository (`server/preseed.cfg`).
2. Find the address of the development machine: run `ipconfig` and take the "IPv4 Address" of the adapter
   that is connected to the home network. Below it is `<dev-machine-address>`.
3. Start a web server in the `server` folder of the clone and leave the window open:

   ```powershell
   cd <path-to-your-clone>\server
   python -m http.server 8000
   ```

   Without Python, `npx http-server -p 8000` (Node.js) does the same; *not tried*.
4. If Windows asks whether Python may accept connections, allow it for private networks.
5. Check it from another device in the same network: `http://<dev-machine-address>:8000/preseed.cfg` must show
   the file.

### 4.2 Boot the installer with the answer file

*Not tried.* How to start from the stick is in [SETUP.md, section 3](../docs/SETUP.md#3-server-firmware-setup).

1. Connect the network cable, a USB keyboard and a screen. Insert the installer stick and start from it.
2. The installer's boot menu appears. Highlight "Graphical install" (the default) or "Install". **Do not** use
   "Advanced options" → "Automated install": it sets `priority=critical`, and the installer then skips every
   question of lower priority and takes its default silently ([B.2.3][dg-apb2]).
3. Press `e`. Press the down arrow three times to reach the line that starts with `linux`, then press `End`
   ([installation guide, 5.1.5][dg-boot]).
4. Type a space and then:

   ```text
   auto=true url=http://<dev-machine-address>:8000/preseed.cfg
   ```

   Appending at the end of the line is fine: the installer filters out the options it recognises
   ([B.2.2][dg-apb2]).
5. Press `F10` to boot. `Esc` discards the change.
6. Once the network is up, the web server window shows a line with `"GET /preseed.cfg HTTP/1.1" 200`. If the
   installer reports that it cannot fetch the file, check the address, that the web server still runs, and the
   Windows firewall.

**The keyboard is US English at this point**, whatever is printed on the keys ([5.1.5][dg-boot]). On a German
QWERTZ keyboard:

| Character | Key on a German keyboard |
| --- | --- |
| `=` | the key labelled `´`, right of `ß` |
| `/` | the key labelled `-`, left of the right Shift |
| `:` | Shift and the key labelled `Ö` |
| `-` | the key labelled `ß` |
| `y`, `z` | swapped |

Optional: to make sure the installer uses exactly this file, add `preseed/url/checksum=<md5>` to the boot line
([B.2.1][dg-apb2]). In PowerShell: `(Get-FileHash .\preseed.cfg -Algorithm MD5).Hash.ToLower()`; *not tried*.

## 5. What the installer still asks

*Not tried.* Expected from the answer file and the installation guide; the order may differ.

| Question | Note |
| --- | --- |
| Primary network interface (only if more than one is found) | Choose the wired one (its name starts with `en`), not Wi-Fi (`wl`) |
| Host name, domain name | Your choice. Keep both out of the repository |
| Country ("Select your location") | The list shows the countries where English is an official language; the others are under "other". The time zone follows from it ([6.3.1.2][dg-components]) |
| Keyboard layout | The layout of your keyboard |
| Root password | **Leave it empty.** Then the root account is disabled, `sudo` is installed, and the first user may use `sudo` ([6.3.2.1][dg-components]). The rest of the setup relies on `sudo` |
| Full name, user name and password of the first user | This is `<user>` in the guides |
| Time zone | Only if the country has more than one ([6.3.3][dg-components]) |
| Partitioning – every question | See [SETUP.md, section 4](../docs/SETUP.md#4-installing-debian). The installer asks for a confirmation before it writes anything to a disk ([6.3.4.2][dg-components]) |
| Possibly: missing firmware, boot loader questions | Not answered by the file. Note any firmware file names for [HARDWARE.md](../docs/HARDWARE.md) |
| "Installation complete" | Remove the installer stick, then continue; the server reboots into Debian |

Then stop the web server on the development machine (`Ctrl+C`).

## Changing the answer file

Use only keys from appendix B of the installation guide or its [example file][dg-example], spelled exactly as
there. On any Debian system, `debconf-set-selections -c preseed.cfg` checks the format ([B.3][dg-apb3]). Never
add `partman*` keys, passwords, password hashes or SSH keys.

## Sources

- Debian 13 installation guide, amd64: [appendix B, preseeding][dg-apb] ([B.2][dg-apb2], [B.3][dg-apb3],
  [B.5][dg-apb5]); [4.3 USB stick][dg-usb]; [5.1 booting][dg-boot]; [6.3 installer components][dg-components];
  [6.4 missing firmware][dg-firmware]
- [Example preseed file for trixie][dg-example]
- [Debian CD FAQ][dg-faq] and [Verifying authenticity of Debian images][dg-verify]
- Installer source, versions in trixie: `preseed` 1.125 (`auto=true` delays the language and keyboard
  questions and does not change the priority) and `localechooser` 2.112 (a preseeded language keeps the locale
  from setting the country), on [salsa.debian.org][salsa-installer]
- Microsoft: [Create a recovery drive][ms-recovery]; [OA 3.0 on the factory floor][ms-oa3]

[dg-apb]: https://www.debian.org/releases/trixie/amd64/apb.en.html
[dg-apb2]: https://www.debian.org/releases/trixie/amd64/apbs02.en.html
[dg-apb3]: https://www.debian.org/releases/trixie/amd64/apbs03.en.html
[dg-apb5]: https://www.debian.org/releases/trixie/amd64/apbs05.en.html
[dg-usb]: https://www.debian.org/releases/trixie/amd64/ch04s03.en.html
[dg-boot]: https://www.debian.org/releases/trixie/amd64/ch05s01.en.html
[dg-components]: https://www.debian.org/releases/trixie/amd64/ch06s03.en.html
[dg-firmware]: https://www.debian.org/releases/trixie/amd64/ch06s04.en.html
[dg-example]: https://www.debian.org/releases/trixie/example-preseed.txt
[dg-faq]: https://www.debian.org/CD/faq/
[dg-verify]: https://www.debian.org/CD/verify
[salsa-installer]: https://salsa.debian.org/installer-team
[ms-recovery]: https://support.microsoft.com/en-us/windows/create-a-recovery-drive-abb4691b-5324-6d4a-8766-73fab304c246
[ms-oa3]: https://learn.microsoft.com/en-us/windows-hardware/manufacture/desktop/oa3-using-on-factory-floor
