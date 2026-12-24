// Experiencia · diagnóstico del almacenamiento
// Deja un «testigo» (cuántos registros había y cuándo) en localStorage y en una caché aparte.
// Si al abrir la app los datos han desaparecido pero el testigo de la caché sigue, es que el
// móvil o el navegador han borrado los datos de la web: se avisa en vez de mostrar la app vacía.
'use strict';

const Diag = (() => {
  const VERSION = 'v11';
  const ARCHIVOS = ['iconos', 'cripto', 'db', 'natacion', 'modelo', 'imagenes', 'sync', 'notion', 'bloqueo', 'vistas', 'editores', 'ajustes', 'diag', 'app'];
  const LS = 'exp-testigo', CACHE = 'exp-testigo', URLT = './__testigo__';
  let ultimaPerdida = null;

  const leerLS = () => { try { return JSON.parse(localStorage.getItem(LS)); } catch (e) { return null; } };
  async function leerCache() {
    try { const r = await (await caches.open(CACHE)).match(URLT); return r ? await r.json() : null; } catch (e) { return null; }
  }
  async function escribirCache(m) {
    try { await (await caches.open(CACHE)).put(URLT, new Response(JSON.stringify(m), { headers: { 'Content-Type': 'application/json' } })); } catch (e) { /* sin caché */ }
  }
  const cuenta = () => DB.todos('registro').length + DB.todos('pendiente').length;

  // Archivos de versiones distintas (subida a medias o caché antigua)
  function mezclados() { const v = self.EXP_V || {}; return ARCHIVOS.filter(k => v[k] !== VERSION); }

  let tTestigo = null;
  function testigo(espera = 0) {
    clearTimeout(tTestigo);
    tTestigo = setTimeout(async () => {
      const ant = (await leerCache()) || {};
      const a = App.ajustes;
      // Sin cifrado, la conexión con la hoja también va aquí (igual de legible que en localStorage) para poder restaurar si el móvil lo borra
      const conex = !DB.cifrado() && a.url && a.clave ? { url: a.url, clave: a.clave } : null;
      const m = { n: cuenta(), t: Date.now(), cif: DB.cifrado(), url: !!a.url, conex, perdida: ant.perdida || null };
      try { localStorage.setItem(LS, JSON.stringify(Object.assign({}, m, { conex: null }))); } catch (e) { /* lleno */ }
      await escribirCache(m);
    }, espera);
  }

  async function alAbrir() {
    const ls = leerLS(), ca = await leerCache();
    const n = cuenta();
    if (ca && ca.n > 0 && n === 0 && !ls) {
      ultimaPerdida = { antes: ca.n, cuando: ca.t, detectada: Date.now(), url: ca.url, cif: ca.cif };
      await escribirCache(Object.assign({}, ca, { n: 0, perdida: ultimaPerdida }));
      const f = new Date(ca.t);
      localStorage.setItem('exp-asistente', 'pospuesto'); // que no salga el asistente encima
      const r = await modal(`<h3>${ico('warning')}El móvil ha borrado los datos de la app</h3>
        <p>La última vez había <b>${ca.n}</b> registros (${M.corta(M.iso(f))} a las ${M.pad(f.getHours())}:${M.pad(f.getMinutes())}). Al abrir ahora, el almacenamiento de la app estaba vacío${ca.url ? ', también la URL y la clave de Drive' : ''}${ca.cif ? ' y la frase y el PIN' : ''}.</p>
        <p>La app no borra nada por su cuenta: lo ha borrado el navegador o el sistema. Mira Ajustes → «Diagnóstico del almacenamiento» y manda una captura.</p>
        ${ca.conex ? '<p>La conexión con tu hoja de Google se ha podido recuperar: puedes traer tus datos de Drive ahora.</p>' : ca.url ? '<p>Si tus datos estaban en Drive, vuelve a poner la URL y la clave y usa «Restaurar desde Drive».</p>' : ''}
        <div class="modal-botones"><button class="btn" data-r="ok">Entendido</button>${ca.conex ? '<button class="btn primario" data-r="restaurar">Restaurar desde Drive</button>' : ''}</div>`);
      if (ca.conex) {
        App.ajustes.url = ca.conex.url; App.ajustes.clave = ca.conex.clave;
        await App.guardarAjustes();
        if (r.v === 'restaurar') return 'restaurar';
      }
    } else if (ca && ca.perdida) ultimaPerdida = ca.perdida;
    testigo();
    return '';
  }

  async function pintar() {
    const el = $('#diag-txt');
    if (!el) return;
    const g = await DB.contarGuardados().catch(() => ({ datos: '?', imagenes: '?' }));
    let persist = '—', uso = '—';
    try { if (navigator.storage && navigator.storage.persisted) persist = (await navigator.storage.persisted()) ? 'sí' : 'no'; } catch (e) { /* sin API */ }
    try { if (navigator.storage && navigator.storage.estimate) { const s = await navigator.storage.estimate(); uso = `${(s.usage / 1048576).toLocaleString('es-ES', { maximumFractionDigits: 1 })} MB de ${Math.round(s.quota / 1048576).toLocaleString('es-ES')} MB`; } } catch (e) { /* sin API */ }
    const claves = Object.keys(localStorage).filter(k => k.startsWith('exp-')).sort();
    const otras = Object.keys(localStorage).filter(k => !k.startsWith('exp-')).length;
    const ca = await leerCache();
    const fecha = t => { const d = new Date(t); return `${M.corta(M.iso(d))} ${M.pad(d.getHours())}:${M.pad(d.getMinutes())}`; };
    const mal = mezclados();
    const filas = [
      ['Versión de los archivos', mal.length ? `mezclados: ${mal.join(', ')}` : `${VERSION} (todos iguales)`],
      ['Abierta como', matchMedia('(display-mode: standalone)').matches ? 'app instalada' : 'pestaña del navegador'],
      ['Registros y listas', `${cuenta()} en pantalla`],
      ['Guardado en el móvil', `${g.datos} datos y ${g.imagenes} portadas`],
      ['Cifrado', DB.cifrado() ? 'activado' : 'no'],
      ['PIN y frase guardados', `${Bloqueo.leer(Bloqueo.K.pin) ? 'PIN sí' : 'PIN no'} · ${Bloqueo.activo() ? 'frase sí' : 'frase no'}`],
      ['URL y clave de Drive', `${App.ajustes.url ? 'URL sí' : 'URL no'} · ${App.ajustes.clave ? 'clave sí' : 'clave no'}`],
      ['Claves de la app', claves.length ? claves.join(', ') : 'ninguna'],
      ['Claves de otras apps', String(otras)],
      ['Almacenamiento persistente', persist],
      ['Espacio usado', uso],
      ['Último testigo', ca ? `${ca.n} registros, ${fecha(ca.t)}` : 'no hay'],
      ['Datos borrados por el móvil', ultimaPerdida ? `sí: ${ultimaPerdida.antes} registros, detectado el ${fecha(ultimaPerdida.detectada)}` : 'no detectado']
    ];
    el.innerHTML = `<table class="tabla">${filas.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</table>`;
  }

  async function probar() {
    const r = [];
    try { localStorage.setItem('exp-prueba', '1'); r.push(localStorage.getItem('exp-prueba') === '1' ? 'localStorage ✔' : 'localStorage ✘'); localStorage.removeItem('exp-prueba'); } catch (e) { r.push('localStorage ✘ ' + e.name); }
    try { await escribirCache(Object.assign((await leerCache()) || {}, { prueba: Date.now() })); r.push((await leerCache()) ? 'caché ✔' : 'caché ✘'); } catch (e) { r.push('caché ✘'); }
    try { const g = await DB.contarGuardados(); r.push(`IndexedDB ✔ (${g.datos})`); } catch (e) { r.push('IndexedDB ✘ ' + e.name); }
    try { if (navigator.storage && navigator.storage.persist) r.push('persistente: ' + ((await navigator.storage.persist()) ? 'sí' : 'no')); } catch (e) { /* sin API */ }
    aviso(r.join(' · '), 7000);
    testigo();
    pintar();
  }

  return { VERSION, mezclados, testigo, alAbrir, pintar, probar };
})();
(self.EXP_V = self.EXP_V || {}).diag = 'v11';
