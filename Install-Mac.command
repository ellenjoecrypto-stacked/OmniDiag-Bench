#!/bin/bash
# OmniDiag macOS installer, Intel and Apple Silicon. Run with bash from the extracted ZIP.
set -euo pipefail
[[ "$(uname -s)" == Darwin ]] || { echo "Run this on macOS."; exit 1; }
case "$(uname -m)" in
  arm64) arch=arm64; hash=a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14 ;;
  x86_64) arch=x64; hash=584e8ea7a28ae61bd74d550c23883026b6febf7c0def35588a0ff62128875272 ;;
  *) echo "Unsupported CPU."; exit 1 ;;
esac
source_dir="$(cd "$(dirname "$0")" && pwd)"
root="$HOME/Library/Application Support/OmniDiagBench"
release="$root/releases/mac-$(date +%Y%m%d-%H%M%S)-$$"
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
echo "Install OmniDiag and official dependencies. Existing local learning data is preserved."
read -r -p "Continue? [y/N] " answer
[[ "$answer" == y || "$answer" == Y ]] || exit 0
brew_bin="$(command -v brew || true)"
if [[ -z "$brew_bin" ]]; then
 for p in /opt/homebrew/bin/brew /usr/local/bin/brew; do [[ -x "$p" ]] && brew_bin="$p" && break; done
fi
if [[ -z "$brew_bin" ]]; then
 echo "Homebrew is required for Android USB tools, scrcpy and libimobiledevice."
 echo "Install from https://brew.sh/ and rerun this installer (do not paste unofficial scripts)."
 /usr/bin/open https://brew.sh/
 exit 1
fi
mkdir -p "$release/tools/platform-tools" "$release/tools/scrcpy" "$release/tools/libimobiledevice" "$release/runtime"
archive="node-v24.24.0-darwin-$arch.tar.gz"
echo "Downloading official Node 24.24.0 ($arch)..."
/usr/bin/curl --fail --show-error --location --proto '=https' "https://nodejs.org/dist/v24.24.0/$archive" -o "$tmp/$archive"
printf '%s  %s\n' "$hash" "$tmp/$archive" | /usr/bin/shasum -a 256 -c -
/usr/bin/tar -xzf "$tmp/$archive" -C "$release/runtime"
node="$release/runtime/node-v24.24.0-darwin-$arch/bin/node"
"$node" --version
echo "Installing Android Platform-Tools, scrcpy and iPhone read-only inspector through Homebrew..."
"$brew_bin" install --cask android-platform-tools
"$brew_bin" install scrcpy libimobiledevice libusbmuxd
prefix="$("$brew_bin" --prefix)"
for tool in adb scrcpy idevice_id idevicepair ideviceinfo; do
 [[ -x "$prefix/bin/$tool" ]] || { echo "Missing dependency: $tool"; exit 1; }
done
ln -s "$prefix/bin/adb" "$release/tools/platform-tools/adb"
ln -s "$prefix/bin/scrcpy" "$release/tools/scrcpy/scrcpy"
for tool in idevice_id idevicepair ideviceinfo; do ln -s "$prefix/bin/$tool" "$release/tools/libimobiledevice/$tool"; done
"$release/tools/platform-tools/adb" version
"$release/tools/scrcpy/scrcpy" --version
cp -R "$source_dir/bench" "$source_dir/shared" "$release/"
"$node" --check "$release/bench/server.mjs"
"$node" --check "$release/bench/phone.mjs"
"$node" --check "$release/bench/firmware.mjs"
launcher="$HOME/Desktop/OmniDiag Toolkit.command"
printf '#!/bin/bash\nexec %q %q\n' "$node" "$release/bench/server.mjs" > "$launcher"
chmod 700 "$launcher"
echo "OmniDiag source and prerequisites installed. Finder handles iPhone firmware; no automatic restore or flash."
echo "Keep this Terminal window open. Real USB and native macOS validation remain required."
rm -rf -- "$tmp"
exec "$node" "$release/bench/server.mjs"
