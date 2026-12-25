import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';

const source = name => readFileSync(new URL('../'+name,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const install = source('Install-Bench.cmd');
const bootstrap = source('Install-Node.ps1');
const start = source('Start-Bench.cmd');
const android = source('Setup-Android.cmd');

test('Windows uses an official, exact architecture-aware runtime rather than WinGet/global Node', () => {
 assert.match(bootstrap,/\$version = 'v24\.24\.0'/);
 assert.match(bootstrap,/AMD64[\s\S]*?win-x64[\s\S]*?48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e/);
 assert.match(bootstrap,/ARM64[\s\S]*?win-arm64[\s\S]*?d195496fd982b3eb399836039a4e94a110c887aa500d33ac3e4c0a4f347de096/);
 assert.match(bootstrap,/https:\/\/nodejs\.org\/dist\/\$version\/\$platform\/node\.exe/);
 assert.doesNotMatch(install,/winget install.*NodeJS|set "PATH=/i);
 assert.match(bootstrap,/default \{ throw "Unsupported Windows architecture/);
});

test('Both downloaded and cached Node must pass SHA256, version and SQLite before execution', () => {
 for(const check of [/Get-FileHash -LiteralPath \$Path -Algorithm SHA256/,/Assert-NodeHash \$temp\n\s*Move-Item/,/Assert-NodeHash \$node\n[\s\S]*?\& \$node --version/,/require\('node:sqlite'\)/,/if \(\$VerifyOnly\) \{ throw/]) assert.match(bootstrap,check);
 assert.match(start,/runtime\\v24\.24\.0\\node\.exe/);
 assert.match(start,/Install-Node\.ps1.*-VerifyOnly\nif errorlevel 1/);
 assert.match(start,/"%NODE_EXE%" "%~dp0bench\\server\.mjs" %\*/);
 assert.doesNotMatch(install+start,/-ExecutionPolicy\s+Bypass|Set-ExecutionPolicy/i);
});

test('Windows install packages the runtime verifier and all bench service modules without deleting learning state', () => {
 for(const path of ['Install-Node.ps1','Start-Bench.cmd','Setup-Android.cmd','bench\\server.mjs','bench\\usb.mjs','bench\\phone.mjs','bench\\firmware.mjs','bench\\device-status.mjs','bench\\index.html','shared\\repairPlaybook.ts','shared\\toolkit.ts']){
  assert.ok(install.includes('copy /y "'+path+'"'),path);
 }
 assert.doesNotMatch(install+bootstrap,/Remove-Item[^\r\n]*results\.sqlite|\brmdir\b|\bdel\b/i);
});

test('ADB checks actual executable after WinGet and does not confuse missing optional USB tool with bench failure', () => {
 assert.match(android,/winget install --id Google\.PlatformTools[\s\S]*?call :probe\nif not errorlevel 1 exit \/b 0/);
 assert.match(android,/"%LOCALAPPDATA%\\Microsoft\\WinGet\\Links\\adb\.exe" version\nif errorlevel 1 exit \/b 1/);
 assert.match(android,/--probe-only" exit \/b 1/);
 assert.match(install,/Setup-Android\.cmd" --probe-only[\s\S]*?Android USB support: UNAVAILABLE/);
 assert.doesNotMatch(install,/Setup-Android\.cmd"\s*\|\|\s*goto failed/);
});
