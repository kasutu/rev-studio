#!/bin/bash
# Installs the release build on the running emulator, drives it, and keeps the log.
mkdir -p shots && cd shots
adb install -r ../android/app/build/outputs/apk/release/app-release.apk
adb logcat -c
~/.maestro/bin/maestro test --test-output-dir "$PWD" ../test/drive.yaml; code=$?
adb logcat -d > log.txt
adb exec-out screencap -p > last.png
if grep -E "FATAL EXCEPTION|Fatal signal" log.txt; then code=1; fi
exit $code
