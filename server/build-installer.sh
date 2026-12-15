#!/usr/bin/env bash
#
# Builds a Debian 13 installer image with the answer file built in.
#
# Takes the official netinst image, adds server/preseed.cfg to it and puts a new first entry into the boot menu
# that loads the file from the stick. Nothing else of the image changes: the signed boot loaders stay as they
# are, so Secure Boot works as with the original image. See server/README.md, section 3a.
#
# Usage:   server/build-installer.sh <debian-13.x.y-amd64-netinst.iso> [<output.iso>]
# Needs:   bash, xorriso, md5sum, sha512sum (Debian or Ubuntu, also in WSL: sudo apt install xorriso)
#
# The file SHA512SUMS from the same download folder must lie next to the input image: the script checks the
# image against it before it changes anything. The output defaults to <input>-preseed.iso next to the input.

set -euo pipefail

die() { echo "error: $*" >&2; exit 1; }

[ $# -ge 1 ] && [ $# -le 2 ] || die "usage: $0 <debian-13.x.y-amd64-netinst.iso> [<output.iso>]"
command -v xorriso >/dev/null || die "xorriso is missing (sudo apt install xorriso)"

in_iso=$(realpath "$1")
[ -f "$in_iso" ] || die "no such file: $1"
name=$(basename "$in_iso")
case "$name" in
  debian-13.*-amd64-netinst.iso) ;;
  *) die "expected the Debian 13 amd64 netinst image (debian-13.<x>.<y>-amd64-netinst.iso), got $name" ;;
esac
out_iso=${2:-"${in_iso%.iso}-preseed.iso"}
[ "$(realpath -m "$out_iso")" != "$in_iso" ] || die "the output must not overwrite the input"

script_dir=$(cd "$(dirname "$0")" && pwd)
preseed="$script_dir/preseed.cfg"
[ -f "$preseed" ] || die "no answer file at $preseed"
# The answer file must never partition or set passwords (server/README.md). Refuse a file that does.
if grep -Eq '^[[:space:]]*d-i[[:space:]]+(partman|passwd/|grub-installer/)' "$preseed"; then
  die "preseed.cfg contains partitioning, password or boot loader keys; refusing to build"
fi

# 1. Check the image against Debian's checksum list.
sums="$(dirname "$in_iso")/SHA512SUMS"
[ -f "$sums" ] || die "SHA512SUMS not found next to the image; download it from the same folder"
line=$(grep -E "  $name\$" "$sums") || die "$name is not listed in $sums"
(cd "$(dirname "$in_iso")" && printf '%s\n' "$line" | sha512sum -c --quiet -) || die "checksum mismatch: download the image again"
echo "checksum ok: $name"

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# 2. Take the boot menu and the checksum list out of the image.
xorriso -osirrox on -indev "$in_iso" \
  -extract /boot/grub/grub.cfg "$work/grub.cfg" \
  -extract /md5sum.txt "$work/md5sum.txt" 2>/dev/null
chmod u+w "$work/grub.cfg" "$work/md5sum.txt"
grep -q "^menuentry --hotkey=g 'Graphical install'" "$work/grub.cfg" \
  || die "the boot menu of this image does not look like Debian 13's; not changed"

# 3. The new first menu entry. Same kernel, initrd and options as "Graphical install", plus the answer file.
#    auto=true delays the language and keyboard questions until the file is read, without the
#    priority=critical of the menu's own "Automated install" (server/README.md, section 4.2).
#    The checksum makes the installer stop if the file on the stick is not the one built in here.
md5=$(md5sum "$preseed" | cut -d' ' -f1)
cp "$preseed" "$work/preseed.cfg"
entry=$(cat <<EOF
menuentry --hotkey=b 'Install with answer file' {
    set background_color=black
    linux    /install.amd/vmlinuz vga=788 auto=true preseed/file=/cdrom/preseed.cfg preseed/file/checksum=$md5 --- quiet
    initrd   /install.amd/gtk/initrd.gz
}
EOF
)
awk -v entry="$entry" '
  !done && /^menuentry / { print entry; done = 1 }
  { print }
' "$work/grub.cfg" > "$work/grub.cfg.new"
mv "$work/grub.cfg.new" "$work/grub.cfg"

# 4. Keep the image's own integrity check ("Check the installation media") right.
grep -v -e '  ./boot/grub/grub.cfg$' -e '  ./preseed.cfg$' "$work/md5sum.txt" > "$work/md5sum.new"
(cd "$work" && md5sum grub.cfg | sed 's|  grub.cfg$|  ./boot/grub/grub.cfg|' \
  && md5sum preseed.cfg | sed 's|  preseed.cfg$|  ./preseed.cfg|') >> "$work/md5sum.new"
mv "$work/md5sum.new" "$work/md5sum.txt"

# 5. Write the new image. "-boot_image any replay" keeps the El Torito, EFI and hybrid USB boot records.
rm -f "$out_iso"
xorriso -indev "$in_iso" -outdev "$out_iso" \
  -map "$work/preseed.cfg" /preseed.cfg \
  -map "$work/grub.cfg" /boot/grub/grub.cfg \
  -map "$work/md5sum.txt" /md5sum.txt \
  -boot_image any replay 2>"$work/xorriso.log" || { cat "$work/xorriso.log" >&2; die "xorriso failed"; }

echo "written: $out_iso"
(cd "$(dirname "$out_iso")" && sha512sum "$(basename "$out_iso")")
