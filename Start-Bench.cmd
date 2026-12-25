@echo off
setlocal
set "NODE_OPTIONS="
set "NODE_PATH="
set "NODE_EXE=%~dp0runtime\v24.24.0\node.exe"
powershell.exe -NoProfile -NonInteractive -File "%~dp0Install-Node.ps1" -AppPath "%~dp0." -VerifyOnly
if errorlevel 1 (
 echo Runtime verification failed. Run Install-Bench.cmd and follow its instructions.
 exit /b 1
)
"%NODE_EXE%" "%~dp0bench\server.mjs" %*
set "BENCH_EXIT=%ERRORLEVEL%"
if not "%BENCH_EXIT%"=="0" (
 echo Bench failed or stopped unexpectedly. Exit code %BENCH_EXIT%.
 pause
)
exit /b %BENCH_EXIT%
