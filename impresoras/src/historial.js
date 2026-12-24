'use strict';
// Registra cada impresión (inicio, fin, resultado, material) en data/historial.json.
const fs = require('fs');
const path = require('path');

const MAX = 2000;
const ACTIVOS = new Set(['RUNNING', 'PAUSE', 'PREPARE']);

class Historial {
  constructor(carpeta) {
    this.ruta = path.join(carpeta, 'historial.json');
    fs.mkdirSync(carpeta, { recursive: true });
    this.items = [];
    try { this.items = JSON.parse(fs.readFileSync(this.ruta, 'utf8')); } catch (_) { /* primera vez */ }
    this.abiertos = new Map();           // serial -> trabajo en curso
  }

  observar(imp) { imp.on('cambio', () => this.revisar(imp)); }

  revisar(imp) {
    const p = imp.raw, estado = p.gcode_state, serial = imp.c.serial;
    if (!estado) return;
    let t = this.abiertos.get(serial);
    const archivo = p.subtask_name || p.gcode_file || '';

    if (t && archivo && t.archivo && archivo !== t.archivo && ACTIVOS.has(estado)) {   // arrancó otro trabajo sin pasar por IDLE
      this.cerrar(imp, t, 'cancelada'); t = null;
    }
    if (!t && ACTIVOS.has(estado)) {
      t = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), serial, impresora: imp.c.nombre,
        archivo, inicio: Date.now(), fin: null, resultado: 'en curso', capas: null, progreso: 0, filamentos: [],
        parcial: (p.mc_percent || 0) > 2 };      // ya venía imprimiendo cuando empezamos a mirar
      this.abiertos.set(serial, t);
    }
    if (!t) return;

    if (archivo) t.archivo = archivo;
    if (p.total_layer_num) t.capas = Number(p.total_layer_num);
    if (p.mc_percent != null) t.progreso = Number(p.mc_percent);
    const b = imp.bandejaActual();
    if (b && !t.filamentos.some((f) => f.tipo === b.tipo && f.color === b.color)) t.filamentos.push({ tipo: b.tipo, color: b.color });

    if (estado === 'FINISH') this.cerrar(imp, t, 'terminada');
    else if (estado === 'FAILED') this.cerrar(imp, t, 'falló');
    else if (estado === 'IDLE') this.cerrar(imp, t, t.progreso >= 99 ? 'terminada' : 'cancelada');
  }

  cerrar(imp, t, resultado) {
    this.abiertos.delete(t.serial);
    t.fin = Date.now();
    t.resultado = resultado;
    t.minutos = Math.round((t.fin - t.inicio) / 60000);
    if (t.minutos < 1 && t.progreso < 5) return;          // arranque cancelado al instante: no cuenta
    this.items.push(t);
    if (this.items.length > MAX) this.items.splice(0, this.items.length - MAX);
    this.guardar();
  }

  guardar() {
    try {
      const tmp = this.ruta + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(this.items));
      fs.renameSync(tmp, this.ruta);
    } catch (e) { console.error('No pude guardar el historial: ' + e.message); }
  }

  // Todos los trabajos (los en curso primero), filtrados. Filtros: desde/hasta (ms), impresora (serial), resultado, q (pieza o material).
  filtrar(f = {}) {
    const abiertos = [...this.abiertos.values()].map((t) => ({ ...t, minutos: Math.round((Date.now() - t.inicio) / 60000) }));
    const q = String(f.q || '').trim().toLowerCase();
    return [...abiertos, ...this.items.slice().reverse()].filter((t) =>
      (!f.desde || t.inicio >= f.desde) && (!f.hasta || t.inicio <= f.hasta) &&
      (!f.impresora || t.serial === f.impresora) && (!f.resultado || t.resultado === f.resultado) &&
      (!q || (t.archivo || '').toLowerCase().includes(q) || (t.filamentos || []).some((x) => (x.tipo || '').toLowerCase().includes(q))));
  }

  impresoras() {                         // las que aparecen en el historial (para el filtro), con su último nombre
    const m = new Map();
    for (const t of this.items) m.set(t.serial, t.impresora);
    for (const t of this.abiertos.values()) m.set(t.serial, t.impresora);
    return [...m].map(([serial, nombre]) => ({ serial, nombre }));
  }

  resumen(items = this.items) {
    const r = {};
    for (const t of items) {
      if (t.resultado === 'en curso') continue;
      const x = r[t.serial] || (r[t.serial] = { impresora: t.impresora, trabajos: 0, horas: 0, terminadas: 0, fallos: 0, canceladas: 0 });
      x.impresora = t.impresora;
      x.trabajos++; x.horas += (t.minutos || 0) / 60;
      if (t.resultado === 'terminada') x.terminadas++;
      else if (t.resultado === 'falló') x.fallos++;
      else if (t.resultado === 'cancelada') x.canceladas++;
    }
    return Object.values(r).map((x) => ({ ...x, horas: Math.round(x.horas * 10) / 10 }));
  }

  csv(items = this.items) {              // separador ";" y BOM: abre bien en Excel en español
    const fecha = (ms) => (ms ? new Date(ms).toLocaleString('es-AR') : '');
    const cel = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const filas = [['Impresora', 'Pieza', 'Inicio', 'Fin', 'Minutos', 'Resultado', 'Capas', 'Material']];
    for (const t of items) {
      filas.push([t.impresora, t.archivo, fecha(t.inicio), fecha(t.fin), t.minutos, t.resultado, t.capas,
        (t.filamentos || []).map((f) => f.tipo).join(' / ')]);
    }
    return '\ufeff' + filas.map((f) => f.map(cel).join(';')).join('\r\n');
  }
}

module.exports = { Historial };
