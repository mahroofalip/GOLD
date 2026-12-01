@echo off
title Aurum Gold Desk
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Install the LTS version from https://nodejs.org/
  pause
  exit /b 1
)
echo Starting Aurum Gold Desk...
node server.js
pause
