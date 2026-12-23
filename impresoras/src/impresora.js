'use strict';
// Una impresora Bambu Lab: conexión MQTT/TLS (modo LAN), estado acumulado y comandos.
const EventEmitter = require('events');
const mqtt = require('mqtt');

const PUSHALL_MS = 60000;      // pedir el estado completo cada tanto
const MUESTRA_MS = 5000;       // una muestra de temperatura cada 5 s
const MAX_MUESTRAS = 360;      // 30 min guardados
const VISTA_MUESTRAS = 120;    // 10 min al panel

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const num = (v) => { const n = Number(v); return v != null && v !== '' && Number.isFinite(n) ? n : null; };
const pct = (v) => { const n = num(v); return n == null ? null : Math.round(n / 15 * 100); };

function bandeja(t, id) {                // una bobina, venga del AMS o del carrete externo (vt_tray)
  if (!t) return null;
  const color = t.tray_color && !/^0+$/.test(String(t.tray_color)) ? '#' + String(t.tray_color).slice(0, 6) : null;
  const resto = num(t.remain);
  return { id: String(id), tipo: t.tray_type || '', color, marca: t.tray_sub_brands || '', resto: resto != null && resto >= 0 ? resto : null };
}

function merge(dst, src) {     // la P1S y la A1 mandan solo lo que cambió
  for (const k of Object.keys(src)) {
    if (isObj(src[k]) && isObj(dst[k])) merge(dst[k], src[k]);
    else dst[k] = src[k];
  }
  return dst;
}

class Impresora extends EventEmitter {
  constructor(cfg) {
    super();
    this.c = cfg;
    this.conectado = false;
    this.error = null;
    this.ultimo = null;
    this.raw = {};
    this.temps = [];
    this.seq = 0;
    this.cli = null;
    this._ultMuestra = 0;
  }

  iniciar() {
    const c = this.c;
    this.tReporte = `device/${c.serial}/report`;
    this.tPedido = `device/${c.serial}/request`;
    const cli = this.cli = mqtt.connect(`mqtts://${c.ip}:8883`, {
      username: 'bblp', password: c.codigo,
      clientId: 'pia_' + Math.random().toString(16).slice(2, 10),
      rejectUnauthorized: false,           // certificado propio de la impresora
      reconnectPeriod: 5000, connectTimeout: 10000,
    });
    cli.on('connect', () => {
      this.conectado = true; this.error = null;
      console.log(`[${c.nombre}] conectada`);
      cli.subscribe(this.tReporte, (err) => { if (!err) this.pedirTodo(); });
      this.emit('cambio');
    });
    cli.on('message', (_t, buf) => {
      let m;
      try { m = JSON.parse(buf.toString()); } catch (_) { return; }
      if (!m.print) return;
      merge(this.raw, m.print);
      this.ultimo = Date.now();
      this._muestrear();
      this.emit('cambio');
    });
    const caida = (err) => {
      if (!this.conectado && this.error === (err ? err.message : 'desconectada')) return;
      this.conectado = false; this.error = err ? err.message : 'desconectada';
      this.emit('cambio');
    };
    cli.on('error', (err) => { console.error(`[${c.nombre}] ${err.message}`); caida(err); });
    cli.on('close', () => caida());
    setInterval(() => { if (cli.connected) this.pedirTodo(); }, PUSHALL_MS);
  }

  pedirTodo() { this._pub({ pushing: { sequence_id: '0', command: 'pushall' } }); }

  _pub(obj) {
    if (!this.cli || !this.cli.connected) throw httpError(503, 'La impresora no está conectada.');
    this.cli.publish(this.tPedido, JSON.stringify(obj));
  }

  _muestrear() {
    const ahora = Date.now(), p = this.raw;
    if (ahora - this._ultMuestra < MUESTRA_MS || num(p.nozzle_temper) == null) return;
    this._ultMuestra = ahora;
    this.temps.push([ahora, num(p.nozzle_temper), num(p.bed_temper)]);
    if (this.temps.length > MAX_MUESTRAS) this.temps.shift();
  }

  // acciones: luz, pausar, reanudar, cancelar, velocidad
  comando(accion, arg = {}) {
    const sid = String(++this.seq);
    const print = (command, param = '') => this._pub({ print: { sequence_id: sid, command, param } });
    switch (accion) {
      case 'luz': {
        const nodo = arg.nodo || 'chamber_light';
        if (!/^[a-z_]{1,30}$/.test(nodo)) throw httpError(400, 'Luz inválida.');
        return this._pub({ system: { sequence_id: sid, command: 'ledctrl', led_node: nodo,
          led_mode: arg.modo === 'on' ? 'on' : 'off', led_on_time: 500, led_off_time: 500, loop_times: 0, interval_time: 0 } });
      }
      case 'pausar': return print('pause');
      case 'reanudar': return print('resume');
      case 'cancelar': return print('stop');
      case 'velocidad': {
        const n = Number(arg.valor);
        if (![1, 2, 3, 4].includes(n)) throw httpError(400, 'Velocidad inválida.');
        return print('print_speed', String(n));
      }
      default: throw httpError(400, 'Acción desconocida.');
    }
  }

  bandejaActual() {                        // { tipo, color, resto } de lo que se está usando
    const p = this.raw;
    if (!p.ams || p.ams.tray_now == null) {          // sin AMS (por ejemplo una A1 suelta): se usa el carrete externo
      const e = bandeja(p.vt_tray, 'ext');
      return e && (e.tipo || e.color) ? e : null;
    }
    const idx = Number(p.ams.tray_now);
    if (idx === 254) { const e = bandeja(p.vt_tray, 'ext'); return e ? { ...e, tipo: e.tipo || 'Carrete externo' } : { tipo: 'Carrete externo', color: null, resto: null, id: 'ext' }; }
    if (!Number.isFinite(idx) || idx > 127) return null;
    const unidad = (p.ams.ams || []).find((u) => Number(u.id) === Math.floor(idx / 4));
    const t = unidad && (unidad.tray || []).find((x) => Number(x.id) === idx % 4);
    if (!t) return null;
    return bandeja(t, idx);
  }

  vista() {                                // nunca se expone el código de acceso
    const p = this.raw, c = this.c;
    const ams = p.ams && Array.isArray(p.ams.ams) ? p.ams.ams.map((u) => ({
      id: u.id, humedad: num(u.humidity),
      bandejas: (u.tray || []).map((t) => ({
        ...bandeja(t, t.id),
      })),
    })) : [];
    const luces = Array.isArray(p.lights_report) ? p.lights_report.map((l) => ({ nodo: l.node, modo: l.mode })) : [];
    return {
      nombre: c.nombre, modelo: c.modelo || '', serial: c.serial, ip: c.ip,
      conectado: this.conectado, ultimo: this.ultimo, error_conexion: this.error,
      estado: p.gcode_state || null,
      archivo: p.subtask_name || p.gcode_file || '',
      progreso: num(p.mc_percent), minutos_restantes: num(p.mc_remaining_time),
      capa: num(p.layer_num), capas: num(p.total_layer_num),
      boquilla: num(p.nozzle_temper), boquilla_obj: num(p.nozzle_target_temper),
      cama: num(p.bed_temper), cama_obj: num(p.bed_target_temper),
      camara: num(p.chamber_temper),
      velocidad: num(p.spd_lvl), wifi: p.wifi_signal || null,
      ventiladores: { pieza: pct(p.cooling_fan_speed), aux: pct(p.big_fan1_speed), camara: pct(p.big_fan2_speed), hotend: pct(p.heatbreak_fan_speed) },
      luces, diametro_boquilla: p.nozzle_diameter || null,
      error: num(p.print_error) || 0,
      hms: Array.isArray(p.hms) ? p.hms.length : 0,
      ams, bandeja: this.bandejaActual(),
      externo: (() => { const e = bandeja(p.vt_tray, 'ext'); return e && (e.tipo || e.color) ? e : null; })(),
      temps: this.temps.slice(-VISTA_MUESTRAS),
    };
  }
}

function httpError(codigo, mensaje) { const e = new Error(mensaje); e.codigo = codigo; return e; }

module.exports = { Impresora, httpError };
