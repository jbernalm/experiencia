// Experiencia · almacenamiento en el móvil (IndexedDB «exp-datos»)
// Almacenes:
//   datos     → tipos, registros (elementos y entrenamientos) y pendientes. Campo `col`.
//   imagenes  → portadas: { id, blob, mini, subida }
//   cola      → cambios pendientes de enviar a Drive: { id, mod, borrar?, img? }
// Con el cifrado activado, lo que se guarda es { id, c: 'c1:…' } (datos y cola) y
// { id, subida, b, m } con los bytes cifrados (imágenes). En memoria solo está descifrado.
'use strict';

const DB = (() => {
  const NOMBRE = 'exp-datos';
  const VIEJA = 'experiencia'; // nombre de la v1 y la v2: se copia y se borra
  let db = null;
  let dek = null;              // clave de datos (no extraíble) cuando hay cifrado
  const memoria = new Map();   // id → objeto (todos los datos caben en memoria)

  function req(r) {
    return new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  }
  function fin(t) {
    return new Promise((ok, ko) => { t.oncomplete = () => ok(); t.onerror = () => ko(t.error); t.onabort = () => ko(t.error || new Error('Transacción cancelada')); });
  }
  function abrirBase(nombre, crear) {
    return new Promise((ok, ko) => {
      const r = indexedDB.open(nombre, 1);
      r.onupgradeneeded = e => {
        if (!crear && e.oldVersion === 0) { e.target.transaction.abort(); return; }
        const d = r.result;
        ['datos', 'imagenes', 'cola'].forEach(s => { if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: 'id' }); });
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => (crear ? ko(r.error) : ok(null)); // no existía
    });
  }

  // De la base «experiencia» (v1/v2) a «exp-datos»
  async function migrar() {
    const vieja = await abrirBase(VIEJA, false);
    if (!vieja) return;
    try {
      const t0 = vieja.transaction(['datos', 'imagenes', 'cola']);
      const [d, i, c] = await Promise.all(['datos', 'imagenes', 'cola'].map(s => req(t0.objectStore(s).getAll())));
      const t = db.transaction(['datos', 'imagenes', 'cola'], 'readwrite');
      d.forEach(o => t.objectStore('datos').put(o));
      i.forEach(o => t.objectStore('imagenes').put(o));
      c.forEach(o => t.objectStore('cola').put(o));
      await fin(t);
    } finally { vieja.close(); }
    await new Promise(ok => { const r = indexedDB.deleteDatabase(VIEJA); r.onsuccess = r.onerror = r.onblocked = () => ok(); });
  }

  // ----- cifrado -----
  const bytes = async b => new Uint8Array(await b.arrayBuffer());
  async function sellar(store, o) {
    if (!dek) return o;
    return { id: o.id, c: await Cripto.cifrar(dek, o, store === 'datos' ? o.id : store + ':' + o.id) };
  }
  async function abrirSello(store, r) {
    if (!r || !r.c) return r;
    if (!dek) throw new Error('Datos cifrados y sin desbloquear');
    return Cripto.descifrar(dek, r.c, store === 'datos' ? r.id : store + ':' + r.id);
  }
  async function sellarImagen(img) {
    if (!dek) return img;
    return {
      id: img.id, subida: !!img.subida,
      b: await Cripto.cifrarBytes(dek, await bytes(img.blob), 'img:' + img.id),
      m: img.mini ? await Cripto.cifrarBytes(dek, await bytes(img.mini), 'mini:' + img.id) : null
    };
  }
  async function abrirImagen(r) {
    if (!r || !r.b) return r || null;
    const blob = new Blob([await Cripto.descifrarBytes(dek, r.b, 'img:' + r.id)], { type: 'image/jpeg' });
    const mini = r.m ? new Blob([await Cripto.descifrarBytes(dek, r.m, 'mini:' + r.id)], { type: 'image/jpeg' }) : null;
    return { id: r.id, subida: r.subida, blob, mini };
  }
  function usarClave(k) { dek = k; }
  function clave() { return dek; }
  function cifrado() { return !!dek; }

  async function iniciar() {
    if (!db) {
      db = await abrirBase(NOMBRE, true);
      await migrar();
    }
    const todos = await req(db.transaction('datos').objectStore('datos').getAll());
    memoria.clear();
    for (const r of todos) {
      const o = await abrirSello('datos', r);
      memoria.set(o.id, o);
    }
  }

  // ¿Hay algo sin cifrar en el móvil? (para el asistente y las pruebas)
  async function hayEnClaro() {
    const t = db.transaction(['datos', 'imagenes', 'cola']);
    const [d, i, c] = await Promise.all(['datos', 'imagenes', 'cola'].map(s => req(t.objectStore(s).getAll())));
    return d.some(r => !r.c) || c.some(r => !r.c) || i.some(r => !r.b);
  }

  // Cifra todo lo que hay en el móvil con la clave nueva
  async function cifrarTodo(k) {
    const t0 = db.transaction(['datos', 'imagenes', 'cola']);
    const [d, i, c] = await Promise.all(['datos', 'imagenes', 'cola'].map(s => req(t0.objectStore(s).getAll())));
    dek = k;
    const nd = [], ni = [], nc = [];
    for (const r of d) nd.push(r.c ? r : await sellar('datos', r));
    for (const r of c) nc.push(r.c ? r : await sellar('cola', r));
    for (const r of i) ni.push(r.b ? r : await sellarImagen(r));
    const t = db.transaction(['datos', 'imagenes', 'cola'], 'readwrite');
    nd.forEach(r => t.objectStore('datos').put(r));
    nc.forEach(r => t.objectStore('cola').put(r));
    ni.forEach(r => t.objectStore('imagenes').put(r));
    await fin(t);
  }

  // Quita el cifrado: vuelve a guardar todo en claro y olvida la clave
  async function descifrarTodo() {
    if (!dek) return;
    const t0 = db.transaction(['datos', 'imagenes', 'cola']);
    const [d, i, c] = await Promise.all(['datos', 'imagenes', 'cola'].map(s => req(t0.objectStore(s).getAll())));
    const nd = [], ni = [], nc = [];
    for (const r of d) nd.push(r.c ? await abrirSello('datos', r) : r);
    for (const r of c) nc.push(r.c ? await abrirSello('cola', r) : r);
    for (const r of i) ni.push(r.b ? await abrirImagen(r) : r);
    const t = db.transaction(['datos', 'imagenes', 'cola'], 'readwrite');
    nd.forEach(r => t.objectStore('datos').put(r));
    nc.forEach(r => t.objectStore('cola').put(r));
    ni.forEach(r => t.objectStore('imagenes').put(r));
    await fin(t);
    dek = null;
  }

  function uid() {
    if (crypto.randomUUID) return crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    return (Date.now().toString(36) + Math.random().toString(36).slice(2, 10)).slice(0, 16);
  }

  // ----- datos -----
  function todos(col) {
    const r = [];
    memoria.forEach(o => { if (!col || o.col === col) r.push(o); });
    return r;
  }
  function get(id) { return memoria.get(id) || null; }

  // Guarda uno o varios objetos y los apunta en la cola para Drive
  async function guardar(objs, { sinCola = false } = {}) {
    if (!Array.isArray(objs)) objs = [objs];
    const ahora = Date.now();
    objs.forEach(o => { if (!o.creado) o.creado = ahora; if (!sinCola) o.mod = ahora; });
    const sd = [], sc = [];
    for (const o of objs) {
      sd.push(await sellar('datos', o));
      if (!sinCola) sc.push(await sellar('cola', { id: o.id, mod: o.mod }));
    }
    const t = db.transaction(['datos', 'cola'], 'readwrite');
    sd.forEach(r => t.objectStore('datos').put(r));
    sc.forEach(r => t.objectStore('cola').put(r));
    await fin(t);
    objs.forEach(o => memoria.set(o.id, o));
    if (!sinCola) avisarCambio();
  }

  async function borrar(ids) {
    if (!Array.isArray(ids)) ids = [ids];
    const sc = [];
    for (const id of ids) sc.push(await sellar('cola', { id, mod: Date.now(), borrar: true }));
    const t = db.transaction(['datos', 'cola'], 'readwrite');
    ids.forEach(id => t.objectStore('datos').delete(id));
    sc.forEach(r => t.objectStore('cola').put(r));
    await fin(t);
    ids.forEach(id => memoria.delete(id));
    avisarCambio();
  }

  // Vuelve a poner en la cola (por ejemplo, al renombrar un tipo o al cambiar de hoja)
  async function encolar(ids) {
    const sc = [];
    for (const id of ids) { const o = memoria.get(id); if (o) sc.push(await sellar('cola', { id, mod: o.mod || Date.now() })); }
    const t = db.transaction('cola', 'readwrite');
    sc.forEach(r => t.objectStore('cola').put(r));
    await fin(t);
    avisarCambio();
  }

  // ----- imágenes -----
  async function guardarImagen(img) {
    const r = await sellarImagen(img);
    const t = db.transaction('imagenes', 'readwrite');
    t.objectStore('imagenes').put(r);
    await fin(t);
  }
  async function crudaImagen(id) {
    if (!id) return null;
    return (await req(db.transaction('imagenes').objectStore('imagenes').get(id))) || null;
  }
  async function imagen(id) { return abrirImagen(await crudaImagen(id)); }
  async function todasImagenes() {
    const l = await req(db.transaction('imagenes').objectStore('imagenes').getAll());
    const r = [];
    for (const x of l) r.push(await abrirImagen(x));
    return r;
  }
  // Sin descifrar: { id, subida }
  async function estadoImagenes() {
    const l = await req(db.transaction('imagenes').objectStore('imagenes').getAll());
    return l.map(x => ({ id: x.id, subida: !!x.subida }));
  }
  async function marcarSubida(id, valor = true) {
    const r = await crudaImagen(id);
    if (!r) return;
    r.subida = valor;
    const t = db.transaction('imagenes', 'readwrite');
    t.objectStore('imagenes').put(r);
    await fin(t);
  }
  async function marcarTodasSinSubir() {
    const l = await req(db.transaction('imagenes').objectStore('imagenes').getAll());
    const t = db.transaction('imagenes', 'readwrite');
    l.forEach(r => { r.subida = false; t.objectStore('imagenes').put(r); });
    await fin(t);
  }
  async function idsImagenes() {
    return req(db.transaction('imagenes').objectStore('imagenes').getAllKeys());
  }
  // Borra la imagen del móvil y apunta su borrado en Drive (solo si ya nadie la usa)
  async function soltarImagen(id) {
    if (!id) return;
    if (todos().some(o => o.imagen === id)) return;
    const img = await crudaImagen(id);
    const entrada = img && img.subida ? await sellar('cola', { id: 'img:' + id, img: id, borrar: true, mod: Date.now() }) : null;
    const t = db.transaction(['imagenes', 'cola'], 'readwrite');
    t.objectStore('imagenes').delete(id);
    if (entrada) t.objectStore('cola').put(entrada);
    await fin(t);
    avisarCambio();
  }

  // ----- cola -----
  async function cola() {
    const l = await req(db.transaction('cola').objectStore('cola').getAll());
    const r = [];
    for (const x of l) r.push(await abrirSello('cola', x));
    return r;
  }
  async function quitarDeCola(entradas) {
    const actuales = new Map((await cola()).map(e => [e.id, e]));
    const t = db.transaction('cola', 'readwrite');
    entradas.forEach(e => { const a = actuales.get(e.id); if (a && a.mod === e.mod) t.objectStore('cola').delete(e.id); });
    await fin(t);
  }
  async function contarCola() { return req(db.transaction('cola').objectStore('cola').count()); }
  // Lo que hay de verdad guardado en el móvil (para el diagnóstico)
  async function contarGuardados() {
    const t = db.transaction(['datos', 'imagenes']);
    const [d, i] = await Promise.all([req(t.objectStore('datos').count()), req(t.objectStore('imagenes').count())]);
    return { datos: d, imagenes: i };
  }

  // ----- todo -----
  async function vaciar() {
    const t = db.transaction(['datos', 'imagenes', 'cola'], 'readwrite');
    ['datos', 'imagenes', 'cola'].forEach(s => t.objectStore(s).clear());
    await fin(t);
    memoria.clear();
  }
  // Reemplaza todo con datos traídos de Drive o de una copia
  async function reemplazar(objs, { conCola = false } = {}) {
    const sd = [], sc = [];
    for (const o of objs) {
      sd.push(await sellar('datos', o));
      if (conCola) sc.push(await sellar('cola', { id: o.id, mod: o.mod || Date.now() }));
    }
    const t = db.transaction(['datos', 'cola'], 'readwrite');
    t.objectStore('datos').clear();
    t.objectStore('cola').clear();
    sd.forEach(r => t.objectStore('datos').put(r));
    sc.forEach(r => t.objectStore('cola').put(r));
    await fin(t);
    memoria.clear();
    objs.forEach(o => memoria.set(o.id, o));
  }

  let oyente = null;
  function alCambiar(fn) { oyente = fn; }
  function avisarCambio() { if (oyente) oyente(); }

  return {
    iniciar, uid, todos, get, guardar, borrar, encolar,
    guardarImagen, imagen, crudaImagen, todasImagenes, estadoImagenes, marcarSubida, marcarTodasSinSubir, idsImagenes, soltarImagen,
    cola, quitarDeCola, contarCola, vaciar, reemplazar, alCambiar,
    usarClave, clave, cifrado, cifrarTodo, descifrarTodo, hayEnClaro, contarGuardados
  };
})();

(self.EXP_V = self.EXP_V || {}).db = 'v11';
