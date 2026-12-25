@echo off
setlocal
cd /d "%~dp0"
if not defined LOCALAPPDATA goto failed
set "APP=%LOCALAPPDATA%\OmniDiagBench"
powershell.exe -NoProfile -NonInteractive -File "%~dp0Install-Node.ps1" -AppPath "%APP%"
if errorlevel 1 goto failed
if not exist "%APP%\bench" mkdir "%APP%\bench"
if not exist "%APP%\shared" mkdir "%APP%\shared"
copy /y "bench\server.mjs" "%APP%\bench\" || goto failed
copy /y "bench\usb.mjs" "%APP%\bench\" || goto failed
copy /y "bench\phone.mjs" "%APP%\bench\" || goto failed
copy /y "bench\firmware.mjs" "%APP%\bench\" || goto failed
copy /y "bench\device-status.mjs" "%APP%\bench\" || goto failed
copy /y "bench\pixel-diagnostics.mjs" "%APP%\bench\" || goto failed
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
copy /y "Install-Node.ps1" "%APP%\" || goto failed
copy /y "Setup-Android.cmd" "%APP%\" || goto failed
if not exist "%APP%\tools" mkdir "%APP%\tools"
call "%APP%\Setup-Android.cmd" --probe-only
if errorlevel 1 (
 echo Android USB support is not ready. The bench app can still start.
 choice /C YN /N /M "Set up Android USB tools now? [Y/N] "
 if not errorlevel 2 call "%APP%\Setup-Android.cmd"
)
call "%APP%\Setup-Android.cmd" --probe-only
if errorlevel 1 echo Android USB support: UNAVAILABLE - run Setup-Android.cmd to retry.
echo Program files copied to "%APP%". Waiting for bench startup.
 echo The printed loopback URL confirms the server is listening. Keep this window open during use.
call "%APP%\Start-Bench.cmd"
exit /b %ERRORLEVEL%
:failed
echo Installation or runtime verification failed. Extract the full ZIP to a separate folder and retry.
echo If PowerShell policy blocks this script, follow your organization-approved script-signing policy.
pause
exit /b 1
