@echo off
setlocal
cd /d "%~dp0worker"
echo Updating Worker code only. D1 data and secrets are not changed.
where node >nul 2>nul || (echo Node.js is required for Cloudflare update only.& pause& exit /b 1)
npx wrangler deploy
pause
