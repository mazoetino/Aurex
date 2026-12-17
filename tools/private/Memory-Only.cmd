@echo off
powershell.exe -NoProfile -File "%~dp0Start-Private.ps1" -MemoryOnly
if errorlevel 1 pause
