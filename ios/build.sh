#!/bin/bash
# Build the iOS app using only Xcode's SDK and command-line tools.
set -euo pipefail
cd "$(dirname "$0")/.."
sdk=${1:-iphoneos}
sources=(ios/App.swift)
case "$sdk" in
    iphoneos) target=arm64-apple-ios16.0 ;;
    iphonesimulator)
        target="$(uname -m)-apple-ios16.0-simulator"
        sources+=(ios/SmokeTest.swift) ;;
    *) echo "Expected iphoneos or iphonesimulator" >&2; exit 2 ;;
esac

test -s dist/index.html || { echo 'Run npm run build first' >&2; exit 1; }
out="$PWD/build/$sdk"
app="$out/Payload/NamiFM.app"
rm -rf "$out"
mkdir -p "$app"
cp -R dist "$app/Web"
if [[ "$sdk" == iphoneos ]]; then rm "$app"/Web/music/*.mp3; fi
icons="$out/Assets.xcassets/AppIcon.appiconset"
mkdir -p "$icons"
cp ios/icon.png "$icons/icon.png"
echo '{"info":{"author":"xcode","version":1}}' > "$out/Assets.xcassets/Contents.json"
cat > "$icons/Contents.json" <<'JSON'
{
    "images": [
        {"filename":"icon.png", "idiom":"universal", "platform":"ios", "size":"1024x1024"}
    ],
    "info":{"author":"xcode","version":1}
}
JSON
xcrun --sdk "$sdk" actool "$out/Assets.xcassets" --compile "$app" \
    --app-icon AppIcon --platform "$sdk" --minimum-deployment-target 16.0 \
    --target-device iphone --target-device ipad --output-partial-info-plist "$out/icons.plist"
python3 - "$app" "$out/icons.plist" "$sdk" <<'PY'
import os, plistlib, sys
from pathlib import Path
app, icons, sdk = sys.argv[1:]
info = plistlib.loads(Path("ios/Info.plist").read_bytes())
info.update(plistlib.loads(Path(icons).read_bytes()))
info["CFBundleSupportedPlatforms"] = ["iPhoneOS" if sdk == "iphoneos" else "iPhoneSimulator"]
info["CFBundleVersion"] = os.environ.get("GITHUB_RUN_NUMBER", "1")
Path(app, "Info.plist").write_bytes(plistlib.dumps(info))
PY
plutil -lint "$app/Info.plist"
xcrun --sdk "$sdk" swiftc -sdk "$(xcrun --sdk "$sdk" --show-sdk-path)" \
    -swift-version 5 -parse-as-library -target "$target" -O \
    -module-name NamiFM "${sources[@]}" -o "$app/NamiFM"
xcrun vtool -show-build "$app/NamiFM"

if [[ "$sdk" == iphoneos ]]; then
    xcrun lipo "$app/NamiFM" -verify_arch arm64
    xcrun vtool -show-build "$app/NamiFM" | grep -E 'platform +IOS$'
    if codesign -d "$app" 2>/dev/null; then codesign --remove-signature "$app"; fi
    (cd "$out" && zip -q -r ../Nami-FM.ipa Payload)
    unzip -tq build/Nami-FM.ipa
    shasum -a 256 build/Nami-FM.ipa
else
    codesign --force --sign - "$app"
fi
