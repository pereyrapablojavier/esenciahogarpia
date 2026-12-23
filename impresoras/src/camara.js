'use strict';
// Cámara de la P1S/A1 (puerto 6000, TLS): llegan fotos JPEG una tras otra. Se reparten a quien mire.
const tls = require('tls');

class Camara {
  constructor(cfg) {
    this.c = cfg;
    this.oyentes = new Set();
    this.sock = null;
    this.reintento = null;
  }

  suscribir(fn) {
    this.oyentes.add(fn);
    if (!this.sock && !this.reintento) this._conectar();
    return () => {
      this.oyentes.delete(fn);
      if (!this.oyentes.size) this._parar();
    };
  }

  _parar() {
    clearTimeout(this.reintento); this.reintento = null;
    if (this.sock) { this.sock.destroy(); this.sock = null; }
  }

  _conectar() {
    const sock = this.sock = tls.connect({ host: this.c.ip, port: 6000, rejectUnauthorized: false }, () => {
      const auth = Buffer.alloc(80);                   // 0x40, 0x3000, 0, 0, usuario(32), código(32)
      auth.writeUInt32LE(0x40, 0); auth.writeUInt32LE(0x3000, 4);
      auth.write('bblp', 16, 'ascii'); auth.write(this.c.codigo, 48, 'ascii');
      sock.write(auth);
    });
    let buf = Buffer.alloc(0), falta = 0;
    sock.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      for (;;) {
        if (!falta) {
          if (buf.length < 16) return;
          falta = buf.readUInt32LE(0); buf = buf.subarray(16);
          if (falta <= 0 || falta > 5e6) { sock.destroy(); return; }
        }
        if (buf.length < falta) return;
        const jpg = buf.subarray(0, falta); buf = buf.subarray(falta); falta = 0;
        if (jpg[0] === 0xff && jpg[1] === 0xd8) for (const fn of this.oyentes) fn(jpg);
      }
    });
    const caida = () => {
      if (this.sock !== sock) return;
      this.sock = null;
      if (this.oyentes.size) this.reintento = setTimeout(() => { this.reintento = null; if (this.oyentes.size) this._conectar(); }, 5000);
    };
    sock.on('error', () => {});
    sock.on('close', caida);
  }
}

module.exports = { Camara };
