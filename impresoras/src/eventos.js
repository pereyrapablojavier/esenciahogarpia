'use strict';
// Detecta eventos de cada impresora (terminó, falló, pausa, aviso, filamento bajo...) y los guarda.
// Se registran aunque no haya ningún panel abierto.
const fs = require('fs');
const path = require('path');
const EventEmitter = require('events');

const MAX = 500;
const activo = (e) => e === 'RUNNING' || e === 'PAUSE';

class Eventos extends EventEmitter {
  constructor(carpeta) {
    super();
    this.ruta = path.join(carpeta, 'eventos.json');
    fs.mkdirSync(carpeta, { recursive: true });
    this.items = [];
    try { this.items = JSON.parse(fs.readFileSync(this.ruta, 'utf8')); } catch (_) { /* primera vez */ }
    this.prev = new Map();
    this.filBajo = new Set();
    this.ultHms = new Map();              // serial+código -> última vez que se avisó
  }

  olvidar(serial) { this.prev.delete(serial); }       // al reiniciar la conexión de una impresora por un cambio de configuración

  observar(imp) { imp.on('cambio', () => this.revisar(imp)); }

  revisar(imp) {
    const p = imp.vista(), a = this.prev.get(p.serial);
    this.prev.set(p.serial, { estado: p.estado, hms: p.hms, codigos: p.hms_lista.map((h) => h.codigo), error: p.error, conectado: p.conectado, vistaOk: a ? a.vistaOk || p.estado != null : p.estado != null });
    if (!a) return;
    const n = p.nombre;

    if (a.estado && p.estado && a.estado !== p.estado) {      // sin evento por el primer dato tras conectar
      if (p.estado === 'FINISH' && activo(a.estado)) this.nuevo(p, 'ok', `${n}: terminó`, p.archivo || 'Impresión finalizada');
      else if (p.estado === 'FAILED') this.nuevo(p, 'bad', `${n}: falló`, p.archivo || 'La impresión falló');
      else if (p.estado === 'PAUSE') this.nuevo(p, 'warn', `${n}: pausada`, p.etapa || p.archivo || '');
      else if (p.estado === 'RUNNING' && !activo(a.estado)) this.nuevo(p, 'info', `${n}: empezó a imprimir`, p.archivo || '');
      else if (p.estado === 'RUNNING' && a.estado === 'PAUSE') this.nuevo(p, 'info', `${n}: reanudó`, p.archivo || '');
    }
    // aviso de la impresora: solo por códigos nuevos, y un mismo código no vuelve a avisar en 30 minutos
    const nuevos = p.hms_lista.map((h) => h.codigo).filter((c) => !(a.codigos || []).includes(c) && Date.now() - (this.ultHms.get(p.serial + c) || 0) > 30 * 60000);
    const errorNuevo = p.error && p.error !== a.error;
    if (a.estado && (nuevos.length || errorNuevo)) {
      nuevos.forEach((c) => this.ultHms.set(p.serial + c, Date.now()));
      this.nuevo(p, 'warn', `${n}: aviso de la impresora`, [nuevos.join(', '), errorNuevo && p.codigo_error && 'error ' + p.codigo_error].filter(Boolean).join(' · ') || 'Revisá la pantalla de la impresora.', { discreto: !errorNuevo });
    }
    if (a.conectado && !p.conectado) this.nuevo(p, activo(a.estado) ? 'bad' : 'warn', `${n}: sin conexión`, activo(a.estado) ? 'Se perdió la conexión mientras imprimía.' : 'Se perdió la conexión.');
    else if (!a.conectado && p.conectado && a.vistaOk) this.nuevo(p, 'info', `${n}: conexión recuperada`, '');

    const b = p.bandeja, clave = b && p.serial + b.id;
    if (p.estado === 'RUNNING' && b && b.resto != null && b.resto <= 10 && !this.filBajo.has(clave)) {
      this.filBajo.add(clave); this.nuevo(p, 'warn', `${n}: poco filamento`, `Queda ${b.resto}% de ${b.tipo || 'la bobina en uso'}.`);
    } else if (b && b.resto != null && b.resto > 10) this.filBajo.delete(clave);
  }

  nuevo(p, tipo, titulo, texto, extra = {}) {
    const e = { t: Date.now(), serial: p.serial, impresora: p.nombre, tipo, titulo, texto, ...extra };
    this.items.push(e);
    if (this.items.length > MAX) this.items.splice(0, this.items.length - MAX);
    try { const tmp = this.ruta + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(this.items)); fs.renameSync(tmp, this.ruta); }
    catch (err) { console.error('No pude guardar los eventos: ' + err.message); }
    this.emit('evento', e);
  }

  borrar() {
    this.items = [];
    try { fs.writeFileSync(this.ruta, '[]'); } catch (err) { console.error('No pude vaciar los eventos: ' + err.message); }
  }

  listar(limite = 200) { return this.items.slice(-limite).reverse(); }
}

module.exports = { Eventos };
