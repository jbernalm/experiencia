// Experiencia · editores: registros, entrenamientos, entrenamientos precargados y categorías
'use strict';

// ---------- borradores ----------
function normalizarBorrador(o) {
  if (!o) return o;
  o.valores = o.valores || {};
  const t = M.tipo(o.tipoId);
  if (M.esEntreno(t)) {
    o.metros = Object.assign({ total: '', crol: '', espalda: '', braza: '' }, o.metros || {});
    o.ejercicios = o.ejercicios || [];
    ['descripcion', 'duracion', 'km', 'desnivel'].forEach(k => { if (o[k] === undefined) o[k] = ''; });
  }
  return o;
}

function empezarEdicion(o, modo, nuevo) {
  E.edit = normalizarBorrador(clonar(o));
  E.editOriginal = JSON.stringify(E.edit);
  E.editModo = modo;
  E.esNuevo = nuevo;
  E.imgsNuevas = [];
  E.imgInicial = o.imagen || null;
  E.actPlantilla = false;
}

// La natación con descripción se abre en la vista de lectura; lo demás, en su editor
function abrirRegistro(id) {
  const o = DB.get(id);
  if (!o) return;
  if (M.formato(M.tipo(o.tipoId)) === 'natacion' && (o.descripcion || '').trim()) { E.leer = id; return irA('lectura'); }
  editarRegistro(id);
}

function editarRegistro(id) {
  const o = DB.get(id);
  if (!o) return;
  const t = M.tipo(o.tipoId);
  empezarEdicion(o, o.col === 'pendiente' ? 'pendiente' : o.col === 'plantilla' ? 'plantilla' : 'registro', false);
  irA(pantallaDe(t));
}

// ---------- vista de lectura (natación) ----------
function tituloLectura() {
  const o = DB.get(E.leer);
  return o ? (o.col === 'plantilla' ? o.nombre : M.nombreTipo(o)) : '';
}

function pintarLectura() {
  const o = DB.get(E.leer), sec = $('#p-lectura');
  if (!o) { sec.innerHTML = ''; setTimeout(() => { if (pila[pila.length - 1] === 'lectura') history.back(); }, 0); return; } // se ha borrado desde el editor
  const m = o.metros || {};
  const pre = o.col === 'plantilla' ? null : o.desde && DB.get(o.desde);
  const bs = Natacion.leer(o.descripcion);
  const estilos = [['crol', 'Crol'], ['espalda', 'Espalda'], ['braza', 'Braza'], ['otros', 'Otros']]
    .map(([k, n]) => ({ k, n, v: k === 'otros' ? M.otrosMetros(m) : Number(m[k]) || 0 })).filter(x => x.v);
  let h = '';
  if (o.fecha) h += `<p class="lec-fecha">${M.mayus(M.larga(o.fecha))}${pre ? ` · ${esc(pre.nombre)}` : ''}</p>`;
  if (m.total || o.duracion) h += `<div class="lec-cifras">${m.total ? `<span><b>${M.miles(m.total)}</b> m</span>` : ''}${o.duracion ? `<span><b>${esc(numTxt(o.duracion))}</b> min</span>` : ''}</div>`;
  if (m.total && estilos.some(x => x.k !== 'otros')) {
    h += `<div class="reparto lec-reparto">${estilos.map(x => `<div style="width:${(x.v / estilos.reduce((a, y) => a + y.v, 0)) * 100}%;background:${COLOR_ESTILO[x.k]}"></div>`).join('')}</div>
      <div class="leyenda">${estilos.map(x => `<span><i style="background:${COLOR_ESTILO[x.k]}"></i>${x.n} ${M.miles(x.v)} m</span>`).join('')}</div>`;
  }
  h += bs.map(b => `<section class="lec-bloque">${b.titulo || b.metros ? `<header><h2>${esc(b.titulo || 'Series')}</h2>${b.metros ? `<b>${M.miles(b.metros)} m</b>` : ''}</header>` : ''}
    ${b.filas.map(f => f.nota ? `<p class="lec-nota">${esc(f.nota)}</p>` : f.texto ? `<p class="lec-texto">${esc(f.texto)}</p>`
      : `<div class="lec-serie"><b>${f.n ? `${f.n} × ` : ''}${M.miles(f.m)} m</b><span>${esc(f.que)}${f.como ? `<small>${esc(f.como)}</small>` : ''}</span>${f.descanso ? `<em title="Descanso">${ico('timer')}${esc(f.descanso)}</em>` : ''}</div>`).join('')}</section>`).join('');
  if (o.col === 'plantilla') h += `<div class="fila-btn"><button class="btn primario ancho" data-accion="usar-hoy" data-id="${esc(o.id)}">${ico('play')}Apuntarlo hoy</button></div>`;
  sec.innerHTML = h;
}

function tituloEditor() {
  const o = E.edit;
  if (!o) return '';
  const t = M.tipo(o.tipoId);
  const n = t ? t.nombre : 'Registro';
  if (E.editModo === 'plantilla') return E.esNuevo ? 'Nuevo precargado' : 'Precargado';
  if (E.editModo === 'pendiente') return (o.estado === 'proceso' ? 'En proceso' : 'Pendiente') + (E.esNuevo ? ': nuevo' : '');
  return E.esNuevo ? `Nuevo: ${n.toLowerCase()}` : n;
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

// ---------- campos ----------
const urlSegura = v => (/^https?:\/\//i.test(String(v || '').trim()) ? String(v).trim() : '');

function campoHtml(t, c, v) {
  const n = esc(c.nombre), id = esc(c.id);
  switch (c.tipo) {
    case 'largo':
      return `<label class="campo"><span>${n}</span><textarea data-v="${id}">${esc(v || '')}</textarea></label>`;
    case 'numero':
      return `<label class="campo"><span>${n}</span><input type="text" inputmode="decimal" data-v="${id}" value="${esc(v ?? '')}" autocomplete="off"></label>`;
    case 'fecha':
      return `<label class="campo"><span>${n}</span><input type="date" data-v="${id}" value="${esc(v || '')}"></label>`;
    case 'valoracion':
      return `<div class="campo"><span>${n}</span><div class="estrellas">${[1, 2, 3, 4, 5].map(k => `<button type="button" data-accion="estrella" data-c="${id}" data-n="${k}" class="${k <= (v || 0) ? 'on' : ''}" aria-label="${k} estrellas">${ico('star-llena')}</button>`).join('')}</div>
        ${M.grupo(t) === 'puntual' ? `<div class="opciones"><button type="button" class="chip${E.edit && E.edit.imprescindible ? ' activo' : ''}" data-accion="top">${ico('sparkle')}Imprescindible</button></div>` : ''}</div>`;
    case 'multi':
      return multiHtml(t, c, v);
    case 'lugar':
      return lugarHtml(t, c, v);
    case 'enlace': {
      const u = urlSegura(v);
      return `<div class="campo" data-campo="${id}"><span>${n}</span><input type="url" inputmode="url" data-v="${id}" value="${esc(v || '')}" placeholder="https://…" autocomplete="off">${u ? `<a class="enlace" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${ico('arrow-square-out')}Abrir enlace</a>` : ''}</div>`;
    }
    case 'opciones':
      return `<div class="campo"><span>${n}</span><div class="opciones">${(c.opciones || []).map(op => `<button type="button" class="chip${v === op ? ' activo' : ''}" data-accion="opcion" data-c="${id}" data-o="${esc(op)}">${esc(op)}</button>`).join('')}</div></div>`;
    case 'sino':
      return `<div class="campo"><span>${n}</span><div class="opciones">${[['1', 'Sí'], ['0', 'No']].map(([k, txt]) => `<button type="button" class="chip${(v === true && k === '1') || (v === false && k === '0') ? ' activo' : ''}" data-accion="sino" data-c="${id}" data-o="${k}">${txt}</button>`).join('')}</div></div>`;
    default: {
      const prev = valoresPrevios(t.id, c.id);
      return `<label class="campo"><span>${n}</span><input type="text" data-v="${id}" value="${esc(v || '')}" ${prev.length ? `list="dl-${id}"` : ''} autocomplete="off" enterkeyhint="next"></label>`
        + (prev.length ? `<datalist id="dl-${id}">${prev.map(x => `<option value="${esc(x)}">`).join('')}</datalist>` : '');
    }
  }
}

// Varias opciones: los valores como etiquetas (tocar para quitar) y una casilla para añadir
function multiHtml(t, c, v) {
  const l = Array.isArray(v) ? v : (v ? [String(v)] : []);
  const prev = valoresPrevios(t.id, c.id).filter(x => !l.some(y => M.normalizar(y) === M.normalizar(x)));
  const id = esc(c.id);
  return `<div class="campo" data-campo="${id}"><span>${esc(c.nombre)}</span>
    ${l.length ? `<div class="opciones">${l.map((x, i) => `<button type="button" class="chip activo" data-accion="multi-quitar" data-c="${id}" data-i="${i}">${esc(x)}${ico('x')}</button>`).join('')}</div>` : ''}
    <input type="text" data-multi="${id}" placeholder="Añadir (separa con comas)" ${prev.length ? `list="dl-${id}"` : ''} autocomplete="off" enterkeyhint="done">
    ${prev.length ? `<datalist id="dl-${id}">${prev.map(x => `<option value="${esc(x)}">`).join('')}</datalist>` : ''}</div>`;
}

// Ubicación: uno o varios lugares, cada uno con su enlace a Google Maps (solo sale ese texto y solo al tocarlo)
const listaLugares = v => (Array.isArray(v) ? v.slice() : v ? [String(v)] : []);
const urlMapa = x => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(x);
function lugarHtml(t, c, v) {
  const l = listaLugares(v), id = esc(c.id);
  const prev = valoresPrevios(t.id, c.id).filter(x => !l.includes(x));
  return `<div class="campo" data-campo="${id}"><span>${esc(c.nombre)}</span>
    ${l.map((x, i) => `<div class="lugar"><a href="${esc(urlMapa(x))}" target="_blank" rel="noopener noreferrer">${ico('map-pin')}<b>${esc(x)}</b><small>Abrir en Maps</small></a><button type="button" class="b-x" data-accion="lugar-quitar" data-c="${id}" data-i="${i}" aria-label="Quitar ${esc(x)}">${ico('x')}</button></div>`).join('')}
    <div class="lugar-mas"><input type="text" data-lugar="${id}" placeholder="${l.length ? 'Añadir otro lugar' : 'Ciudad, dirección o sitio'}" ${prev.length ? `list="dl-${id}"` : ''} autocomplete="off" enterkeyhint="done"><button type="button" class="btn" data-accion="lugar-mas" aria-label="Añadir el lugar">${ico('plus')}</button></div>
    ${prev.length ? `<datalist id="dl-${id}">${prev.map(x => `<option value="${esc(x)}">`).join('')}</datalist>` : ''}</div>`;
}
function anadirLugar(inp, foco = true) {
  const id = inp.dataset.lugar, x = inp.value.trim();
  if (!x || !E.edit) return;
  const l = listaLugares(E.edit.valores[id]);
  if (!l.some(y => M.normalizar(y) === M.normalizar(x))) l.push(x);
  E.edit.valores[id] = l;
  inp.value = '';
  pintarMulti(id, foco);
}
// Lo escrito en las casillas de añadir y sin confirmar entra también al guardar
function recogerPendientes() {
  $$('#p-editor [data-multi]').forEach(i => { if (i.value.trim()) anadirMulti(i, false); });
  $$('#p-editor [data-lugar]').forEach(i => { if (i.value.trim()) anadirLugar(i, false); });
}

function pintarMulti(id, foco) {
  const t = M.tipo(E.edit.tipoId);
  const c = t && t.campos.find(x => x.id === id);
  const viejo = $$('#p-editor [data-campo]').find(x => x.dataset.campo === id);
  if (!c || !viejo) return;
  const tmp = document.createElement('div');
  tmp.innerHTML = (c.tipo === 'lugar' ? lugarHtml : multiHtml)(t, c, E.edit.valores[id]);
  viejo.replaceWith(tmp.firstElementChild);
  if (foco) { const i = $$('#p-editor [data-multi], #p-editor [data-lugar]').find(x => (x.dataset.multi || x.dataset.lugar) === id); if (i) i.focus(); }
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

// ---------- portada / foto ----------
function portadaHtml(o, nombre = 'Portada') {
  return `<div class="portada-bloque">
    <button class="portada" data-accion="ver-portada" aria-label="${nombre}">${o.imagen ? `<img data-img="${esc(o.imagen)}" data-grande="1" alt="${nombre}">` : `Sin ${nombre.toLowerCase()}`}</button>
    <div class="portada-botones">
      <button class="btn peque" data-accion="pegar">${ico('clipboard-text')}Pegar</button>
      <button class="btn peque" data-accion="galeria">${ico('image')}Galería</button>
      <div class="zona-pegar" contenteditable="true" data-ph="Mantén pulsado aquí y pega"></div>
      ${o.imagen ? `<button class="btn peque peligro" data-accion="quitar-portada">Quitar</button>` : ''}
    </div></div>`;
}

function pintarPortada() {
  const sec = $('#p-editor');
  const viejo = $('.portada-bloque', sec);
  if (!viejo) return;
  const t = M.tipo(E.edit.tipoId);
  const tmp = document.createElement('div');
  tmp.innerHTML = portadaHtml(E.edit, M.grupo(t) === 'puntual' ? 'Portada' : 'Foto');
  const nuevo = tmp.firstElementChild;
  viejo.replaceWith(nuevo);
  Imagenes.pintar(nuevo);
  Imagenes.prepararZona($('.zona-pegar', nuevo), usarImagen, err => aviso(err.message, 6500));
}

async function usarImagen(blob) {
  if (!E.edit) return;
  try {
    aviso('Preparando la imagen…', 1500);
    const id = await Imagenes.crear(blob);
    E.imgsNuevas.push(id);
    E.edit.imagen = id;
    pintarPortada();
    aviso('Imagen puesta', 1500);
  } catch (e) { aviso(e.message || 'No se pudo usar la imagen', 5000); }
}

// ---------- editor de registros (formato «campos») ----------
// Categorías a las que se puede pasar un elemento: mismo grupo y mismo formato, por orden alfabético
const porNombre = (a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es', { sensitivity: 'base' });
function categoriasAlternativas(t) { return M.tipos(M.grupo(t)).filter(x => M.formato(x) === M.formato(t) && (x.id === t.id || E.verOcultas || !x.oculta)).sort(porNombre); }

function cabEditor(t, o) {
  const desde = E.editModo === 'registro' && M.nombreDesde(o);
  const alts = E.editModo === 'plantilla' ? [] : categoriasAlternativas(t);
  const etq = alts.length > 1
    ? `<label class="etq etq-sel" style="--c:${M.tono(t.color)}" title="Cambiar la categoría"><select data-cambiar-tipo aria-label="Categoría">${alts.map(x => `<option value="${esc(x.id)}"${x.id === t.id ? ' selected' : ''}>${esc(M.iconoSeguro(x.icono))} ${esc(x.nombre)}</option>`).join('')}</select>${ico('caret-down')}</label>`
    : `<span class="etq" style="--c:${M.tono(t.color)}">${esc(M.iconoSeguro(t.icono))} ${esc(t.nombre)}</span>`;
  return `<div class="cab-tipo">${etq}${M.grupo(t) === 'diario' ? `<span class="etq" style="--c:#888">${ico('repeat')}Diario</span>` : ''}${E.editModo === 'plantilla' ? '<span class="etq" style="--c:#888">Precargado</span>' : ''}</div>
    ${desde ? `<span class="desde">desde «${esc(desde)}»</span>` : ''}`;
}

function duracionRango(o) {
  if (!o.fecha) return o.fechaFin ? 'Falta la fecha de inicio.' : 'Sin fecha: no sale en el calendario.';
  if (o.fechaFin && o.fechaFin < o.fecha) return 'La fecha de fin es anterior a la de inicio.';
  const n = M.nDias(o);
  return n > 1 ? `${n} días` : 'Un solo día';
}

function cabeceraModo(o, t) {
  if (E.editModo === 'plantilla') return `<label class="campo"><span>Nombre del precargado</span><input type="text" data-f="nombre" value="${esc(o.nombre || '')}" placeholder="Por ejemplo: Técnica 2000" autocomplete="off"></label>`;
  if (E.editModo === 'pendiente') return `<div class="segmentos">${[['proceso', `${ico('play')}En proceso`], ['pendiente', `${ico('bookmark-simple')}Pendiente`]].map(([k, n]) => `<button type="button" data-accion="estado-pend" data-e="${k}" class="${(o.estado || 'pendiente') === k ? 'activo' : ''}">${n}</button>`).join('')}</div>`;
  if (M.esRango(t)) {
    return `<div class="rango"><div class="metros"><label class="campo"><span>Desde</span><input type="date" data-f="fecha" value="${esc(o.fecha || '')}"></label>
      <label class="campo"><span>Hasta (opcional)</span><input type="date" data-f="fechaFin" value="${esc(o.fechaFin || '')}" min="${esc(o.fecha || '')}"></label></div><small id="rango-dias">${duracionRango(o)}</small></div>`;
  }
  const opcional = M.grupo(t) === 'puntual' && !o.fecha;
  return `<label class="campo"><span>Fecha${opcional ? ' (sin fecha: no sale en el calendario)' : ''}</span><input type="date" data-f="fecha" value="${esc(o.fecha || '')}"></label>`;
}

function pieEditor(t) {
  const o = E.edit;
  let h = '';
  if (E.editModo === 'registro' && o.desde && DB.get(o.desde)) {
    h += `<label class="interruptor"><span>Guardar los cambios también en «${esc(M.nombreDesde(o))}»</span><input type="checkbox" data-accion="act-plantilla"${E.actPlantilla ? ' checked' : ''}></label>`;
  }
  h += '<div class="fila-btn">';
  if (E.editModo === 'pendiente' && !E.esNuevo) h += `<button class="btn" data-accion="hecho" data-id="${esc(o.id)}">${ico('check')}${M.esRango(t) ? 'Ya lo he hecho' : 'Ya lo he acabado'}</button>`;
  if (E.editModo === 'registro' && M.grupo(t) === 'diario' && t.id !== 'd-misc') h += `<button class="btn" data-accion="como-plantilla">${ico('star')}Guardar como precargado</button>`;
  if (!E.esNuevo) h += `<button class="btn peligro" data-accion="borrar-edit">${ico('trash')}Borrar</button>`;
  h += '</div>';
  h += '<div class="barra-guardar"><button class="btn" data-accion="cancelar">Cancelar</button><button class="btn primario" data-accion="guardar-edit">Guardar</button></div>';
  return h;
}

function pintarEditor() {
  const o = E.edit;
  const sec = $('#p-editor');
  if (!o) { sec.innerHTML = ''; return; }
  const t = M.tipo(o.tipoId);
  if (!t) { sec.innerHTML = '<div class="vacio">Esta categoría ya no existe.</div>'; return; }
  let h = `<div class="form">${cabEditor(t, o)}${cabeceraModo(o, t)}`;
  if (E.editModo !== 'plantilla' && (M.grupo(t) === 'puntual' ? !t.sinFoto || o.imagen : t.conFoto)) h += portadaHtml(o, M.grupo(t) === 'puntual' ? 'Portada' : 'Foto');
  if (t.conIcono && E.editModo !== 'plantilla') {
    h += `<div class="campo"><span>Icono (opcional)</span><div class="opciones">${M.ICONOS_MISC.map(i => `<button type="button" class="chip${o.icono === i ? ' activo' : ''}" data-accion="icono-misc" data-i="${i}">${i}</button>`).join('')}</div></div>`;
  }
  t.campos.forEach(c => { h += campoHtml(t, c, o.valores[c.id]); });
  if (!t.campos.length) h += '<p class="vacio" style="text-align:left;padding:0">Esta categoría no tiene campos: basta con guardar para apuntar que lo has hecho ese día.</p>';
  h += '</div>' + pieEditor(t);
  sec.innerHTML = h;
  Imagenes.pintar(sec);
  const zona = $('.zona-pegar', sec);
  if (zona) Imagenes.prepararZona(zona, usarImagen, err => aviso(err.message, 6500));
}

// ---------- editor de entrenamientos (natación, ejercicios, distancia) ----------
function pintarEntreno() {
  const o = E.edit;
  const sec = $('#p-entreno');
  if (!o) { sec.innerHTML = ''; return; }
  const t = M.tipo(o.tipoId);
  const fm = M.formato(t);
  let h = `<div class="form">${cabEditor(t, o)}${cabeceraModo(o, t)}
    <label class="campo"><span>Descripción</span><textarea data-f="descripcion" placeholder="${fm === 'natacion' ? 'Por ejemplo: 4×100 crol, 8×50 pies…' : fm === 'ejercicios' ? 'Por ejemplo: pierna y core' : 'Por ejemplo: ruta de la Pedriza'}">${esc(o.descripcion)}</textarea></label>
    <label class="campo"><span>Duración (minutos)</span><input type="text" inputmode="numeric" data-f="duracion" value="${esc(o.duracion)}" autocomplete="off"></label>`;
  if (fm === 'natacion') {
    const m = o.metros;
    const inp = (k, txt) => `<label class="campo"><span>${txt}</span><input type="text" inputmode="numeric" data-m="${k}" value="${esc(m[k] ?? '')}" autocomplete="off" placeholder="m"></label>`;
    h += `<div class="campo"><span>Metros</span>${inp('total', 'Total')}</div>
      <div class="metros">${inp('crol', 'Crol')}${inp('espalda', 'Espalda')}${inp('braza', 'Braza')}
        <div class="otros"><small>Otros (pies, mariposa…)</small><b id="otros-m">0 m</b></div></div>
      <div class="aviso-suave" id="aviso-m"></div>`;
  }
  if (fm === 'distancia') {
    h += `<div class="metros"><label class="campo"><span>Distancia (km)</span><input type="text" inputmode="decimal" data-f="km" value="${esc(numTxt(o.km))}" autocomplete="off" placeholder="km"></label>
      <label class="campo"><span>Desnivel + (m)</span><input type="text" inputmode="numeric" data-f="desnivel" value="${esc(o.desnivel)}" autocomplete="off" placeholder="m"></label></div>`;
  }
  if (fm === 'ejercicios') {
    const nombres = new Set();
    DB.todos().filter(r => seVe(r) || r.tipoId === t.id).forEach(r => (r.ejercicios || []).forEach(e => e.nombre && nombres.add(e.nombre.trim())));
    h += `<div class="campo"><span>Ejercicios</span><div class="lista">${o.ejercicios.map((ej, i) => `<div class="ejercicio">
        <div class="ej-cab"><input class="entrada" data-ej="${i}" data-k="nombre" value="${esc(ej.nombre)}" placeholder="Ejercicio" list="dl-ejercicios" autocomplete="off"><button type="button" class="b-x" data-accion="quitar-ej" data-i="${i}" aria-label="Quitar ejercicio">${ico('x')}</button></div>
        <table class="series"><tr><th></th><th>Repeticiones</th><th>Kg</th><th></th></tr>
        ${ej.series.map((s, j) => `<tr><td>${j + 1}</td><td><input data-ej="${i}" data-s="${j}" data-k="reps" inputmode="numeric" value="${esc(s.reps)}" autocomplete="off"></td><td><input data-ej="${i}" data-s="${j}" data-k="kg" inputmode="decimal" value="${esc(numTxt(s.kg))}" autocomplete="off"></td><td><button type="button" class="b-x" data-accion="quitar-serie" data-i="${i}" data-j="${j}" aria-label="Quitar serie">${ico('x')}</button></td></tr>`).join('')}
        </table>
        <button type="button" class="btn peque" data-accion="mas-serie" data-i="${i}">${ico('plus')}Serie</button></div>`).join('')}</div>
      <datalist id="dl-ejercicios">${[...nombres].sort((a, b) => a.localeCompare(b, 'es')).map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>
      <div class="fila-btn"><button type="button" class="btn" data-accion="mas-ej">${ico('plus')}Ejercicio</button>${ultimaSesion() ? `<button type="button" class="btn" data-accion="copiar-ultima">${ico('arrow-counter-clockwise')}Copiar la última sesión</button>` : ''}</div>`;
  }
  h += '</div>' + pieEditor(t);
  sec.innerHTML = h;
  if (fm === 'natacion') actualizarOtros();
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

function ultimaSesion() {
  const o = E.edit;
  return DB.todos('registro')
    .filter(r => r.tipoId === o.tipoId && r.id !== o.id && (r.ejercicios || []).length && (!o.fecha || r.fecha <= o.fecha))
    .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || b.creado - a.creado)[0] || null;
}
function copiarUltima() {
  const o = E.edit, u = ultimaSesion();
  if (!u) return;
  const vacios = o.ejercicios.every(e => !e.nombre && e.series.every(s => s.reps === '' && s.kg === ''));
  o.ejercicios = vacios ? clonar(u.ejercicios) : o.ejercicios.concat(clonar(u.ejercicios));
  if (!o.descripcion && u.descripcion) o.descripcion = u.descripcion;
  pintarEntreno();
  aviso(`Copiado del ${M.corta(u.fecha)}`);
}

// Lo que se escribe en los editores va directamente al borrador
function alEscribir(e) {
  const t = e.target;
  if (t.closest('#p-editor, #p-entreno') && E.edit) {
    if (t.dataset.multi !== undefined) {
      if (t.value.includes(',') || e.inputType === 'insertReplacementText' || !e.inputType) anadirMulti(t);
      return;
    }
    if (t.dataset.v !== undefined) E.edit.valores[t.dataset.v] = t.value;
    else if (t.dataset.f !== undefined) {
      E.edit[t.dataset.f] = t.value;
      const r = $('#rango-dias');
      if (r) { if (t.dataset.f === 'fecha') $('[data-f="fechaFin"]').min = t.value; r.textContent = duracionRango(E.edit); r.classList.toggle('mal', !!E.edit.fechaFin && E.edit.fechaFin < (E.edit.fecha || '9')); }
    }
    else if (t.dataset.m !== undefined) { E.edit.metros[t.dataset.m] = num(t.value); actualizarOtros(); }
    else if (t.dataset.ej !== undefined) {
      const ej = E.edit.ejercicios[Number(t.dataset.ej)];
      if (t.dataset.s !== undefined) ej.series[Number(t.dataset.s)][t.dataset.k] = num(t.value);
      else ej[t.dataset.k] = t.value;
    }
  } else if (t.closest('#p-tipo') && E.tipoEdit) {
    const tp = E.tipoEdit;
    if (t.dataset.t !== undefined) { tp[t.dataset.t] = t.value; if (t.dataset.t === 'nombre') $('#titulo').textContent = t.value || 'Nueva categoría'; }
    else if (t.dataset.cn !== undefined) tp.campos[Number(t.dataset.cn)].nombre = t.value;
    else if (t.dataset.co !== undefined) tp.campos[Number(t.dataset.co)].opciones = t.value.split(',').map(x => x.trim()).filter(Boolean);
  }
}

// Deja el borrador listo para guardar (números, listas vacías fuera…). Devuelve null si está vacío.
// Cambiar la categoría de lo que se está editando (libro → película…). Los valores se conservan:
// los campos con el mismo nombre interno (título, autor, género…) siguen rellenos.
function cambiarTipoEdicion(id) {
  const o = E.edit, t = M.tipo(id);
  if (!o || !t || id === o.tipoId) return;
  recogerPendientes();
  o.tipoId = id;
  mostrar();
  aviso(`Ahora es ${t.nombre.toLowerCase()}. Se guarda al pulsar «Guardar».`);
}

function limpiar(o, t) {
  const c = clonar(o);
  if (M.esEntreno(t)) {
    const fm = M.formato(t);
    c.descripcion = (c.descripcion || '').trim();
    c.duracion = num(c.duracion);
    if (fm === 'natacion') {
      ['total', 'crol', 'espalda', 'braza'].forEach(k => { c.metros[k] = num(c.metros[k]); });
      if (!c.metros.total) { const s = (c.metros.crol || 0) + (c.metros.espalda || 0) + (c.metros.braza || 0); if (s) c.metros.total = s; }
    } else delete c.metros;
    if (fm === 'ejercicios') {
      c.ejercicios = (c.ejercicios || []).map(e => ({ nombre: (e.nombre || '').trim(), series: (e.series || []).filter(s => s.reps !== '' || s.kg !== '') }))
        .filter(e => e.nombre || e.series.length);
    } else delete c.ejercicios;
    if (fm === 'distancia') { c.km = num(c.km); c.desnivel = num(c.desnivel); } else { delete c.km; delete c.desnivel; }
  }
  const v = {};
  Object.entries(c.valores || {}).forEach(([k, x]) => {
    if (typeof x === 'string') x = x.trim();
    if (x !== '' && x !== null && x !== undefined && x !== 0 && !(Array.isArray(x) && !x.length)) v[k] = x;
  });
  c.valores = v;
  if (!c.fechaFin || c.fechaFin === c.fecha) delete c.fechaFin;
  if (c.nombre !== undefined) c.nombre = String(c.nombre).trim();
  delete c.clase; delete c.deporte;
  return c;
}

async function guardarEdicion() {
  const o = E.edit;
  if (!o) return false;
  const t = M.tipo(o.tipoId);
  recogerPendientes();
  if (o.col === 'registro' && M.esRango(t) && o.fechaFin && !o.fecha) { aviso('Pon también la fecha de inicio.'); return false; }
  if (o.col === 'registro' && M.esRango(t) && o.fechaFin && o.fechaFin < o.fecha) { aviso('La fecha de fin es anterior a la de inicio.'); return false; }
  if (o.col === 'registro' && M.grupo(t) === 'diario' && !o.fecha) { aviso('Pon la fecha.'); return false; }
  if (o.col === 'plantilla' && !(o.nombre || '').trim()) { aviso('Ponle un nombre al precargado.'); return false; }
  const copia = limpiar(o, t);
  const vacioEntreno = M.esEntreno(t) && !copia.descripcion && !copia.duracion && !(copia.metros && copia.metros.total) && !(copia.ejercicios && copia.ejercicios.length) && !copia.km && !Object.keys(copia.valores).length;
  if (vacioEntreno && copia.col === 'registro') { aviso('El entrenamiento está vacío: pon al menos una descripción, la duración o los metros.'); return false; }
  if (M.grupo(t) === 'puntual' && !Object.keys(copia.valores).length && !copia.imagen) { aviso('Rellena al menos un campo.'); return false; }
  await DB.guardar(copia);
  // actualizar también el precargado del que salió
  if (copia.col === 'registro' && E.actPlantilla && copia.desde && DB.get(copia.desde)) {
    const p = clonar(DB.get(copia.desde));
    ['descripcion', 'duracion', 'metros', 'ejercicios', 'km', 'desnivel', 'valores'].forEach(k => { if (copia[k] !== undefined) p[k] = clonar(copia[k]); });
    await DB.guardar(p);
  }
  E.edit = normalizarBorrador(clonar(DB.get(copia.id)));
  E.editOriginal = JSON.stringify(E.edit);
  E.esNuevo = false;
  if (copia.col === 'registro' && copia.fecha && !(M.variosDias(copia) && E.dia >= copia.fecha && E.dia <= M.fin(copia))) irDia(copia.fecha);
  return true;
}

async function borrarEdicion() {
  const o = E.edit;
  const que = o.col === 'pendiente' ? 'este pendiente' : o.col === 'plantilla' ? 'este precargado' : 'este registro';
  if (!(await confirmar(`¿Borrar ${que}?`, esc(M.titulo(o)), 'Borrar', 'peligro'))) return;
  await DB.borrar(o.id);
  E.editOriginal = JSON.stringify(E.edit);
  history.back();
  aviso('Borrado');
}

// ---------- entrenamientos precargados ----------
const plantillasDe = id => DB.todos('plantilla').filter(p => p.tipoId === id).sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es'));

function pintarPlantillas() {
  const t = M.tipo(E.elegirTipoId);
  const sec = $('#p-plantillas');
  if (!t) { sec.innerHTML = ''; return; }
  const c = M.tono(t.color), ic = esc(M.iconoSeguro(t.icono));
  sec.innerHTML = `<p class="intro">Elige uno de tus precargados o empieza en blanco. Luego puedes cambiar lo que quieras.</p>
    ${plantillasDe(t.id).map(p => `<button class="plantilla" data-accion="usar-plantilla" data-id="${esc(p.id)}" style="--c:${c}"><span class="ic">${ic}</span><span><b>${esc(p.nombre)}</b><small>${esc(M.detalles(p))}</small></span></button>`).join('')}
    <button class="plantilla" data-accion="en-blanco" style="--c:#888888"><span class="ic">${ico('plus')}</span><span><b>En blanco</b><small>Sin rellenar nada</small></span></button>
    <div class="fila-btn"><button class="btn ancho" data-accion="gestionar-tipo" data-id="${esc(t.id)}">${ico('gear-six')}Gestionar ${esc(t.nombre.toLowerCase())}</button></div>`;
}

function usarPlantilla(id) {
  const p = DB.get(id);
  if (!p) return;
  const t = M.tipo(p.tipoId);
  empezarEdicion(borrador(t, E.dia, p), 'registro', true);
  irEnLugar(pantallaDe(t));
}

function nuevaPlantilla(tipoId) {
  const t = tipoId ? M.tipo(tipoId) : E.tipoEdit && DB.get(E.tipoEdit.id);
  if (!t) return aviso('Guarda primero la categoría.');
  const o = borrador(t, '');
  delete o.fecha; delete o.imagen;
  o.col = 'plantilla';
  o.nombre = '';
  empezarEdicion(o, 'plantilla', true);
  irA(pantallaDe(t));
}

async function borrarPlantilla(id) {
  const p = DB.get(id);
  if (!p || !(await confirmar('¿Borrar este precargado?', esc(p.nombre), 'Borrar', 'peligro'))) return;
  await DB.borrar(id);
  mostrar();
}

async function guardarComoPlantilla() {
  const o = E.edit, t = M.tipo(o.tipoId);
  const r = await modal(`<h3>Guardar como precargado</h3><p>La próxima vez podrás elegirlo al añadir ${esc(t.nombre.toLowerCase())}.</p>
    <label class="campo"><span>Nombre</span><input type="text" name="nombre" autofocus autocomplete="off" placeholder="Por ejemplo: Técnica 2000"></label>
    <div class="modal-botones"><button class="btn" data-r="no">Cancelar</button><button class="btn primario" data-r="si">Guardar</button></div>`);
  const nombre = (r.datos.nombre || '').trim();
  if (r.v !== 'si') return;
  if (!nombre) return aviso('Ponle un nombre.');
  const c = limpiar(o, t);
  const p = { id: DB.uid(), col: 'plantilla', tipoId: t.id, nombre };
  ['descripcion', 'duracion', 'metros', 'ejercicios', 'km', 'desnivel', 'valores'].forEach(k => { if (c[k] !== undefined) p[k] = c[k]; });
  await DB.guardar(p);
  aviso(`Guardado «${nombre}»`);
}

// ---------- categorías ----------
function usosTipo(id) { return DB.todos().filter(o => o.tipoId === id && o.col !== 'plantilla').length; }

function filaTipo(t) {
  const n = usosTipo(t.id);
  const sub = M.grupo(t) === 'diario'
    ? [M.FORMATOS[M.formato(t)].nombre, `${plantillasDe(t.id).length} precargados`].join(' · ')
    : t.campos.map(c => c.nombre).join(' · ');
  return `<div class="tarjeta" data-accion="editar-tipo" data-id="${esc(t.id)}"><div class="mini" style="--c:${M.tono(t.color)};height:50px">${esc(M.iconoSeguro(t.icono))}</div><div class="txt">
    <div class="t1">${esc(t.nombre)}</div><div class="t2">${esc(sub)}</div><div class="t3">${n === 1 ? '1 registro' : n + ' registros'}${t.oculta ? `<span class="etq-oculta">${ico('eye-slash')}Oculta</span>` : ''}</div></div><span class="flecha-der">${ico('caret-right')}</span></div>`;
}

function pintarTipos() {
  const ds = tiposV('diario').sort(porNombre);
  $('#p-tipos').innerHTML = `<div class="grupo-cab">${ico('star')}Puntual</div><div class="lista">${tiposV('puntual').sort(porNombre).map(filaTipo).join('')}</div>
    <div class="fila-btn"><button class="btn ancho" data-accion="nuevo-tipo" data-g="puntual">${ico('plus')}Nueva categoría puntual</button></div>
    <div class="grupo-cab">${ico('repeat')}Diario · entrenamientos</div><div class="lista">${ds.filter(t => t.entreno).map(filaTipo).join('')}</div>
    <div class="grupo-cab">${ico('repeat')}Diario · otros</div><div class="lista">${ds.filter(t => !t.entreno).map(filaTipo).join('')}</div>
    <div class="fila-btn"><button class="btn ancho" data-accion="nuevo-tipo" data-g="diario">${ico('plus')}Nueva categoría diaria</button></div>`;
}

function editarTipo(t, nuevo) {
  if (!t) return;
  E.tipoEdit = clonar(t);
  E.tipoOriginal = JSON.stringify(E.tipoEdit);
  E.tipoNuevo = nuevo;
  irA('tipo');
}

function nuevaCategoria(grupo, entreno) {
  const orden = Math.max(0, ...M.tipos().map(t => t.orden || 0)) + 1;
  const base = { id: 't-' + DB.uid().slice(0, 10), col: 'tipo', nombre: '', plural: '', icono: '⭐', color: M.COLORES[orden % M.COLORES.length], orden, grupo, v: 3 };
  if (grupo === 'diario') {
    Object.assign(base, { formato: 'campos', entreno: !!entreno, campos: [{ id: 'duracion', nombre: 'Duración (min)', tipo: 'numero' }, { id: 'notas', nombre: 'Notas', tipo: 'largo' }] });
  } else {
    Object.assign(base, { notion: '', formato: 'campos', campos: [{ id: 'titulo', nombre: 'Título', tipo: 'texto', col: 'Name' }, { id: 'autor', nombre: 'Autor', tipo: 'multi', col: 'Author' }, { id: 'valoracion', nombre: 'Valoración', tipo: 'valoracion', col: 'Score /5' }, { id: 'resumen', nombre: 'Resumen', tipo: 'largo', col: 'Summary' }] });
  }
  editarTipo(base, true);
}

function cambiarFormato(f) {
  const t = E.tipoEdit;
  if (f === M.formato(t)) return;
  if (!E.tipoNuevo && usosTipo(t.id)) return aviso('No se puede cambiar el formato de una categoría que ya tiene registros.', 4500);
  t.formato = f;
  if (f !== 'campos') t.entreno = true;
  pintarTipo();
}

function pintarTipo() {
  const t = E.tipoEdit;
  if (!t) return;
  const diario = M.grupo(t) === 'diario';
  const fm = M.formato(t);
  const filas = t.campos.map((c, i) => `<div class="campo-fila"><div class="arriba">
      <input class="entrada" data-cn="${i}" value="${esc(c.nombre)}" placeholder="Nombre del campo" autocomplete="off">
      <button type="button" class="b-x" data-accion="campo-mover" data-i="${i}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="Subir">${ico('arrow-up')}</button>
      <button type="button" class="b-x" data-accion="campo-mover" data-i="${i}" data-d="1" ${i === t.campos.length - 1 ? 'disabled' : ''} aria-label="Bajar">${ico('arrow-down')}</button>
      <button type="button" class="b-x" data-accion="campo-quitar" data-i="${i}" aria-label="Quitar">${ico('x')}</button></div>
      <select class="entrada" data-ct="${i}">${Object.entries(M.TIPOS_CAMPO).map(([k, v]) => `<option value="${k}"${c.tipo === k ? ' selected' : ''}>${v}</option>`).join('')}</select>
      ${c.tipo === 'opciones' ? `<input class="entrada" data-co="${i}" value="${esc((c.opciones || []).join(', '))}" placeholder="Opciones separadas por comas" autocomplete="off">` : ''}
    </div>`).join('');
  let h = `<div class="form">
      <div style="display:flex;gap:10px">
        <label class="campo" style="flex:none"><span>Icono</span><input class="icono-tipo" data-t="icono" value="${esc(t.icono)}" maxlength="8" autocomplete="off"></label>
        <label class="campo" style="flex:1"><span>Nombre</span><input data-t="nombre" value="${esc(t.nombre)}" placeholder="${diario ? 'Por ejemplo: Pilates' : 'Por ejemplo: Exposición'}" autocomplete="off"></label>
      </div>
      ${t.fijo ? '' : `<div class="campo"><span>Grupo</span><div class="segmentos"><button type="button" data-accion="grupo-tipo" data-g="puntual" class="${!diario ? 'activo' : ''}">${ico('star')}Puntual</button><button type="button" data-accion="grupo-tipo" data-g="diario" class="${diario ? 'activo' : ''}">${ico('repeat')}Diario</button></div></div>`}
      ${!diario ? `<label class="campo"><span>Nombre en Notion (columna «Type»)</span><input data-t="notion" value="${esc(t.notion || '')}" placeholder="${esc(t.nombre || '')}" autocomplete="off"></label>` : ''}
      <label class="campo"><span>Plural (para filtros y estadísticas)</span><input data-t="plural" value="${esc(t.plural || '')}" placeholder="${esc(M.plural({ nombre: t.nombre || 'Pilates' }))}" autocomplete="off"></label>`;
  if (diario && !t.fijo) {
    h += `<div class="campo"><span>Qué se apunta</span><div class="formato">${Object.entries(M.FORMATOS).map(([k, d]) => `<label class="${fm === k ? 'on' : ''}" data-accion="formato-tipo" data-f="${k}"><input type="radio" name="formato-tipo"${fm === k ? ' checked' : ''}><span><b>${d.nombre}</b><small>${d.desc}</small></span></label>`).join('')}</div></div>
      <div class="campo"><span>Opciones</span><div class="opciones">
        <button type="button" class="chip${t.entreno ? ' activo' : ''}" data-accion="flag-tipo" data-f="entreno">${ico('barbell')}Es un entrenamiento</button>
        ${fm === 'campos' ? `<button type="button" class="chip${t.conFoto ? ' activo' : ''}" data-accion="flag-tipo" data-f="conFoto">${ico('camera')}Con foto</button>` : ''}</div></div>`;
  }
  if (!diario) {
    h += `<label class="interruptor caja-int"><span><b>Puede durar varios días</b><small>Sus registros tienen fecha de inicio y de fin, y salen en el calendario como una línea fina.</small></span><input type="checkbox" data-accion="rango-tipo"${t.rango ? ' checked' : ''}></label>
      <label class="interruptor caja-int"><span><b>Con portada o foto</b></span><input type="checkbox" data-accion="foto-tipo"${t.sinFoto ? '' : ' checked'}></label>`;
  }
  h += `<label class="interruptor caja-int"><span><b>Oculta por defecto</b><small>Ni la categoría ni sus registros salen en la app hasta que toques el ojo de arriba a la derecha.</small></span><input type="checkbox" data-accion="oculta-tipo"${t.oculta ? ' checked' : ''}></label>`;
  h += `<div class="campo"><span>Color</span><div class="colores">${M.COLORES.map(c => `<button type="button" data-accion="color-tipo" data-c="${c}" style="--c:${M.tono(c)}" class="${t.color === c ? 'activo' : ''}" aria-label="Color"></button>`).join('')}</div></div>`;
  if (fm === 'campos') {
    h += `<div class="campo"><span>Campos</span><div class="lista">${filas}</div></div>
      <button type="button" class="btn" data-accion="mas-campo">${ico('plus')}Campo</button>
      <p class="vacio" style="text-align:left;padding:0">El primer campo de texto es el título. Si quitas un campo, lo que ya habías escrito en él deja de verse.</p>`;
  }
  if (diario && !t.fijo) {
    const ps = plantillasDe(t.id);
    h += `<div class="campo"><span>${t.entreno ? 'Entrenamientos precargados' : 'Precargados'}</span><div class="lista">${ps.map(p => `<div class="campo-fila"><div class="arriba"><span class="pl-nombre"><b>${esc(p.nombre)}</b><small>${esc(M.detalles(p))}</small></span>
        <button type="button" class="b-x" data-accion="editar-plantilla" data-id="${esc(p.id)}" aria-label="Editar">${ico('pencil-simple')}</button><button type="button" class="b-x" data-accion="borrar-plantilla" data-id="${esc(p.id)}" aria-label="Borrar">${ico('x')}</button></div></div>`).join('') || '<p class="vacio" style="padding:6px 0">Todavía no hay ninguno.</p>'}</div></div>
      <button type="button" class="btn" data-accion="nueva-plantilla"${E.tipoNuevo ? ' disabled' : ''}>${ico('plus')}${t.entreno ? 'Entrenamiento precargado' : 'Precargado'}</button>
      ${E.tipoNuevo ? '<p class="vacio" style="text-align:left;padding:0">Guarda la categoría para añadirle precargados.</p>' : ''}`;
  }
  h += `</div>
    <div class="fila-btn">${E.tipoNuevo || t.fijo ? '' : `<button class="btn peligro" data-accion="borrar-tipo">${ico('trash')}Borrar categoría</button>`}</div>`;
  // Ver lo que tiene asignado (arriba del todo)
  if (!E.tipoNuevo) {
    const nr = DB.todos('registro').filter(o => o.tipoId === t.id).length;
    const np = DB.todos('pendiente').filter(o => o.tipoId === t.id).length;
    if (nr || np) h = `<div class="fila-btn ver-elementos">${nr ? `<button class="btn ancho" data-accion="ver-elementos" data-d="registros">${ico('list-bullets')}Ver ${nr === 1 ? 'su registro' : `sus ${nr} registros`}</button>` : ''}${np ? `<button class="btn ancho" data-accion="ver-elementos" data-d="listas">${ico('bookmark-simple')}Ver ${np === 1 ? 'su elemento' : `sus ${np} elementos`} en Listas</button>` : ''}</div>` + h;
  }
  h += `
<div class="barra-guardar"><button class="btn" data-accion="cancelar">Cancelar</button><button class="btn primario" data-accion="guardar-tipo">Guardar</button></div>`;
  $('#p-tipo').innerHTML = h;
  $('#titulo').textContent = PANT.tipo.titulo();
}

async function guardarTipo() {
  const t = clonar(E.tipoEdit);
  t.nombre = (t.nombre || '').trim();
  t.plural = (t.plural || '').trim();
  t.icono = M.iconoSeguro((t.icono || '').trim()) || '⭐';
  t.color = M.colorSeguro(t.color);
  if (!t.nombre) { aviso('Ponle un nombre a la categoría.'); return false; }
  t.campos = t.campos.map(c => Object.assign(c, { nombre: (c.nombre || '').trim() })).filter(c => c.nombre);
  if (M.grupo(t) === 'puntual') { t.formato = 'campos'; if (!t.campos.length) { aviso('Añade al menos un campo.'); return false; } }
  if (M.tipos().some(x => x.id !== t.id && M.normalizar(x.nombre) === M.normalizar(t.nombre))) { aviso('Ya hay una categoría con ese nombre.'); return false; }
  await DB.guardar(t);
  // Los registros de esta categoría se vuelven a enviar para que la hoja muestre los nombres nuevos
  if (!E.tipoNuevo) await DB.encolar(DB.todos().filter(o => o.tipoId === t.id).map(o => o.id));
  E.tipoEdit = clonar(t);
  E.tipoOriginal = JSON.stringify(E.tipoEdit);
  E.tipoNuevo = false;
  return true;
}

async function borrarTipo() {
  const t = E.tipoEdit;
  if (t.fijo) return;
  const n = usosTipo(t.id);
  if (n) return aviso(`Hay ${n} registros o pendientes de esta categoría. Bórralos antes de borrar la categoría.`, 5000);
  if (!(await confirmar('¿Borrar esta categoría?', esc(t.nombre) + (plantillasDe(t.id).length ? ' y sus precargados' : ''), 'Borrar', 'peligro'))) return;
  await DB.borrar([t.id, ...plantillasDe(t.id).map(p => p.id)]);
  E.tipoOriginal = JSON.stringify(E.tipoEdit);
  history.back();
  aviso('Categoría borrada');
}

(self.EXP_V = self.EXP_V || {}).editores = 'v12';
