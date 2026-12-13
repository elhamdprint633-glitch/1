@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is required for Cloudflare setup only.& pause& exit /b 1)
node setup.mjs
pause
