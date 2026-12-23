#!/usr/bin/env bash
# Linux (systemd): arranque automatico. Para quitarlo: ./instalar-inicio-linux.sh quitar
cd "$(dirname "$0")"; DIR="$(pwd)"
U="$HOME/.config/systemd/user/pia-impresoras.service"
if [ "$1" = "quitar" ]; then systemctl --user disable --now pia-impresoras; rm -f "$U"; echo "Quitado."; exit 0; fi
NODE="$(command -v node)" || { echo "Falta Node.js"; exit 1; }
[ -f config.json ] || { echo "Primero corre ./iniciar.sh para configurar las impresoras."; exit 1; }
[ -d node_modules/adm-zip ] || npm install
mkdir -p data "$(dirname "$U")"
cat > "$U" <<SV
[Unit]
Description=Panel de impresoras Bambu Lab (PIA)
After=network-online.target
[Service]
WorkingDirectory=$DIR
ExecStart=$NODE $DIR/server.js
Restart=always
RestartSec=5
StandardOutput=append:$DIR/data/puente.log
StandardError=append:$DIR/data/puente.log
[Install]
WantedBy=default.target
SV
systemctl --user daemon-reload && systemctl --user enable --now pia-impresoras
loginctl enable-linger "$USER" 2>/dev/null
echo "Listo: el puente arranca solo. Panel: http://localhost:3000"
