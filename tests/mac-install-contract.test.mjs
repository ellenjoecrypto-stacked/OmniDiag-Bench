import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const scriptPath=fileURLToPath(new URL('../Install-Mac.command',import.meta.url));
const script=readFileSync(scriptPath,'utf8');

test('Mac installer syntax and architecture-specific pinned runtime hashes',()=>{
 const syntax=spawnSync('bash',['-n',scriptPath],{encoding:'utf8'});
 assert.equal(syntax.status,0,syntax.stderr);
 assert.match(script,/arm64\) arch=arm64; hash=a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14/);
 assert.match(script,/x86_64\) arch=x64; hash=584e8ea7a28ae61bd74d550c23883026b6febf7c0def35588a0ff62128875272/);
 assert.match(script,/--proto '=https' --proto-redir '=https'/);
 assert.match(script,/shasum -a 256 -c -/);
 assert.match(script,/Node runtime failed verification/);
});

test('Mac core app is copied before opt-in phone dependency installation',()=>{
 assert.ok(script.indexOf('cp -R') < script.indexOf('Install missing optional phone tools'));
 assert.match(script,/Homebrew is optional for the core app/);
 assert.match(script,/read -r -p "Install missing optional phone tools with Homebrew\? \[y\/N\] "/);
 assert.match(script,/install --cask android-platform-tools \|\| echo/);
 assert.match(script,/install scrcpy \|\| echo/);
 assert.match(script,/install libimobiledevice libusbmuxd \|\| echo/);
 assert.doesNotMatch(script,/curl[^\n]*\|\s*(?:bash|sh)\b/);
 assert.match(script,/Android USB adapter: \$adb_ready/);
 assert.match(script,/Android screen mirror: \$mirror_ready/);
 assert.match(script,/iPhone read-only inspector: \$iphone_ready/);
});

test('stable launcher is independent of Desktop, with truthful launch wording and Mac support caveats',()=>{
 assert.match(script,/launcher="\$root\/Start-Bench.command"/);
 assert.match(script,/mv -f "\$launcher_tmp" "\$launcher"/);
 assert.match(script,/\[\[ -d "\$HOME\/Desktop"/);
 assert.match(script,/Desktop launcher not changed/);
 assert.match(script,/copy success is not a successful launch/);
 assert.match(script,/Intel Homebrew is Tier 3/);
 assert.match(script,/macOS below 15/);
 assert.match(script,/exec "\$node" "\$release\/bench\/server.mjs"/);
});

test('non-macOS host exits before setup or network calls',{skip:process.platform==='darwin'||process.platform==='win32'},()=>{
 const run=spawnSync('bash',[scriptPath],{encoding:'utf8',input:'y\ny\n',timeout:3000});
 assert.equal(run.status,1);
 assert.equal(run.stdout.trim(),'Run this on macOS.');
});
