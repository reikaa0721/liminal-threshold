#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p build/test
udid="$(xcrun simctl list devices available --json | python3 -c '
import json, sys
devices = json.load(sys.stdin)["devices"]
for runtime in reversed(list(devices)):
    for device in devices[runtime]:
        if "iOS-" in runtime and device["name"].startswith("iPhone"):
            print(device["udid"])
            sys.exit(0)
sys.exit("No iPhone simulator available")
')"
app=build/iphonesimulator/Payload/NamiFM.app
bundleID=$(plutil -extract CFBundleIdentifier raw "$app/Info.plist")
xcrun simctl bootstatus "$udid" -b
xcrun simctl uninstall "$udid" "$bundleID" 2>/dev/null || true
xcrun simctl install "$udid" "$app"
container=$(xcrun simctl get_app_container "$udid" "$bundleID" data)
xcrun simctl launch "$udid" "$bundleID" --verify-radio
for attempt in {1..60}; do
    [[ -s "$container/Documents/result.json" ]] && break
    sleep 1
done
xcrun simctl io "$udid" screenshot build/test/iPhone.png
cp "$container/Documents/result.json" build/test/result.json
cat build/test/result.json
python3 -c 'import json,sys; sys.exit(not json.load(open("build/test/result.json"))["ok"])'
