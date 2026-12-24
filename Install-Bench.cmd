@echo off
setlocal
cd /d "%~dp0"
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)" >nul 2>&1
if errorlevel 1 (
 echo Install Node.js 24 LTS from https://nodejs.org/ then reopen this file.
 pause
 exit /b 1
)
set "APP=%LOCALAPPDATA%\OmniDiagBench"
if not exist "%APP%\bench" mkdir "%APP%\bench"
if not exist "%APP%\shared" mkdir "%APP%\shared"
copy /y "bench\server.mjs" "%APP%\bench\" || goto failed
copy /y "bench\usb.mjs" "%APP%\bench\" || goto failed
copy /y "bench\index.html" "%APP%\bench\" || goto failed
copy /y "shared\repairPlaybook.ts" "%APP%\shared\" || goto failed
copy /y "shared\mobilePlaybook.ts" "%APP%\shared\" || goto failed
copy /y "shared\expertTeam.ts" "%APP%\shared\" || goto failed
copy /y "shared\repairResources.ts" "%APP%\shared\" || goto failed
copy /y "shared\vendorExpansion.ts" "%APP%\shared\" || goto failed
copy /y "shared\iosExpert.ts" "%APP%\shared\" || goto failed
copy /y "shared\androidExpert.ts" "%APP%\shared\" || goto failed
copy /y "Start-Bench.cmd" "%APP%\" || goto failed
echo Installed in "%APP%". Keep this window open during use.
call "%APP%\Start-Bench.cmd"
exit /b
:failed
echo Installation failed. Extract the full ZIP to a separate folder and try again.
pause
exit /b 1
