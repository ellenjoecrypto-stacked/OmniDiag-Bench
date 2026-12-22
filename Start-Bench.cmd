@echo off
node "%~dp0bench\server.mjs"
if errorlevel 1 pause
