'use strict';
const EST = { IDLE: 'Libre', RUNNING: 'Imprimiendo', PAUSE: 'Pausada', FINISH: 'Terminada', FAILED: 'Falló', PREPARE: 'Preparando', SLICING: 'Procesando' };
const VEL = { 1: 'Silencioso', 2: 'Estándar', 3: 'Deportivo', 4: 'Ludicrous' };
const LUZ = { chamber_light: 'Luz cámara', work_light: 'Luz cabezal' };
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const v = (x, u = '') => (x == null ? '—' : x + u);
const tiempo = (min) => { if (min == null) return '—'; const h = Math.floor(min / 60); return h ? `${h} h ${min % 60} min` : `${min} min`; };
const fecha = (ms) => (ms ? new Date(ms).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—');

/* ---------- avisos ---------- */
let avisosOn = localStorage.getItem('pia_avisos') === '1';
let audio;
function pintarAvisos() { const b = $('#avisos'); b.textContent = (avisosOn ? '🔔' : '🔕') + ' Sonido'; b.classList.toggle('on', avisosOn); }
$('#avisos').onclick = async () => {
  avisosOn = !avisosOn; localStorage.setItem('pia_avisos', avisosOn ? '1' : '0'); pintarAvisos();
  if (avisosOn) {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission();
    avisar('Sonido activado', 'Vas a oír un sonido y ver una notificación.', 'ok');
  }
};
function pitido() {
  if (!audio) return;
  const o = audio.createOscillator(), g = audio.createGain();
  o.frequency.value = 880; g.gain.value = 0.15; o.connect(g); g.connect(audio.destination);
  o.start(); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.6); o.stop(audio.currentTime + 0.6);
}
function avisar(titulo, texto, tipo = '', discreto = false) {
  const d = document.createElement('div');
  d.className = 'toast ' + tipo; d.innerHTML = `<b>${esc(titulo)}</b><br>${esc(texto)}`;
  $('#toasts').appendChild(d); setTimeout(() => d.remove(), 8000);
  if (!avisosOn || discreto) return;                    // los avisos discretos no suenan ni notifican
  pitido();
  if ('Notification' in window && Notification.permission === 'granted') { try { new Notification(titulo, { body: texto }); } catch (_) { /* celular sin permiso */ } }
}


/* ---------- controles ---------- */
let permiso = 'bloqueado';
fetch('/api/permisos').then((r) => r.json()).then((j) => { permiso = j.control; actualizarControles(); });
const enviar = (serial, cuerpo) => post(`/api/impresoras/${encodeURIComponent(serial)}/comando`, cuerpo);
async function post(url, cuerpo) {
  const pin = sessionStorage.getItem('pia_pin');
  const r = await fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Pin': pin || '' }, body: JSON.stringify(cuerpo),
  });
  if (r.status === 401 || (permiso === 'pin' && !pin)) {
    const nuevo = prompt('PIN para controlar las impresoras:');
    if (nuevo == null) return;
    sessionStorage.setItem('pia_pin', nuevo);
    return post(url, cuerpo);
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) avisar('No se pudo', j.error || 'Error ' + r.status, 'bad');
  return r.ok ? j : false;
}
function actualizarControles() { document.querySelectorAll('.ctl button,.ctl select,[data-k=luces] button').forEach((e) => { e.disabled = permiso === 'bloqueado'; e.title = permiso === 'bloqueado' ? 'Disponible desde la computadora del puente o con un PIN (config.json)' : ''; }); }

/* ---------- tarjetas ---------- */
const cartas = {};
function crearCarta(p) {
  const el = document.createElement('section'); el.className = 'card'; el.dataset.serial = p.serial;
  el.innerHTML = `
  <div class="top"><h2></h2><span class="b" data-k="badge"></span></div>
  <div class="sub" data-k="info"></div>
  <div class="etapa" data-k="etapa"></div>
  <div class="arch" data-k="arch"></div>
  <div class="bar"><i data-k="bar"></i></div>
  <div class="sub" data-k="prog"></div>
  <div class="grid">
    <div class="k"><small>Boquilla</small><b data-k="boq"></b></div>
    <div class="k"><small>Cama</small><b data-k="cama"></b></div>
    <div class="k"><small>Cámara</small><b data-k="camara"></b></div>
    <div class="k"><small>Velocidad</small><b data-k="vel"></b></div>
    <div class="k"><small>Vent. pieza / aux</small><b data-k="vent"></b></div>
    <div class="k"><small>Wi-Fi</small><b data-k="wifi"></b></div>
    <div class="k"><small>Boquilla instalada</small><b data-k="boqtipo"></b></div>
    <div class="k"><small>Origen · Tarjeta SD</small><b data-k="origen"></b></div>
    <div class="k"><small>Firmware</small><b data-k="fw"></b></div>
    <div class="k"><small>Timelapse</small><b data-k="tl"></b></div>
  </div>
  <div class="graf"><small>Temperaturas (últimos 10 min) <span class="leg"><i style="background:#c2562a"></i>boquilla<i style="background:#2a6fc2"></i>cama</span></small>
    <svg viewBox="0 0 300 80" preserveAspectRatio="none" data-k="graf"></svg></div>
  <div class="ctl" data-k="ctl">
    <button data-a="pausar">⏸ Pausar</button>
    <button data-a="reanudar">▶ Reanudar</button>
    <button data-a="cancelar" class="peligro">✖ Cancelar</button>
    <select data-a="velocidad" title="Velocidad de impresión"><option value="">Velocidad…</option>
      ${Object.entries(VEL).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select>
  </div>
  <div class="ctl2">
    <span data-k="luces" style="display:contents"></span>
    <button data-k="camBtn">📷 Ver cámara</button>
    <button data-k="m3dBtn">🧊 Ver modelo 3D</button>
  </div>
  <div class="cam"><div data-k="camBox"></div></div>
  <div class="cam"><div class="m3d" data-k="m3dBox"></div></div>
  <div class="aviso" data-k="aviso"></div>
  <div data-k="ams" style="margin-top:10px"></div>`;
  $('h2', el).textContent = p.nombre;

  el.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const s = p.serial, a = b.dataset.a;
    if (b.dataset.luz) return enviar(s, { accion: 'luz', nodo: b.dataset.luz, modo: b.classList.contains('on') ? 'off' : 'on' });
    if (a === 'cancelar' && !confirm(`¿Cancelar la impresión en ${p.nombre}? No se puede deshacer.`)) return;
    if (a === 'pausar' && !confirm(`¿Pausar la impresión en ${p.nombre}?`)) return;
    if (a) enviar(s, { accion: a });
    if (b.dataset.k === 'm3dBtn') {
      const box = $('[data-k=m3dBox]', el);
      if (el._visor || box.firstChild) { if (el._visor) el._visor.cerrar(); el._visor = null; box.innerHTML = ''; b.textContent = '🧊 Ver modelo 3D'; return; }
      b.textContent = '✖ Ocultar modelo 3D';
      box.innerHTML = '<div class="msg">Leyendo el archivo desde la impresora… (puede tardar unos segundos)</div>';
      try {
        const r = await fetch(`/api/impresoras/${encodeURIComponent(s)}/modelo`);
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || 'Error ' + r.status);
        if (!box.firstChild) return;                       // lo cerraron mientras cargaba
        box.innerHTML = (d.tiene_imagen ? `<img alt="Placa" src="/api/impresoras/${encodeURIComponent(s)}/imagen?t=${Date.now()}">` : '') + '<div class="vista3d" style="margin-top:6px"></div><div class="tip">Arrastrá para girar, rueda o pellizco para acercar. ' + esc(d.archivo) + '</div>';
        if (!d.objetos.length) { $('.tip', box).textContent = 'Imagen de la placa (no pude leer el modelo 3D: ' + (d.aviso3d || 'sin datos') + '). ' + d.archivo; return; }
        const { abrirVisor } = await import('/visor3d.js');
        el._visor = abrirVisor($('.vista3d', box), d);
      } catch (err) { box.innerHTML = `<div class="msg">${esc(err.message)}</div>`; }
      return;
    }
    if (b.dataset.k === 'camBtn') {
      const box = $('[data-k=camBox]', el);
      if (box.firstChild) { box.innerHTML = ''; b.textContent = '📷 Ver cámara'; }
      else { box.innerHTML = `<img alt="Cámara de ${esc(p.nombre)}" src="/camara/${encodeURIComponent(s)}?t=${Date.now()}">`; b.textContent = '✖ Ocultar cámara'; }
    }
  });
  $('select[data-a=velocidad]', el).onchange = (e) => { if (e.target.value) enviar(p.serial, { accion: 'velocidad', valor: e.target.value }); e.target.value = ''; };
  actualizarControles();
  return el;
}
function grafico(temps) {
  if (temps.length < 2) return '';
  const t0 = temps[0][0], t1 = temps[temps.length - 1][0] || t0 + 1;
  const max = Math.max(60, ...temps.map((s) => Math.max(s[1] || 0, s[2] || 0)));
  const X = (t) => ((t - t0) / (t1 - t0 || 1) * 298 + 1).toFixed(1), Y = (y) => (78 - (y || 0) / max * 76).toFixed(1);
  const linea = (i, c) => `<polyline fill="none" stroke="${c}" stroke-width="1.6" points="${temps.map((s) => X(s[0]) + ',' + Y(s[i])).join(' ')}"/>`;
  return `<text x="2" y="9" font-size="9" fill="#9b9a9a">${Math.round(max)}°</text>` + linea(1, '#c2562a') + linea(2, '#2a6fc2');
}
function pintar(p) {
  let el = cartas[p.serial];
  if (!el) { el = cartas[p.serial] = crearCarta(p); $('#vivo').appendChild(el); }
  const set = (k, t) => { const n = $(`[data-k=${k}]`, el); if (n.textContent !== t) n.textContent = t; };
  const html = (k, h) => { const n = $(`[data-k=${k}]`, el); if (n.dataset.h !== h) { n.dataset.h = h; n.innerHTML = h; } };
  el.classList.toggle('off', !p.conectado);
  const badge = $('[data-k=badge]', el);
  badge.className = 'b ' + (!p.conectado ? '' : p.estado === 'RUNNING' ? 'run' : p.estado === 'PAUSE' ? 'pau' : (p.estado === 'FAILED' || p.error) ? 'err' : '');
  badge.textContent = !p.conectado ? 'Sin conexión' : (EST[p.estado] || p.estado || '…');
  set('info', `${p.modelo} · ${p.ip}${p.error_conexion && !p.conectado ? ' · ' + p.error_conexion : ''}`);
  set('arch', p.archivo || '');
  set('etapa', p.conectado && p.etapa && p.estado !== 'IDLE' ? '⚙ ' + p.etapa : '');
  const fin = p.estado === 'RUNNING' && p.minutos_restantes != null ? new Date(Date.now() + p.minutos_restantes * 60000) : null;
  if (fin) set('prog', `${v(p.progreso, '%')} · capa ${v(p.capa)}/${v(p.capas)} · faltan ${tiempo(p.minutos_restantes)} · termina ≈ ${fin.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}`);
  $('[data-k=bar]', el).style.width = (p.progreso || 0) + '%';
  if (!fin) set('prog', `${v(p.progreso, '%')} · capa ${v(p.capa)}/${v(p.capas)} · faltan ${tiempo(p.minutos_restantes)}`);
  set('boq', `${v(p.boquilla, '°')} / ${v(p.boquilla_obj, '°')}`);
  set('cama', `${v(p.cama, '°')} / ${v(p.cama_obj, '°')}`);
  set('camara', v(p.camara, '°'));
  set('vel', VEL[p.velocidad] || '—');
  set('vent', `${v(p.ventiladores.pieza, '%')} / ${v(p.ventiladores.aux, '%')}`);
  set('wifi', v(p.wifi));
  const TIPO_BOQ = { stainless_steel: 'acero inox.', hardened_steel: 'acero templado' };
  set('boqtipo', p.diametro_boquilla ? `${p.diametro_boquilla} mm${p.boquilla_tipo ? ' · ' + (TIPO_BOQ[p.boquilla_tipo] || p.boquilla_tipo) : ''}` : '—');
  set('origen', `${p.origen || '—'} · ${p.sd == null ? '—' : p.sd ? 'con SD' : 'sin SD'}`);
  set('fw', p.firmware && p.firmware.impresora ? p.firmware.impresora : '—');
  set('tl', p.timelapse == null ? '—' : p.timelapse ? 'activado' : 'apagado');
  $('[data-k=graf]', el).innerHTML = grafico(p.temps);
  html('luces', p.luces.map((l) => `<button data-luz="${esc(l.nodo)}" class="${l.modo === 'on' ? 'on' : ''}">💡 ${esc(LUZ[l.nodo] || l.nodo)}</button>`).join(''));
  html('aviso', (p.hms_lista.length ? 'Avisos de la impresora: ' + p.hms_lista.map((h) => `<a href="${esc(h.url)}" target="_blank" rel="noopener">${esc(h.codigo)}</a> <a class="mini" href="${esc(h.url2)}" target="_blank" rel="noopener" title="Si el primer enlace no abre, probá este">otra página</a> <button class="mini" data-silenciar="${esc(h.codigo)}" title="Dejar de avisar por este código">silenciar</button>`).join(' · ') : '')
    + (p.codigo_error ? `<br>Error de impresión: ${esc(p.codigo_error)}` : ''));
  const act = p.bandeja ? p.bandeja.id : null;
  const ext = p.externo ? `<div class="sub">Carrete externo</div><div class="ams"><div class="t ${act === 'ext' ? 'act' : ''}" title="${esc(p.externo.marca)}"><i style="background:${p.externo.color || '#ddd'}"></i>${esc(p.externo.tipo || '—')}<br>${v(p.externo.resto, '%')}</div></div>` : '';
  const sinDatos = !p.ams.length && !p.externo && p.conectado ? '<div class="sub">Sin datos de filamento: cargá el tipo y color en la pantalla de la impresora (Filamento) o desde Bambu Studio.</div>' : '';
  html('ams', ext + sinDatos + p.ams.map((u) => `<div class="sub">AMS ${esc(u.id)} · humedad ${u.humedad_pct != null ? u.humedad_pct + '%' : v(u.humedad) + ' (1 seco – 5 húmedo)'}${u.secado_min ? ' · secando, faltan ' + tiempo(u.secado_min) : ''}${(() => { const f = p.firmware && p.firmware.ams.find((a) => a.nombre === 'ams/' + u.id); return f ? ' · fw ' + esc(f.version) : ''; })()}</div><div class="ams">${u.bandejas.map((t) =>
    `<div class="t ${String(Number(u.id) * 4 + Number(t.id)) === act ? 'act' : ''}" title="${esc(t.marca)}"><i style="background:${t.color || '#ddd'}"></i>${esc(t.tipo || '—')}<br>${v(t.resto, '%')}</div>`).join('')}</div>`).join(''));
  actualizarControles();
}
const es = new EventSource('/events');
es.addEventListener('evento', (e) => { const x = JSON.parse(e.data); avisar(x.titulo, x.texto, x.tipo, !!x.discreto); });
es.onmessage = (e) => {
  const l = JSON.parse(e.data); if ($('#vivo .vacio')) $('#vivo').innerHTML = '';
  const vivas = new Set(l.map((p) => p.serial));
  for (const k of Object.keys(cartas)) if (!vivas.has(k)) { if (cartas[k]._visor) cartas[k]._visor.cerrar(); cartas[k].remove(); delete cartas[k]; }
  l.forEach(pintar);
};

/* ---------- notificaciones ---------- */
async function cargarNotif() {
  const [l, ver] = await Promise.all([fetch('/api/eventos').then((r) => r.json()), fetch('/api/version').then((r) => r.json())]);
  const IC = { ok: '✅', bad: '🔴', warn: '🟠', info: 'ℹ️' };
  $('#notif').innerHTML = `<div class="bar2"><span class="sub">Se registran aunque el panel esté cerrado. El puente arrancó el ${fecha(ver.inicio)}; las filas atenuadas son <b>anteriores</b> a ese arranque.</span><button class="chip" style="background:var(--m)" id="borrarAvisos">Borrar historial</button></div>
    ${ver.ignorar_hms.length ? `<div class="sub">Códigos silenciados: ${ver.ignorar_hms.map((c) => `${esc(c)} <button class="mini" data-restaurar="${esc(c)}">volver a avisar</button>`).join(' · ')}</div>` : '<div class="sub">No hay códigos silenciados.</div>'}
    <div class="tabla">${l.length ? `<table><tr><th></th><th>Cuándo</th><th>Impresora</th><th>Aviso</th></tr>${l.map((e) =>
      `<tr${e.t < ver.inicio ? ' class="viejo"' : ''}><td>${IC[e.tipo] || ''}</td><td>${fecha(e.t)}</td><td>${esc(e.impresora)}</td><td class="p"><b>${esc(e.titulo.replace(/^[^:]*:\s*/, ''))}</b>${e.texto ? '<br>' + esc(e.texto) : ''}${(e.texto.match(CODIGO_HMS) || []).filter((c, i, a) => a.indexOf(c) === i).map((c) => ` <button class="mini" data-silenciar="${c}">silenciar ${c}</button>`).join('')}</td></tr>`).join('')}</table>` : '<p class="vacio" style="padding:16px">Todavía no hubo avisos.</p>'}</div>`;
}

const CODIGO_HMS = /[0-9a-f]{4}_[0-9a-f]{4}_[0-9a-f]{4}_[0-9a-f]{4}/g;
document.addEventListener('click', async (ev) => {
  const t = ev.target;
  if (t.dataset && (t.dataset.silenciar || t.dataset.restaurar)) {
    const c = t.dataset.silenciar || t.dataset.restaurar;
    if (t.dataset.silenciar && !confirm(`¿Dejar de avisar por ${c}? Solo silenciá códigos que la impresora no muestra en su pantalla.`)) return;
    if (await post(t.dataset.silenciar ? '/api/hms/silenciar' : '/api/hms/restaurar', { codigo: c })) { avisar(t.dataset.silenciar ? 'Código silenciado' : 'Código restaurado', c, 'ok'); if (!$('#notif').hidden) cargarNotif(); }
    return;
  }
  if (ev.target.id !== 'borrarAvisos' || !confirm('¿Borrar todo el historial de avisos?')) return;
  if (await post('/api/eventos/borrar', {})) cargarNotif();
});

/* ---------- historial (con filtros) ---------- */
let timerHist, histArmado = false;
const FILT_KEY = 'pia_hist_filtros';
function armarHist() {
  histArmado = true;
  $('#hist').innerHTML = `
  <div class="filtros">
    <label>Período <select id="hfPer"><option value="todo">Todo</option><option value="hoy">Hoy</option><option value="7">Últimos 7 días</option><option value="30">Últimos 30 días</option><option value="mes">Este mes</option><option value="rango">Elegir fechas…</option></select></label>
    <span id="hfRango" hidden><label>Desde <input type="date" id="hfDesde"></label> <label>Hasta <input type="date" id="hfHasta"></label></span>
    <label>Impresora <select id="hfImp"><option value="">Todas</option></select></label>
    <label>Resultado <select id="hfResultado"><option value="">Todos</option><option value="terminada">Terminadas</option><option value="falló">Fallidas</option><option value="cancelada">Canceladas</option><option value="en curso">En curso</option></select></label>
    <label class="busca">Buscar <input type="search" id="hfQ" placeholder="Pieza o material…"></label>
    <button class="chip" id="hfLimpiar" style="background:var(--m)">Limpiar</button>
  </div>
  <div class="bar2"><span class="sub" id="hfCuenta"></span><a id="hfCsv" href="/api/historial.csv">⬇ Descargar para Excel</a></div>
  <div id="hRes"></div>`;
  try { const g = JSON.parse(localStorage.getItem(FILT_KEY) || '{}'); for (const [id, v] of Object.entries(g)) { const e = $('#' + id); if (e) e.value = v; } } catch (_) { /* filtros guardados dañados */ }
  $('#hfRango').hidden = $('#hfPer').value !== 'rango';
  let t;
  for (const id of ['hfPer', 'hfDesde', 'hfHasta', 'hfImp', 'hfResultado']) $('#' + id).onchange = () => { $('#hfRango').hidden = $('#hfPer').value !== 'rango'; cargarHist(); };
  $('#hfQ').oninput = () => { clearTimeout(t); t = setTimeout(cargarHist, 250); };
  $('#hfLimpiar').onclick = () => { for (const id of ['hfPer', 'hfDesde', 'hfHasta', 'hfImp', 'hfResultado', 'hfQ']) $('#' + id).value = id === 'hfPer' ? 'todo' : ''; $('#hfRango').hidden = true; cargarHist(); };
}
function paramsHist() {
  const per = $('#hfPer').value, hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const atras = (n) => { const d = new Date(hoy); d.setDate(d.getDate() - n); return d.getTime(); };
  const q = new URLSearchParams();
  if (per === 'hoy') q.set('desde', hoy.getTime());
  else if (per === '7') q.set('desde', atras(6));
  else if (per === '30') q.set('desde', atras(29));
  else if (per === 'mes') q.set('desde', new Date(hoy.getFullYear(), hoy.getMonth(), 1).getTime());
  else if (per === 'rango') {
    if ($('#hfDesde').value) q.set('desde', new Date($('#hfDesde').value + 'T00:00:00').getTime());
    if ($('#hfHasta').value) q.set('hasta', new Date($('#hfHasta').value + 'T23:59:59.999').getTime());
  }
  if ($('#hfImp').value) q.set('impresora', $('#hfImp').value);
  if ($('#hfResultado').value) q.set('resultado', $('#hfResultado').value);
  if ($('#hfQ').value.trim()) q.set('q', $('#hfQ').value.trim());
  return q;
}
async function cargarHist() {
  if (!histArmado) armarHist();
  const q = paramsHist();
  const j = await (await fetch('/api/historial?' + q)).json();
  const guardar = {}; for (const id of ['hfPer', 'hfDesde', 'hfHasta', 'hfImp', 'hfResultado', 'hfQ']) guardar[id] = $('#' + id).value;
  localStorage.setItem(FILT_KEY, JSON.stringify(guardar));
  const sel = $('#hfImp'), opciones = '<option value="">Todas</option>' + j.impresoras.map((i) => `<option value="${esc(i.serial)}">${esc(i.nombre)}</option>`).join('');
  if (sel.dataset.o !== opciones) { const v0 = sel.value; sel.innerHTML = opciones; sel.dataset.o = opciones; sel.value = v0; }
  $('#hfCsv').href = '/api/historial.csv?' + q;
  const hay = [...q.keys()].length > 0;
  $('#hfCuenta').textContent = `${j.total} impresión(es)${hay ? ' con estos filtros' : ''}` + (j.total > j.items.length ? ` · se muestran las ${j.items.length} más recientes (el Excel trae todas)` : '') + '. * = ya venía imprimiendo al empezar a mirar.';
  const tot = j.resumen.reduce((a, r) => ({ trabajos: a.trabajos + r.trabajos, horas: a.horas + r.horas, terminadas: a.terminadas + r.terminadas, fallos: a.fallos + r.fallos, canceladas: a.canceladas + r.canceladas }), { trabajos: 0, horas: 0, terminadas: 0, fallos: 0, canceladas: 0 });
  const tarjeta = (n, r) => `<div class="card"><h2>${esc(n)}</h2><div class="grid"><div class="k"><small>Impresiones</small><b>${r.trabajos}</b></div><div class="k"><small>Horas</small><b>${Math.round(r.horas * 10) / 10}</b></div>
    <div class="k"><small>Terminadas</small><b>${r.terminadas}</b></div><div class="k"><small>Fallos / canceladas</small><b>${r.fallos} / ${r.canceladas}</b></div></div></div>`;
  const res = (j.resumen.length > 1 ? tarjeta('Total', tot) : '') + j.resumen.map((r) => tarjeta(r.impresora, r)).join('');
  const filas = j.items.map((t) => `<tr><td>${esc(t.impresora)}</td><td class="p">${esc(t.archivo || '—')}</td><td>${fecha(t.inicio)}</td><td>${tiempo(t.minutos)}</td>
    <td class="r-${esc(t.resultado)}">${esc(t.resultado)}${t.parcial ? ' *' : ''}</td><td>${(t.filamentos || []).map((f) => `<span class="dot" style="background:${f.color || '#ddd'}"></span>${esc(f.tipo)}`).join(' ')}</td></tr>`).join('');
  $('#hRes').innerHTML = `<div class="res">${res}</div><div class="tabla">${j.items.length ? `<table><tr><th>Impresora</th><th>Pieza</th><th>Inicio</th><th>Duración</th><th>Resultado</th><th>Material</th></tr>${filas}</table>` : `<p class="vacio" style="padding:16px">${hay ? 'No hay impresiones con estos filtros.' : 'Todavía no hay impresiones registradas.'}</p>`}</div>`;
}

/* ---------- configuración de impresoras ---------- */
const MODELOS = ['P1S', 'A1', 'A1 mini', 'P1P', 'X1C', 'X1E', 'H2D'];
function filaConf(p = {}) {
  const nueva = !p.serial;
  return `<section class="card conf" data-orig="${esc(p.serial || '')}">
    <div class="top"><h2>${esc(p.nombre || 'Impresora nueva')}</h2><button class="mini peligro" data-c="quitar">Quitar</button></div>
    <div class="form">
      <label>Nombre<input data-f="nombre" value="${esc(p.nombre || '')}" maxlength="30" placeholder="Ej: P1S"></label>
      <label>Modelo<input data-f="modelo" list="modelos" value="${esc(p.modelo || '')}" placeholder="Ej: A1"></label>
      <label>IP<input data-f="ip" value="${esc(p.ip || '')}" inputmode="decimal" placeholder="192.168.0.50"></label>
      <label>Número de serie<input data-f="serial" value="${esc(p.serial || '')}" autocapitalize="characters" placeholder="Configuración → Dispositivo"></label>
      <label>Código de acceso<input data-f="codigo" type="password" autocomplete="new-password" placeholder="${nueva ? 'Configuración → WLAN' : 'Sin cambios (dejalo vacío para conservarlo)'}"></label>
    </div>
    <div class="ctl2"><button data-c="probar">🔌 Probar conexión</button><span class="msgp" data-k="prueba"></span></div>
  </section>`;
}
function datosFila(f) {
  const g = (k) => $(`[data-f=${k}]`, f).value.trim();
  return { serial_original: f.dataset.orig, nombre: g('nombre'), modelo: g('modelo'), ip: g('ip'), serial: g('serial').toUpperCase(), codigo: $('[data-f=codigo]', f).value };
}
async function cargarConf() {
  const j = await (await fetch('/api/config/impresoras')).json();
  const bloq = j.control === 'bloqueado';
  $('#conf').innerHTML = `
  <datalist id="modelos">${MODELOS.map((m) => `<option value="${m}">`).join('')}</datalist>
  <div class="aviso-conf">${bloq ? '🔒 Para cambiar la configuración tenés que abrir el panel en la computadora donde corre el puente, o poner un "pin" en config.json.'
    : j.control === 'pin' ? '🔑 Al guardar o probar te va a pedir el PIN.' : 'Los cambios se aplican al instante, sin reiniciar el puente. Antes de guardar se hace una copia de seguridad de config.json (config.json.bak).'}</div>
  <div id="confLista">${j.impresoras.map(filaConf).join('')}</div>
  <div class="ctl2" style="margin:12px 0"><button data-c="agregar">＋ Agregar impresora</button><button data-c="guardar" style="background:var(--m);color:#fff">Guardar cambios</button></div>
  <p class="sub">Dónde encontrar los datos: en la pantalla de cada impresora, <b>Configuración → WLAN</b> (IP y código de acceso) y <b>Configuración → Dispositivo</b> (número de serie). Hace falta el modo LAN activado. El puerto y el PIN del panel se cambian en <code>config.json</code> y necesitan reiniciar el puente.</p>`;
  if (bloq) $('#conf').querySelectorAll('input,button').forEach((e) => { e.disabled = true; });
}
document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('#conf button[data-c]'); if (!b) return;
  const f = b.closest('.conf'), acc = b.dataset.c;
  if (acc === 'agregar') { $('#confLista').insertAdjacentHTML('beforeend', filaConf()); return; }
  if (acc === 'quitar') { if (confirm('¿Quitar esta impresora del panel? (No se borra su historial.)')) f.remove(); return; }
  if (acc === 'probar') {
    const msg = $('[data-k=prueba]', f); msg.className = 'msgp'; msg.textContent = 'Probando… (puede tardar unos segundos)'; b.disabled = true;
    const j = await post('/api/config/probar', datosFila(f));
    b.disabled = false;
    if (!j) { msg.textContent = ''; return; }
    msg.className = 'msgp ' + (j.ok ? 'ok' : 'mal'); msg.textContent = (j.ok ? '✅ ' : '❌ ') + j.mensaje + (j.ok && j.estado ? ` (estado: ${EST[j.estado] || j.estado})` : '');
    return;
  }
  if (acc === 'guardar') {
    const filas = [...document.querySelectorAll('#confLista .conf')].map(datosFila);
    if (!filas.length) return avisar('No se pudo', 'Tiene que quedar al menos una impresora.', 'bad');
    if (await post('/api/config/impresoras', { impresoras: filas })) { avisar('Configuración guardada', 'Los cambios ya están aplicados.', 'ok'); cargarConf(); }
  }
});

/* ---------- pestañas ---------- */
document.querySelectorAll('.tab').forEach((b) => b.onclick = () => {
  document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('on', x === b));
  const t = b.dataset.tab;
  for (const id of ['vivo', 'hist', 'notif', 'conf']) $('#' + id).hidden = id !== t;
  clearInterval(timerHist);
  if (t === 'hist') { cargarHist(); timerHist = setInterval(cargarHist, 30000); }
  if (t === 'notif') { cargarNotif(); timerHist = setInterval(cargarNotif, 15000); }
  if (t === 'conf') cargarConf();
});
pintarAvisos();

fetch('/api/version').then((r) => r.json()).then((j) => { const f = $('footer'); if (f) f.textContent += ' · puente v' + j.version + ' (arrancó ' + fecha(j.inicio) + ')' + (j.ignorar_hms.length ? ' · silenciados: ' + j.ignorar_hms.length : ''); }).catch(() => {});

/* ---------- instalar como app ---------- */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
const yaInstalada = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
let ofertaInstalar = null;
const btnInst = $('#instalar');
if (!yaInstalada()) btnInst.hidden = false;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ofertaInstalar = e; });
window.addEventListener('appinstalled', () => { btnInst.hidden = true; avisar('App instalada', 'Ya podés abrirla desde su ícono.', 'ok'); });
btnInst.onclick = async () => {
  if (ofertaInstalar) { ofertaInstalar.prompt(); await ofertaInstalar.userChoice; ofertaInstalar = null; return; }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  alert(ios
    ? 'En iPhone/iPad: tocá el botón Compartir (el cuadrado con la flecha) y elegí "Agregar a pantalla de inicio".'
    : window.isSecureContext
      ? 'Abrí el menú del navegador (⋮ o ⋯) y elegí "Instalar app" o "Agregar a pantalla de inicio".'
      : 'Este navegador solo deja instalar desde la dirección http://localhost:3000 (en la computadora del puente). Desde el celular, abrí el menú del navegador y elegí "Agregar a pantalla de inicio": crea un acceso directo.');
};
