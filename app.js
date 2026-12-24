// Experiencia · núcleo: utilidades, navegación, calendario, añadir, acciones y arranque
// (las vistas, los editores y los ajustes están en vistas.js, editores.js y ajustes.js)
'use strict';
(self.EXP_V = self.EXP_V || {}).app = 'v11';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const M = Modelo;
const clonar = o => JSON.parse(JSON.stringify(o));
const num = v => { const s = String(v ?? '').trim().replace(',', '.'); if (s === '') return ''; const n = Number(s); return isFinite(n) ? n : ''; };
const numTxt = M.numTxt;

// ---------- ajustes (cifrados con la clave de datos si el cifrado está activado) ----------
const AJ = 'exp-ajustes', TEMA = 'exp-tema';
let colaAjustes = Promise.resolve();
const App = {
  ajustes: { tema: 'auto', url: '', clave: '', auto: true, ultimaSync: 0 },
  listo: false,
  guardarAjustes() {
    localStorage.setItem(TEMA, this.ajustes.tema || 'auto');
    const datos = Object.assign({}, this.ajustes);
    colaAjustes = colaAjustes.then(async () => {
      localStorage.setItem(AJ, DB.cifrado() ? await Cripto.cifrar(DB.clave(), datos, AJ) : JSON.stringify(datos));
    }).catch(e => aviso('No se pudieron guardar los ajustes en el móvil: ' + e.message, 6000));
    return colaAjustes;
  },
  aviso
};

async function cargarAjustes() {
  const viejo = localStorage.getItem('experiencia-ajustes'); // v1 y v2
  if (viejo) {
    if (!localStorage.getItem(AJ)) localStorage.setItem(AJ, viejo);
    localStorage.removeItem('experiencia-ajustes');
  }
  const raw = localStorage.getItem(AJ);
  let a = {};
  if (raw) { try { a = raw.startsWith('c1:') ? await Cripto.descifrar(DB.clave(), raw, AJ) : JSON.parse(raw); } catch (e) { a = {}; } }
  Object.assign(App.ajustes, a);
  if (localStorage.getItem(TEMA)) App.ajustes.tema = localStorage.getItem(TEMA);
  if (raw && (DB.cifrado() !== raw.startsWith('c1:'))) await App.guardarAjustes();
}

// ---------- estado de la interfaz ----------
const E = {
  mes: null, dia: M.hoy(),
  filtroLista: 'todos', busca: '', limiteLista: 200, listaModo: 'todo', verCat: null, limiteCat: 100,
  filtroPend: 'todos', listaEstado: 'proceso',
  ordenReg: { k: 'fecha', dir: -1 }, ordenPend: { k: 'titulo', dir: 1 }, statsParam: {},
  anio: new Date().getFullYear(), statsGrupo: 'puntual', statsCat: null, verOcultas: false, leer: null,
  grupoAnadir: 'puntual', elegirTipoId: null,
  edit: null, editOriginal: '', editModo: 'registro', esNuevo: false, imgsNuevas: [], imgInicial: null, actPlantilla: false,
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
    const f = caja.querySelector('[autofocus]');
    if (f) setTimeout(() => f.focus(), 120);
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
  lectura: { titulo: tituloLectura, pintar: pintarLectura },
  plantillas: { titulo: () => { const t = M.tipo(E.elegirTipoId); return t ? t.nombre : ''; }, pintar: pintarPlantillas },
  tipos: { titulo: () => 'Categorías', pintar: pintarTipos },
  categoria: { titulo: () => { const t = M.tipo(E.verCat); return t ? `${M.iconoSeguro(t.icono)} ${t.nombre}` : ''; }, pintar: pintarCategoria },
  tipo: { titulo: () => (E.tipoNuevo ? 'Nueva categoría' : (E.tipoEdit && E.tipoEdit.nombre) || 'Categoría'), pintar: pintarTipo, guarda: 'tipo' },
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
  $('#b-editar').hidden = p !== 'lectura';
  pintarOjo();
  def.pintar();
  $('#titulo').textContent = def.titulo();
}
function irA(p) {
  pila.push(p);
  history.pushState({ n: pila.length }, '');
  mostrar();
  window.scrollTo(0, 0);
}
// Cambia la pantalla de arriba por otra (sin añadir un paso al «atrás»)
function irEnLugar(p) {
  pila[pila.length - 1] = p;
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
      E.actPlantilla = false;
      $('#p-editor').innerHTML = '';
      $('#p-entreno').innerHTML = '';
    }
  },
  tipo: {
    hayCambios: () => !!E.tipoEdit && JSON.stringify(E.tipoEdit) !== E.tipoOriginal,
    async preguntar() {
      const r = await modal(`<h3>¿Guardar los cambios de la categoría?</h3><div class="modal-botones"><button class="btn" data-r="descartar">Descartar</button><button class="btn primario" data-r="guardar">Guardar</button></div>`);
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
    ? `<div class="mini con-img" style="--c:${c}"><img data-img="${esc(o.imagen)}" alt=""></div>`
    : `<div class="mini" style="--c:${c}">${esc(M.icono(o))}</div>`;
}
function tarjeta(o, { fecha = false, dia = '', lado = '', attr = `data-abrir="${esc(o.id)}"` } = {}) {
  const c = M.color(o);
  const e = M.estrellas(o);
  const sub = M.subtitulo(o);
  return `<div class="tarjeta" ${attr}>${miniHtml(o)}<div class="txt">
    <div class="t1">${esc(M.titulo(o))}</div>
    ${sub ? `<div class="t2">${esc(sub)}</div>` : ''}
    <div class="t3"><span class="etq" style="--c:${c}">${esc(M.nombreTipo(o))}</span>${e ? `<span class="est">${ico('star-llena').repeat(e)}</span>` : ''}${o.imprescindible ? `<span class="top" title="Imprescindible">${ico('sparkle-llena')}</span>` : ''}${(fecha || M.variosDias(o)) && o.fecha ? `<span>${M.rangoTxt(o)}</span>` : ''}${dia && M.variosDias(o) ? `<span class="dia-n">día ${M.entre(o.fecha, dia) + 1} de ${M.nDias(o)}</span>` : ''}</div>
  </div>${lado}</div>`;
}

// ---------- categorías ocultas por defecto ----------
// Hasta pulsar el ojo de la barra es como si no existieran: ni en el calendario, ni en Registros, Listas,
// Estadísticas, Añadir o Ajustes → Categorías. Solo cambia lo que se ve; los datos se guardan y envían igual.
// Al abrir la app siempre empiezan escondidas (E.verOcultas no se guarda).
const tipoOculto = id => !!(M.tipo(id) || {}).oculta;
const seVe = o => E.verOcultas || !tipoOculto(o.tipoId);
const tiposV = g => M.tipos(g).filter(t => E.verOcultas || !t.oculta);
const verDe = col => DB.todos(col).filter(seVe);
const CON_OJO = ['calendario', 'lista', 'pendientes', 'estadisticas', 'tipos'];
// El ojo de la barra: solo sale si hay alguna categoría oculta y en las pantallas donde cambia algo
function pintarOjo() {
  const b = $('#b-ojo');
  b.hidden = !CON_OJO.includes(pila[pila.length - 1]) || !M.tipos().some(t => t.oculta);
  b.classList.toggle('activo', E.verOcultas);
  b.setAttribute('aria-pressed', E.verOcultas);
  b.title = E.verOcultas ? 'Esconder las categorías ocultas' : 'Mostrar las categorías ocultas';
  b.setAttribute('aria-label', b.title);
  b.innerHTML = ico(E.verOcultas ? 'eye' : 'eye-slash');
}

// ---------- calendario ----------
function porDia() {
  const m = new Map();
  DB.todos('registro').forEach(o => { if (!o.fecha || !seVe(o)) return; (M.variosDias(o) ? M.diasDe(o) : [o.fecha]).forEach(f => { if (!m.has(f)) m.set(f, []); m.get(f).push(o); }); });
  m.forEach(l => l.sort((a, b) => M.variosDias(b) - M.variosDias(a) || (a.creado || 0) - (b.creado || 0)));
  return m;
}
const esDiario = o => M.grupo(M.tipo(o.tipoId)) === 'diario';

// Casilla: arriba lo puntual (portada o icono), abajo un punto de color por categoría diaria
function celdaHtml(l) {
  const pun = l.filter(o => !esDiario(o) && !M.variosDias(o)); // los de varios días van en franjas
  const dia = l.filter(esDiario);
  const vis = pun.length > 2 ? pun.slice(0, 1) : pun;
  const arriba = vis.map(o => (o.imagen
    ? `<span class="p"><img data-img="${esc(o.imagen)}" alt=""></span>`
    : `<span class="p ic" style="--c:${M.color(o)}">${esc(M.icono(o))}</span>`)).join('') + (pun.length > 2 ? `<span class="mas">+${pun.length - 1}</span>` : '');
  const cats = [...new Set(dia.map(o => o.tipoId))];
  const abajo = cats.slice(0, 5).map(id => `<i class="pt" style="background:${M.tono((M.tipo(id) || {}).color)}"></i>`).join('');
  return `<span class="fila1">${arriba}</span><span class="fila2">${abajo}</span>`;
}

// Eventos de varios días: una línea fina al pie de las casillas, una por semana y en dos carriles como mucho.
// Devuelve el HTML de las franjas y, por día, cuántos carriles hay que reservar y cuántos eventos no caben.
const CARRILES = 2;
function franjas(y, m, desfase, total) {
  const pre = `${y}-${M.pad(m + 1)}-`, ini = pre + '01', ult = pre + M.pad(total);
  const l = DB.todos('registro').filter(o => seVe(o) && M.variosDias(o) && o.fecha <= ult && M.fin(o) >= ini)
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || M.fin(b).localeCompare(M.fin(a)) || (a.creado || 0) - (b.creado || 0));
  const reserva = {}, sobran = {};
  let html = '';
  for (let s = 0; s * 7 < desfase + total; s++) {
    const d0 = Math.max(1, s * 7 - desfase + 1), d1 = Math.min(total, s * 7 - desfase + 7);
    const libre = []; // último día ocupado en cada carril
    l.forEach(o => {
      const a = o.fecha < ini ? 1 : Number(o.fecha.slice(8)), b = M.fin(o) > ult ? total : Number(M.fin(o).slice(8));
      const da = Math.max(a, d0), db = Math.min(b, d1);
      if (da > db) return;
      let k = libre.findIndex(x => x < da);
      if (k < 0) k = libre.length;
      libre[k] = db;
      for (let d = da; d <= db; d++) { if (k < CARRILES) reserva[d] = Math.max(reserva[d] || 0, k + 1); else sobran[d] = (sobran[d] || 0) + 1; }
      if (k >= CARRILES) return;
      const empieza = o.fecha === pre + M.pad(da), acaba = M.fin(o) === pre + M.pad(db);
      const col = (desfase + da - 1) % 7 + 1;
      html += `<span class="franja c${k}${empieza ? ' ini' : ''}${acaba ? ' fin' : ''}" style="--c:${M.color(o)};grid-row:${s + 1};grid-column:${col} / span ${db - da + 1}">${'<i></i>'.repeat(db - da + 1)}</span>`;
    });
  }
  // El nombre va en la leyenda: «Lisboa 9–15» o, si cruza de mes, «Girona 29/12–02/01»
  const dm = f => f.slice(8) + '/' + f.slice(5, 7);
  const leyenda = l.map(o => { const b = M.fin(o); return `<span class="ley-viaje"><i style="background:${M.color(o)}"></i>${esc(M.icono(o))} ${esc(M.titulo(o))} <small>${o.fecha.slice(0, 7) === b.slice(0, 7) ? `${Number(o.fecha.slice(8))}–${Number(b.slice(8))}` : `${dm(o.fecha)}–${dm(b)}`}</small></span>`; }).join('');
  return { html, reserva, sobran, leyenda };
}

function pintarCalendario() {
  if (!E.mes) { const d = M.deIso(E.dia); E.mes = { y: d.getFullYear(), m: d.getMonth() }; }
  const { y, m } = E.mes;
  const dias = porDia();
  const desfase = (new Date(y, m, 1).getDay() + 6) % 7;
  const total = new Date(y, m + 1, 0).getDate();
  const hoy = M.hoy();
  let celdas = '';
  const enMes = new Set();
  const fr = franjas(y, m, desfase, total);
  for (let i = 0; i < desfase; i++) celdas += `<div class="celda vacia" style="grid-row:1;grid-column:${i + 1}"></div>`;
  for (let d = 1; d <= total; d++) {
    const f = `${y}-${M.pad(m + 1)}-${M.pad(d)}`;
    const l = dias.get(f) || [];
    l.filter(esDiario).forEach(o => enMes.add(o.tipoId));
    const dow = (desfase + d - 1) % 7;
    celdas += `<button class="celda${f === hoy ? ' hoy' : ''}${f === E.dia ? ' sel' : ''}${dow >= 5 ? ' finde' : ''}" data-dia="${f}" style="grid-row:${Math.floor((desfase + d - 1) / 7) + 1};grid-column:${dow + 1}"><span class="num">${d}</span>${fr.sobran[d] ? `<span class="mas-fr">+${fr.sobran[d]}</span>` : ''}${l.length ? celdaHtml(l) : ''}${fr.reserva[d] ? `<span class="hueco h${fr.reserva[d]}"></span>` : ''}</button>`;
  }
  const leyenda = M.tipos('diario').filter(t => enMes.has(t.id))
    .map(t => `<span><i style="background:${M.tono(t.color)}"></i>${esc(t.nombre)}</span>`).join('');
  const sec = $('#p-calendario');
  sec.innerHTML = `<div class="mes"><button class="flecha" data-accion="mes" data-d="-1" aria-label="Mes anterior">${ico('caret-left')}</button>
      <button id="mes-titulo" data-accion="mes-hoy">${M.mayus(M.MESES[m])} ${y}</button>
      <button class="flecha" data-accion="mes" data-d="1" aria-label="Mes siguiente">${ico('caret-right')}</button></div>
    <div class="semana">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(x => `<div>${x}</div>`).join('')}</div>
    <div class="cal" id="cal">${celdas}${fr.html}</div>
    ${fr.leyenda ? `<div class="leyenda cal-leyenda">${fr.leyenda}</div>` : ''}
    ${leyenda ? `<div class="leyenda cal-leyenda">${leyenda}</div>` : ''}
    <div class="dia" id="dia"></div>`;
  pintarDia(dias.get(E.dia) || []);
  Imagenes.pintar($('#cal'));
}

function pintarDia(l) {
  const caja = $('#dia');
  if (!caja) return;
  const pun = l.filter(o => !esDiario(o)), dia = l.filter(esDiario);
  let h = `<h2>${M.mayus(M.larga(E.dia))}</h2>`;
  if (!l.length) h += '<div class="vacio">Nada registrado este día</div>';
  if (pun.length) h += `<div class="seccion-dia">${ico('star')}Puntual</div><div class="lista">${pun.map(o => tarjeta(o, { dia: E.dia })).join('')}</div>`;
  if (dia.length) h += `<div class="seccion-dia">${ico('repeat')}Diario</div><div class="lista">${dia.map(o => tarjeta(o)).join('')}</div>`;
  h += `<div class="fila-btn"><button class="btn primario ancho" data-accion="anadir">${ico('plus')}Añadir</button></div>`;
  caja.innerHTML = h;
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

function irDia(fecha) {
  E.dia = fecha;
  const d = M.deIso(fecha);
  E.mes = { y: d.getFullYear(), m: d.getMonth() };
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
const botonTipo = t => `<button data-r="t:${esc(t.id)}"><span>${esc(M.iconoSeguro(t.icono))}</span>${esc(t.nombre)}</button>`;

function anadirHtml() {
  const g = E.grupoAnadir;
  let h = `<h3>¿Qué quieres registrar?</h3>
    <div class="segmentos" style="margin-bottom:6px"><button data-seg="puntual" class="${g === 'puntual' ? 'activo' : ''}">${ico('star')}Puntual</button><button data-seg="diario" class="${g === 'diario' ? 'activo' : ''}">${ico('repeat')}Diario</button></div>`;
  if (g === 'puntual') {
    const pend = verDe('pendiente');
    h += `<div class="grupo-cab">Puntual <small>· una obra, un evento</small></div>
      <div class="rejilla-tipos">${tiposV('puntual').map(botonTipo).join('')}<button class="mas" data-r="nuevo:puntual"><span>${ico('plus')}</span>Otra categoría</button></div>`;
    if (pend.length) h += `<div class="grupo-cab">Listas</div><button class="btn ancho" data-r="p">${ico('bookmark-simple')}Uno de mis pendientes o en proceso (${pend.length})</button>`;
  } else {
    const ds = tiposV('diario').filter(t => t.id !== 'd-misc');
    const ent = ds.filter(t => t.entreno), otros = ds.filter(t => !t.entreno);
    h += `<div class="grupo-cab">Entrenamientos</div><div class="rejilla-tipos">${ent.map(botonTipo).join('')}<button class="mas" data-r="nuevo:diario:entreno"><span>${ico('plus')}</span>Otra categoría</button></div>
      <div class="grupo-cab">Otros diarios</div><div class="rejilla-tipos">${otros.map(botonTipo).join('')}<button class="mas" data-r="nuevo:diario"><span>${ico('plus')}</span>Otra categoría</button></div>`;
    if (tiposV('diario').some(t => t.id === 'd-misc')) h += `<div class="grupo-cab">Miscelánea</div><button class="btn ancho" data-r="t:d-misc">${ico('pencil-simple')}Apuntar otra cosa</button>`;
  }
  return h;
}

async function anadir() {
  const r = await modal(anadirHtml());
  const v = r.v;
  if (!v) return;
  if (v === 'p') return elegirPendiente();
  if (v.startsWith('nuevo:')) return nuevaCategoria(v.split(':')[1], v.endsWith(':entreno'));
  if (v.startsWith('t:')) return nuevoRegistro(v.slice(2), E.dia);
}

// Borrador de registro, vacío o a partir de un entrenamiento precargado
function borrador(t, fecha, plantilla) {
  const o = { id: DB.uid(), col: 'registro', tipoId: t.id, fecha, valores: {}, imagen: null };
  if (M.esEntreno(t)) Object.assign(o, { descripcion: '', duracion: '', metros: { total: '', crol: '', espalda: '', braza: '' },
    ejercicios: M.formato(t) === 'ejercicios' ? [{ nombre: '', series: [{ reps: '', kg: '' }] }] : [], km: '', desnivel: '' });
  if (plantilla) {
    ['descripcion', 'duracion', 'metros', 'ejercicios', 'km', 'desnivel', 'valores'].forEach(k => { if (plantilla[k] !== undefined) o[k] = clonar(plantilla[k]); });
    o.desde = plantilla.id;
  }
  return o;
}
const pantallaDe = t => (M.esEntreno(t) ? 'entreno' : 'editor');

function nuevoRegistro(tipoId, fecha) {
  const t = M.tipo(tipoId);
  if (!t) return;
  if (M.grupo(t) === 'diario' && DB.todos('plantilla').some(p => p.tipoId === tipoId)) {
    E.elegirTipoId = tipoId;
    return irA('plantillas');
  }
  empezarEdicion(borrador(t, fecha), 'registro', true);
  irA(pantallaDe(t));
}

async function elegirPendiente() {
  const l = verDe('pendiente').sort((a, b) => (a.estado === 'proceso' ? 0 : 1) - (b.estado === 'proceso' ? 0 : 1) || a.creado - b.creado);
  const r = await modal(`<h3>¿Cuál has acabado el ${M.corta(E.dia)}?</h3><div class="lista">${l.map(o => tarjeta(o, { attr: `data-r="${esc(o.id)}"` })).join('')}</div>`);
  const p = r.v && DB.get(r.v);
  if (p && M.esRango(M.tipo(p.tipoId))) return marcarHecho(p.id, E.dia);
  if (p) await convertir(p, E.dia);
}

// Pendiente → registro del calendario
async function marcarHecho(id, dia = M.hoy()) {
  if (E.edit && E.edit.id === id && GUARDAS.editor.hayCambios()) { if (!(await guardarEdicion())) return; }
  const p = DB.get(id);
  if (!p) return;
  const rango = M.esRango(M.tipo(p.tipoId));
  const r = await modal(`<h3>${rango ? '¿Cuándo fue?' : '¿Qué día lo acabaste?'}</h3><p>${esc(M.titulo(p))}</p>
    ${rango ? `<div class="metros"><label class="campo"><span>Desde</span><input type="date" name="fecha" value="${dia}"></label><label class="campo"><span>Hasta</span><input type="date" name="fin" value="${dia}"></label></div>` : `<label class="campo"><input type="date" name="fecha" value="${dia}"></label>`}
    <div class="modal-botones"><button class="btn" data-r="no">Cancelar</button><button class="btn primario" data-r="si">Pasar al calendario</button></div>`);
  if (r.v !== 'si' || !r.datos.fecha) return;
  if (r.datos.fin && r.datos.fin < r.datos.fecha) return aviso('La fecha de fin es anterior a la de inicio.', 4500);
  await convertir(p, r.datos.fecha, r.datos.fin);
}

async function convertir(p, fecha, fin) {
  const reg = { id: DB.uid(), col: 'registro', tipoId: p.tipoId, fecha, valores: clonar(p.valores || {}), imagen: p.imagen || null };
  if (p.imprescindible) reg.imprescindible = true;
  if (fin && fin > fecha) reg.fechaFin = fin;
  await DB.guardar(clonar(reg));
  await DB.borrar(p.id);
  irDia(fecha);
  const enEditor = pila[pila.length - 1] === 'editor';
  if (enEditor) GUARDAS.editor.alSalir();
  empezarEdicion(reg, 'registro', false);
  if (enEditor) mostrar(); else irA('editor');
  aviso('Pasado al calendario. Ya puedes poner la valoración.');
}

// ---------- acciones (clics) ----------
async function accion(a, el) {
  const o = E.edit;
  switch (a) {
    // calendario y añadir
    case 'mes': return cambiarMes(Number(el.dataset.d));
    case 'mes-hoy': irDia(M.hoy()); return pintarCalendario();
    case 'anadir': return anadir();
    // editores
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
    case 'icono-misc':
      o.icono = o.icono === el.dataset.i ? '' : el.dataset.i;
      $$('[data-accion="icono-misc"]').forEach(b => b.classList.toggle('activo', b.dataset.i === o.icono));
      return;
    case 'multi-quitar': {
      const l = (o.valores[el.dataset.c] || []).slice();
      l.splice(Number(el.dataset.i), 1);
      o.valores[el.dataset.c] = l;
      return pintarMulti(el.dataset.c, false);
    }
    case 'lugar-mas': { const i = $('[data-lugar]', el.parentElement); if (i.value.trim()) anadirLugar(i); else i.focus(); return; }
    case 'lugar-quitar': {
      const l = listaLugares(o.valores[el.dataset.c]);
      l.splice(Number(el.dataset.i), 1);
      o.valores[el.dataset.c] = l;
      return pintarMulti(el.dataset.c, false);
    }
    case 'estado-pend':
      o.estado = el.dataset.e;
      $$('[data-accion="estado-pend"]').forEach(b => b.classList.toggle('activo', b.dataset.e === o.estado));
      $('#titulo').textContent = tituloEditor();
      return;
    case 'act-plantilla': E.actPlantilla = !E.actPlantilla; el.checked = E.actPlantilla; return;
    case 'como-plantilla': return guardarComoPlantilla();
    case 'pegar':
      try { await usarImagen(await Imagenes.leerPortapapeles()); }
      catch (e) { aviso(e.name === 'NotAllowedError' ? 'Chrome no ha dejado leer el portapapeles. Mantén pulsada la zona «Mantén pulsado aquí y pega» y elige «Pegar».' : e.message, 6500); }
      return;
    case 'galeria': return $('#f-galeria').click();
    case 'quitar-portada': o.imagen = null; return pintarPortada();
    case 'ver-portada':
      if (o && o.imagen) return modal(`<img class="ver-portada" data-img="${esc(o.imagen)}" data-grande="1" alt="Portada"><div class="modal-botones"><button class="btn" data-r="ok">Cerrar</button></div>`);
      return aviso('Copia una imagen y pulsa «Pegar», o elige una de la galería.');
    case 'guardar-edit': {
      if (!(await guardarEdicion())) return;
      const escondido = E.edit && !seVe(E.edit);
      history.back();
      return escondido ? aviso('Guardado en una categoría oculta. Para verlo, toca el ojo de arriba.', 4000) : aviso('Guardado', 1500);
    }
    case 'cancelar': return salirSinGuardar();
    case 'borrar-edit': return borrarEdicion();
    case 'hecho': return marcarHecho(el.dataset.id);
    // entrenamientos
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
    case 'copiar-ultima': return copiarUltima();
    // precargados
    case 'usar-plantilla': return usarPlantilla(el.dataset.id);
    case 'en-blanco': { const t = M.tipo(E.elegirTipoId); empezarEdicion(borrador(t, E.dia), 'registro', true); return irEnLugar(pantallaDe(t)); }
    case 'gestionar-tipo': return editarTipo(M.tipo(el.dataset.id), false);
    case 'nueva-plantilla': return nuevaPlantilla(el.dataset.id);
    case 'lista-modo': E.listaModo = el.dataset.m; return pintarLista();
    case 'ver-cat': E.verCat = el.dataset.id; E.limiteCat = 100; return irA('categoria');
    case 'mas-cat': E.limiteCat += 100; return pintarCategoria();
    case 'cat-anadir': E.dia = M.hoy(); return nuevoRegistro(E.verCat, M.hoy());
    case 'usar-hoy': { const p = DB.get(el.dataset.id); const t = p && M.tipo(p.tipoId); if (!t) return; E.dia = M.hoy(); empezarEdicion(borrador(t, M.hoy(), p), 'registro', true); return irA(pantallaDe(t)); }
    case 'editar-plantilla': { const p = DB.get(el.dataset.id); if (!p) return; empezarEdicion(p, 'plantilla', false); return irA(pantallaDe(M.tipo(p.tipoId))); }
    case 'leer': return abrirRegistro(el.dataset.id);
    case 'editar-lectura': return editarRegistro(E.leer);
    case 'borrar-plantilla': return borrarPlantilla(el.dataset.id);
    // listas
    case 'ver-elementos': {
      const t = E.tipoEdit && M.tipo(E.tipoEdit.id);
      if (!t) return;
      if (el.dataset.d === 'listas') {
        const ps = DB.todos('pendiente').filter(o => o.tipoId === t.id);
        if (!ps.some(o => (o.estado || 'pendiente') === E.listaEstado)) E.listaEstado = ps.some(o => o.estado === 'proceso') ? 'proceso' : 'pendiente';
        E.filtroPend = t.id;
        return irA('pendientes');
      }
      if (M.grupo(t) === 'diario') { E.verCat = t.id; E.limiteCat = 100; return irA('categoria'); }
      E.listaModo = 'todo'; E.filtroLista = t.id; E.busca = ''; E.limiteLista = 200;
      const b = $('#busca'); if (b) b.value = '';
      return irA('lista');
    }
    case 'orden-dir': {
      const o = el.dataset.l === 'reg' ? E.ordenReg : E.ordenPend;
      o.dir = -o.dir;
      return el.dataset.l === 'reg' ? pintarLista() : pintarPendientes();
    }
    case 'filtro-lista': E.filtroLista = el.dataset.k; E.limiteLista = 200; return pintarLista();
    case 'mas-lista': E.limiteLista += 200; return pintarResLista();
    case 'filtro-pend': E.filtroPend = el.dataset.k; return pintarPendientes();
    case 'lista-estado': E.listaEstado = el.dataset.e; E.filtroPend = 'todos'; return pintarPendientes();
    case 'nuevo-pendiente': return nuevoPendiente();
    // estadísticas
    case 'anio': E.anio = Number(el.dataset.a); return pintarEstadisticas();
    case 'stats-grupo': E.statsGrupo = el.dataset.g; E.statsCat = null; return pintarEstadisticas();
    case 'ver-ocultas': E.verOcultas = !E.verOcultas; return mostrar();
    case 'stats-cat': E.statsCat = E.statsCat === el.dataset.id ? null : el.dataset.id; pintarEstadisticas(); { const d = $('#stats-detalle'); if (d) d.scrollIntoView({ behavior: 'smooth', block: 'start' }); } return;
    // categorías
    case 'ir-tipos': return irA('tipos');
    case 'ir-ayuda': return irA('ayuda');
    case 'editar-tipo': return editarTipo(M.tipo(el.dataset.id), false);
    case 'nuevo-tipo': return nuevaCategoria(el.dataset.g || 'puntual', false, true);
    case 'color-tipo':
      E.tipoEdit.color = el.dataset.c;
      $$('[data-accion="color-tipo"]').forEach(b => b.classList.toggle('activo', b.dataset.c === el.dataset.c));
      return;
    case 'grupo-tipo': E.tipoEdit.grupo = el.dataset.g; if (el.dataset.g === 'puntual') E.tipoEdit.formato = 'campos'; return pintarTipo();
    case 'formato-tipo': return cambiarFormato(el.dataset.f);
    case 'oculta-tipo': if (el.checked) E.tipoEdit.oculta = true; else delete E.tipoEdit.oculta; return;
    case 'rango-tipo': if (el.checked) E.tipoEdit.rango = true; else delete E.tipoEdit.rango; return;
    case 'foto-tipo': if (el.checked) delete E.tipoEdit.sinFoto; else E.tipoEdit.sinFoto = true; return;
    case 'flag-tipo': E.tipoEdit[el.dataset.f] = !E.tipoEdit[el.dataset.f]; el.classList.toggle('activo', !!E.tipoEdit[el.dataset.f]); return;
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
    case 'guardar-tipo': {
      if (!(await guardarTipo())) return;
      const escondida = E.tipoEdit.oculta && !E.verOcultas;
      history.back();
      return escondida ? aviso('Categoría guardada y oculta. Para verla, toca el ojo de arriba.', 4000) : aviso('Categoría guardada', 1500);
    }
    case 'borrar-tipo': return borrarTipo();
    // ajustes y seguridad
    default: return accionAjustes(a, el);
  }
}

document.addEventListener('click', e => {
  if (modalActual) {
    const sg = e.target.closest('[data-seg]');
    if (sg && $('#modal').contains(sg)) { E.grupoAnadir = sg.dataset.seg; modalActual.caja.innerHTML = anadirHtml(); return; }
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
document.addEventListener('keydown', e => {
  if (e.target.dataset && e.target.dataset.lugar !== undefined && e.key === 'Enter') { e.preventDefault(); anadirLugar(e.target); }
});
document.addEventListener('input', alEscribir);
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.multi !== undefined && E.edit) { anadirMulti(t, false); return; }
  if (t.dataset.lugar !== undefined && E.edit) { anadirLugar(t, false); return; }
  if (t.dataset.cambiarTipo !== undefined && E.edit) { cambiarTipoEdicion(t.value); return; }
  if (t.id === 'filtro-cat') { E.filtroLista = t.value; E.limiteLista = 200; pintarLista(); return; }
  if (t.id === 'filtro-pend') { E.filtroPend = t.value; pintarPendientes(); return; }
  if (t.id === 'orden-reg' || t.id === 'orden-pend') {
    const o = t.id === 'orden-reg' ? E.ordenReg : E.ordenPend;
    o.k = t.value; o.dir = dirPorDefecto(t.value);
    if (t.id === 'orden-reg') { E.limiteLista = 200; pintarLista(); } else pintarPendientes();
    return;
  }
  if (t.id === 'stats-anio') { E.anio = Number(t.value); pintarEstadisticas(); return; }
  if (t.id === 'stats-param') { E.statsParam[E.statsCat] = t.value; pintarEstadisticas(); return; }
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
    return aviso('Para guardar en Drive, pon la URL y la clave del script en Ajustes.');
  }
  Sync.ahora({ manual: true });
});
$('#f-galeria').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) usarImagen(f); });
$('#f-copia').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importar(f); });
$('#f-notion').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importarNotion(f); });

// ---------- bloqueo al volver tras 5 minutos ----------
let ocultaDesde = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { ocultaDesde = Date.now(); if (App.listo) Diag.testigo(); return; }
  if (DB.cifrado() && ocultaDesde && Date.now() - ocultaDesde > 5 * 60 * 1000) location.reload();
  ocultaDesde = 0;
});

// ---------- arranque ----------
async function iniciar() {
  App.ajustes.tema = localStorage.getItem(TEMA) || (() => { try { return JSON.parse(localStorage.getItem('experiencia-ajustes')).tema; } catch (e) { return ''; } })() || 'auto';
  aplicarTema();
  // Archivos de versiones distintas: se borra la caché de la app y se recarga una vez
  const mal = Diag.mezclados();
  if (mal.length) {
    if (!sessionStorage.getItem('exp-reparar')) {
      sessionStorage.setItem('exp-reparar', '1');
      try {
        for (const k of await caches.keys()) if (k.startsWith('experiencia-')) await caches.delete(k);
        for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
      } catch (e) { /* sin service worker */ }
      location.reload();
      return;
    }
    document.body.innerHTML = '<p style="padding:20px">La app está a medio actualizar (archivos: ' + mal.join(', ') + '). No se ha tocado ningún dato. Comprueba que subiste todos los archivos a GitHub, espera unos minutos y vuelve a abrirla con conexión.</p>';
    return;
  }
  sessionStorage.removeItem('exp-reparar');
  try {
    if (Bloqueo.activo()) DB.usarClave(await Bloqueo.pedir());
    await DB.iniciar();
  } catch (e) {
    document.body.innerHTML = '<p style="padding:20px">No se pudo abrir el almacenamiento del móvil. Cierra la app y vuelve a abrirla.</p>';
    return;
  }
  await cargarAjustes();
  if (DB.cifrado() && await DB.hayEnClaro()) await DB.cifrarTodo(DB.clave()); // por si se cortó al activar el cifrado
  await asegurarTipos();
  const trasPerdida = await Diag.alAbrir();
  DB.alCambiar(() => { pintarNube(); Sync.programar(); Diag.testigo(1000); });
  Sync.alCambiar(pintarNube);
  history.replaceState({ n: 1 }, '');
  App.listo = true;
  mostrar();
  pintarNube();
  if (trasPerdida === 'restaurar') restaurar(true);
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if (App.ajustes.auto && Sync.configurado()) setTimeout(() => Sync.ahora(), 1500);
  if (!Bloqueo.activo() && !localStorage.getItem('exp-asistente')) setTimeout(ofrecerCifrado, 900);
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

