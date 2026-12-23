// Puente Bambu Lab (MQTT/TLS, modo LAN) -> panel web. Un solo proceso, sin base de datos.
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const mqtt = require('mqtt');

const CONFIG = path.join(__dirname, 'config.json');
if (!fs.existsSync(CONFIG)) {
  console.error('Falta config.json. Copiá config.example.json a config.json y completá IP, serial y código de acceso.');
  process.exit(1);
}
const cfg = JSON.parse(fs.readFileSync(CONFIG, 'utf8'));
const PUSHALL_MS = 60000;

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
function merge(dst, src) {           // las impresoras P1/A1 mandan solo lo que cambió
  for (const k of Object.keys(src)) {
    if (isObj(src[k]) && isObj(dst[k])) merge(dst[k], src[k]);
    else dst[k] = src[k];
  }
  return dst;
}

const estado = {};                   // serial -> { info, conectado, ultimo, raw }
const clientes = new Set();
let pendiente = null;

function difundir() {                // máximo ~4 envíos por segundo
  if (pendiente) return;
  pendiente = setTimeout(() => {
    pendiente = null;
    const data = `data: ${JSON.stringify(vista())}\n\n`;
    for (const r of clientes) r.write(data);
  }, 250);
}

function pct(v) { const n = Number(v); return Number.isFinite(n) ? Math.round(n / 15 * 100) : null; }
function num(v) { const n = Number(v); return Number.isFinite(n) ? n : null; }

function vista() {                   // nunca se expone el código de acceso
  return cfg.impresoras.map((c) => {
    const e = estado[c.serial];
    const p = e.raw;
    const ams = p.ams && Array.isArray(p.ams.ams) ? p.ams.ams.map((u) => ({
      id: u.id, humedad: num(u.humidity),
      bandejas: (u.tray || []).map((t) => ({
        id: t.id, tipo: t.tray_type || '', color: t.tray_color ? '#' + String(t.tray_color).slice(0, 6) : null,
        resto: num(t.remain), marca: t.tray_sub_brands || '',
      })),
    })) : [];
    const luz = Array.isArray(p.lights_report) ? p.lights_report.find((l) => l.node === 'chamber_light') : null;
    return {
      nombre: c.nombre, modelo: c.modelo || '', serial: c.serial, ip: c.ip,
      conectado: e.conectado, ultimo: e.ultimo, error_conexion: e.error,
      estado: p.gcode_state || null,
      archivo: p.subtask_name || p.gcode_file || '',
      progreso: num(p.mc_percent), minutos_restantes: num(p.mc_remaining_time),
      capa: num(p.layer_num), capas: num(p.total_layer_num),
      boquilla: num(p.nozzle_temper), boquilla_obj: num(p.nozzle_target_temper),
      cama: num(p.bed_temper), cama_obj: num(p.bed_target_temper),
      camara: num(p.chamber_temper),
      velocidad: num(p.spd_lvl), wifi: p.wifi_signal || null,
      ventiladores: { pieza: pct(p.cooling_fan_speed), aux: pct(p.big_fan1_speed), camara: pct(p.big_fan2_speed), hotend: pct(p.heatbreak_fan_speed) },
      luz: luz ? luz.mode : null,
      diametro_boquilla: p.nozzle_diameter || null,
      error: num(p.print_error) || 0,
      hms: Array.isArray(p.hms) ? p.hms.length : 0,
      ams, bandeja_actual: p.ams ? p.ams.tray_now : null,
    };
  });
}

function conectar(c) {
  const e = estado[c.serial] = { conectado: false, ultimo: null, error: null, raw: {} };
  const topicReporte = `device/${c.serial}/report`;
  const topicPedido = `device/${c.serial}/request`;
  const cli = mqtt.connect(`mqtts://${c.ip}:8883`, {
    username: 'bblp', password: c.codigo,
    clientId: 'pia_' + Math.random().toString(16).slice(2, 10),
    rejectUnauthorized: false,       // certificado propio de la impresora
    reconnectPeriod: 5000, connectTimeout: 10000,
  });
  const pushall = () => cli.publish(topicPedido, JSON.stringify({ pushing: { sequence_id: '0', command: 'pushall' } }));
  cli.on('connect', () => {
    e.conectado = true; e.error = null;
    console.log(`[${c.nombre}] conectada`);
    cli.subscribe(topicReporte, (err) => { if (!err) pushall(); });
    difundir();
  });
  cli.on('message', (_t, buf) => {
    try {
      const m = JSON.parse(buf.toString());
      if (m.print) { merge(e.raw, m.print); e.ultimo = Date.now(); difundir(); }
    } catch (_) { /* mensaje no JSON */ }
  });
  const caida = (err) => { e.conectado = false; e.error = err ? err.message : 'desconectada'; difundir(); };
  cli.on('error', (err) => { console.error(`[${c.nombre}] ${err.message}`); caida(err); });
  cli.on('close', () => caida());
  setInterval(() => { if (cli.connected) pushall(); }, PUSHALL_MS);
}

cfg.impresoras.forEach(conectar);

const PUB = path.join(__dirname, 'public');
http.createServer((req, res) => {
  if (req.url === '/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write(`data: ${JSON.stringify(vista())}\n\n`);
    clientes.add(res);
    req.on('close', () => clientes.delete(res));
    return;
  }
  if (req.url === '/api/estado') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(vista()));
  }
  if (req.url === '/' || req.url.startsWith('/?')) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(fs.readFileSync(path.join(PUB, 'index.html')));
  }
  res.writeHead(404); res.end('No encontrado');
}).listen(cfg.puerto || 3000, cfg.escuchar || '127.0.0.1', () => {
  const port = cfg.puerto || 3000;
  console.log(`Panel en esta máquina: http://localhost:${port}`);
  if ((cfg.escuchar || '127.0.0.1') === '0.0.0.0') {
    for (const list of Object.values(require('os').networkInterfaces()))
      for (const i of list) if (i.family === 'IPv4' && !i.internal) console.log(`Desde el teléfono (misma Wi-Fi): http://${i.address}:${port}`);
  }
});
