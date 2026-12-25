@echo off
setlocal
cd /d "%~dp0"
if exist "%~dp0tools\platform-tools\adb.exe" goto verifyLocal
where winget >nul 2>&1
if errorlevel 1 goto manual
echo Install Google Android SDK Platform-Tools from the Windows Package Manager repository.
echo Review its source and license prompts before continuing. No phone will be changed.
winget install --id Google.PlatformTools --exact --source winget
if errorlevel 1 goto manual
if not exist "%LOCALAPPDATA%\Microsoft\WinGet\Links\adb.exe" goto manual
"%LOCALAPPDATA%\Microsoft\WinGet\Links\adb.exe" version
if errorlevel 1 goto manual
echo ADB executable responds. Physical USB connection still needs testing.
exit /b 0
:verifyLocal
"%~dp0tools\platform-tools\adb.exe" version
if errorlevel 1 goto manual
exit /b 0
:manual
if not exist "%~dp0tools" mkdir "%~dp0tools"
start "" "https://developer.android.com/tools/releases/platform-tools"
start "" "%~dp0tools"
echo Download the official Windows ZIP and extract its platform-tools folder into the opened tools folder.
echo Then run this setup again. No device connection has been verified.
pause
exit /b 1
