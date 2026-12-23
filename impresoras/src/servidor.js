'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const os = require('os');

const PUBLICO = path.join(__dirname, '..', 'public');
const TIPOS = { '.json': 'application/manifest+json', '.png': 'image/png', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const LOCAL = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

const INICIO = Date.now();

function crear({ cfg, ignorados, impresoras, historial, camaras, eventos, modelos }) {
  const porSerial = new Map(impresoras.map((i) => [i.c.serial, i]));
  const clientes = new Set();
  let pendiente = null;

  const vista = () => impresoras.map((i) => i.vista());
  function difundir() {                          // máximo ~4 envíos por segundo
    if (pendiente) return;
    pendiente = setTimeout(() => {
      pendiente = null;
      const data = `data: ${JSON.stringify(vista())}\n\n`;
      for (const r of clientes) r.write(data);
    }, 250);
  }
  impresoras.forEach((i) => i.on('cambio', difundir));
  eventos.on('evento', (e) => { for (const r of clientes) r.write(`event: evento\ndata: ${JSON.stringify(e)}\n\n`); });
  setInterval(() => { for (const r of clientes) r.write(': ping\n\n'); }, 25000).unref();

  // Controles: con PIN, desde cualquier equipo que lo sepa; sin PIN, solo desde esta máquina.
  const permiso = (req) => (cfg.pin ? 'pin' : LOCAL.has(req.socket.remoteAddress) ? 'libre' : 'bloqueado');
  const pinOk = (req) => !cfg.pin || req.headers['x-pin'] === cfg.pin;

  const json = (res, codigo, obj) => { res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };

  function cuerpo(req) {
    return new Promise((ok, mal) => {
      let s = '';
      req.on('data', (d) => { s += d; if (s.length > 2048) { mal(new Error('Pedido muy grande')); req.destroy(); } });
      req.on('end', () => { try { ok(s ? JSON.parse(s) : {}); } catch (e) { mal(new Error('JSON inválido')); } });
    });
  }

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const ruta = url.pathname;
    try {
      if (ruta === '/events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
        res.write(`data: ${JSON.stringify(vista())}\n\n`);
        clientes.add(res); req.on('close', () => clientes.delete(res));
        return;
      }
      if (ruta === '/api/estado') return json(res, 200, vista());
      if (ruta === '/api/version') return json(res, 200, { version: require('../package.json').version, ignorar_hms: cfg.ignorarHms, inicio: INICIO });
      if (ruta === '/api/permisos') return json(res, 200, { control: permiso(req) });
      if (ruta === '/api/eventos') return json(res, 200, eventos.listar(200));
      if (ruta === '/api/historial') return json(res, 200, { items: historial.listar(200), resumen: historial.resumen() });
      if (ruta === '/api/historial.csv') {
        res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="historial-impresiones.csv"' });
        return res.end(historial.csv());
      }

      if ((ruta === '/api/hms/silenciar' || ruta === '/api/hms/restaurar') && req.method === 'POST') {
        if (permiso(req) === 'bloqueado') return json(res, 403, { error: 'Solo se puede desde la computadora del puente o con un PIN en config.json.' });
        if (!pinOk(req)) return json(res, 401, { error: 'PIN incorrecto.' });
        const b = await cuerpo(req);
        if (ruta.endsWith('silenciar')) ignorados.agregar(b.codigo); else ignorados.quitar(b.codigo);
        return json(res, 200, { ok: true, ignorar_hms: cfg.ignorarHms });
      }
      if (ruta === '/api/eventos/borrar' && req.method === 'POST') {
        if (permiso(req) === 'bloqueado') return json(res, 403, { error: 'Solo se puede borrar desde la computadora del puente o con un PIN en config.json.' });
        if (!pinOk(req)) return json(res, 401, { error: 'PIN incorrecto.' });
        eventos.borrar();
        return json(res, 200, { ok: true });
      }

      let m = ruta.match(/^\/api\/impresoras\/([^/]+)\/comando$/);
      if (m && req.method === 'POST') {
        const imp = porSerial.get(decodeURIComponent(m[1]));
        if (!imp) return json(res, 404, { error: 'Impresora desconocida.' });
        if (permiso(req) === 'bloqueado') return json(res, 403, { error: 'Los controles solo andan desde la computadora donde corre el puente. Para usarlos desde el celular, poné un "pin" en config.json.' });
        if (!pinOk(req)) return json(res, 401, { error: 'PIN incorrecto.' });
        const b = await cuerpo(req);
        imp.comando(b.accion, b);
        return json(res, 200, { ok: true });
      }

      m = ruta.match(/^\/api\/impresoras\/([^/]+)\/(modelo|imagen)$/);
      if (m) {
        const imp = porSerial.get(decodeURIComponent(m[1]));
        if (!imp) return json(res, 404, { error: 'Impresora desconocida.' });
        const d = await modelos.obtener(imp);
        if (m[2] === 'imagen') {
          if (!d.imagen) { res.writeHead(404); return res.end('Sin imagen'); }
          res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-cache' }); return res.end(d.imagen);
        }
        return json(res, 200, modelos.paraNavegador(d));
      }

      m = ruta.match(/^\/camara\/([^/]+)$/);
      if (m) {
        const cam = camaras.get(decodeURIComponent(m[1]));
        if (!cam) { res.writeHead(404); return res.end('No encontrada'); }
        res.writeHead(200, { 'Content-Type': 'multipart/x-mixed-replace; boundary=frame', 'Cache-Control': 'no-cache', Connection: 'close' });
        const baja = cam.suscribir((jpg) => {
          if (res.writableNeedDrain) return;       // cliente lento: se saltea la foto
          res.write(`--frame\r\nContent-Type: image/jpeg\r\nContent-Length: ${jpg.length}\r\n\r\n`);
          res.write(jpg); res.write('\r\n');
        });
        req.on('close', baja);
        return;
      }

      const rel = ruta === '/' ? 'index.html' : decodeURIComponent(ruta.slice(1));
      const f = path.resolve(PUBLICO, rel);
      const tipo = TIPOS[path.extname(f)];
      if (tipo && f.startsWith(PUBLICO + path.sep) && fs.existsSync(f) && fs.statSync(f).isFile()) { res.writeHead(200, { 'Content-Type': tipo, 'Cache-Control': 'no-cache' }); return res.end(fs.readFileSync(f)); }
      res.writeHead(404); res.end('No encontrado');
    } catch (e) {
      json(res, e.codigo || 500, { error: e.message });
    }
  });
}

function direcciones(puerto) {
  const r = [];
  for (const list of Object.values(os.networkInterfaces()))
    for (const i of list) if (i.family === 'IPv4' && !i.internal) r.push(`http://${i.address}:${puerto}`);
  return r;
}

module.exports = { crear, direcciones };
