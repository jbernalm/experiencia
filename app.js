// Experiencia · pantallas, navegación, editores, estadísticas y ajustes
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const M = Modelo;
const clonar = o => JSON.parse(JSON.stringify(o));
const num = v => { const s = String(v ?? '').trim().replace(',', '.'); if (s === '') return ''; const n = Number(s); return isFinite(n) ? n : ''; };
const numTxt = v => (v === '' || v === undefined || v === null ? '' : String(v).replace('.', ','));

function leerAjustes() { try { return JSON.parse(localStorage.getItem('experiencia-ajustes')) || {}; } catch (e) { return {}; } }

const App = {
  ajustes: Object.assign({ tema: 'auto', url: '', clave: '', auto: true, ultimaSync: 0 }, leerAjustes()),
  guardarAjustes() { localStorage.setItem('experiencia-ajustes', JSON.stringify(this.ajustes)); },
  aviso
};

// ---------- estado de la interfaz ----------
const E = {
  mes: null, dia: M.hoy(),
  filtroLista: 'todos', busca: '', limiteLista: 200,
  filtroPend: 'todos', listaEstado: 'proceso',
  anio: new Date().getFullYear(),
  edit: null, editOriginal: '', editModo: 'registro', esNuevo: false, imgsNuevas: [], imgInicial: null,
  tipoEdit: null, tipoOriginal: '', tipoNuevo: false
};

// ---------- avisos y diálogos ----------
let tAviso = null;
function aviso(texto, ms = 3500) {
  const a = $('#aviso');
  a.textContent = texto;
  a.classList.add('ver');
  clearTimeout(tAviso);
  tAviso = setTimeout(() => a.classList.remove('ver'), ms);
}

// Diálogo inferior. Se cierra con sus botones [data-r], tocando fuera o con «atrás».
let modalActual = null;
function modal(html) {
  return new Promise(res => {
    const caja = $('#modal .modal-caja');
    caja.innerHTML = html;
    $('#modal').hidden = false;
    modalActual = { res, caja, resultado: null };
    history.pushState({ modal: 1 }, '');
    Imagenes.pintar(caja);
  });
}
function cerrarModal(v) {
  if (!modalActual || modalActual.resultado) return;
  const datos = {};
  $$('[name]', modalActual.caja).forEach(i => { datos[i.name] = i.type === 'checkbox' ? i.checked : i.value; });
  modalActual.resultado = { v, datos };
  history.back();
}
function confirmar(titulo, texto, si = 'Sí', clase = 'primario') {
  return modal(`<h3>${titulo}</h3>${texto ? `<p>${texto}</p>` : ''}<div class="modal-botones"><button class="btn" data-r="no">Cancelar</button><button class="btn ${clase}" data-r="si">${si}</button></div>`)
    .then(r => r.v === 'si');
}

// ---------- navegación ----------
const PANT = {
  calendario: { titulo: () => 'Experiencia', pintar: pintarCalendario },
  lista: { titulo: () => 'Registros', pintar: pintarLista },
  pendientes: { titulo: () => (E.listaEstado === 'proceso' ? 'En proceso' : 'Pendientes'), pintar: pintarPendientes },
  estadisticas: { titulo: () => 'Estadísticas', pintar: pintarEstadisticas },
  ajustes: { titulo: () => 'Ajustes', pintar: pintarAjustes },
  editor: { titulo: tituloEditor, pintar: pintarEditor, guarda: 'editor' },
  entreno: { titulo: tituloEditor, pintar: pintarEntreno, guarda: 'editor' },
  tipos: { titulo: () => 'Tipos de registro', pintar: pintarTipos },
  tipo: { titulo: () => (E.tipoNuevo ? 'Nuevo tipo' : (E.tipoEdit && E.tipoEdit.nombre) || 'Tipo'), pintar: pintarTipo, guarda: 'tipo' },
  ayuda: { titulo: () => 'Ayuda', pintar: () => {} }
};
let pila = ['calendario'];
let saltarGuarda = false;

function mostrar() {
  const p = pila[pila.length - 1];
  $$('.pantalla').forEach(s => { s.hidden = s.id !== 'p-' + p; });
  const def = PANT[p];
  $('#b-atras').hidden = pila.length < 2;
  document.body.classList.toggle('sin-nav', pila.length > 1);
  $$('#nav button').forEach(b => b.classList.toggle('activo', b.dataset.tab === pila[0]));
  def.pintar();
  $('#titulo').textContent = def.titulo();
}
function irA(p) {
  pila.push(p);
  history.pushState({ n: pila.length }, '');
  mostrar();
  window.scrollTo(0, 0);
}
function irTab(t) {
  if (pila.length > 1) return;
  pila = [t];
  mostrar();
  window.scrollTo(0, 0);
}

window.addEventListener('popstate', async () => {
  if (modalActual) {
    const { res, resultado } = modalActual;
    modalActual = null;
    $('#modal').hidden = true;
    res(resultado || { v: null, datos: {} });
    return;
  }
  const p = pila[pila.length - 1];
  const g = GUARDAS[PANT[p].guarda];
  if (g && !saltarGuarda && g.hayCambios()) {
    history.pushState({ n: pila.length }, '');
    if (await g.preguntar()) { saltarGuarda = true; history.back(); }
    return;
  }
  saltarGuarda = false;
  if (pila.length > 1) {
    pila.pop();
    if (g) g.alSalir();
    mostrar();
  }
});

const GUARDAS = {
  editor: {
    hayCambios: () => !!E.edit && JSON.stringify(E.edit) !== E.editOriginal,
    async preguntar() {
      const r = await modal(`<h3>¿Guardar los cambios?</h3><div class="modal-botones"><button class="btn" data-r="descartar">Descartar</button><button class="btn primario" data-r="guardar">Guardar</button></div>`);
      if (r.v === 'guardar') return guardarEdicion();
      return r.v === 'descartar';
    },
    alSalir() {
      const ids = [...E.imgsNuevas, E.imgInicial].filter(Boolean);
      E.imgsNuevas = [];
      ids.forEach(id => DB.soltarImagen(id).then(() => { if (!DB.todos().some(o => o.imagen === id)) Imagenes.olvidar(id); }));
      E.edit = null;
      $('#p-editor').innerHTML = '';
      $('#p-entreno').innerHTML = '';
    }
  },
  tipo: {
    hayCambios: () => !!E.tipoEdit && JSON.stringify(E.tipoEdit) !== E.tipoOriginal,
    async preguntar() {
      const r = await modal(`<h3>¿Guardar los cambios del tipo?</h3><div class="modal-botones"><button class="btn" data-r="descartar">Descartar</button><button class="btn primario" data-r="guardar">Guardar</button></div>`);
      if (r.v === 'guardar') return guardarTipo();
      return r.v === 'descartar';
    },
    alSalir() { E.tipoEdit = null; }
  }
};

function salirSinGuardar() { saltarGuarda = true; history.back(); }

// ---------- tarjetas ----------
function miniHtml(o) {
  const c = M.color(o);
  return o.imagen
    ? `<div class="mini con-img" style="--c:${c}"><img data-img="${o.imagen}" alt=""></div>`
    : `<div class="mini" style="--c:${c}">${M.icono(o)}</div>`;
}
function tarjeta(o, { fecha = false, lado = '', attr = `data-abrir="${o.id}"` } = {}) {
  const c = M.color(o);
  const e = M.estrellas(o);
  const sub = M.subtitulo(o);
  return `<div class="tarjeta" ${attr}>${miniHtml(o)}<div class="txt">
    <div class="t1">${esc(M.titulo(o))}</div>
    ${sub ? `<div class="t2">${esc(sub)}</div>` : ''}
    <div class="t3"><span class="etq" style="--c:${c}">${esc(M.nombreTipo(o))}</span>${e ? `<span class="est">${'★'.repeat(e)}</span>` : ''}${o.imprescindible ? '<span class="top" title="Imprescindible">🌟</span>' : ''}${fecha && o.fecha ? `<span>${M.corta(o.fecha)}</span>` : ''}</div>
  </div>${lado}</div>`;
}

// ---------- calendario ----------
function porDia() {
  const m = new Map();
  DB.todos('registro').forEach(o => { if (!o.fecha) return; if (!m.has(o.fecha)) m.set(o.fecha, []); m.get(o.fecha).push(o); });
  m.forEach(l => l.sort((a, b) => (a.creado || 0) - (b.creado || 0)));
  return m;
}

function pintarCalendario() {
  if (!E.mes) { const d = M.deIso(E.dia); E.mes = { y: d.getFullYear(), m: d.getMonth() }; }
  const { y, m } = E.mes;
  const dias = porDia();
  const desfase = (new Date(y, m, 1).getDay() + 6) % 7;
  const total = new Date(y, m + 1, 0).getDate();
  const hoy = M.hoy();
  let celdas = '';
  for (let i = 0; i < desfase; i++) celdas += '<div class="celda vacia"></div>';
  for (let d = 1; d <= total; d++) {
    const f = `${y}-${M.pad(m + 1)}-${M.pad(d)}`;
    const l = dias.get(f) || [];
    const dow = (desfase + d - 1) % 7;
    const vis = l.length > 4 ? l.slice(0, 3) : l;
    let ics = vis.map(o => (o.imagen ? `<img data-img="${o.imagen}" alt="">` : `<span class="em">${M.icono(o)}</span>`)).join('');
    if (l.length > 4) ics += `<span class="mas">+${l.length - 3}</span>`;
    celdas += `<button class="celda${f === hoy ? ' hoy' : ''}${f === E.dia ? ' sel' : ''}${dow >= 5 ? ' finde' : ''}" data-dia="${f}"><span class="num">${d}</span><span class="ics">${ics}</span></button>`;
  }
  const sec = $('#p-calendario');
  sec.innerHTML = `<div class="mes"><button class="flecha" data-accion="mes" data-d="-1" aria-label="Mes anterior">‹</button>
      <button id="mes-titulo" data-accion="mes-hoy">${M.mayus(M.MESES[m])} ${y}</button>
      <button class="flecha" data-accion="mes" data-d="1" aria-label="Mes siguiente">›</button></div>
    <div class="semana">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(x => `<div>${x}</div>`).join('')}</div>
    <div class="cal" id="cal">${celdas}</div>
    <div class="dia" id="dia"></div>`;
  pintarDia(dias.get(E.dia) || []);
  Imagenes.pintar($('#cal'));
}

function pintarDia(l) {
  const caja = $('#dia');
  if (!caja) return;
  caja.innerHTML = `<h2>${M.mayus(M.larga(E.dia))}</h2>
    <div class="lista">${l.map(o => tarjeta(o)).join('') || '<div class="vacio">Nada registrado este día</div>'}</div>
    <div class="fila-btn"><button class="btn primario ancho" data-accion="anadir">＋ Añadir</button></div>`;
  Imagenes.pintar(caja);
}

function seleccionarDia(f) {
  E.dia = f;
  $$('#cal .celda.sel').forEach(c => c.classList.remove('sel'));
  const c = $(`#cal [data-dia="${f}"]`);
  if (c) c.classList.add('sel');
  pintarDia(porDia().get(f) || []);
}

function cambiarMes(d) {
  let { y, m } = E.mes;
  m += d;
  if (m < 0) { m = 11; y--; } else if (m > 11) { m = 0; y++; }
  E.mes = { y, m };
  const hoy = new Date();
  E.dia = (hoy.getFullYear() === y && hoy.getMonth() === m) ? M.hoy() : `${y}-${M.pad(m + 1)}-01`;
  pintarCalendario();
}

// Deslizar el dedo sobre el calendario para cambiar de mes
(function () {
  let x0 = null, y0 = 0;
  document.addEventListener('touchstart', e => {
    if (!e.target.closest('#cal, .mes')) { x0 = null; return; }
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
  }, { passive: true });
  document.addEventListener('touchend', e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) cambiarMes(dx < 0 ? 1 : -1);
  }, { passive: true });
})();

// ---------- añadir ----------
async function elegirTipo({ conEntrenos = true, conPendientes = true, titulo = '¿Qué quieres registrar?' } = {}) {
  const ts = M.tipos();
  const pend = DB.todos('pendiente');
  let h = `<h3>${titulo}</h3><div class="rejilla-tipos">${ts.map(t => `<button data-r="t:${t.id}"><span>${t.icono}</span>${esc(t.nombre)}</button>`).join('')}</div>`;
  if (conEntrenos) {
    h += `<div class="sep">Entrenamiento</div><div class="rejilla-tipos">${Object.entries(M.DEPORTES).map(([k, d]) => `<button data-r="d:${k}"><span>${d.icono}</span>${k === 'fuerza' ? 'Fuerza / fitness' : k === 'otro' ? 'Otro' : d.nombre}</button>`).join('')}</div>`;
  }
  if (conPendientes && pend.length) {
    h += `<div class="sep">Pendientes</div><button class="btn ancho" data-r="p">🔖 Uno de mis pendientes (${pend.length})</button>`;
  }
  const r = await modal(h);
  return r.v;
}

async function anadir() {
  const v = await elegirTipo();
  if (!v) return;
  if (v === 'p') return elegirPendiente();
  if (v.startsWith('t:')) {
    empezarEdicion({ id: DB.uid(), col: 'registro', clase: 'item', tipoId: v.slice(2), fecha: E.dia, valores: {}, imagen: null }, 'registro', true);
    irA('editor');
  } else if (v.startsWith('d:')) {
    const dep = v.slice(2);
    empezarEdicion({ id: DB.uid(), col: 'registro', clase: 'entreno', deporte: dep, fecha: E.dia, descripcion: '', duracion: '',
      metros: { total: '', crol: '', espalda: '', braza: '' }, ejercicios: dep === 'fuerza' ? [{ nombre: '', series: [{ reps: '', kg: '' }] }] : [] }, 'registro', true);
    irA('entreno');
  }
}

async function elegirPendiente() {
  const l = DB.todos('pendiente').sort((a, b) => (a.estado === 'proceso' ? 0 : 1) - (b.estado === 'proceso' ? 0 : 1) || a.creado - b.creado);
  const r = await modal(`<h3>¿Cuál has acabado el ${M.corta(E.dia)}?</h3><div class="lista">${l.map(o => tarjeta(o, { attr: `data-r="${o.id}"` })).join('')}</div>`);
  const p = r.v && DB.get(r.v);
  if (p) await convertir(p, E.dia);
}

// Pendiente → registro del calendario
async function marcarHecho(id) {
  if (E.edit && E.edit.id === id && GUARDAS.editor.hayCambios()) { if (!(await guardarEdicion())) return; }
  const p = DB.get(id);
  if (!p) return;
  const r = await modal(`<h3>¿Qué día lo acabaste?</h3><p>${esc(M.titulo(p))}</p>
    <label class="campo"><input type="date" name="fecha" value="${M.hoy()}"></label>
    <div class="modal-botones"><button class="btn" data-r="no">Cancelar</button><button class="btn primario" data-r="si">Pasar al calendario</button></div>`);
  if (r.v !== 'si' || !r.datos.fecha) return;
  await convertir(p, r.datos.fecha);
}

async function convertir(p, fecha) {
  const reg = { id: DB.uid(), col: 'registro', clase: 'item', tipoId: p.tipoId, fecha, valores: clonar(p.valores || {}), imagen: p.imagen || null };
  if (p.imprescindible) reg.imprescindible = true;
  await DB.guardar(clonar(reg));
  await DB.borrar(p.id);
  irDia(fecha);
  const enEditor = pila[pila.length - 1] === 'editor';
  if (enEditor) GUARDAS.editor.alSalir();
  empezarEdicion(reg, 'registro', false);
  if (enEditor) mostrar(); else irA('editor');
  aviso('Pasado al calendario. Ya puedes poner la valoración.');
}

function irDia(fecha) {
  E.dia = fecha;
  const d = M.deIso(fecha);
  E.mes = { y: d.getFullYear(), m: d.getMonth() };
}

// ---------- editores ----------
function normalizarEntreno(o) {
  if (o && o.clase === 'entreno') {
    o.metros = Object.assign({ total: '', crol: '', espalda: '', braza: '' }, o.metros || {});
    o.ejercicios = o.ejercicios || [];
    if (o.descripcion === undefined) o.descripcion = '';
    if (o.duracion === undefined) o.duracion = '';
  }
  return o;
}

function empezarEdicion(o, modo, nuevo) {
  E.edit = normalizarEntreno(clonar(o));
  E.editOriginal = JSON.stringify(E.edit);
  E.editModo = modo;
  E.esNuevo = nuevo;
  E.imgsNuevas = [];
  E.imgInicial = o.imagen || null;
}

function abrirRegistro(id) {
  const o = DB.get(id);
  if (!o) return;
  if (o.col === 'pendiente') { empezarEdicion(o, 'pendiente', false); irA('editor'); }
  else if (o.clase === 'entreno') { empezarEdicion(o, 'registro', false); irA('entreno'); }
  else { empezarEdicion(o, 'registro', false); irA('editor'); }
}

function tituloEditor() {
  const o = E.edit;
  if (!o) return '';
  if (o.clase === 'entreno') return E.esNuevo ? 'Nuevo entrenamiento' : 'Entrenamiento';
  const t = M.tipo(o.tipoId);
  const n = t ? t.nombre.toLowerCase() : 'registro';
  if (E.editModo === 'pendiente') return (E.edit.estado === 'proceso' ? 'En proceso' : 'Pendiente') + (E.esNuevo ? ': nuevo' : '');
  return E.esNuevo ? `Nuevo: ${n}` : (t ? t.nombre : 'Registro');
}

function valoresPrevios(tipoId, campoId) {
  const s = new Set();
  DB.todos().forEach(o => {
    if (o.tipoId !== tipoId || !o.valores || !o.valores[campoId]) return;
    const v = o.valores[campoId];
    (Array.isArray(v) ? v : [v]).forEach(x => { if (x && typeof x !== 'boolean') s.add(String(x).trim()); });
  });
  return [...s].sort((a, b) => a.localeCompare(b, 'es'));
}

function campoHtml(t, c, v) {
  const n = esc(c.nombre);
  switch (c.tipo) {
    case 'largo':
      return `<label class="campo"><span>${n}</span><textarea data-v="${c.id}">${esc(v || '')}</textarea></label>`;
    case 'numero':
      return `<label class="campo"><span>${n}</span><input type="text" inputmode="decimal" data-v="${c.id}" value="${esc(v ?? '')}" autocomplete="off"></label>`;
    case 'fecha':
      return `<label class="campo"><span>${n}</span><input type="date" data-v="${c.id}" value="${esc(v || '')}"></label>`;
    case 'valoracion':
      return `<div class="campo"><span>${n}</span><div class="estrellas">${[1, 2, 3, 4, 5].map(k => `<button type="button" data-accion="estrella" data-c="${c.id}" data-n="${k}" class="${k <= (v || 0) ? 'on' : ''}" aria-label="${k} estrellas">★</button>`).join('')}</div>
        <div class="opciones"><button type="button" class="chip${E.edit && E.edit.imprescindible ? ' activo' : ''}" data-accion="top">🌟 Imprescindible</button></div></div>`;
    case 'multi':
      return multiHtml(t, c, v);
    case 'enlace':
      return `<div class="campo" data-campo="${c.id}"><span>${n}</span><input type="url" inputmode="url" data-v="${c.id}" value="${esc(v || '')}" placeholder="https://…" autocomplete="off">${v ? `<a class="enlace" href="${esc(v)}" target="_blank" rel="noopener">Abrir enlace ↗</a>` : ''}</div>`;
    case 'opciones':
      return `<div class="campo"><span>${n}</span><div class="opciones">${(c.opciones || []).map(op => `<button type="button" class="chip${v === op ? ' activo' : ''}" data-accion="opcion" data-c="${c.id}" data-o="${esc(op)}">${esc(op)}</button>`).join('')}</div></div>`;
    case 'sino':
      return `<div class="campo"><span>${n}</span><div class="opciones">${[['1', 'Sí'], ['0', 'No']].map(([k, txt]) => `<button type="button" class="chip${(v === true && k === '1') || (v === false && k === '0') ? ' activo' : ''}" data-accion="sino" data-c="${c.id}" data-o="${k}">${txt}</button>`).join('')}</div></div>`;
    default: {
      const prev = valoresPrevios(t.id, c.id);
      return `<label class="campo"><span>${n}</span><input type="text" data-v="${c.id}" value="${esc(v || '')}" ${prev.length ? `list="dl-${c.id}"` : ''} autocomplete="off" enterkeyhint="next"></label>`
        + (prev.length ? `<datalist id="dl-${c.id}">${prev.map(x => `<option value="${esc(x)}">`).join('')}</datalist>` : '');
    }
  }
}

// Varias opciones: los valores como etiquetas (tocar para quitar) y una casilla para añadir
function multiHtml(t, c, v) {
  const l = Array.isArray(v) ? v : (v ? [String(v)] : []);
  const prev = valoresPrevios(t.id, c.id).filter(x => !l.some(y => M.normalizar(y) === M.normalizar(x)));
  return `<div class="campo" data-campo="${c.id}"><span>${esc(c.nombre)}</span>
    ${l.length ? `<div class="opciones">${l.map((x, i) => `<button type="button" class="chip activo" data-accion="multi-quitar" data-c="${c.id}" data-i="${i}">${esc(x)} ✕</button>`).join('')}</div>` : ''}
    <input type="text" data-multi="${c.id}" placeholder="Añadir (separa con comas)" ${prev.length ? `list="dl-${c.id}"` : ''} autocomplete="off" enterkeyhint="done">
    ${prev.length ? `<datalist id="dl-${c.id}">${prev.map(x => `<option value="${esc(x)}">`).join('')}</datalist>` : ''}</div>`;
}

function pintarMulti(id, foco) {
  const t = M.tipo(E.edit.tipoId);
  const c = t && t.campos.find(x => x.id === id);
  const viejo = $(`#p-editor [data-campo="${id}"]`);
  if (!c || !viejo) return;
  const tmp = document.createElement('div');
  tmp.innerHTML = multiHtml(t, c, E.edit.valores[id]);
  viejo.replaceWith(tmp.firstElementChild);
  if (foco) $(`#p-editor [data-multi="${id}"]`).focus();
}

function anadirMulti(inp, foco = true) {
  const id = inp.dataset.multi;
  const nuevos = inp.value.split(',').map(x => x.trim()).filter(Boolean);
  if (!nuevos.length) return;
  let l = E.edit.valores[id];
  l = Array.isArray(l) ? l.slice() : (l ? [String(l)] : []);
  nuevos.forEach(x => { if (!l.some(y => M.normalizar(y) === M.normalizar(x))) l.push(x); });
  E.edit.valores[id] = l;
  inp.value = '';
  pintarMulti(id, foco);
}

function portadaHtml(o) {
  return `<div class="portada-bloque">
    <button class="portada" data-accion="ver-portada" aria-label="Portada">${o.imagen ? `<img data-img="${o.imagen}" data-grande="1" alt="Portada">` : 'Sin portada'}</button>
    <div class="portada-botones">
      <button class="btn peque" data-accion="pegar">📋 Pegar</button>
      <button class="btn peque" data-accion="galeria">🖼 Galería</button>
      <div class="zona-pegar" contenteditable="true" data-ph="Mantén pulsado aquí y pega"></div>
      ${o.imagen ? '<button class="btn peque peligro" data-accion="quitar-portada">Quitar portada</button>' : ''}
    </div></div>`;
}

function pintarPortada() {
  const sec = $('#p-editor');
  const viejo = $('.portada-bloque', sec);
  if (!viejo) return;
  const tmp = document.createElement('div');
  tmp.innerHTML = portadaHtml(E.edit);
  const nuevo = tmp.firstElementChild;
  viejo.replaceWith(nuevo);
  Imagenes.pintar(nuevo);
  Imagenes.prepararZona($('.zona-pegar', nuevo), usarImagen, err => aviso(err.message, 6500));
}

async function usarImagen(blob) {
  if (!E.edit) return;
  try {
    aviso('Preparando la portada…', 1500);
    const id = await Imagenes.crear(blob);
    E.imgsNuevas.push(id);
    E.edit.imagen = id;
    pintarPortada();
    aviso('Portada puesta ✔', 1500);
  } catch (e) { aviso(e.message || 'No se pudo usar la imagen', 5000); }
}

function botonesEditor() {
  let h = '<div class="fila-btn">';
  if (E.editModo === 'pendiente' && !E.esNuevo) h += `<button class="btn" data-accion="hecho" data-id="${E.edit.id}">✔ Ya lo he acabado</button>`;
  if (!E.esNuevo) h += `<button class="btn peligro" data-accion="borrar-edit">🗑 Borrar</button>`;
  h += '</div>';
  h += `<div class="barra-guardar"><button class="btn" data-accion="cancelar">Cancelar</button><button class="btn primario" data-accion="guardar-edit">Guardar</button></div>`;
  return h;
}

function pintarEditor() {
  const o = E.edit;
  const sec = $('#p-editor');
  if (!o) { sec.innerHTML = ''; return; }
  const t = M.tipo(o.tipoId);
  if (!t) { sec.innerHTML = '<div class="vacio">Este tipo de registro ya no existe.</div>'; return; }
  const pend = E.editModo === 'pendiente';
  let h = `<div class="form">
    <div class="cab-tipo"><span class="etq" style="--c:${t.color}">${t.icono} ${esc(t.nombre)}</span></div>`;
  if (!pend) h += `<label class="campo"><span>Fecha${o.fecha ? '' : ' (sin fecha: no sale en el calendario)'}</span><input type="date" data-f="fecha" value="${o.fecha || ''}"></label>`;
  else h += `<div class="segmentos">${[['proceso', '▶ En proceso'], ['pendiente', '🔖 Pendiente']].map(([k, n]) => `<button type="button" data-accion="estado-pend" data-e="${k}" class="${(o.estado || 'pendiente') === k ? 'activo' : ''}">${n}</button>`).join('')}</div>`;
  h += portadaHtml(o);
  t.campos.forEach(c => { h += campoHtml(t, c, o.valores[c.id]); });
  h += '</div>' + botonesEditor();
  sec.innerHTML = h;
  Imagenes.pintar(sec);
  Imagenes.prepararZona($('.zona-pegar', sec), usarImagen, err => aviso(err.message, 6500));
}

function pintarEntreno() {
  const o = E.edit;
  const sec = $('#p-entreno');
  if (!o) { sec.innerHTML = ''; return; }
  const etiquetas = { natacion: '🏊 Natación', fuerza: '🏋️ Fuerza', otro: '🏃 Otro' };
  let h = `<div class="form">
    <label class="campo"><span>Fecha</span><input type="date" data-f="fecha" value="${o.fecha}"></label>
    <div class="campo"><span>Tipo</span><div class="segmentos">${Object.keys(M.DEPORTES).map(k => `<button type="button" data-accion="deporte" data-d="${k}" class="${o.deporte === k ? 'activo' : ''}">${etiquetas[k]}</button>`).join('')}</div></div>
    <label class="campo"><span>Descripción</span><textarea data-f="descripcion" placeholder="${o.deporte === 'natacion' ? 'Por ejemplo: 4×100 crol, 8×50 pies…' : o.deporte === 'fuerza' ? 'Por ejemplo: pierna y core' : 'Qué has hecho'}">${esc(o.descripcion)}</textarea></label>
    <label class="campo"><span>Duración (minutos, opcional)</span><input type="text" inputmode="numeric" data-f="duracion" value="${esc(o.duracion)}" autocomplete="off"></label>`;
  if (o.deporte === 'natacion') {
    const m = o.metros;
    const inp = (k, txt) => `<label class="campo"><span>${txt}</span><input type="text" inputmode="numeric" data-m="${k}" value="${esc(m[k] ?? '')}" autocomplete="off" placeholder="m"></label>`;
    h += `<div class="campo"><span>Metros</span>${inp('total', 'Total')}</div>
      <div class="metros">${inp('crol', 'Crol')}${inp('espalda', 'Espalda')}${inp('braza', 'Braza')}
        <div class="otros"><small>Otros (pies, mariposa…)</small><b id="otros-m">0 m</b></div></div>
      <div class="aviso-suave" id="aviso-m"></div>`;
  }
  if (o.deporte === 'fuerza') {
    const nombres = new Set();
    DB.todos('registro').forEach(r => (r.ejercicios || []).forEach(e => e.nombre && nombres.add(e.nombre.trim())));
    h += `<div class="campo"><span>Ejercicios</span><div class="lista">${o.ejercicios.map((ej, i) => `<div class="ejercicio">
        <div class="ej-cab"><input class="entrada" data-ej="${i}" data-k="nombre" value="${esc(ej.nombre)}" placeholder="Ejercicio" list="dl-ejercicios" autocomplete="off"><button type="button" class="b-x" data-accion="quitar-ej" data-i="${i}" aria-label="Quitar ejercicio">✕</button></div>
        <table class="series"><tr><th></th><th>Repeticiones</th><th>Kg</th><th></th></tr>
        ${ej.series.map((s, j) => `<tr><td>${j + 1}</td><td><input data-ej="${i}" data-s="${j}" data-k="reps" inputmode="numeric" value="${esc(s.reps)}" autocomplete="off"></td><td><input data-ej="${i}" data-s="${j}" data-k="kg" inputmode="decimal" value="${esc(numTxt(s.kg))}" autocomplete="off"></td><td><button type="button" class="b-x" data-accion="quitar-serie" data-i="${i}" data-j="${j}" aria-label="Quitar serie">✕</button></td></tr>`).join('')}
        </table>
        <button type="button" class="btn peque" data-accion="mas-serie" data-i="${i}">＋ Serie</button></div>`).join('')}</div>
      <datalist id="dl-ejercicios">${[...nombres].sort((a, b) => a.localeCompare(b, 'es')).map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>
      <div class="fila-btn"><button type="button" class="btn" data-accion="mas-ej">＋ Ejercicio</button>${ultimaFuerza() ? '<button type="button" class="btn" data-accion="copiar-ultima">↺ Copiar la última sesión</button>' : ''}</div>`;
  }
  h += '</div>' + botonesEditor();
  sec.innerHTML = h;
  if (o.deporte === 'natacion') actualizarOtros();
}

function actualizarOtros() {
  const m = E.edit.metros;
  const partes = (Number(m.crol) || 0) + (Number(m.espalda) || 0) + (Number(m.braza) || 0);
  const total = Number(m.total) || 0;
  const o = $('#otros-m'), a = $('#aviso-m');
  if (!o) return;
  o.textContent = `${M.miles(M.otrosMetros(m))} m`;
  a.textContent = !total && partes ? `Falta el total (los tres estilos suman ${M.miles(partes)} m).`
    : partes > total ? `Crol, espalda y braza suman ${M.miles(partes)} m: más que el total.` : '';
}

function ultimaFuerza() {
  const o = E.edit;
  return DB.todos('registro')
    .filter(r => r.clase === 'entreno' && r.deporte === 'fuerza' && r.id !== o.id && (r.ejercicios || []).length && r.fecha <= o.fecha)
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado - a.creado)[0] || null;
}

async function guardarEdicion() {
  const o = E.edit;
  if (!o) return false;
  if (o.clase === 'entreno' && !o.fecha) { aviso('Pon la fecha.'); return false; }
  $$('#p-editor [data-multi]').forEach(i => { if (i.value.trim()) anadirMulti(i, false); });
  const copia = clonar(o);
  if (copia.clase === 'entreno') {
    copia.descripcion = (copia.descripcion || '').trim();
    copia.duracion = num(copia.duracion);
    if (copia.deporte === 'natacion') {
      ['total', 'crol', 'espalda', 'braza'].forEach(k => { copia.metros[k] = num(copia.metros[k]); });
      if (!copia.metros.total) {
        const s = (copia.metros.crol || 0) + (copia.metros.espalda || 0) + (copia.metros.braza || 0);
        if (s) copia.metros.total = s;
      }
    } else delete copia.metros;
    if (copia.deporte === 'fuerza') {
      copia.ejercicios = (copia.ejercicios || []).map(e => ({ nombre: (e.nombre || '').trim(), series: (e.series || []).filter(s => s.reps !== '' || s.kg !== '') }))
        .filter(e => e.nombre || e.series.length);
    } else delete copia.ejercicios;
    const vacio = !copia.descripcion && !copia.duracion && !(copia.metros && copia.metros.total) && !(copia.ejercicios && copia.ejercicios.length);
    if (vacio) { aviso('El entrenamiento está vacío: pon al menos una descripción o los metros.'); return false; }
  } else {
    const v = {};
    Object.entries(copia.valores || {}).forEach(([k, x]) => {
      if (typeof x === 'string') x = x.trim();
      if (x !== '' && x !== null && x !== undefined && x !== 0 && !(Array.isArray(x) && !x.length)) v[k] = x;
    });
    copia.valores = v;
    if (!Object.keys(v).length && !copia.imagen) { aviso('Rellena al menos un campo.'); return false; }
  }
  await DB.guardar(copia);
  E.edit = normalizarEntreno(clonar(DB.get(copia.id)));
  E.editOriginal = JSON.stringify(E.edit);
  E.esNuevo = false;
  if (copia.col === 'registro' && copia.fecha) irDia(copia.fecha);
  return true;
}

async function borrarEdicion() {
  const o = E.edit;
  const que = o.col === 'pendiente' ? 'este pendiente' : o.clase === 'entreno' ? 'este entrenamiento' : 'este registro';
  if (!(await confirmar(`¿Borrar ${que}?`, esc(M.titulo(o)), 'Borrar', 'peligro'))) return;
  await DB.borrar(o.id);
  E.editOriginal = JSON.stringify(E.edit);
  history.back();
  aviso('Borrado');
}

// ---------- lista de registros ----------
function pintarLista() {
  const sec = $('#p-lista');
  if (!sec.dataset.listo) {
    sec.innerHTML = `<div class="buscar"><input type="search" id="busca" placeholder="Buscar título, autor, notas…" autocomplete="off"></div>
      <div class="chips" id="chips-lista"></div><div id="res-lista"></div>`;
    sec.dataset.listo = '1';
    $('#busca').addEventListener('input', e => { E.busca = e.target.value; E.limiteLista = 200; pintarResLista(); });
  }
  const regs = DB.todos('registro');
  const cuenta = id => regs.filter(o => (id === 'entreno' ? o.clase === 'entreno' : o.tipoId === id)).length;
  const chips = [['todos', 'Todos', regs.length]]
    .concat(M.tipos().map(t => [t.id, `${t.icono} ${M.plural(t)}`, cuenta(t.id)]).filter(c => c[2] || c[0] === E.filtroLista))
    .concat([['entreno', '🏊 Entrenamientos', cuenta('entreno')]]);
  if (!chips.some(c => c[0] === E.filtroLista)) E.filtroLista = 'todos';
  $('#chips-lista').innerHTML = chips.map(([k, n, c]) => `<button class="chip${E.filtroLista === k ? ' activo' : ''}" data-accion="filtro-lista" data-k="${k}">${esc(n)}<span class="n">${c}</span></button>`).join('');
  pintarResLista();
}

function pintarResLista() {
  const f = E.filtroLista;
  const palabras = M.normalizar(E.busca).split(/\s+/).filter(Boolean);
  let l = DB.todos('registro').filter(o => f === 'todos' || (f === 'entreno' ? o.clase === 'entreno' : o.tipoId === f));
  if (palabras.length) l = l.filter(o => { const t = M.textoBusqueda(o); return palabras.every(p => t.includes(p)); });
  const kf = o => o.fecha || '0000';
  l.sort((a, b) => kf(b).localeCompare(kf(a)) || (b.creado || 0) - (a.creado || 0));
  const res = $('#res-lista');
  if (!l.length) {
    res.innerHTML = `<div class="vacio">${palabras.length ? 'No hay resultados' : 'Todavía no hay registros. Añádelos desde el calendario.'}</div>`;
    return;
  }
  let h = '', grupo = '';
  l.slice(0, E.limiteLista).forEach(o => {
    const d = o.fecha ? M.deIso(o.fecha) : null;
    const g = d ? `${M.mayus(M.MESES[d.getMonth()])} de ${d.getFullYear()}` : 'Sin fecha';
    if (g !== grupo) { if (grupo) h += '</div>'; grupo = g; h += `<div class="grupo">${g}</div><div class="lista">`; }
    h += tarjeta(o, { fecha: true });
  });
  h += '</div>';
  if (l.length > E.limiteLista) h += `<div class="fila-btn"><button class="btn ancho" data-accion="mas-lista">Mostrar más (${l.length - E.limiteLista})</button></div>`;
  res.innerHTML = h;
  Imagenes.pintar(res);
}

// ---------- pendientes ----------
function pintarPendientes() {
  const est = E.listaEstado;
  const todos = DB.todos('pendiente');
  const deEste = todos.filter(o => (o.estado || 'pendiente') === est);
  const ts = M.tipos();
  const cuenta = id => deEste.filter(o => o.tipoId === id).length;
  if (E.filtroPend !== 'todos' && !M.tipo(E.filtroPend)) E.filtroPend = 'todos';
  const chips = [['todos', 'Todos', deEste.length]].concat(ts.map(t => [t.id, `${t.icono} ${M.plural(t)}`, cuenta(t.id)]).filter(c => c[2] || c[0] === E.filtroPend));
  const l = deEste.filter(o => E.filtroPend === 'todos' || o.tipoId === E.filtroPend).sort((a, b) => a.creado - b.creado);
  const nProc = todos.filter(o => o.estado === 'proceso').length;
  const sec = $('#p-pendientes');
  sec.innerHTML = `<div class="segmentos">${[['proceso', '▶ En proceso', nProc], ['pendiente', '🔖 Pendientes', todos.length - nProc]].map(([k, n, c]) => `<button data-accion="lista-estado" data-e="${k}" class="${est === k ? 'activo' : ''}">${n} (${c})</button>`).join('')}</div>
    <div class="chips">${chips.map(([k, n, c]) => `<button class="chip${E.filtroPend === k ? ' activo' : ''}" data-accion="filtro-pend" data-k="${k}">${esc(n)}<span class="n">${c}</span></button>`).join('')}</div>
    <div class="lista">${l.map(o => tarjeta(o, { lado: `<button class="accion-lado" data-accion="hecho" data-id="${o.id}" aria-label="Ya lo he acabado">✔</button>` })).join('')
      || `<div class="vacio">${est === 'proceso' ? 'Aquí va lo que estás leyendo, viendo, escuchando o jugando.' : 'Aquí puedes apuntar libros por leer, películas por ver, conciertos…'}</div>`}</div>
    <div class="fila-btn"><button class="btn primario ancho" data-accion="nuevo-pendiente">＋ ${est === 'proceso' ? 'Añadir a «En proceso»' : 'Apuntar pendiente'}</button></div>`;
  $('#titulo').textContent = PANT.pendientes.titulo();
  Imagenes.pintar(sec);
}

async function nuevoPendiente() {
  let tipoId = E.filtroPend !== 'todos' ? E.filtroPend : null;
  if (!tipoId) {
    const v = await elegirTipo({ conEntrenos: false, conPendientes: false, titulo: E.listaEstado === 'proceso' ? '¿Qué has empezado?' : '¿Qué quieres apuntar?' });
    if (!v) return;
    tipoId = v.slice(2);
  }
  empezarEdicion({ id: DB.uid(), col: 'pendiente', estado: E.listaEstado, tipoId, valores: {}, imagen: null }, 'pendiente', true);
  irA('editor');
}

// ---------- estadísticas ----------
const MES_CORTO = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const COLOR_ESTILO = { crol: '#1E88E5', espalda: '#26A69A', braza: '#F9A825', otros: '#9E9E9E' };

function barras(cols, fmt = v => M.miles(v)) {
  const max = Math.max(1, ...cols.map(c => c.total));
  return `<div class="barras">${cols.map(c => `<div class="col">${c.segs.filter(s => s.v).map(s => `<div class="seg" style="height:${(s.v / max) * 100}%;background:${s.color}"></div>`).join('')}${c.total ? `<span class="v" style="bottom:calc(${(c.total / max) * 100}% + 1px)">${fmt(c.total)}</span>` : ''}</div>`).join('')}</div>
    <div class="ejes">${cols.map(c => `<span>${c.etq}</span>`).join('')}</div>`;
}
const corto = v => (v >= 10000 ? Math.round(v / 1000) + 'k' : v >= 1000 ? (v / 1000).toFixed(1).replace('.', ',') + 'k' : String(v));

function pintarEstadisticas() {
  const regs = DB.todos('registro');
  const anios = [...new Set(regs.filter(o => o.fecha).map(o => Number(o.fecha.slice(0, 4))))];
  if (!anios.includes(new Date().getFullYear())) anios.push(new Date().getFullYear());
  anios.sort((a, b) => b - a);
  if (E.anio && !anios.includes(E.anio)) E.anio = anios[0];
  const A = E.anio;
  const sel = A ? regs.filter(o => o.fecha && o.fecha.startsWith(A + '-')) : regs;
  const items = sel.filter(o => o.clase !== 'entreno');
  const ents = sel.filter(o => o.clase === 'entreno');
  const ts = M.tipos();

  // columnas: meses del año o años
  const periodos = A ? MES_CORTO.map((e, i) => ({ etq: e, clave: `${A}-${M.pad(i + 1)}` })) : [...anios].reverse().map(y => ({ etq: String(y).slice(2), clave: String(y) }));
  const enPeriodo = (o, p) => !!o.fecha && o.fecha.startsWith(p.clave);

  let h = `<div class="chips">${anios.map(y => `<button class="chip${A === y ? ' activo' : ''}" data-accion="anio" data-a="${y}">${y}</button>`).join('')}<button class="chip${!A ? ' activo' : ''}" data-accion="anio" data-a="0">Siempre</button></div>`;

  // Resumen
  const dias = new Set(sel.map(o => o.fecha).filter(Boolean)).size;
  const cifrasTipos = ts.map(t => {
    const l = items.filter(o => o.tipoId === t.id);
    if (!l.length) return '';
    const cv = M.campoValoracion(t);
    const vals = cv ? l.map(o => Number(o.valores[cv.id]) || 0).filter(Boolean) : [];
    const media = vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
    const pag = t.campos.find(c => c.id === 'paginas') ? l.reduce((a, o) => a + (Number(num(o.valores.paginas)) || 0), 0) : 0;
    const top = l.filter(o => o.imprescindible).length;
    return `<div class="cifra"><b>${l.length}</b><span>${t.icono} ${esc(M.plural(t))}</span>${media ? `<div class="est">★ ${media.toFixed(1).replace('.', ',')}</div>` : ''}${top ? `<span>🌟 ${top} imprescindible${top > 1 ? 's' : ''}</span><br>` : ''}${pag ? `<span>${M.miles(pag)} pág.</span>` : ''}</div>`;
  }).join('');
  h += `<div class="bloque"><h3>Resumen ${A || 'total'}</h3><div class="cifras">${cifrasTipos}
      <div class="cifra"><b>${ents.length}</b><span>🏊 Entrenamientos</span></div>
      <div class="cifra"><b>${dias}</b><span>📅 Días con algo</span></div></div>`;
  if (items.length) {
    const cols = periodos.map(p => {
      const segs = ts.map(t => ({ v: items.filter(o => o.tipoId === t.id && enPeriodo(o, p)).length, color: t.color }));
      return { etq: p.etq, segs, total: segs.reduce((a, s) => a + s.v, 0) };
    });
    const usados = ts.filter(t => items.some(o => o.tipoId === t.id));
    h += `<p>Registros por ${A ? 'mes' : 'año'}</p>${barras(cols)}<div class="leyenda">${usados.map(t => `<span><i style="background:${t.color}"></i>${esc(M.plural(t))}</span>`).join('')}</div>`;
  }
  h += '</div>';

  // Natación
  const nat = ents.filter(o => o.deporte === 'natacion');
  if (nat.length) {
    const tot = k => nat.reduce((a, o) => a + (Number(o.metros && o.metros[k]) || 0), 0);
    const total = tot('total');
    const est = { crol: tot('crol'), espalda: tot('espalda'), braza: tot('braza') };
    est.otros = nat.reduce((a, o) => a + M.otrosMetros(o.metros), 0);
    const mejor = nat.reduce((a, o) => ((Number(o.metros && o.metros.total) || 0) > ((a && Number(a.metros.total)) || 0) ? o : a), null);
    const sumaEst = Object.values(est).reduce((a, b) => a + b, 0) || 1;
    const cols = periodos.map(p => { const v = nat.filter(o => enPeriodo(o, p)).reduce((a, o) => a + (Number(o.metros && o.metros.total) || 0), 0); return { etq: p.etq, total: v, segs: [{ v, color: COLOR_ESTILO.crol }] }; });
    h += `<div class="bloque"><h3>🏊 Natación</h3><div class="cifras">
        <div class="cifra"><b>${nat.length}</b><span>Sesiones</span></div>
        <div class="cifra"><b>${(total / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 })}</b><span>km en total</span></div>
        <div class="cifra"><b>${M.miles(Math.round(total / nat.length))}</b><span>m por sesión</span></div>
        ${mejor && mejor.metros.total ? `<div class="cifra"><b>${M.miles(mejor.metros.total)}</b><span>Récord (${M.corta(mejor.fecha)})</span></div>` : ''}</div>
      <p>Reparto por estilo</p>
      <div class="reparto">${Object.entries(est).filter(([, v]) => v).map(([k, v]) => `<div style="width:${(v / sumaEst) * 100}%;background:${COLOR_ESTILO[k]}"></div>`).join('')}</div>
      <div class="leyenda">${Object.entries(est).map(([k, v]) => `<span><i style="background:${COLOR_ESTILO[k]}"></i>${M.mayus(k)}: ${M.miles(v)} m (${Math.round((v / sumaEst) * 100)} %)</span>`).join('')}</div>
      <p>Metros por ${A ? 'mes' : 'año'}</p>${barras(cols, corto)}</div>`;
  }

  // Fuerza
  const fue = ents.filter(o => o.deporte === 'fuerza');
  if (fue.length) {
    const ej = new Map();
    [...fue].sort((a, b) => a.fecha.localeCompare(b.fecha)).forEach(o => (o.ejercicios || []).forEach(e => {
      const k = M.normalizar(e.nombre || '').trim();
      if (!k) return;
      const r = ej.get(k) || { nombre: e.nombre.trim(), veces: 0, max: 0, ultimo: '' };
      r.veces++;
      const kgs = (e.series || []).map(s => Number(s.kg) || 0);
      const m = Math.max(0, ...kgs);
      if (m > r.max) r.max = m;
      r.ultimo = m ? `${numTxt(m)} kg` : (e.series || []).map(s => s.reps).filter(Boolean).join(', ');
      ej.set(k, r);
    }));
    const filas = [...ej.values()].sort((a, b) => b.veces - a.veces).slice(0, 15);
    const cols = periodos.map(p => { const v = fue.filter(o => enPeriodo(o, p)).length; return { etq: p.etq, total: v, segs: [{ v, color: M.DEPORTES.fuerza.color }] }; });
    h += `<div class="bloque"><h3>🏋️ Fuerza / fitness</h3><div class="cifras"><div class="cifra"><b>${fue.length}</b><span>Sesiones</span></div>
      <div class="cifra"><b>${ej.size}</b><span>Ejercicios distintos</span></div></div>
      <p>Sesiones por ${A ? 'mes' : 'año'}</p>${barras(cols)}
      ${filas.length ? `<table class="tabla"><tr><th>Ejercicio</th><th class="n">Veces</th><th class="n">Máx. kg</th><th class="n">Última</th></tr>
        ${filas.map(r => `<tr><td>${esc(r.nombre)}</td><td class="n">${r.veces}</td><td class="n">${r.max ? numTxt(r.max) : '–'}</td><td class="n">${esc(r.ultimo)}</td></tr>`).join('')}</table>` : ''}</div>`;
  }

  // Otros entrenamientos
  const otr = ents.filter(o => o.deporte === 'otro');
  if (otr.length) {
    const min = otr.reduce((a, o) => a + (Number(o.duracion) || 0), 0);
    h += `<div class="bloque"><h3>🏃 Otros entrenamientos</h3><div class="cifras"><div class="cifra"><b>${otr.length}</b><span>Sesiones</span></div>${min ? `<div class="cifra"><b>${Math.round(min / 60 * 10) / 10}</b><span>horas</span></div>` : ''}</div></div>`;
  }
  if (!sel.length) h += `<div class="vacio">No hay registros ${A ? 'en ' + A : 'todavía'}.</div>`;
  $('#p-estadisticas').innerHTML = h;
}

// ---------- tipos ----------
function usosTipo(id) { return DB.todos().filter(o => o.tipoId === id).length; }

function pintarTipos() {
  $('#p-tipos').innerHTML = `<div class="lista">${M.tipos().map(t => {
    const n = usosTipo(t.id);
    return `<div class="tarjeta" data-accion="editar-tipo" data-id="${t.id}"><div class="mini" style="--c:${t.color}">${t.icono}</div><div class="txt">
      <div class="t1">${esc(t.nombre)}</div><div class="t2">${esc(t.campos.map(c => c.nombre).join(' · '))}</div><div class="t3">${n === 1 ? '1 registro' : n + ' registros'}</div></div></div>`;
  }).join('')}</div>
    <div class="fila-btn"><button class="btn primario ancho" data-accion="nuevo-tipo">＋ Nuevo tipo</button></div>
    <p class="vacio">Los entrenamientos (natación, fuerza y otros) tienen sus propios campos y no se editan aquí.</p>`;
}

function editarTipo(t, nuevo) {
  E.tipoEdit = clonar(t);
  E.tipoOriginal = JSON.stringify(E.tipoEdit);
  E.tipoNuevo = nuevo;
  irA('tipo');
}

function pintarTipo() {
  const t = E.tipoEdit;
  if (!t) return;
  const filas = t.campos.map((c, i) => `<div class="campo-fila"><div class="arriba">
      <input class="entrada" data-cn="${i}" value="${esc(c.nombre)}" placeholder="Nombre del campo" autocomplete="off">
      <button type="button" class="b-x" data-accion="campo-mover" data-i="${i}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="Subir">↑</button>
      <button type="button" class="b-x" data-accion="campo-mover" data-i="${i}" data-d="1" ${i === t.campos.length - 1 ? 'disabled' : ''} aria-label="Bajar">↓</button>
      <button type="button" class="b-x" data-accion="campo-quitar" data-i="${i}" aria-label="Quitar">✕</button></div>
      <select class="entrada" data-ct="${i}">${Object.entries(M.TIPOS_CAMPO).map(([k, v]) => `<option value="${k}"${c.tipo === k ? ' selected' : ''}>${v}</option>`).join('')}</select>
      ${c.tipo === 'opciones' ? `<input class="entrada" data-co="${i}" value="${esc((c.opciones || []).join(', '))}" placeholder="Opciones separadas por comas" autocomplete="off">` : ''}
    </div>`).join('');
  $('#p-tipo').innerHTML = `<div class="form">
      <div style="display:flex;gap:10px">
        <label class="campo" style="flex:none"><span>Icono</span><input class="icono-tipo" data-t="icono" value="${esc(t.icono)}" maxlength="8" autocomplete="off"></label>
        <label class="campo" style="flex:1"><span>Nombre</span><input data-t="nombre" value="${esc(t.nombre)}" placeholder="Por ejemplo: Teatro" autocomplete="off"></label>
      </div>
      <label class="campo"><span>Nombre en Notion (columna «Type»)</span><input data-t="notion" value="${esc(t.notion || '')}" placeholder="${esc(t.nombre || '')}" autocomplete="off"></label>
      <label class="campo"><span>Plural (para filtros y estadísticas)</span><input data-t="plural" value="${esc(t.plural || '')}" placeholder="${esc(M.plural({ nombre: t.nombre || 'Teatro' }))}" autocomplete="off"></label>
      <div class="campo"><span>Color</span><div class="colores">${M.COLORES.map(c => `<button type="button" data-accion="color-tipo" data-c="${c}" style="--c:${c}" class="${t.color === c ? 'activo' : ''}" aria-label="Color"></button>`).join('')}</div></div>
      <div class="campo"><span>Campos</span><div class="lista">${filas}</div></div>
      <button type="button" class="btn" data-accion="mas-campo">＋ Campo</button>
      <p class="vacio" style="text-align:left;padding:0">El primer campo de texto es el título y el segundo sale debajo en las listas. Si quitas un campo, lo que ya habías escrito en él deja de verse.</p>
    </div>
    <div class="fila-btn">${E.tipoNuevo ? '' : '<button class="btn peligro" data-accion="borrar-tipo">🗑 Borrar tipo</button>'}</div>
    <div class="barra-guardar"><button class="btn" data-accion="cancelar">Cancelar</button><button class="btn primario" data-accion="guardar-tipo">Guardar</button></div>`;
  $('#titulo').textContent = PANT.tipo.titulo();
}

async function guardarTipo() {
  const t = clonar(E.tipoEdit);
  t.nombre = (t.nombre || '').trim();
  t.plural = (t.plural || '').trim();
  t.icono = (t.icono || '').trim() || '⭐';
  if (!t.nombre) { aviso('Ponle un nombre al tipo.'); return false; }
  t.campos = t.campos.map(c => Object.assign(c, { nombre: (c.nombre || '').trim() })).filter(c => c.nombre);
  if (!t.campos.length) { aviso('Añade al menos un campo.'); return false; }
  if (M.tipos().some(x => x.id !== t.id && M.normalizar(x.nombre) === M.normalizar(t.nombre))) { aviso('Ya hay un tipo con ese nombre.'); return false; }
  await DB.guardar(t);
  // Los registros de este tipo se vuelven a enviar para que la hoja muestre los nombres nuevos
  if (!E.tipoNuevo) await DB.encolar(DB.todos().filter(o => o.tipoId === t.id).map(o => o.id));
  E.tipoEdit = clonar(t);
  E.tipoOriginal = JSON.stringify(E.tipoEdit);
  return true;
}

// ---------- ajustes ----------
function aplicarTema() {
  const tema = App.ajustes.tema;
  document.documentElement.dataset.tema = tema;
  const oscuro = tema === 'oscuro' || (tema === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  $('meta[name="theme-color"]').setAttribute('content', oscuro ? '#141210' : '#F6F3EF');
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', aplicarTema);

function pintarAjustes() {
  const a = App.ajustes;
  const n = M.tipos().length;
  $('#p-ajustes').innerHTML = `
    <div class="bloque"><button class="fila-ir" data-accion="ir-tipos">Tipos de registro</button><p>${n} tipos. Cambia sus campos o crea tipos nuevos.</p></div>
    <div class="bloque"><h3>Guardar en Drive</h3>
      <label class="campo"><span>URL del script (termina en /exec)</span><input id="a-url" type="url" value="${esc(a.url)}" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off"></label>
      <label class="campo"><span>Clave (si la pusiste en el script)</span><input id="a-clave" type="text" value="${esc(a.clave)}" autocomplete="off"></label>
      <label class="interruptor"><span>Enviar los cambios automáticamente</span><input type="checkbox" id="a-auto"${a.auto ? ' checked' : ''}></label>
      <div class="estado-sync" id="estado-sync"></div>
      <div class="fila-btn"><button class="btn" data-accion="probar">Probar</button><button class="btn primario" data-accion="sync">Enviar ahora</button></div>
      <button class="btn ancho" data-accion="restaurar">⤓ Restaurar desde Drive</button>
      <button class="fila-ir" data-accion="ir-ayuda">Cómo preparar la hoja de Google</button>
    </div>
    <div class="bloque"><h3>Importar de Notion</h3><p>Exporta tu base de datos de Notion como CSV y elígelo aquí. Puedes importarlo las veces que quieras: lo que ya esté se actualiza y no se duplica.</p>
      <button class="btn ancho" data-accion="importar-notion">⤒ Importar CSV de Notion</button></div>
    <div class="bloque"><h3>Tema</h3><div class="segmentos">${[['auto', 'Automático'], ['claro', 'Claro'], ['oscuro', 'Oscuro']].map(([k, t]) => `<button data-accion="tema" data-t="${k}" class="${a.tema === k ? 'activo' : ''}">${t}</button>`).join('')}</div></div>
    <div class="bloque"><h3>Copia de seguridad</h3><p>Un archivo con todos los registros, pendientes, tipos y portadas.</p>
      <div class="fila-btn"><button class="btn" data-accion="exportar">Exportar</button><button class="btn" data-accion="importar">Importar</button></div></div>
    <div class="bloque"><h3>Datos del móvil</h3><p id="espacio">${DB.todos('registro').length} registros y ${DB.todos('pendiente').length} pendientes.</p>
      <button class="btn peligro ancho" data-accion="borrar-todo">Borrar todos los datos del móvil</button></div>
    <div class="bloque"><button class="fila-ir" data-accion="ir-ayuda">Ayuda</button></div>
    <div class="version" id="version"></div>`;
  $('#a-url').addEventListener('change', async e => {
    const nueva = e.target.value.trim();
    const antes = App.ajustes.url;
    App.ajustes.url = nueva;
    App.guardarAjustes();
    pintarNube();
    if (nueva && nueva !== antes) comprobarHoja(false);
  });
  $('#a-clave').addEventListener('change', e => { App.ajustes.clave = e.target.value.trim(); App.guardarAjustes(); });
  $('#a-auto').addEventListener('change', e => { App.ajustes.auto = e.target.checked; App.guardarAjustes(); if (e.target.checked) Sync.programar(500); });
  pintarEstadoSync();
  pintarVersion();
  if (navigator.storage && navigator.storage.estimate) {
    navigator.storage.estimate().then(s => { const p = $('#espacio'); if (p && s.usage) p.textContent += ` Ocupan unos ${(s.usage / 1048576).toLocaleString('es-ES', { maximumFractionDigits: 1 })} MB.`; });
  }
}

async function pintarEstadoSync() {
  const el = $('#estado-sync');
  if (!el) return;
  const n = await DB.contarCola();
  const a = App.ajustes;
  const partes = [];
  if (!Sync.configurado()) partes.push('Sin configurar: los datos solo están en este móvil.');
  else {
    if (Sync.enCurso) partes.push('Enviando…');
    if (a.ultimaSync) { const d = new Date(a.ultimaSync); partes.push(`Último envío: ${M.corta(M.iso(d))} a las ${M.pad(d.getHours())}:${M.pad(d.getMinutes())}.`); }
    partes.push(n ? `${n} ${n === 1 ? 'cambio' : 'cambios'} sin enviar.` : 'Todo enviado.');
    if (Sync.estado.error) partes.push(`<span class="err">${esc(Sync.estado.error)}</span>`);
  }
  el.innerHTML = partes.join(' ');
}

async function pintarNube() {
  const n = await DB.contarCola();
  const b = $('#b-nube');
  const conf = Sync.configurado();
  b.classList.toggle('apagada', !conf);
  b.classList.toggle('girando', Sync.enCurso);
  b.classList.toggle('error', conf && !!Sync.estado.error);
  b.classList.toggle('ok', conf && !n && !Sync.estado.error);
  $('#n-cola').textContent = n ? String(n) : conf ? '✓' : '';
  pintarEstadoSync();
}

async function pintarVersion() {
  let v = '';
  try { const k = (await caches.keys()).find(x => /^experiencia-v\d+$/.test(x)); if (k) v = k.split('-')[1]; } catch (e) { /* sin caché */ }
  const el = $('#version');
  if (el) el.textContent = `Experiencia ${v}`.trim();
}

// Al poner la URL: si el móvil está vacío y la hoja tiene datos, ofrece restaurar
async function comprobarHoja(manual) {
  try {
    const r = await Sync.probar();
    const filas = r.filas || {};
    const enHoja = (filas.registros || 0) + (filas.entrenamientos || 0) + (filas.pendientes || 0);
    if (manual) aviso(`Conectado con la hoja «${r.hoja}» ✔`);
    const enMovil = DB.todos('registro').length + DB.todos('pendiente').length;
    if (enHoja && !enMovil) {
      if (await confirmar('La hoja ya tiene datos', `Hay ${enHoja} filas guardadas en Drive y este móvil está vacío. ¿Las traigo al móvil?`, 'Restaurar')) await restaurar(true);
    } else if (!manual) {
      Sync.programar(500);
    }
  } catch (e) {
    aviso(e.message, 6000);
  }
}

async function restaurar(yaConfirmado) {
  if (!Sync.configurado()) { aviso('Primero pon la URL del script.'); return; }
  if (!yaConfirmado) {
    const n = await DB.contarCola();
    const txt = 'Se sustituye todo lo que hay en este móvil por lo que está guardado en Drive.' + (n ? ` <b>Hay ${n} cambios sin enviar que se perderán.</b>` : '');
    if (!(await confirmar('¿Restaurar desde Drive?', txt, 'Restaurar', 'peligro'))) return;
  }
  try {
    aviso('Bajando los datos de Drive…', 60000);
    const r = await Sync.restaurar((h, t) => { if (t) aviso(`Bajando portadas: ${h} de ${t}…`, 60000); });
    await asegurarTipos();
    aviso(`Restaurado: ${r.datos} datos y ${r.imagenes} portadas${r.fallos ? ` (${r.fallos} portadas no se pudieron bajar)` : ''} ✔`, 5000);
  } catch (e) { aviso(e.message, 6000); }
  E.mes = null; E.dia = M.hoy();
  mostrar();
  pintarNube();
}

// Tipos iniciales: se crean sin enviarlos a Drive (para no pisar los de la hoja al restaurar).
// Los tipos de la v1 se pasan a los campos de Notion sin perder lo que ya tuvieran.
const RENOMBRAR = { notas: 'resumen', director: 'autor', plataforma: 'editorial', artista: 'titulo', lugar: 'sitio' };

function migrarTipo(ex, t0) {
  const nuevo = Object.assign(clonar(t0), { col: 'tipo', creado: ex.creado });
  const ids = new Set(nuevo.campos.map(c => c.id));
  ex.campos.forEach(c => { const id = RENOMBRAR[c.id] || c.id; if (!ids.has(id)) { nuevo.campos.push(c); ids.add(id); } });
  const cambiados = [nuevo];
  DB.todos().filter(o => o.tipoId === ex.id && o.valores).forEach(o0 => {
    const o = clonar(o0);
    let toca = false;
    Object.entries(RENOMBRAR).forEach(([a, b]) => {
      if (o.valores[a] !== undefined && o.valores[b] === undefined) { o.valores[b] = o.valores[a]; delete o.valores[a]; toca = true; }
    });
    nuevo.campos.forEach(c => {
      const v = o.valores[c.id];
      if (c.tipo === 'multi' && v && !Array.isArray(v)) { o.valores[c.id] = String(v).split(',').map(x => x.trim()).filter(Boolean); toca = true; }
    });
    if (toca) cambiados.push(o);
  });
  return cambiados;
}

async function asegurarTipos() {
  const hayTipos = DB.todos('tipo').length > 0;
  const primeraV2 = !App.ajustes.tiposV2;
  const usados = new Set(DB.todos().map(o => o.tipoId).filter(Boolean));
  const sinCola = [], conCola = [];
  for (const t0 of M.TIPOS_INICIALES) {
    const ex = DB.get(t0.id);
    if (!ex) {
      if (!hayTipos || primeraV2 || usados.has(t0.id)) sinCola.push(Object.assign(clonar(t0), { col: 'tipo' }));
    } else if (ex.v !== 2) conCola.push(...migrarTipo(ex, t0));
  }
  if (sinCola.length) await DB.guardar(sinCola, { sinCola: true });
  if (conCola.length) await DB.guardar(conCola);
  if (primeraV2) { App.ajustes.tiposV2 = true; App.guardarAjustes(); }
}

async function importarNotion(archivo) {
  let plan;
  try { plan = Notion.analizar(await archivo.text()); } catch (e) { aviso(e.message, 6000); return; }
  const r = plan.resumen;
  const lineas = [
    [r.calendario, 'nuevos en el calendario'],
    [r.terminados, 'pasan de tus listas al calendario'],
    [r.proceso, 'nuevos en «En proceso»'],
    [r.pendientes, 'nuevos en «Pendientes»'],
    [r.actualizados, 'ya estaban y se actualizan'],
    [r.sinCambios, 'ya estaban, sin cambios'],
    [r.yaHechos, 'de tus listas en Notion ya están terminados en la app (no se tocan)'],
    [r.sinFecha, 'terminados sin fecha (irán a Registros → «Sin fecha»)']
  ].filter(x => x[0]).map(([n, t]) => `<li><b>${n}</b> ${t}</li>`).join('');
  const extra = (r.tiposNuevos.length ? `<p>Tipos nuevos: ${esc(r.tiposNuevos.join(', '))}.</p>` : '')
    + (r.camposNuevos.length ? `<p>Campos nuevos: ${esc(r.camposNuevos.join('; '))}.</p>` : '');
  const hay = plan.cambios.length || plan.borrar.length;
  const res = await modal(`<h3>Importar de Notion</h3><p>${plan.filas} filas en el archivo.</p><ul>${lineas || '<li>Nada que importar.</li>'}</ul>${extra}
    <div class="modal-botones"><button class="btn" data-r="no">Cancelar</button>${hay ? '<button class="btn primario" data-r="si">Importar</button>' : ''}</div>`);
  if (res.v !== 'si') return;
  aviso('Importando…', 20000);
  await Notion.aplicar(plan);
  E.mes = null;
  mostrar();
  pintarNube();
  aviso('Importado ✔', 2500);
}

async function exportar() {
  aviso('Preparando la copia…');
  const datos = DB.todos();
  const usadas = new Set(datos.map(o => o.imagen).filter(Boolean));
  const imagenes = [];
  for (const i of await DB.todasImagenes()) {
    if (usadas.has(i.id)) imagenes.push({ id: i.id, mime: i.blob.type || 'image/jpeg', datos: await Imagenes.aBase64(i.blob) });
  }
  const blob = new Blob([JSON.stringify({ app: 'experiencia', version: 1, fecha: new Date().toISOString(), datos, imagenes })], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `experiencia-copia-${M.hoy()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  aviso(`Copia exportada: ${datos.length} datos y ${imagenes.length} portadas.`);
}

async function importar(archivo) {
  let j;
  try { j = JSON.parse(await archivo.text()); } catch (e) { aviso('Ese archivo no es una copia de Experiencia.'); return; }
  if (!j || j.app !== 'experiencia' || !Array.isArray(j.datos)) { aviso('Ese archivo no es una copia de Experiencia.'); return; }
  if (!(await confirmar('¿Importar la copia?', `Del ${M.corta(String(j.fecha).slice(0, 10))}: ${j.datos.length} datos y ${(j.imagenes || []).length} portadas. Se sustituye lo que hay en este móvil y se envía a Drive.`, 'Importar', 'peligro'))) return;
  await DB.vaciar();
  await DB.reemplazar(j.datos, { conCola: true });
  for (const i of j.imagenes || []) {
    try { await Imagenes.crear(Imagenes.deBase64(i.datos, i.mime), { id: i.id, original: true }); } catch (e) { /* imagen dañada */ }
  }
  await asegurarTipos();
  E.mes = null;
  aviso('Copia importada ✔');
  mostrar();
  pintarNube();
  Sync.programar(1500);
}

async function borrarTodo() {
  if (!(await confirmar('¿Borrar todos los datos del móvil?', 'Se borran registros, pendientes, tipos y portadas de este móvil. Lo que ya esté en Drive no se toca.', 'Borrar todo', 'peligro'))) return;
  await DB.vaciar();
  await asegurarTipos();
  E.mes = null; E.dia = M.hoy();
  aviso('Datos borrados');
  mostrar();
  pintarNube();
}

// ---------- acciones (clics) ----------
async function accion(a, el) {
  const o = E.edit;
  switch (a) {
    // calendario
    case 'mes': return cambiarMes(Number(el.dataset.d));
    case 'mes-hoy': irDia(M.hoy()); return pintarCalendario();
    case 'anadir': return anadir();
    // editor de registros
    case 'estrella': {
      const n = Number(el.dataset.n), c = el.dataset.c;
      o.valores[c] = o.valores[c] === n ? 0 : n;
      $$(`[data-accion="estrella"][data-c="${c}"]`).forEach(b => b.classList.toggle('on', Number(b.dataset.n) <= o.valores[c]));
      return;
    }
    case 'opcion': {
      const c = el.dataset.c, v = el.dataset.o;
      o.valores[c] = o.valores[c] === v ? '' : v;
      $$(`[data-accion="opcion"][data-c="${c}"]`).forEach(b => b.classList.toggle('activo', b.dataset.o === o.valores[c]));
      return;
    }
    case 'sino': {
      const c = el.dataset.c, v = el.dataset.o === '1';
      o.valores[c] = o.valores[c] === v ? '' : v;
      $$(`[data-accion="sino"][data-c="${c}"]`).forEach(b => b.classList.toggle('activo', o.valores[c] !== '' && (b.dataset.o === '1') === o.valores[c]));
      return;
    }
    case 'top':
      if (o.imprescindible) delete o.imprescindible; else o.imprescindible = true;
      el.classList.toggle('activo', !!o.imprescindible);
      return;
    case 'multi-quitar': {
      const l = (o.valores[el.dataset.c] || []).slice();
      l.splice(Number(el.dataset.i), 1);
      o.valores[el.dataset.c] = l;
      return pintarMulti(el.dataset.c, false);
    }
    case 'estado-pend':
      o.estado = el.dataset.e;
      $$('[data-accion="estado-pend"]').forEach(b => b.classList.toggle('activo', b.dataset.e === o.estado));
      $('#titulo').textContent = tituloEditor();
      return;
    case 'lista-estado': E.listaEstado = el.dataset.e; E.filtroPend = 'todos'; return pintarPendientes();
    case 'importar-notion': return $('#f-notion').click();
    case 'pegar':
      try { await usarImagen(await Imagenes.leerPortapapeles()); }
      catch (e) { aviso(e.name === 'NotAllowedError' ? 'Chrome no ha dejado leer el portapapeles. Mantén pulsada la zona «Mantén pulsado aquí y pega» y elige «Pegar».' : e.message, 6500); }
      return;
    case 'galeria': return $('#f-galeria').click();
    case 'quitar-portada': o.imagen = null; return pintarPortada();
    case 'ver-portada':
      if (o && o.imagen) return modal(`<img class="ver-portada" data-img="${o.imagen}" data-grande="1" alt="Portada"><div class="modal-botones"><button class="btn" data-r="ok">Cerrar</button></div>`);
      return aviso('Copia una imagen y pulsa «Pegar», o elige una de la galería.');
    case 'guardar-edit': if (await guardarEdicion()) { history.back(); aviso('Guardado ✔', 1500); } return;
    case 'cancelar': return salirSinGuardar();
    case 'borrar-edit': return borrarEdicion();
    case 'hecho': return marcarHecho(el.dataset.id);
    // entrenamientos
    case 'deporte':
      o.deporte = el.dataset.d;
      if (o.deporte === 'fuerza' && !o.ejercicios.length) o.ejercicios.push({ nombre: '', series: [{ reps: '', kg: '' }] });
      return pintarEntreno();
    case 'mas-ej':
      o.ejercicios.push({ nombre: '', series: [{ reps: '', kg: '' }] });
      pintarEntreno();
      { const ins = $$('#p-entreno .ej-cab input'); ins[ins.length - 1].focus(); }
      return;
    case 'quitar-ej': o.ejercicios.splice(Number(el.dataset.i), 1); return pintarEntreno();
    case 'mas-serie': {
      const ej = o.ejercicios[Number(el.dataset.i)];
      const u = ej.series[ej.series.length - 1];
      ej.series.push(u ? { reps: u.reps, kg: u.kg } : { reps: '', kg: '' });
      return pintarEntreno();
    }
    case 'quitar-serie': o.ejercicios[Number(el.dataset.i)].series.splice(Number(el.dataset.j), 1); return pintarEntreno();
    case 'copiar-ultima': {
      const u = ultimaFuerza();
      if (!u) return;
      const vacios = o.ejercicios.every(e => !e.nombre && e.series.every(s => s.reps === '' && s.kg === ''));
      const copia = clonar(u.ejercicios);
      o.ejercicios = vacios ? copia : o.ejercicios.concat(copia);
      if (!o.descripcion && u.descripcion) o.descripcion = u.descripcion;
      pintarEntreno();
      return aviso(`Copiado del ${M.corta(u.fecha)}`);
    }
    // listas
    case 'filtro-lista': E.filtroLista = el.dataset.k; E.limiteLista = 200; return pintarLista();
    case 'mas-lista': E.limiteLista += 200; return pintarResLista();
    case 'filtro-pend': E.filtroPend = el.dataset.k; return pintarPendientes();
    case 'nuevo-pendiente': return nuevoPendiente();
    case 'anio': E.anio = Number(el.dataset.a); return pintarEstadisticas();
    // tipos
    case 'ir-tipos': return irA('tipos');
    case 'ir-ayuda': return irA('ayuda');
    case 'editar-tipo': return editarTipo(M.tipo(el.dataset.id), false);
    case 'nuevo-tipo': {
      const orden = Math.max(0, ...M.tipos().map(t => t.orden || 0)) + 1;
      return editarTipo({ id: 't-' + DB.uid().slice(0, 10), col: 'tipo', nombre: '', plural: '', notion: '', icono: '⭐', color: M.COLORES[orden % M.COLORES.length], orden, v: 2,
        campos: [{ id: 'titulo', nombre: 'Título', tipo: 'texto', col: 'Name' }, { id: 'autor', nombre: 'Autor', tipo: 'multi', col: 'Author' }, { id: 'valoracion', nombre: 'Valoración', tipo: 'valoracion', col: 'Score /5' }, { id: 'resumen', nombre: 'Resumen', tipo: 'largo', col: 'Summary' }] }, true);
    }
    case 'color-tipo':
      E.tipoEdit.color = el.dataset.c;
      $$('[data-accion="color-tipo"]').forEach(b => b.classList.toggle('activo', b.dataset.c === el.dataset.c));
      return;
    case 'mas-campo':
      E.tipoEdit.campos.push({ id: 'c' + DB.uid().slice(0, 8), nombre: '', tipo: 'texto' });
      pintarTipo();
      { const ins = $$('#p-tipo [data-cn]'); ins[ins.length - 1].focus(); }
      return;
    case 'campo-mover': {
      const i = Number(el.dataset.i), j = i + Number(el.dataset.d), cs = E.tipoEdit.campos;
      if (j < 0 || j >= cs.length) return;
      [cs[i], cs[j]] = [cs[j], cs[i]];
      return pintarTipo();
    }
    case 'campo-quitar': E.tipoEdit.campos.splice(Number(el.dataset.i), 1); return pintarTipo();
    case 'guardar-tipo': if (await guardarTipo()) { history.back(); aviso('Tipo guardado ✔', 1500); } return;
    case 'borrar-tipo': {
      const n = usosTipo(E.tipoEdit.id);
      if (n) return aviso(`Hay ${n} registros o pendientes de este tipo. Bórralos antes de borrar el tipo.`, 5000);
      if (!(await confirmar('¿Borrar este tipo?', esc(E.tipoEdit.nombre), 'Borrar', 'peligro'))) return;
      await DB.borrar(E.tipoEdit.id);
      E.tipoOriginal = JSON.stringify(E.tipoEdit);
      history.back();
      return aviso('Tipo borrado');
    }
    // ajustes
    case 'tema':
      App.ajustes.tema = el.dataset.t; App.guardarAjustes(); aplicarTema();
      $$('[data-accion="tema"]').forEach(b => b.classList.toggle('activo', b.dataset.t === App.ajustes.tema));
      return;
    case 'probar':
      if (!Sync.configurado()) return aviso('Primero pega la URL del script.');
      aviso('Probando…', 20000);
      return comprobarHoja(true);
    case 'sync': return Sync.ahora({ manual: true });
    case 'restaurar': return restaurar(false);
    case 'exportar': return exportar();
    case 'importar': return $('#f-copia').click();
    case 'borrar-todo': return borrarTodo();
  }
}

document.addEventListener('click', e => {
  if (modalActual) {
    const r = e.target.closest('[data-r]');
    if (r && $('#modal').contains(r)) return cerrarModal(r.dataset.r);
    if (e.target.id === 'modal') return cerrarModal(null);
    return;
  }
  const tab = e.target.closest('[data-tab]');
  if (tab) return irTab(tab.dataset.tab);
  const a = e.target.closest('[data-accion]');
  if (a) { if (!a.disabled) accion(a.dataset.accion, a); return; }
  const ab = e.target.closest('[data-abrir]');
  if (ab) return abrirRegistro(ab.dataset.abrir);
  const d = e.target.closest('[data-dia]');
  if (d) return seleccionarDia(d.dataset.dia);
});

// Varias opciones: se añade al escribir una coma, al pulsar Intro o al elegir una sugerencia
document.addEventListener('keydown', e => {
  if (e.target.dataset && e.target.dataset.multi !== undefined && e.key === 'Enter') { e.preventDefault(); anadirMulti(e.target); }
});

// Lo que se escribe en los editores va directamente al borrador
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.multi !== undefined) {
    if (t.value.includes(',') || (e.inputType === 'insertReplacementText' || !e.inputType)) anadirMulti(t);
    return;
  }
  if (t.closest('#p-editor, #p-entreno') && E.edit) {
    if (t.dataset.v !== undefined) E.edit.valores[t.dataset.v] = t.value;
    else if (t.dataset.f !== undefined) E.edit[t.dataset.f] = t.value;
    else if (t.dataset.m !== undefined) { E.edit.metros[t.dataset.m] = num(t.value); actualizarOtros(); }
    else if (t.dataset.ej !== undefined) {
      const ej = E.edit.ejercicios[Number(t.dataset.ej)];
      if (t.dataset.s !== undefined) ej.series[Number(t.dataset.s)][t.dataset.k] = num(t.value);
      else ej[t.dataset.k] = t.value;
    }
  } else if (t.closest('#p-tipo') && E.tipoEdit) {
    const tp = E.tipoEdit;
    if (t.dataset.t !== undefined) { tp[t.dataset.t] = t.value; if (t.dataset.t === 'nombre') $('#titulo').textContent = t.value || 'Nuevo tipo'; }
    else if (t.dataset.cn !== undefined) tp.campos[Number(t.dataset.cn)].nombre = t.value;
    else if (t.dataset.co !== undefined) tp.campos[Number(t.dataset.co)].opciones = t.value.split(',').map(x => x.trim()).filter(Boolean);
  }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.multi !== undefined && E.edit) { anadirMulti(t, false); return; }
  if (t.dataset.ct !== undefined && E.tipoEdit) {
    const c = E.tipoEdit.campos[Number(t.dataset.ct)];
    c.tipo = t.value;
    if (c.tipo === 'opciones' && !c.opciones) c.opciones = [];
    pintarTipo();
  }
});

$('#b-atras').addEventListener('click', () => history.back());
$('#b-nube').addEventListener('click', () => {
  if (!Sync.configurado()) {
    if (pila.length === 1) irTab('ajustes');
    return aviso('Para guardar en Drive, pon la URL del script en Ajustes.');
  }
  Sync.ahora({ manual: true });
});
$('#f-galeria').addEventListener('change', e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (f) usarImagen(f);
});
$('#f-notion').addEventListener('change', e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (f) importarNotion(f);
});
$('#f-copia').addEventListener('change', e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (f) importar(f);
});

// ---------- arranque ----------
async function iniciar() {
  aplicarTema();
  try {
    await DB.iniciar();
  } catch (e) {
    document.body.innerHTML = '<p style="padding:20px">No se pudo abrir el almacenamiento del móvil. Cierra la app y vuelve a abrirla.</p>';
    return;
  }
  await asegurarTipos();
  DB.alCambiar(() => { pintarNube(); Sync.programar(); });
  Sync.alCambiar(pintarNube);
  history.replaceState({ n: 1 }, '');
  mostrar();
  pintarNube();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if (App.ajustes.auto && Sync.configurado()) setTimeout(() => Sync.ahora(), 1500);
}

if ('serviceWorker' in navigator) {
  const habia = !!navigator.serviceWorker.controller;
  let recargando = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (habia && !recargando) { recargando = true; location.reload(); }
  });
  navigator.serviceWorker.register('sw.js').then(r => r.update()).catch(() => {});
}

iniciar();
