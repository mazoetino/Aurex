@echo off
powershell.exe -NoProfile -File "%~dp0Start-Private.ps1"
if errorlevel 1 pause
