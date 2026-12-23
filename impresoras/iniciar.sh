#!/usr/bin/env bash
# Mac, Linux y Termux (Android). En Mac se puede hacer doble clic en iniciar.command
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "Falta Node.js (https://nodejs.org; en Termux: pkg install nodejs)"; exit 1; }
[ -d node_modules/adm-zip ] || npm install
[ -f config.json ] || node configurar.js
node server.js
