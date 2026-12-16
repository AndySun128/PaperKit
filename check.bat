@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup.ps1" -Mode Check
set "rc=%errorlevel%"
if /i not "%~1"=="--quiet" pause
exit /b %rc%
