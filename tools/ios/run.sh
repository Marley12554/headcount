#!/bin/bash
# usage (on a Mac with Xcode): bash tools/ios/run.sh <folder with the game's index.html> <folder for the pictures>
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; game="$(cd "$1" && pwd)"; mkdir -p "$2"; out="$(cd "$2" && pwd)"
xcodebuild -version | tee "$out/machine.txt"; xcrun simctl list devices available | tee -a "$out/machine.txt"
# the newest Pro iPhone there is (they all have the Dynamic Island)
udid="$(xcrun simctl list devices available -j | python3 -c '
import json, re, sys
best = None
for rt, ds in json.load(sys.stdin)["devices"].items():
    v = re.search(r"iOS-(\d+)-(\d+)", rt)
    for d in ds:
        m = re.fullmatch(r"iPhone (\d+) Pro", d["name"])
        if v and m:
            k = (int(m[1]), int(v[1]), int(v[2]))
            if best is None or k > best[0]: best = (k, d["udid"], d["name"], rt)
print(best[1]); print("using", best[2], best[3], file=sys.stderr)' 2>>"$out/machine.txt")"
[ -n "$udid" ] || { echo "no iPhone Pro simulator here"; exit 1; }
tail -1 "$out/machine.txt"
python3 "$here/serve.py" "$game" 8123 "$out/page.log" & srv=$!
xcrun simctl boot "$udid"; xcrun simctl bootstatus "$udid" -b > /dev/null
xcodebuild build-for-testing -project "$here/Turn.xcodeproj" -scheme Turn -destination "id=$udid" -derivedDataPath /tmp/dd CODE_SIGNING_ALLOWED=NO 2>&1 | tail -30 > "$out/build.log"; tail -3 "$out/build.log"
xcrun simctl io "$udid" recordVideo --codec h264 --force "$out/video.mp4" & vid=$!
args=(); [ -n "${ONLY:-}" ] && args=("-only-testing:Turn/TurnTests/$ONLY")
TEST_RUNNER_OUT="$out" xcodebuild test-without-building -project "$here/Turn.xcodeproj" -scheme Turn -destination "id=$udid" -derivedDataPath /tmp/dd ${args[@]+"${args[@]}"} > "$out/test.log" 2>&1; code=$?
kill -INT $vid; wait $vid; kill $srv
grep -E "Test Case|error:|Executed" "$out/test.log" | tail -30
# what happened, in the run's own log: what the page said about itself, and what was lit on each picture
echo "== the page and the turns"; cut -c1-1000 "$out/page.log"
echo "== programs that crashed"; ls -t ~/Library/Logs/DiagnosticReports 2>/dev/null | head -20
echo "== the pictures"; python3 "$here/pictures.py" "$out"
[ -f "$out/screen.txt" ] && { echo "== what was on the screen when it gave up"; grep -E "label|identifier" "$out/screen.txt" | cut -c1-200 | head -150; }
exit $code
