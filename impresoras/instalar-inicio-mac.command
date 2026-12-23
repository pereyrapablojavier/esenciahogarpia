#!/usr/bin/env bash
# Mac: arranque automatico con launchd. Para quitarlo: ./instalar-inicio-mac.command quitar
cd "$(dirname "$0")"; DIR="$(pwd)"
PLIST="$HOME/Library/LaunchAgents/ar.esenciahogar.pia-impresoras.plist"
if [ "$1" = "quitar" ]; then launchctl unload "$PLIST" 2>/dev/null; rm -f "$PLIST"; echo "Quitado."; exit 0; fi
NODE="$(command -v node)" || { echo "Falta Node.js (https://nodejs.org)"; exit 1; }
[ -f config.json ] || { echo "Primero corre ./iniciar.sh para configurar las impresoras."; exit 1; }
[ -d node_modules/adm-zip ] || npm install
mkdir -p data "$HOME/Library/LaunchAgents"
cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>ar.esenciahogar.pia-impresoras</string>
<key>ProgramArguments</key><array><string>$NODE</string><string>$DIR/server.js</string></array>
<key>WorkingDirectory</key><string>$DIR</string>
<key>RunAtLoad</key><true/><key>KeepAlive</key><true/>
<key>StandardOutPath</key><string>$DIR/data/puente.log</string>
<key>StandardErrorPath</key><string>$DIR/data/puente.log</string>
</dict></plist>
PL
launchctl unload "$PLIST" 2>/dev/null; launchctl load "$PLIST"
echo "Listo: el puente arranca solo. Panel: http://localhost:3000"
