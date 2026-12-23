@echo off
rem Hace que el puente arranque solo (sin ventana) cuando prendes la computadora.
cd /d "%~dp0"
where node >nul 2>nul || (echo Primero instala Node.js desde https://nodejs.org & pause & exit /b)
if not exist config.json (echo Primero corre iniciar-windows.bat para configurar las impresoras. & pause & exit /b)
if not exist node_modules\adm-zip call npm install
if not exist data mkdir data
set "DEST=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\PIA-impresoras.vbs"
> "%DEST%" echo Set s = CreateObject("WScript.Shell")
>> "%DEST%" echo s.CurrentDirectory = "%~dp0"
>> "%DEST%" echo s.Run "cmd /c node server.js >> data\puente.log 2>&1", 0, False
echo Listo: el puente arrancara solo al iniciar Windows.
echo Ahora lo inicio una vez sin ventana...
wscript "%DEST%"
timeout /t 3 >nul
start "" http://localhost:3000
echo Para desactivarlo: desinstalar-inicio-windows.bat
pause
