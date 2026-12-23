'use strict';
// Vista 3D del trabajo en curso: baja el .3mf de la impresora por FTPS (puerto 990, usuario bblp),
// lee la geometría y la imagen de la placa, y se las pasa al panel.
const { Client } = require('basic-ftp');
const AdmZip = require('adm-zip');
const { Writable } = require('stream');

const CARPETAS = ['/', '/cache', '/model', '/sdcard'];
const MAX_BYTES = 120e6;
const MAX_TRIANGULOS = 1.5e6;

function httpError(codigo, mensaje) { const e = new Error(mensaje); e.codigo = codigo; return e; }

/* ---------- lectura del 3MF ---------- */
const attr = (s, n) => { const m = new RegExp(`(?:^|\\s)${n}="([^"]*)"`).exec(s); return m ? m[1] : null; };
const ID = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
const matriz = (s) => { const a = (s || '').trim().split(/\s+/).map(Number); return a.length === 12 && a.every(Number.isFinite) ? a : ID; };
function multiplicar(a, b) {            // primero a, después b (convención de filas del 3MF)
  const r = new Array(12);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  for (let j = 0; j < 3; j++) r[9 + j] = a[9] * b[j] + a[10] * b[3 + j] + a[11] * b[6 + j] + b[9 + j];
  return r;
}

function leerMalla(xml) {
  const vs = [];
  const reV = /<vertex\s[^>]*?x="([^"]+)"[^>]*?y="([^"]+)"[^>]*?z="([^"]+)"/g;
  for (let m; (m = reV.exec(xml));) vs.push(+m[1], +m[2], +m[3]);
  const idx = [];
  const reT = /<triangle\s[^>]*?v1="(\d+)"[^>]*?v2="(\d+)"[^>]*?v3="(\d+)"/g;
  for (let m; (m = reT.exec(xml));) idx.push(+m[1], +m[2], +m[3]);
  const pos = new Float32Array(idx.length * 3);
  for (let i = 0; i < idx.length; i++) {
    const v = idx[i] * 3;
    pos[i * 3] = vs[v]; pos[i * 3 + 1] = vs[v + 1]; pos[i * 3 + 2] = vs[v + 2];
  }
  return pos;
}

function leerObjetos(xml) {
  const objs = new Map();
  const re = /<object\b([^>]*?)(?:\/>|>([\s\S]*?)<\/object>)/g;
  for (let m; (m = re.exec(xml));) {
    const id = attr(m[1], 'id'), cuerpo = m[2] || '';
    const malla = /<mesh>([\s\S]*?)<\/mesh>/.exec(cuerpo);
    if (malla) objs.set(id, { nombre: attr(m[1], 'name'), pos: leerMalla(malla[1]) });
    else objs.set(id, { comps: [...cuerpo.matchAll(/<component\b([^>]*?)\/?>/g)].map((c) => ({
      id: attr(c[1], 'objectid'), ruta: attr(c[1], 'p:path') || attr(c[1], 'path'), m: matriz(attr(c[1], 'transform')) })) });
  }
  return objs;
}

function imagenDe(zip, placa) {
  const nombres = zip.getEntries().map((e) => e.entryName);
  const png = [`Metadata/plate_${placa || 1}.png`, 'Metadata/plate_1.png'].find((n) => nombres.includes(n)) || nombres.find((n) => /^Metadata\/plate_\d+\.png$/.test(n));
  return png ? zip.getEntry(png).getData() : null;
}

function leerModelo(buf, placa) {
  const zip = new AdmZip(buf);
  const imagen = imagenDe(zip, placa);
  try { return { ...leerGeometria(zip, placa), imagen }; }
  catch (e) {                              // sin geometría pero con imagen: se muestra solo la imagen
    if (!imagen) throw e;
    return { objetos: [], bbox: null, imagen, aviso3d: e.message };
  }
}

function leerGeometria(zip, placa) {
  const texto = (n) => { const e = zip.getEntry(String(n).replace(/^\//, '')); return e ? e.getData().toString('utf8') : null; };
  const raiz = texto('3D/3dmodel.model');
  if (!raiz) throw httpError(422, 'El archivo no tiene un modelo 3D (¿es un .3mf de Bambu?).');
  const modelos = new Map([['', leerObjetos(raiz)]]);
  const deRuta = (ruta) => {
    if (!ruta) return modelos.get('');
    if (!modelos.has(ruta)) { const x = texto(ruta); modelos.set(ruta, x ? leerObjetos(x) : new Map()); }
    return modelos.get(ruta);
  };

  // qué objetos van en cada placa (si el archivo lo dice)
  let permitidos = null;
  const cfg = texto('Metadata/model_settings.config');
  if (cfg && placa) {
    for (const pl of cfg.matchAll(/<plate>([\s\S]*?)<\/plate>/g)) {
      const pid = /key="plater_id"\s+value="(\d+)"/.exec(pl[1]);
      if (pid && pid[1] === String(placa)) permitidos = new Set([...pl[1].matchAll(/key="object_id"\s+value="(\d+)"/g)].map((x) => x[1]));
    }
  }

  const objetos = [];
  let triangulos = 0;
  const expandir = (id, M, ruta, nombre, prof) => {
    if (prof > 5) return;
    const o = deRuta(ruta).get(id);
    if (!o) return;
    if (o.pos) {
      triangulos += o.pos.length / 9;
      if (triangulos > MAX_TRIANGULOS) throw httpError(422, 'El modelo es demasiado grande para mostrarlo.');
      const p = new Float32Array(o.pos.length);
      for (let i = 0; i < p.length; i += 3) {
        const x = o.pos[i], y = o.pos[i + 1], z = o.pos[i + 2];
        p[i] = x * M[0] + y * M[3] + z * M[6] + M[9];
        p[i + 1] = x * M[1] + y * M[4] + z * M[7] + M[10];
        p[i + 2] = x * M[2] + y * M[5] + z * M[8] + M[11];
      }
      objetos.push({ nombre: nombre || o.nombre || 'Pieza', pos: p });
    } else for (const c of o.comps) expandir(c.id, multiplicar(c.m, M), c.ruta || ruta, nombre || o.nombre, prof + 1);
  };

  const build = /<build\b[^>]*>([\s\S]*?)<\/build>/.exec(raiz);
  const items = build ? [...build[1].matchAll(/<item\b([^>]*?)\/?>/g)].map((m) => ({ id: attr(m[1], 'objectid'), m: matriz(attr(m[1], 'transform')) })) : [];
  const lista = items.length ? items : [...modelos.get('').keys()].map((id) => ({ id, m: ID }));
  const filtrados = permitidos ? lista.filter((i) => permitidos.has(i.id)) : lista;
  for (const it of (filtrados.length ? filtrados : lista)) expandir(it.id, it.m, '', null, 0);
  if (!objetos.length) throw httpError(422, 'No encontré piezas en el modelo.');

  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const o of objetos) for (let i = 0; i < o.pos.length; i++) {
    const k = i % 3; if (o.pos[i] < min[k]) min[k] = o.pos[i]; if (o.pos[i] > max[k]) max[k] = o.pos[i];
  }
  return { objetos, bbox: [min, max] };
}

/* ---------- acceso a la impresora (FTPS) ---------- */
const ftpReal = {
  async traer(c, sub) {                  // devuelve { nombre, clave, buf } o lanza error
    const cli = new Client(20000);
    try {
      await cli.access({ host: c.ip, port: 990, user: 'bblp', password: c.codigo, secure: 'implicit', secureOptions: { rejectUnauthorized: false } });
      const minus = sub.toLowerCase().replace(/\.(gcode\.)?3mf$/, '');
      const candidatos = [];
      for (const dir of CARPETAS) {
        let lista; try { lista = await cli.list(dir); } catch (_) { continue; }
        for (const f of lista) {
          if (!f.isFile || !/\.3mf$/i.test(f.name)) continue;
          const base = f.name.toLowerCase().replace(/\.(gcode\.)?3mf$/, '');
          const puntos = base === minus ? 2 : base.includes(minus) || minus.includes(base) ? 1 : 0;
          if (puntos) candidatos.push({ ...f, dir: dir === '/' ? '' : dir, puntos });
        }
      }
      candidatos.sort((a, b) => b.puntos - a.puntos || (b.modifiedAt || 0) - (a.modifiedAt || 0));
      const f = candidatos[0];
      if (!f) throw httpError(404, 'No encontré el archivo de esta impresión en la impresora (puede haberse mandado desde la tarjeta SD o haberse borrado).');
      if (f.size > MAX_BYTES) throw httpError(413, 'El archivo es demasiado grande.');
      const clave = `${f.dir}/${f.name}|${f.size}|${f.modifiedAt ? +f.modifiedAt : ''}`;
      return { nombre: f.name, clave, bajar: async () => {
        const trozos = []; let total = 0;
        await cli.downloadTo(new Writable({ write(ch, _e, cb) { total += ch.length; if (total > MAX_BYTES) return cb(new Error('Archivo demasiado grande')); trozos.push(ch); cb(); } }), `${f.dir}/${f.name}`);
        return Buffer.concat(trozos);
      }, cerrar: () => cli.close() };
    } catch (e) { cli.close(); throw e.codigo ? e : httpError(502, 'No pude leer el archivo de la impresora: ' + e.message); }
  },
};

class Modelos {
  constructor(ftp = ftpReal) { this.ftp = ftp; this.cache = new Map(); this.enCurso = new Map(); }

  obtener(imp) {
    const serial = imp.c.serial;
    if (!this.enCurso.has(serial)) {
      const t = this._cargar(imp).finally(() => this.enCurso.delete(serial));
      this.enCurso.set(serial, t);
    }
    return this.enCurso.get(serial);
  }

  async _cargar(imp) {
    const p = imp.raw, sub = p.subtask_name || '';
    if (!imp.conectado) throw httpError(503, 'La impresora no está conectada.');
    if (!sub) throw httpError(404, 'No hay una impresión en curso.');
    const placa = (/plate_(\d+)/.exec(p.gcode_file || '') || [])[1] || null;
    const r = await this.ftp.traer(imp.c, sub);
    try {
      const previo = this.cache.get(imp.c.serial);
      if (previo && previo.clave === r.clave + '|' + placa) { return previo.datos; }
      const buf = await r.bajar();
      const datos = { archivo: r.nombre, placa, ...leerModelo(buf, placa) };
      this.cache.set(imp.c.serial, { clave: r.clave + '|' + placa, datos });
      return datos;
    } catch (e) { throw e.codigo ? e : httpError(502, 'No pude leer el archivo de la impresora: ' + e.message); }
    finally { r.cerrar(); }
  }

  paraNavegador(d) {                     // posiciones en base64 (Float32) para que viaje compacto
    return { archivo: d.archivo, placa: d.placa, bbox: d.bbox, tiene_imagen: !!d.imagen, aviso3d: d.aviso3d || null,
      objetos: d.objetos.map((o) => ({ nombre: o.nombre, pos: Buffer.from(o.pos.buffer, o.pos.byteOffset, o.pos.byteLength).toString('base64') })) };
  }
}

module.exports = { Modelos, leerModelo };
