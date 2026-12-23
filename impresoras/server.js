// Puente Bambu Lab (MQTT/TLS, modo LAN) -> panel web.   Uso: npm start
'use strict';
const path = require('path');
const { cargar, RAIZ } = require('./src/config');
const { Impresora } = require('./src/impresora');
const { Historial } = require('./src/historial');
const { Camara } = require('./src/camara');
const { Eventos } = require('./src/eventos');
const { crear, direcciones } = require('./src/servidor');

const cfg = cargar();
const historial = new Historial(path.join(RAIZ, 'data'));
const eventos = new Eventos(path.join(RAIZ, 'data'));
const impresoras = cfg.impresoras.map((c) => new Impresora(c));
const camaras = new Map(cfg.impresoras.map((c) => [c.serial, new Camara(c)]));
impresoras.forEach((i) => { historial.observar(i); eventos.observar(i); i.iniciar(); });

const fs = require('fs');
const PID = path.join(RAIZ, 'data', 'puente.pid'), LOG = path.join(RAIZ, 'data', 'puente.log');
try { if (fs.statSync(LOG).size > 2e6) fs.truncateSync(LOG, 0); } catch (_) { /* sin log todavía */ }

const servidor = crear({ cfg, impresoras, historial, camaras, eventos });
servidor.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE'
    ? `El puerto ${cfg.puerto} ya está en uso: probablemente el puente ya está corriendo (o iniciado con el arranque automático).`
    : e.message);
  process.exit(1);
});
const salir = () => { try { fs.unlinkSync(PID); } catch (_) { /* ya no estaba */ } process.exit(0); };
process.on('SIGINT', salir); process.on('SIGTERM', salir);
servidor.listen(cfg.puerto, cfg.escuchar, () => {
  fs.writeFileSync(PID, String(process.pid));
  console.log(`Panel en esta máquina: http://localhost:${cfg.puerto}`);
  if (cfg.escuchar === '0.0.0.0') direcciones(cfg.puerto).forEach((d) => console.log(`Desde el teléfono (misma Wi-Fi): ${d}`));
  console.log(cfg.pin ? 'Controles: con PIN.' : 'Controles: solo desde esta máquina (poné "pin" en config.json para usarlos desde el celular).');
});
