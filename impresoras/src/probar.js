'use strict';
// Prueba de conexión a una impresora (sin tocar la que ya está en marcha).
const mqtt = require('mqtt');

function probar({ ip, serial, codigo }) {
  return new Promise((resolver) => {
    let listo = false, cli;
    const fin = (r) => { if (listo) return; listo = true; clearTimeout(t); try { cli && cli.end(true); } catch (_) { /* ya cerrado */ } resolver(r); };
    const t = setTimeout(() => fin({ ok: false, mensaje: 'No responde. Revisá la IP, que la impresora esté en la misma red y que el modo LAN esté activado.' }), 12000);
    cli = mqtt.connect(`mqtts://${ip}:8883`, { username: 'bblp', password: codigo, clientId: 'pia_prueba_' + Math.random().toString(16).slice(2, 8),
      rejectUnauthorized: false, reconnectPeriod: 0, connectTimeout: 9000 });
    cli.on('error', (e) => {
      const m = String(e.message || e);
      if (/not authori|bad user|credentials|auth/i.test(m)) fin({ ok: false, mensaje: 'La impresora rechazó el código de acceso. Revisalo en su pantalla (Configuración → WLAN).' });
      else if (/ECONNREFUSED/.test(m)) fin({ ok: false, mensaje: 'La impresora rechazó la conexión. ¿Está activado el modo LAN?' });
      else if (/EHOSTUNREACH|ETIMEDOUT|ENETUNREACH|ENOTFOUND|EAI_AGAIN/.test(m)) fin({ ok: false, mensaje: 'No se encuentra la impresora en esa IP. Revisá la IP y que estén en la misma red.' });
      else fin({ ok: false, mensaje: 'No pude conectar: ' + m });
    });
    cli.on('connect', () => {
      cli.subscribe(`device/${serial}/report`, (err) => {
        if (err) return fin({ ok: false, mensaje: 'Conectó, pero no pude suscribirme: ' + err.message });
        cli.publish(`device/${serial}/request`, JSON.stringify({ pushing: { sequence_id: '0', command: 'pushall' } }));
        setTimeout(() => fin({ ok: false, mensaje: 'Conectó, pero esa impresora no responde. Revisá el número de serie.' }), 7000);
      });
    });
    cli.on('message', (_t, buf) => {
      try {
        const m = JSON.parse(buf.toString());
        if (m.print) fin({ ok: true, mensaje: 'Conexión correcta.', estado: m.print.gcode_state || null });
      } catch (_) { /* otro mensaje */ }
    });
  });
}

module.exports = { probar };
