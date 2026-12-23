@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Instala Node.js desde https://nodejs.org y volve a abrir esto. & pause & exit /b)
if not exist node_modules\adm-zip call npm install
if not exist config.json node configurar.js
start "" http://localhost:3000
node server.js
pause
