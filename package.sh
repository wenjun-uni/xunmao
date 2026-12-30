#!/bin/bash
set -eu
cd "$(dirname "$0")"
out="${1:-build}"
mkdir -p "$out"
bash build-ui.sh
node_modules/.bin/tsc --noEmit
if [ ! -f AppIcon.icns ]; then node visuals.mjs; iconutil -c icns AppIcon.iconset; fi
for name in react react-dom scheduler lucide-react read-excel-file fflate world-atlas saxen worker-f; do
  printf "\n\n%s\n" "$name"
  cat "node_modules/$name/LICENSE"
done > dist/ThirdPartyNotices.txt
stage=$(mktemp -d "${TMPDIR:-/tmp}/xunmao.XXXXXX")
trap 'rm -rf -- "$stage"' EXIT
dst="$stage/寻贸.app"
mkdir -p "$dst/Contents/MacOS" "$dst/Contents/Resources"
swiftc -O -swift-version 5 -target arm64-apple-macosx13.0 native/*.swift -o "$dst/Contents/MacOS/XunMao"
cp Info.plist "$dst/Contents/"
cp -R dist/. "$dst/Contents/Resources/"
cp AppIcon.icns "$dst/Contents/Resources/"
plutil -lint "$dst/Contents/Info.plist"
xattr -cr "$dst"
codesign --force --sign - "$dst"
codesign --verify --verbose=2 "$dst"
ditto --norsrc --noextattr "$dst" "$out/寻贸.app"
codesign --verify --verbose=2 "$out/寻贸.app"
printf 'Signed bundle: %s\n' "$out/寻贸.app"
