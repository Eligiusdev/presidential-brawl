#!/usr/bin/env bash
set -euo pipefail
dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
gradle_bin="${GRADLE_BIN:-gradle}"
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
if [[ -z "$sdk" || ! -f "$sdk/platforms/android-36/android.jar" || ! -d "$sdk/build-tools/36.0.0" ]]; then
    printf '%s\n' 'Falta Android SDK: instala platforms;android-36 y build-tools;36.0.0 y configura ANDROID_HOME.' >&2
    exit 2
fi
export ANDROID_HOME="$sdk"
if ! command -v "$gradle_bin" >/dev/null 2>&1; then
    printf '%s\n' 'Falta Gradle 8.13. Añádelo a PATH o configura GRADLE_BIN.' >&2
    exit 2
fi
if ! "$gradle_bin" --version | grep -Eq '^Gradle 8\.13([[:space:]]|$)'; then
    printf '%s\n' 'Este build usa Gradle 8.13.' >&2
    exit 2
fi
"$gradle_bin" --no-daemon -p "$dir" :app:bundleRelease
aab="$dir/app/build/outputs/bundle/release/app-release.aab"
test -s "$aab"
unzip -tq "$aab"
printf 'AAB sin firma de carga: %s\n' "$aab"
