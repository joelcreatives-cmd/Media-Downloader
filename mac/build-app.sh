#!/bin/bash
# Build "Media Downloader and Converter.app": a Dock-friendly launcher with the app icon.
#   Click it   -> starts the app in the background (no Terminal) and opens the page
#   Click again while running -> reopens the page
#   Quit       -> stops the app
# Usage: mac/build-app.sh [destination folder]   (default: ~/Applications)
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
PROJECT="$(cd "$HERE/.." && pwd)"
DEST="${1:-$HOME/Applications}"
APP="$DEST/Media Downloader and Converter.app"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

# 1. Icon: AppIcon.png -> AppIcon.icns
ICONSET="$WORK/AppIcon.iconset"
mkdir -p "$ICONSET"
for s in 16 32 128 256 512; do
  sips -z $s $s "$HERE/AppIcon.png" --out "$ICONSET/icon_${s}x${s}.png" >/dev/null
  sips -z $((s*2)) $((s*2)) "$HERE/AppIcon.png" --out "$ICONSET/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$ICONSET" -o "$WORK/AppIcon.icns"

# 2. A stay-open AppleScript applet, so it shows in the Dock while running
#    and Quit can stop the server.
cat > "$WORK/main.applescript" <<APPLESCRIPT
property projectDir : "$PROJECT"

on run
	startApp()
end run

on reopen
	startApp()
end reopen

on startApp()
	try
		do shell script "test -x " & quoted form of (projectDir & "/.venv/bin/python")
	on error
		display notification "Setting things up for the first launch. This takes about a minute." with title "Media Downloader and Converter"
	end try
	try
		do shell script quoted form of (projectDir & "/mac/launch.sh")
	on error errMsg
		display alert "Media Downloader and Converter couldn't start" message errMsg as critical
	end try
end startApp

on quit
	do shell script "pids=\$(lsof -ti tcp:5005 -sTCP:LISTEN); if [ -n \"\$pids\" ]; then kill \$pids; fi; true"
	continue quit
end quit
APPLESCRIPT

mkdir -p "$DEST"
rm -rf "$APP"
# The launcher used to be called "Media Downloader.app"; remove that old copy.
OLD="$DEST/Media Downloader.app"
if [ -d "$OLD" ] && grep -q "com.joelcreatives.mediadownloader" "$OLD/Contents/Info.plist" 2>/dev/null; then
  rm -rf "$OLD"
fi
osacompile -s -o "$APP" "$WORK/main.applescript"

# 3. Icon, name and bundle id
cp "$WORK/AppIcon.icns" "$APP/Contents/Resources/applet.icns"
PL="$APP/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleName Media Downloader and Converter" "$PL"
/usr/libexec/PlistBuddy -c "Add :CFBundleDisplayName string Media Downloader and Converter" "$PL" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Add :CFBundleIdentifier string com.joelcreatives.mediadownloader" "$PL" 2>/dev/null \
  || /usr/libexec/PlistBuddy -c "Set :CFBundleIdentifier com.joelcreatives.mediadownloader" "$PL"
# The applet's asset catalog would override our .icns with the stock script icon.
rm -f "$APP/Contents/Resources/Assets.car"
/usr/libexec/PlistBuddy -c "Delete :CFBundleIconName" "$PL" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Set :CFBundleIconFile applet" "$PL" 2>/dev/null \
  || /usr/libexec/PlistBuddy -c "Add :CFBundleIconFile string applet" "$PL"

# Editing the bundle broke osacompile's signature; re-sign it locally (ad hoc).
codesign --force --deep --sign - "$APP" 2>/dev/null
touch "$APP"   # make Finder/Dock pick up the new icon

echo "Built: $APP"
