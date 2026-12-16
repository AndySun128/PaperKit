@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup.ps1" -Mode Start
set "rc=%errorlevel%"
if not "%rc%"=="0" pause
exit /b %rc%
