'use strict';
// El conjunto de impresoras en marcha. Permite agregar, cambiar y quitar con el puente encendido.
const EventEmitter = require('events');
const { Impresora } = require('./impresora');
const { Camara } = require('./camara');

class Flota extends EventEmitter {
  constructor({ ignorarHms, historial, eventos }) {
    super();
    this.ignorarHms = ignorarHms;           // lista compartida (se modifica desde el panel)
    this.historial = historial;
    this.eventos = eventos;
    this.imps = new Map();                  // serial -> Impresora
    this.cams = new Map();                  // serial -> Camara
  }

  _alta(c) {
    const imp = new Impresora({ ...c, ignorarHms: this.ignorarHms });
    this.historial.observar(imp);
    this.eventos.observar(imp);
    imp.on('cambio', () => this.emit('cambio'));
    this.imps.set(c.serial, imp);
    this.cams.set(c.serial, new Camara(c));
    imp.iniciar();
  }

  _baja(serial) {
    const imp = this.imps.get(serial);
    if (imp) imp.detener();
    const cam = this.cams.get(serial);
    if (cam) cam._parar();
    this.imps.delete(serial); this.cams.delete(serial);
    this.eventos.olvidar(serial);
  }

  iniciar(lista) { lista.forEach((c) => this._alta(c)); }

  lista() { return [...this.imps.values()]; }
  get(serial) { return this.imps.get(serial); }
  camara(serial) { return this.cams.get(serial); }
  configuracion() { return this.lista().map((i) => ({ nombre: i.c.nombre, modelo: i.c.modelo || '', ip: i.c.ip, serial: i.c.serial, codigo: i.c.codigo })); }

  // Deja la flota igual a "nueva": da de alta lo nuevo, de baja lo que ya no está y reinicia lo que cambió de conexión.
  aplicar(nueva) {
    const seriales = new Set(nueva.map((c) => c.serial));
    for (const s of [...this.imps.keys()]) if (!seriales.has(s)) this._baja(s);
    for (const c of nueva) {
      const imp = this.imps.get(c.serial);
      if (!imp) { this._alta(c); continue; }
      if (imp.c.ip !== c.ip || imp.c.codigo !== c.codigo) { this._baja(c.serial); this._alta(c); }
      else { imp.c.nombre = c.nombre; imp.c.modelo = c.modelo; this.cams.get(c.serial).c.nombre = c.nombre; }
    }
    this.emit('cambio');
  }
}

module.exports = { Flota };
