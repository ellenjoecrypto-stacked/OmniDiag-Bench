@echo off
setlocal
node "%~dp0bench\server.mjs"
set "BENCH_EXIT=%ERRORLEVEL%"
if not "%BENCH_EXIT%"=="0" (
 echo Bench failed or stopped unexpectedly. Exit code %BENCH_EXIT%.
 pause
)
exit /b %BENCH_EXIT%
