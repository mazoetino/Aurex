@echo off
setlocal
cd /d "%~dp0"
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)"
if errorlevel 1 (
 echo Install Node.js 22 or newer first.
 pause
 exit /b 1
)
call npm ci --ignore-scripts --no-audit --no-fund && node connect.mjs
pause
