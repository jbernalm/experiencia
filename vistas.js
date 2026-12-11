// Experiencia · vistas: registros, listas (en proceso y pendientes) y estadísticas
'use strict';

// ---------- registros ----------
function pintarLista() {
  const sec = $('#p-lista');
  if (!sec.dataset.listo) {
    sec.innerHTML = `<div class="segmentos" id="modo-lista" style="margin-bottom:10px"></div>
      <div id="lista-todo"><div class="buscar"><input type="search" id="busca" placeholder="Buscar título, autor, notas…" autocomplete="off"></div>
      <label class="campo filtro-cat"><span>Categoría</span><select id="filtro-cat"></select></label><div id="res-lista"></div></div><div id="lista-diario"></div>`;
    sec.dataset.listo = '1';
    $('#busca').addEventListener('input', e => { E.busca = e.target.value; E.limiteLista = 200; pintarResLista(); });
  }
  $('#modo-lista').innerHTML = [['todo', '☰ Todos los registros'], ['diario', '🔁 Diario por categoría']]
    .map(([k, n]) => `<button data-accion="lista-modo" data-m="${k}" class="${E.listaModo === k ? 'activo' : ''}">${n}</button>`).join('');
  $('#lista-todo').hidden = E.listaModo === 'diario';
  $('#lista-diario').hidden = E.listaModo !== 'diario';
  if (E.listaModo === 'diario') return pintarDiarioCats();
  const regs = DB.todos('registro');
  const g = o => M.grupo(M.tipo(o.tipoId));
  const cuenta = id => regs.filter(o => o.tipoId === id).length;
  const fijas = [['todos', 'Todas las categorías', regs.length], ['g:puntual', '⭐ Todo lo puntual', regs.filter(o => g(o) === 'puntual').length], ['g:diario', '🔁 Todo lo diario', regs.filter(o => g(o) === 'diario').length]];
  const cats = catsOrdenadas(M.tipos(), cuenta, E.filtroLista);
  if (![...fijas, ...cats].some(c => c[0] === E.filtroLista)) E.filtroLista = 'todos';
  $('#filtro-cat').innerHTML = opcionesFiltro(fijas, cats, E.filtroLista);
  pintarResLista();
}

function pintarResLista() {
  const f = E.filtroLista;
  const palabras = M.normalizar(E.busca).split(/\s+/).filter(Boolean);
  let l = DB.todos('registro').filter(o => f === 'todos' || (f.startsWith('g:') ? M.grupo(M.tipo(o.tipoId)) === f.slice(2) : o.tipoId === f));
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

// Desplegable de categorías: primero las opciones fijas y después las categorías por orden alfabético
function catsOrdenadas(ts, cuenta, sel) {
  return ts.map(t => [t.id, `${M.iconoSeguro(t.icono)} ${M.plural(t)}`, cuenta(t.id), M.plural(t)])
    .filter(c => c[2] || c[0] === sel)
    .sort((a, b) => a[3].localeCompare(b[3], 'es', { sensitivity: 'base' }));
}
function opcionesFiltro(fijas, cats, sel) {
  const op = ([k, n, c]) => `<option value="${esc(k)}"${k === sel ? ' selected' : ''}>${esc(n)} (${c})</option>`;
  return fijas.map(op).join('') + (cats.length ? `<optgroup label="Categorías">${cats.map(op).join('')}</optgroup>` : '');
}

// ---------- registros → diario por categoría ----------
// Resumen corto de una lista de registros de una categoría diaria («12,5 km», «3,5 h»…)
function resumenDiario(t, l) {
  const fm = M.formato(t);
  if (fm === 'natacion') { const m = l.reduce((a, o) => a + (Number(o.metros && o.metros.total) || 0), 0); return m ? `${corto(m / 1000)} km nadados` : ''; }
  if (fm === 'distancia') { const k = l.reduce((a, o) => a + (Number(o.km) || 0), 0); return k ? `${corto(k)} km` : ''; }
  if (fm === 'ejercicios') return '';
  const min = l.reduce((a, o) => a + (Number(o.duracion) || Number(num(o.valores && o.valores.duracion)) || 0), 0);
  return min ? `${horas(min)} h` : '';
}
const registrosDe = id => DB.todos('registro').filter(o => o.tipoId === id).sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || (b.creado || 0) - (a.creado || 0));

function pintarDiarioCats() {
  const anio = String(new Date().getFullYear());
  const filas = M.tipos('diario').map(t => {
    const l = registrosDe(t.id);
    const deAnio = l.filter(o => o.fecha && o.fecha.startsWith(anio));
    const res = resumenDiario(t, deAnio);
    const ult = l.find(o => o.fecha);
    const np = plantillasDe(t.id).length;
    return `<div class="tarjeta" data-accion="ver-cat" data-id="${esc(t.id)}"><div class="mini" style="--c:${M.colorSeguro(t.color)};height:50px">${esc(M.iconoSeguro(t.icono))}</div><div class="txt">
      <div class="t1">${esc(t.nombre)}</div>
      <div class="t2">${deAnio.length} en ${anio}${res ? ' · ' + esc(res) : ''}${ult ? ' · último ' + M.corta(ult.fecha) : ''}</div>
      <div class="t3">${l.length === 1 ? '1 registro' : l.length + ' registros'}${t.fijo ? '' : ` · ${np === 1 ? '1 precargado' : np + ' precargados'}`}</div></div><span class="flecha-der">›</span></div>`;
  });
  const ds = M.tipos('diario');
  $('#lista-diario').innerHTML = `<div class="grupo-cab">🔁 Entrenamientos</div><div class="lista">${filas.filter((_, i) => ds[i].entreno).join('') || '<div class="vacio">Ninguno.</div>'}</div>
    <div class="grupo-cab">🔁 Otros</div><div class="lista">${filas.filter((_, i) => !ds[i].entreno).join('') || '<div class="vacio">Ninguno.</div>'}</div>
    <div class="fila-btn"><button class="btn ancho" data-accion="nuevo-tipo" data-g="diario">＋ Nueva categoría diaria</button></div>`;
}

// Una categoría diaria: resumen, sus precargados y su historial
function pintarCategoria() {
  const t = M.tipo(E.verCat);
  const sec = $('#p-categoria');
  if (!t) { sec.innerHTML = '<div class="vacio">Esta categoría ya no existe.</div>'; return; }
  const anio = String(new Date().getFullYear());
  const l = registrosDe(t.id);
  const deAnio = l.filter(o => o.fecha && o.fecha.startsWith(anio));
  const res = resumenDiario(t, deAnio);
  const ult = l.find(o => o.fecha);
  const c = M.colorSeguro(t.color);
  let h = `<div class="cifras" style="margin-bottom:12px">
      <div class="cifra" style="--c:${c}"><b>${deAnio.length}</b><span>En ${anio}</span></div>
      ${res ? `<div class="cifra" style="--c:${c}"><b>${esc(res.split(' ')[0])}</b><span>${esc(res.split(' ').slice(1).join(' '))} en ${anio}</span></div>` : ''}
      <div class="cifra" style="--c:${c}"><b>${l.length}</b><span>Siempre</span></div>
      ${ult ? `<div class="cifra" style="--c:${c}"><b>${M.corta(ult.fecha).slice(0, 5)}</b><span>Último</span></div>` : ''}</div>
    <div class="fila-btn"><button class="btn primario ancho" data-accion="cat-anadir">＋ Añadir hoy</button></div>`;
  if (!t.fijo) {
    const ps = plantillasDe(t.id);
    h += `<div class="grupo-cab">${t.entreno ? 'Entrenamientos precargados' : 'Precargados'}</div>
      <div class="lista">${ps.map(p => `<div class="campo-fila"><div class="arriba"><span class="pl-nombre" data-accion="editar-plantilla" data-id="${esc(p.id)}"><b>${esc(p.nombre)}</b><small>${esc(M.detalles(p))}</small></span>
        <button type="button" class="b-x" data-accion="usar-hoy" data-id="${esc(p.id)}" aria-label="Usar hoy" title="Apuntarlo hoy">▶</button>
        <button type="button" class="b-x" data-accion="editar-plantilla" data-id="${esc(p.id)}" aria-label="Editar">✏️</button>
        <button type="button" class="b-x" data-accion="borrar-plantilla" data-id="${esc(p.id)}" aria-label="Borrar">✕</button></div></div>`).join('')
        || '<div class="vacio">Todavía no hay ninguno. Guarda aquí los que repites (por ejemplo, «Técnica 2000» o «Pierna»).</div>'}</div>
      <div class="fila-btn"><button class="btn ancho" data-accion="nueva-plantilla" data-id="${esc(t.id)}">＋ ${t.entreno ? 'Entrenamiento precargado' : 'Precargado'}</button></div>`;
  }
  h += `<div class="grupo-cab">Historial</div>`;
  if (!l.length) h += '<div class="vacio">Todavía no has apuntado nada.</div>';
  else {
    let g = '';
    l.slice(0, E.limiteCat).forEach(o => {
      const d = o.fecha ? M.deIso(o.fecha) : null;
      const k = d ? `${M.mayus(M.MESES[d.getMonth()])} de ${d.getFullYear()}` : 'Sin fecha';
      if (k !== g) { if (g) h += '</div>'; g = k; h += `<div class="grupo">${k}</div><div class="lista">`; }
      h += tarjeta(o, { fecha: true });
    });
    h += '</div>';
    if (l.length > E.limiteCat) h += `<div class="fila-btn"><button class="btn ancho" data-accion="mas-cat">Mostrar más (${l.length - E.limiteCat})</button></div>`;
  }
  h += `<div class="fila-btn"><button class="btn ancho" data-accion="gestionar-tipo" data-id="${esc(t.id)}">⚙️ Editar la categoría</button></div>`;
  sec.innerHTML = h;
  Imagenes.pintar(sec);
}

// ---------- listas: en proceso y pendientes (solo categorías puntuales) ----------
function pintarPendientes() {
  const est = E.listaEstado;
  const todos = DB.todos('pendiente');
  const deEste = todos.filter(o => (o.estado || 'pendiente') === est);
  const ts = M.tipos('puntual');
  const cuenta = id => deEste.filter(o => o.tipoId === id).length;
  if (E.filtroPend !== 'todos' && !M.tipo(E.filtroPend)) E.filtroPend = 'todos';
  const cats = catsOrdenadas(ts, cuenta, E.filtroPend);
  const l = deEste.filter(o => E.filtroPend === 'todos' || o.tipoId === E.filtroPend).sort((a, b) => a.creado - b.creado);
  const nProc = todos.filter(o => o.estado === 'proceso').length;
  const sec = $('#p-pendientes');
  sec.innerHTML = `<div class="fila-btn"><button class="btn primario ancho" data-accion="nuevo-pendiente">＋ ${est === 'proceso' ? 'Añadir a «En proceso»' : 'Apuntar pendiente'}</button></div>
    <div class="segmentos">${[['proceso', '▶ En proceso', nProc], ['pendiente', '🔖 Pendientes', todos.length - nProc]].map(([k, n, c]) => `<button data-accion="lista-estado" data-e="${k}" class="${est === k ? 'activo' : ''}">${n} (${c})</button>`).join('')}</div>
    <label class="campo filtro-cat"><span>Categoría</span><select id="filtro-pend">${opcionesFiltro([['todos', 'Todas las categorías', deEste.length]], cats, E.filtroPend)}</select></label>
    <div class="lista">${l.map(o => tarjeta(o, { lado: `<button class="accion-lado" data-accion="hecho" data-id="${esc(o.id)}" aria-label="Ya lo he acabado">✔</button>` })).join('')
      || `<div class="vacio">${est === 'proceso' ? 'Aquí va lo que estás leyendo, viendo, escuchando o jugando.' : 'Aquí puedes apuntar libros por leer, películas por ver, conciertos…'}</div>`}</div>`;
  $('#titulo').textContent = PANT.pendientes.titulo();
  Imagenes.pintar(sec);
}

async function nuevoPendiente() {
  let tipoId = E.filtroPend !== 'todos' ? E.filtroPend : null;
  if (!tipoId) {
    const r = await modal(`<h3>${E.listaEstado === 'proceso' ? '¿Qué has empezado?' : '¿Qué quieres apuntar?'}</h3><div class="rejilla-tipos">${M.tipos('puntual').map(botonTipo).join('')}</div>`);
    if (!r.v) return;
    tipoId = r.v.slice(2);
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
const corto = v => (v >= 10000 ? Math.round(v / 1000) + 'k' : v >= 1000 ? (v / 1000).toFixed(1).replace('.', ',') + 'k' : String(Math.round(v * 10) / 10).replace('.', ','));
const horas = min => (Math.round(min / 6) / 10).toLocaleString('es-ES');
const media = l => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);

function pintarEstadisticas() {
  const regs = DB.todos('registro');
  const anios = [...new Set(regs.filter(o => o.fecha).map(o => Number(o.fecha.slice(0, 4))))];
  if (!anios.includes(new Date().getFullYear())) anios.push(new Date().getFullYear());
  anios.sort((a, b) => b - a);
  if (E.anio && !anios.includes(E.anio)) E.anio = anios[0];
  const A = E.anio, G = E.statsGrupo;
  const ts = M.tipos(G);
  const ids = new Set(ts.map(t => t.id));
  const sel = (A ? regs.filter(o => o.fecha && o.fecha.startsWith(A + '-')) : regs).filter(o => ids.has(o.tipoId));
  const periodos = A ? MES_CORTO.map((e, i) => ({ etq: e, clave: `${A}-${M.pad(i + 1)}` })) : [...anios].reverse().map(y => ({ etq: String(y).slice(2), clave: String(y) }));
  const enPeriodo = (o, p) => !!o.fecha && o.fecha.startsWith(p.clave);
  const usados = ts.filter(t => sel.some(o => o.tipoId === t.id));

  let h = `<div class="segmentos" style="margin-bottom:8px"><button data-accion="stats-grupo" data-g="puntual" class="${G === 'puntual' ? 'activo' : ''}">⭐ Puntual</button><button data-accion="stats-grupo" data-g="diario" class="${G === 'diario' ? 'activo' : ''}">🔁 Diario</button></div>
    <div class="chips">${anios.map(y => `<button class="chip${A === y ? ' activo' : ''}" data-accion="anio" data-a="${y}">${y}</button>`).join('')}<button class="chip${!A ? ' activo' : ''}" data-accion="anio" data-a="0">Siempre</button></div>`;

  if (!sel.length) {
    $('#p-estadisticas').innerHTML = h + `<div class="vacio">No hay registros ${G === 'diario' ? 'diarios' : 'puntuales'} ${A ? 'en ' + A : 'todavía'}.</div>`;
    return;
  }

  // 1) gráfica arriba
  const cols = periodos.map(p => {
    const segs = usados.map(t => ({ v: sel.filter(o => o.tipoId === t.id && enPeriodo(o, p)).length, color: M.colorSeguro(t.color) }));
    return { etq: p.etq, segs, total: segs.reduce((a, s) => a + s.v, 0) };
  });
  h += `<div class="bloque"><h3>Registros por ${A ? 'mes' : 'año'}${A ? ' · ' + A : ''}</h3>${barras(cols)}
    <div class="leyenda">${usados.map(t => `<span><i style="background:${M.colorSeguro(t.color)}"></i>${esc(M.plural(t))}</span>`).join('')}</div></div>`;

  // 2) categorías abajo
  const dias = new Set(sel.map(o => o.fecha).filter(Boolean)).size;
  const cifras = usados.map(t => {
    const l = sel.filter(o => o.tipoId === t.id);
    const extra = [];
    const cv = M.campoValoracion(t);
    const vals = cv ? l.map(o => Number(o.valores[cv.id]) || 0).filter(Boolean) : [];
    if (vals.length) extra.push(`<span class="est">★ ${media(vals).toFixed(1).replace('.', ',')}</span>`);
    const top = l.filter(o => o.imprescindible).length;
    if (top) extra.push(`<span>🌟 ${top}</span>`);
    if (t.campos.find(c => c.id === 'paginas')) { const p = l.reduce((a, o) => a + (Number(num(o.valores.paginas)) || 0), 0); if (p) extra.push(`<span>${M.miles(p)} pág.</span>`); }
    const fm = M.formato(t);
    if (fm === 'natacion') extra.push(`<span>${corto(l.reduce((a, o) => a + (Number(o.metros && o.metros.total) || 0), 0) / 1000)} km</span>`);
    if (fm === 'distancia') extra.push(`<span>${corto(l.reduce((a, o) => a + (Number(o.km) || 0), 0))} km</span>`);
    if (fm === 'ejercicios') { const n = new Set(); l.forEach(o => (o.ejercicios || []).forEach(e => e.nombre && n.add(M.normalizar(e.nombre)))); if (n.size) extra.push(`<span>${n.size} ${n.size === 1 ? "ejercicio" : "ejercicios"}</span>`); }
    const min = l.reduce((a, o) => a + (Number(o.duracion) || Number(num(o.valores && o.valores.duracion)) || 0), 0);
    if (min && fm !== 'natacion') extra.push(`<span>${horas(min)} h</span>`);
    return `<button class="cifra${E.statsCat === t.id ? ' activa' : ''}" data-accion="stats-cat" data-id="${esc(t.id)}" style="--c:${M.colorSeguro(t.color)}"><b>${l.length}</b><span>${esc(M.iconoSeguro(t.icono))} ${esc(M.plural(t))}</span>${extra.length ? '<div class="extra">' + extra.join('') + '</div>' : ''}</button>`;
  }).join('');
  h += `<div class="bloque"><h3>Por categoría</h3><div class="cifras">${cifras}<div class="cifra"><b>${dias}</b><span>📅 Días con algo</span></div></div>
    <p>Toca una categoría para ver su detalle.</p></div>`;

  // 3) detalle de la categoría elegida
  const t = E.statsCat && ids.has(E.statsCat) ? M.tipo(E.statsCat) : null;
  if (t) h += `<div class="bloque" id="stats-detalle">${detalleCategoria(t, sel.filter(o => o.tipoId === t.id), periodos, enPeriodo, A)}</div>`;
  $('#p-estadisticas').innerHTML = h;
}

function detalleCategoria(t, l, periodos, enPeriodo, A) {
  const c = M.colorSeguro(t.color);
  const porPeriodo = (valor, fmt) => barras(periodos.map(p => { const v = l.filter(o => enPeriodo(o, p)).reduce((a, o) => a + valor(o), 0); return { etq: p.etq, total: v, segs: [{ v, color: c }] }; }), fmt);
  let h = `<h3>${esc(M.iconoSeguro(t.icono))} ${esc(t.nombre)}</h3>`;
  const fm = M.formato(t);
  if (fm === 'natacion') {
    const tot = k => l.reduce((a, o) => a + (Number(o.metros && o.metros[k]) || 0), 0);
    const total = tot('total');
    const est = { crol: tot('crol'), espalda: tot('espalda'), braza: tot('braza') };
    est.otros = l.reduce((a, o) => a + M.otrosMetros(o.metros), 0);
    const mejor = l.reduce((a, o) => ((Number(o.metros && o.metros.total) || 0) > ((a && Number(a.metros.total)) || 0) ? o : a), null);
    const suma = Object.values(est).reduce((a, b) => a + b, 0) || 1;
    h += `<div class="cifras"><div class="cifra"><b>${l.length}</b><span>Sesiones</span></div>
        <div class="cifra"><b>${(total / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 })}</b><span>km en total</span></div>
        <div class="cifra"><b>${M.miles(Math.round(total / l.length))}</b><span>m por sesión</span></div>
        ${mejor && mejor.metros.total ? `<div class="cifra"><b>${M.miles(mejor.metros.total)}</b><span>Récord (${M.corta(mejor.fecha)})</span></div>` : ''}</div>
      <p>Reparto por estilo</p>
      <div class="reparto">${Object.entries(est).filter(([, v]) => v).map(([k, v]) => `<div style="width:${(v / suma) * 100}%;background:${COLOR_ESTILO[k]}"></div>`).join('')}</div>
      <div class="leyenda">${Object.entries(est).map(([k, v]) => `<span><i style="background:${COLOR_ESTILO[k]}"></i>${M.mayus(k)}: ${M.miles(v)} m (${Math.round((v / suma) * 100)} %)</span>`).join('')}</div>
      <p>Metros por ${A ? 'mes' : 'año'}</p>${porPeriodo(o => Number(o.metros && o.metros.total) || 0, corto)}`;
  } else if (fm === 'ejercicios') {
    const ej = new Map();
    [...l].sort((a, b) => a.fecha.localeCompare(b.fecha)).forEach(o => (o.ejercicios || []).forEach(e => {
      const k = M.normalizar(e.nombre || '').trim();
      if (!k) return;
      const r = ej.get(k) || { nombre: e.nombre.trim(), veces: 0, max: 0, ultimo: '' };
      r.veces++;
      const m = Math.max(0, ...(e.series || []).map(s => Number(s.kg) || 0));
      if (m > r.max) r.max = m;
      r.ultimo = m ? `${numTxt(m)} kg` : (e.series || []).map(s => s.reps).filter(Boolean).join(', ');
      ej.set(k, r);
    }));
    const filas = [...ej.values()].sort((a, b) => b.veces - a.veces).slice(0, 15);
    h += `<div class="cifras"><div class="cifra"><b>${l.length}</b><span>Sesiones</span></div><div class="cifra"><b>${ej.size}</b><span>Ejercicios distintos</span></div></div>
      <p>Sesiones por ${A ? 'mes' : 'año'}</p>${porPeriodo(() => 1)}
      ${filas.length ? `<table class="tabla"><tr><th>Ejercicio</th><th class="n">Veces</th><th class="n">Máx. kg</th><th class="n">Última</th></tr>
        ${filas.map(r => `<tr><td>${esc(r.nombre)}</td><td class="n">${r.veces}</td><td class="n">${r.max ? numTxt(r.max) : '–'}</td><td class="n">${esc(r.ultimo)}</td></tr>`).join('')}</table>` : ''}`;
  } else if (fm === 'distancia') {
    const km = l.reduce((a, o) => a + (Number(o.km) || 0), 0);
    const des = l.reduce((a, o) => a + (Number(o.desnivel) || 0), 0);
    const larga = l.reduce((a, o) => ((Number(o.km) || 0) > ((a && Number(a.km)) || 0) ? o : a), null);
    h += `<div class="cifras"><div class="cifra"><b>${l.length}</b><span>Salidas</span></div><div class="cifra"><b>${corto(km)}</b><span>km en total</span></div>
        ${des ? `<div class="cifra"><b>${M.miles(des)}</b><span>m de desnivel +</span></div>` : ''}
        ${larga && larga.km ? `<div class="cifra"><b>${numTxt(larga.km)}</b><span>km la más larga (${M.corta(larga.fecha)})</span></div>` : ''}</div>
      <p>Km por ${A ? 'mes' : 'año'}</p>${porPeriodo(o => Number(o.km) || 0, corto)}`;
  } else {
    const min = l.reduce((a, o) => a + (Number(num(o.valores && o.valores.duracion)) || 0), 0);
    const cv = M.campoValoracion(t);
    const vals = cv ? l.map(o => Number(o.valores[cv.id]) || 0).filter(Boolean) : [];
    h += `<div class="cifras"><div class="cifra"><b>${l.length}</b><span>Registros</span></div>
        ${min ? `<div class="cifra"><b>${horas(min)}</b><span>horas</span></div>` : ''}
        ${vals.length ? `<div class="cifra"><b>${media(vals).toFixed(1).replace('.', ',')}</b><span>valoración media</span></div>` : ''}</div>
      <p>Por ${A ? 'mes' : 'año'}</p>${porPeriodo(() => 1)}`;
  }
  return h;
}

(self.EXP_V = self.EXP_V || {}).vistas = 'v6';
