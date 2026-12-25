@echo off
setlocal
cd /d "%~dp0"
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)" >nul 2>&1
if errorlevel 1 (
 echo Node.js 24 or newer is required.
 where winget >nul 2>&1
 if errorlevel 1 (
  start "" "https://nodejs.org/en/download"
  echo Install the official runtime, then reopen this installer.
  pause
  exit /b 1
 )
 choice /C YN /N /M "Install Node.js LTS using Windows Package Manager? [Y/N] "
 if errorlevel 2 exit /b 1
 winget install --id OpenJS.NodeJS.LTS --exact --source winget
 if errorlevel 1 goto failed
 set "PATH=%ProgramFiles%\nodejs;%LOCALAPPDATA%\Programs\nodejs;%PATH%"
)
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)" >nul 2>&1
if errorlevel 1 (
 echo Node is not available in this terminal. Reopen this installer after installing it.
 pause
 exit /b 1
)
set "APP=%LOCALAPPDATA%\OmniDiagBench"
if not exist "%APP%\bench" mkdir "%APP%\bench"
if not exist "%APP%\shared" mkdir "%APP%\shared"
copy /y "bench\server.mjs" "%APP%\bench\" || goto failed
copy /y "bench\usb.mjs" "%APP%\bench\" || goto failed
copy /y "bench\phone.mjs" "%APP%\bench\" || goto failed
copy /y "bench\firmware.mjs" "%APP%\bench\" || goto failed
copy /y "bench\index.html" "%APP%\bench\" || goto failed
copy /y "shared\repairPlaybook.ts" "%APP%\shared\" || goto failed
copy /y "shared\mobilePlaybook.ts" "%APP%\shared\" || goto failed
copy /y "shared\expertTeam.ts" "%APP%\shared\" || goto failed
copy /y "shared\repairResources.ts" "%APP%\shared\" || goto failed
copy /y "shared\vendorExpansion.ts" "%APP%\shared\" || goto failed
copy /y "shared\iosExpert.ts" "%APP%\shared\" || goto failed
copy /y "shared\androidExpert.ts" "%APP%\shared\" || goto failed
copy /y "shared\shopStandard.ts" "%APP%\shared\" || goto failed
copy /y "shared\toolkit.ts" "%APP%\shared\" || goto failed
copy /y "Start-Bench.cmd" "%APP%\" || goto failed
copy /y "Setup-Android.cmd" "%APP%\" || goto failed
if not exist "%APP%\tools" mkdir "%APP%\tools"
if not exist "%APP%\tools\platform-tools\adb.exe" if not exist "%LOCALAPPDATA%\Microsoft\WinGet\Links\adb.exe" (
 echo Android USB support needs official Google Platform-Tools.
 choice /C YN /N /M "Set up Android USB tools now? [Y/N] "
 if not errorlevel 2 call "%APP%\Setup-Android.cmd"
)
echo Program files copied to "%APP%". Waiting for bench startup.
 echo The printed loopback URL confirms the server is listening. Keep this window open during use.
call "%APP%\Start-Bench.cmd"
exit /b %ERRORLEVEL%
:failed
echo Installation failed. Extract the full ZIP to a separate folder and try again.
pause
exit /b 1
