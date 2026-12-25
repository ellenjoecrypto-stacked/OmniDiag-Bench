@echo off
setlocal
cd /d "%~dp0"
call :probe
if not errorlevel 1 exit /b 0
if /i "%~1"=="--probe-only" exit /b 1
if exist "%~dp0tools\platform-tools\adb.exe" (
 echo Local Android Platform-Tools failed validation. Replace with an official Google ZIP before retrying.
 goto manual
)
where winget >nul 2>&1
if errorlevel 1 goto manual
echo Install Google Android SDK Platform-Tools from the Windows Package Manager repository.
echo Review its source and license prompts before continuing. No phone will be changed.
winget install --id Google.PlatformTools --exact --source winget
rem WinGet may report an existing up-to-date package as a nonzero result.
rem Probe the actual executable even when WinGet reports no upgrade.
call :probe
if not errorlevel 1 exit /b 0
goto manual
:probe
if exist "%~dp0tools\platform-tools\adb.exe" goto verifyLocal
if not exist "%LOCALAPPDATA%\Microsoft\WinGet\Links\adb.exe" exit /b 1
"%LOCALAPPDATA%\Microsoft\WinGet\Links\adb.exe" version
if errorlevel 1 exit /b 1
echo ADB executable responds. Physical USB connection still needs testing.
exit /b 0
:verifyLocal
"%~dp0tools\platform-tools\adb.exe" version
if errorlevel 1 exit /b 1
echo ADB executable responds. Physical USB connection still needs testing.
exit /b 0
:manual
if not exist "%~dp0tools" mkdir "%~dp0tools"
start "" "https://developer.android.com/tools/releases/platform-tools"
start "" "%~dp0tools"
echo Android USB support: UNAVAILABLE.
echo Download the official Windows ZIP and extract its platform-tools folder into the opened tools folder.
echo Then run this setup again. No device connection has been verified.
pause
exit /b 1
