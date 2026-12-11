#!/usr/bin/env bash
# Downloads a JDK 17 and the Android command-line tools into /tmp so the VM
# can build the APK without root. Safe to re-run.
set -euo pipefail

TOOLS=/tmp/tools
SDK=/tmp/android-sdk
mkdir -p "$TOOLS" "$SDK/cmdline-tools"

if [ ! -d "$TOOLS/jdk" ]; then
  echo "== downloading JDK 17"
  curl -sSL -o "$TOOLS/jdk17.tar.gz" \
    "https://api.adoptium.net/v3/binary/latest/17/ga/linux/x64/jdk/hotspot/normal/eclipse"
  mkdir -p "$TOOLS/jdk"
  tar xzf "$TOOLS/jdk17.tar.gz" -C "$TOOLS/jdk" --strip-components=1
fi

if [ ! -x "$SDK/cmdline-tools/latest/bin/sdkmanager" ]; then
  echo "== downloading Android command-line tools"
  curl -sSL -o "$TOOLS/cmdline-tools.zip" \
    "https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip"
  rm -rf "$SDK/cmdline-tools/latest" "$SDK/cmdline-tools/cmdline-tools"
  unzip -q "$TOOLS/cmdline-tools.zip" -d "$SDK/cmdline-tools"
  mv "$SDK/cmdline-tools/cmdline-tools" "$SDK/cmdline-tools/latest"
fi

export JAVA_HOME="$TOOLS/jdk"
export PATH="$JAVA_HOME/bin:$PATH"
echo "== java: $(java -version 2>&1 | head -1)"

yes | "$SDK/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$SDK" --licenses > /dev/null 2>&1 || true
"$SDK/cmdline-tools/latest/bin/sdkmanager" --sdk_root="$SDK" \
  "platform-tools" "platforms;android-35" "build-tools;35.0.0" > /dev/null
echo "== sdk ready"
