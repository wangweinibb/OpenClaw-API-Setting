@echo off
cd /d "%~dp0"
echo Starting OpenClaw API Setting...
echo.
node backend/server.js
pause
