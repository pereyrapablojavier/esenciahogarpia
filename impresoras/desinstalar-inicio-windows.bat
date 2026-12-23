@echo off
cd /d "%~dp0"
del "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\PIA-impresoras.vbs" 2>nul
if exist data\puente.pid for /f %%p in (data\puente.pid) do taskkill /PID %%p /F >nul 2>nul
echo Listo: el puente ya no arranca solo y se detuvo.
pause
