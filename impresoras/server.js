// Puente Bambu Lab (MQTT/TLS, modo LAN) -> panel web.   Uso: npm start
'use strict';
const fs = require('fs');
const path = require('path');
const { cargar, RAIZ } = require('./src/config');
const { Impresora } = require('./src/impresora');
const { Historial } = require('./src/historial');
const { Camara } = require('./src/camara');
const { Eventos } = require('./src/eventos');
let Modelos;
try { ({ Modelos } = require('./src/modelo3d')); }
catch (e) {                               // falta "npm install" tras actualizar: el resto del panel sigue andando
  console.error('Falta instalar librerías para la vista 3D. Corré "npm install" en la carpeta impresoras. (' + e.message.split('\n')[0] + ')');
  Modelos = class { obtener() { const x = new Error('Falta correr "npm install" en la carpeta impresoras para la vista 3D.'); x.codigo = 500; return Promise.reject(x); } };
}
const { crear, direcciones } = require('./src/servidor');

const cfg = cargar();
const historial = new Historial(path.join(RAIZ, 'data'));
const eventos = new Eventos(path.join(RAIZ, 'data'));
const impresoras = cfg.impresoras.map((c) => new Impresora({ ...c, ignorarHms: cfg.ignorarHms }));
const camaras = new Map(cfg.impresoras.map((c) => [c.serial, new Camara(c)]));
impresoras.forEach((i) => { historial.observar(i); eventos.observar(i); i.iniciar(); });

const PID = path.join(RAIZ, 'data', 'puente.pid'), LOG = path.join(RAIZ, 'data', 'puente.log');
try { if (fs.statSync(LOG).size > 2e6) fs.truncateSync(LOG, 0); } catch (_) { /* sin log todavía */ }

// códigos silenciados desde el panel (se suman a "ignorar_hms" de config.json; la lista se comparte por referencia)
const ARCH_IGN = path.join(RAIZ, 'data', 'ignorados.json');
const normalizar = (c) => String(c).toLowerCase().replace(/-/g, '_').trim();
try { for (const c of JSON.parse(fs.readFileSync(ARCH_IGN, 'utf8'))) if (!cfg.ignorarHms.includes(normalizar(c))) cfg.ignorarHms.push(normalizar(c)); } catch (_) { /* nada silenciado todavía */ }
const ignorados = {
  lista: cfg.ignorarHms,
  agregar(c) { c = normalizar(c); if (!/^[0-9a-f]{4}_[0-9a-f]{4}_[0-9a-f]{4}_[0-9a-f]{4}$/.test(c)) throw Object.assign(new Error('Código inválido.'), { codigo: 400 }); if (!cfg.ignorarHms.includes(c)) cfg.ignorarHms.push(c); this.guardar(); impresoras.forEach((i) => i.emit('cambio')); },
  quitar(c) { const k = cfg.ignorarHms.indexOf(normalizar(c)); if (k >= 0) cfg.ignorarHms.splice(k, 1); this.guardar(); impresoras.forEach((i) => i.emit('cambio')); },
  guardar() { fs.writeFileSync(ARCH_IGN, JSON.stringify(cfg.ignorarHms)); },
};

const servidor = crear({ cfg, ignorados, impresoras, historial, camaras, eventos, modelos: new Modelos() });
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
  console.log(`Versión del puente: ${require('./package.json').version}` + (cfg.ignorarHms.length ? ` · ignorando avisos: ${cfg.ignorarHms.join(', ')}` : ' · sin avisos ignorados'));
  console.log(cfg.pin ? 'Controles: con PIN.' : 'Controles: solo desde esta máquina (poné "pin" en config.json para usarlos desde el celular).');
});
