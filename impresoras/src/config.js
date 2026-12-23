'use strict';
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const RUTA = path.join(RAIZ, 'config.json');

function cargar() {
  if (!fs.existsSync(RUTA)) {
    console.error('Falta config.json. Corré "node configurar.js" (o copiá config.example.json a config.json).');
    process.exit(1);
  }
  let c;
  try { c = JSON.parse(fs.readFileSync(RUTA, 'utf8')); }
  catch (e) { console.error('config.json no es un JSON válido: ' + e.message); process.exit(1); }
  if (!Array.isArray(c.impresoras) || !c.impresoras.length) {
    console.error('config.json no tiene impresoras.'); process.exit(1);
  }
  for (const p of c.impresoras) {
    for (const k of ['nombre', 'ip', 'serial', 'codigo']) {
      if (!p[k]) { console.error(`A una impresora le falta "${k}" en config.json.`); process.exit(1); }
    }
  }
  return {
    puerto: c.puerto || 3000,
    escuchar: c.escuchar || '127.0.0.1',
    pin: c.pin ? String(c.pin) : '',
    ignorarHms: Array.isArray(c.ignorar_hms) ? c.ignorar_hms.map((x) => String(x).toLowerCase().replace(/-/g, '_')) : [],
    impresoras: c.impresoras,
  };
}

module.exports = { cargar, RAIZ };
