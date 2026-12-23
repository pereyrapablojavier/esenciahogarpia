// Puente Bambu Lab (MQTT/TLS, modo LAN) -> panel web.   Uso: npm start
'use strict';
const path = require('path');
const { cargar, RAIZ } = require('./src/config');
const { Impresora } = require('./src/impresora');
const { Historial } = require('./src/historial');
const { Camara } = require('./src/camara');
const { crear, direcciones } = require('./src/servidor');

const cfg = cargar();
const historial = new Historial(path.join(RAIZ, 'data'));
const impresoras = cfg.impresoras.map((c) => new Impresora(c));
const camaras = new Map(cfg.impresoras.map((c) => [c.serial, new Camara(c)]));
impresoras.forEach((i) => { historial.observar(i); i.iniciar(); });

crear({ cfg, impresoras, historial, camaras }).listen(cfg.puerto, cfg.escuchar, () => {
  console.log(`Panel en esta máquina: http://localhost:${cfg.puerto}`);
  if (cfg.escuchar === '0.0.0.0') direcciones(cfg.puerto).forEach((d) => console.log(`Desde el teléfono (misma Wi-Fi): ${d}`));
  console.log(cfg.pin ? 'Controles: con PIN.' : 'Controles: solo desde esta máquina (poné "pin" en config.json para usarlos desde el celular).');
});
