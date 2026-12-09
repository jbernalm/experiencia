// Experiencia · almacenamiento en el móvil (IndexedDB)
// Almacenes:
//   datos     → tipos, registros (elementos y entrenamientos) y pendientes. Campo `col`.
//   imagenes  → portadas: { id, blob, mini, subida }
//   cola      → cambios pendientes de enviar a Drive: { id, mod, borrar?, img? }
'use strict';

const DB = (() => {
  let db = null;
  const memoria = new Map(); // id → objeto (todos los datos caben en memoria)

  function abrir() {
    return new Promise((ok, ko) => {
      const r = indexedDB.open('experiencia', 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('datos')) d.createObjectStore('datos', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('imagenes')) d.createObjectStore('imagenes', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('cola')) d.createObjectStore('cola', { keyPath: 'id' });
      };
      r.onsuccess = () => { db = r.result; ok(); };
      r.onerror = () => ko(r.error);
    });
  }

  function req(r) {
    return new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  }
  function fin(t) {
    return new Promise((ok, ko) => { t.oncomplete = () => ok(); t.onerror = () => ko(t.error); t.onabort = () => ko(t.error); });
  }

  async function iniciar() {
    await abrir();
    const todos = await req(db.transaction('datos').objectStore('datos').getAll());
    memoria.clear();
    todos.forEach(o => memoria.set(o.id, o));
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
    const t = db.transaction(['datos', 'cola'], 'readwrite');
    objs.forEach(o => {
      if (!o.creado) o.creado = ahora;
      if (!sinCola) o.mod = ahora;
      memoria.set(o.id, o);
      t.objectStore('datos').put(o);
      if (!sinCola) t.objectStore('cola').put({ id: o.id, mod: o.mod });
    });
    await fin(t);
    if (!sinCola) avisarCambio();
  }

  async function borrar(ids) {
    if (!Array.isArray(ids)) ids = [ids];
    const t = db.transaction(['datos', 'cola'], 'readwrite');
    ids.forEach(id => {
      memoria.delete(id);
      t.objectStore('datos').delete(id);
      t.objectStore('cola').put({ id, mod: Date.now(), borrar: true });
    });
    await fin(t);
    avisarCambio();
  }

  // Vuelve a poner en la cola (por ejemplo, al renombrar un tipo)
  async function encolar(ids) {
    const t = db.transaction('cola', 'readwrite');
    ids.forEach(id => { const o = memoria.get(id); if (o) t.objectStore('cola').put({ id, mod: o.mod || Date.now() }); });
    await fin(t);
    avisarCambio();
  }

  // ----- imágenes -----
  async function guardarImagen(img) {
    const t = db.transaction('imagenes', 'readwrite');
    t.objectStore('imagenes').put(img);
    await fin(t);
  }
  async function imagen(id) {
    if (!id) return null;
    return (await req(db.transaction('imagenes').objectStore('imagenes').get(id))) || null;
  }
  async function todasImagenes() {
    return req(db.transaction('imagenes').objectStore('imagenes').getAll());
  }
  async function idsImagenes() {
    return req(db.transaction('imagenes').objectStore('imagenes').getAllKeys());
  }
  // Borra la imagen del móvil y apunta su borrado en Drive (solo si ya nadie la usa)
  async function soltarImagen(id) {
    if (!id) return;
    const usada = todos().some(o => o.imagen === id);
    if (usada) return;
    const img = await imagen(id);
    const t = db.transaction(['imagenes', 'cola'], 'readwrite');
    t.objectStore('imagenes').delete(id);
    if (img && img.subida) t.objectStore('cola').put({ id: 'img:' + id, img: id, borrar: true, mod: Date.now() });
    await fin(t);
    avisarCambio();
  }

  // ----- cola -----
  function cola() { return req(db.transaction('cola').objectStore('cola').getAll()); }
  async function quitarDeCola(entradas) {
    const t = db.transaction('cola', 'readwrite');
    const s = t.objectStore('cola');
    for (const e of entradas) {
      const actual = await req(s.get(e.id));
      if (actual && actual.mod === e.mod) s.delete(e.id);
    }
    await fin(t);
  }
  async function contarCola() { return req(db.transaction('cola').objectStore('cola').count()); }

  // ----- todo -----
  async function vaciar() {
    const t = db.transaction(['datos', 'imagenes', 'cola'], 'readwrite');
    ['datos', 'imagenes', 'cola'].forEach(s => t.objectStore(s).clear());
    await fin(t);
    memoria.clear();
  }
  // Reemplaza todo con datos traídos de Drive o de una copia
  async function reemplazar(objs, { conCola = false } = {}) {
    const t = db.transaction(['datos', 'cola'], 'readwrite');
    t.objectStore('datos').clear();
    t.objectStore('cola').clear();
    memoria.clear();
    objs.forEach(o => {
      memoria.set(o.id, o);
      t.objectStore('datos').put(o);
      if (conCola) t.objectStore('cola').put({ id: o.id, mod: o.mod || Date.now() });
    });
    await fin(t);
  }

  let oyente = null;
  function alCambiar(fn) { oyente = fn; }
  function avisarCambio() { if (oyente) oyente(); }

  return {
    iniciar, uid, todos, get, guardar, borrar, encolar,
    guardarImagen, imagen, todasImagenes, idsImagenes, soltarImagen,
    cola, quitarDeCola, contarCola, vaciar, reemplazar, alCambiar
  };
})();
