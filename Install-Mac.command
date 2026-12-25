#!/bin/bash
# OmniDiag macOS installer, Intel and Apple Silicon. Run with bash from the extracted ZIP.
set -euo pipefail
[[ "$(uname -s)" == Darwin ]] || { echo "Run this on macOS."; exit 1; }
case "$(uname -m)" in
  arm64) arch=arm64; hash=a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14 ;;
  x86_64) arch=x64; hash=584e8ea7a28ae61bd74d550c23883026b6febf7c0def35588a0ff62128875272 ;;
  *) echo "Unsupported CPU."; exit 1 ;;
esac
macos="$(/usr/bin/sw_vers -productVersion)"
echo "Detected macOS $macos ($arch)."
if [[ "$arch" == x64 ]]; then
 echo "Intel Homebrew is Tier 3: tools may need Xcode Command Line Tools and source builds."
 if [[ "$(/usr/sbin/sysctl -in sysctl.proc_translated 2>/dev/null || true)" == 1 ]]; then
  echo "This Terminal is running under Rosetta. Use a native Apple Silicon Terminal for best compatibility."
 fi
fi
if [[ "${macos%%.*}" =~ ^[0-9]+$ ]] && (( ${macos%%.*} < 15 )); then
 echo "macOS below 15 is outside Homebrew's current supported macOS baseline; optional tools may fail."
fi
source_dir="$(cd "$(dirname "$0")" && pwd)"
for required in bench/server.mjs bench/index.html bench/pixel-diagnostics.mjs shared/repairPlaybook.ts; do
 [[ -f "$source_dir/$required" ]] || { echo "Extract the entire OmniDiag ZIP first; missing $required."; exit 1; }
done
root="$HOME/Library/Application Support/OmniDiagBench"
release="$root/releases/mac-$(date +%Y%m%d-%H%M%S)-$$"
echo "Install the required OmniDiag app and pinned Node runtime. Existing learning data is preserved."
echo "Optional phone tools are offered separately. No firmware flashing or remote software is installed."
read -r -p "Continue? [y/N] " answer
[[ "$answer" == y || "$answer" == Y ]] || exit 0
tmp="$(mktemp -d)"
trap 'rm -rf -- "$tmp"' EXIT
mkdir -p "$release/tools/platform-tools" "$release/tools/scrcpy" "$release/tools/libimobiledevice" "$release/runtime"
archive="node-v24.24.0-darwin-$arch.tar.gz"
echo "Downloading official Node 24.24.0 ($arch)..."
/usr/bin/curl --fail --show-error --location --proto '=https' --proto-redir '=https' --connect-timeout 20 --max-time 600 "https://nodejs.org/dist/v24.24.0/$archive" -o "$tmp/$archive"
printf '%s  %s\n' "$hash" "$tmp/$archive" | /usr/bin/shasum -a 256 -c -
/usr/bin/tar -xzf "$tmp/$archive" -C "$release/runtime"
node="$release/runtime/node-v24.24.0-darwin-$arch/bin/node"
[[ "$("$node" --version)" == v24.24.0 ]] || { echo "Required Node runtime failed verification."; exit 1; }
cp -R "$source_dir/bench" "$source_dir/shared" "$release/"
"$node" --check "$release/bench/server.mjs"
"$node" --check "$release/bench/phone.mjs"
"$node" --check "$release/bench/firmware.mjs"
# Keep the core install usable if any optional Homebrew package is unavailable.
brew_bin=""
if [[ "$arch" == arm64 ]]; then brew_path=/opt/homebrew/bin/brew; else brew_path=/usr/local/bin/brew; fi
if [[ -x "$brew_path" ]]; then brew_bin="$brew_path"; else brew_bin="$(command -v brew || true)"; fi
prefix=""
if [[ -n "$brew_bin" ]]; then
 if ! prefix="$("$brew_bin" --prefix)"; then
  echo "Homebrew prefix unavailable; skipping optional tool setup."
  prefix=""
 fi
else
 echo "Homebrew is optional for the core app. To add Android USB, screen mirror or iPhone inspector later: https://brew.sh/"
fi
adb_ready=no
mirror_ready=no
iphone_ready=no
if [[ -n "$prefix" ]]; then
 echo "Optional Homebrew installs can change packages in your existing Homebrew installation."
 echo "If unavailable, the core app and manufacturer handoffs remain usable."
 install_optional=n
 read -r -p "Install missing optional phone tools with Homebrew? [y/N] " install_optional || true
 if [[ "$install_optional" == y || "$install_optional" == Y ]]; then
  if [[ ! -x "$prefix/bin/adb" ]]; then
   "$brew_bin" install --cask android-platform-tools || echo "ADB install failed; Android USB actions may be unavailable."
  fi
  if [[ ! -x "$prefix/bin/scrcpy" ]]; then
   "$brew_bin" install scrcpy || echo "scrcpy install failed; screen mirror may be unavailable."
  fi
  if [[ ! -x "$prefix/bin/idevice_id" || ! -x "$prefix/bin/idevicepair" || ! -x "$prefix/bin/ideviceinfo" ]]; then
   "$brew_bin" install libimobiledevice libusbmuxd || echo "iPhone inspector install failed; read-only inspector may be unavailable."
  fi
 fi
 if [[ -x "$prefix/bin/adb" ]] && "$prefix/bin/adb" version && ln -s "$prefix/bin/adb" "$release/tools/platform-tools/adb"; then adb_ready=yes; fi
 if [[ "$adb_ready" == yes && -x "$prefix/bin/scrcpy" ]] && "$prefix/bin/scrcpy" --version && ln -s "$prefix/bin/scrcpy" "$release/tools/scrcpy/scrcpy"; then mirror_ready=yes; fi
 iphone_ready=yes
 for tool in idevice_id idevicepair ideviceinfo; do
  if [[ ! -x "$prefix/bin/$tool" ]] || ! "$prefix/bin/$tool" --version || ! ln -s "$prefix/bin/$tool" "$release/tools/libimobiledevice/$tool"; then
   iphone_ready=no
   break
  fi
 done
 if [[ "$iphone_ready" == no ]]; then
  # Remove only links created in this new release, never package binaries.
  for tool in idevice_id idevicepair ideviceinfo; do
   if [[ -L "$release/tools/libimobiledevice/$tool" ]]; then rm -- "$release/tools/libimobiledevice/$tool"; fi
  done
 fi
fi
# Stable launcher works even when Desktop is absent or denied by macOS privacy.
launcher="$root/Start-Bench.command"
launcher_tmp="$(mktemp "$root/.launcher.XXXXXX")"
printf '#!/bin/bash\nexec %q %q\n' "$node" "$release/bench/server.mjs" > "$launcher_tmp"
chmod 700 "$launcher_tmp"
mv -f "$launcher_tmp" "$launcher"
desktop_launcher="$HOME/Desktop/OmniDiag Toolkit.command"
if [[ -L "$desktop_launcher" && "$(readlink "$desktop_launcher")" == "$launcher" ]]; then
 echo "Desktop launcher points to this installation."
elif [[ -d "$HOME/Desktop" && ! -e "$desktop_launcher" && ! -L "$desktop_launcher" ]] && ln -s "$launcher" "$desktop_launcher" 2>/dev/null; then
 echo "Desktop launcher created."
else
 echo "Desktop launcher not changed. Use the stable launcher below; an existing shortcut may point to an older build."
fi
echo "Core app copied; runtime and syntax checks passed. Optional tool version/link checks (not physical USB tests):"
echo "  Android USB adapter: $adb_ready"
echo "  Android screen mirror: $mirror_ready"
echo "  iPhone read-only inspector: $iphone_ready"
echo "Finder remains the official iPhone update/restore path; no automatic restore or flash."
echo "Optional adapters marked no are unavailable in this release. Re-run setup after installing prerequisites."
printf 'Reopen with: bash %q\n' "$launcher"
echo "Starting local bench now. Wait for the printed loopback URL; copy success is not a successful launch."
rm -rf -- "$tmp"
exec "$node" "$release/bench/server.mjs"
