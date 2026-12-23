// Muestra qué archivos ve el puente dentro de cada impresora (FTPS, puerto 990). Uso: node diagnostico-ftp.js
'use strict';
const fs = require('fs');
const path = require('path');
const { Client } = require('basic-ftp');

const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));
(async () => {
  for (const c of cfg.impresoras) {
    console.log(`\n=== ${c.nombre} (${c.ip}) ===`);
    const cli = new Client(15000);
    try {
      await cli.access({ host: c.ip, port: 990, user: 'bblp', password: c.codigo, secure: 'implicit', secureOptions: { rejectUnauthorized: false } });
      console.log('Conexión FTPS: OK');
      for (const dir of ['/', '/cache', '/model', '/sdcard']) {
        let lista;
        try { lista = await cli.list(dir); } catch (e) { console.log(`${dir}: no se pudo leer (${e.message})`); continue; }
        console.log(`${dir}: ${lista.length} elementos`);
        for (const f of lista.slice(0, 40)) console.log(`   ${f.isDirectory ? '[carpeta]' : (f.size + ' bytes').padEnd(14)} ${f.name}`);
      }
    } catch (e) {
      console.log('Conexión FTPS: FALLÓ -> ' + e.message);
      console.log('Posibles causas: modo LAN o modo desarrollador apagado, código de acceso mal, IP equivocada o firmware que bloquea FTPS.');
    } finally { cli.close(); }
  }
})();
