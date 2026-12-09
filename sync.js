// Experiencia · guardado en Drive (hoja de Google + Apps Script)
// El móvil manda: los cambios solo van del móvil a la hoja.
// «Restaurar desde Drive» trae todo de vuelta (móvil nuevo o datos borrados).
'use strict';

const Sync = (() => {
  const CAB = {
    registros: ['id', 'fecha', 'tipo', 'título', 'detalles', 'valoración', 'portada', 'datos'],
    entrenamientos: ['id', 'fecha', 'deporte', 'descripción', 'duración (min)', 'metros', 'crol', 'espalda', 'braza', 'otros', 'ejercicios', 'datos'],
    pendientes: ['id', 'estado', 'tipo', 'título', 'detalles', 'apuntado', 'portada', 'datos'],
    tipos: ['id', 'nombre', 'icono', 'campos', 'datos']
  };
  const LOTE = 40;
  let enCurso = false;
  let estado = { error: null };
  let oyente = null;

  function ajustes() { return App.ajustes; }
  function configurado() { return !!(ajustes().url || '').trim(); }

  async function llamar(cuerpo, ms = 90000) {
    const url = ajustes().url.trim();
    const ctrl = new AbortController();
    const temporizador = setTimeout(() => ctrl.abort(), ms);
    let r;
    try {
      r = await fetch(url, {
        method: 'POST',
        body: JSON.stringify(Object.assign({ clave: ajustes().clave || '' }, cuerpo)),
        signal: ctrl.signal,
        redirect: 'follow'
      });
    } catch (e) {
      throw new Error(navigator.onLine ? 'No se pudo conectar con el script. Revisa la URL y que el acceso sea «Cualquier usuario».' : 'Sin conexión');
    } finally { clearTimeout(temporizador); }
    let j;
    try { j = await r.json(); } catch (e) { throw new Error('El script no ha respondido bien. ¿La URL termina en /exec?'); }
    if (!j.ok) throw new Error(j.error || 'Error del script');
    return j;
  }

  function fila(o) {
    const portada = o.imagen ? o.imagen + '.jpg' : '';
    if (o.col === 'tipo') {
      return { hoja: 'tipos', fila: [o.nombre, o.icono, o.campos.map(c => `${c.nombre} (${Modelo.TIPOS_CAMPO[c.tipo] || c.tipo})`).join(' · ')] };
    }
    if (o.col === 'pendiente') {
      return { hoja: 'pendientes', fila: [o.estado === 'proceso' ? 'En proceso' : 'Pendiente', Modelo.nombreTipo(o), Modelo.titulo(o), Modelo.detalles(o), Modelo.corta(Modelo.iso(new Date(o.creado))), portada] };
    }
    if (o.clase === 'entreno') {
      const m = o.metros || {};
      const nat = o.deporte === 'natacion';
      return { hoja: 'entrenamientos', fila: [Modelo.corta(o.fecha), Modelo.nombreTipo(o), o.descripcion || '', o.duracion || '',
        nat ? m.total || '' : '', nat ? m.crol || '' : '', nat ? m.espalda || '' : '', nat ? m.braza || '' : '', nat ? Modelo.otrosMetros(m) || '' : '',
        o.deporte === 'fuerza' ? Modelo.ejerciciosTexto(o.ejercicios) : ''] };
    }
    const e = Modelo.estrellas(o);
    return { hoja: 'registros', fila: [Modelo.corta(o.fecha), Modelo.nombreTipo(o), Modelo.titulo(o), Modelo.detalles(o), (e ? String(e) : '') + (o.imprescindible ? ' 🌟' : ''), portada] };
  }

  function cambioPara(entrada) {
    if (entrada.img) return { imagen: entrada.img, borrar: true };
    if (entrada.borrar) return { id: entrada.id, borrar: true };
    const o = DB.get(entrada.id);
    if (!o) return { id: entrada.id, borrar: true };
    const f = fila(o);
    return { id: o.id, hoja: f.hoja, cabeceras: CAB[f.hoja], fila: f.fila, datos: o };
  }

  async function ahora({ manual = false } = {}) {
    if (enCurso) return;
    if (!configurado()) { if (manual) App.aviso('Primero pon la URL del script en Ajustes → Drive.'); return; }
    if (!navigator.onLine) { estado.error = 'Sin conexión'; avisar(); if (manual) App.aviso('Sin conexión. Se enviará al volver internet.'); return; }
    enCurso = true; estado.error = null; avisar();
    try {
      // 1) portadas que faltan por subir (solo las que se usan)
      const usadas = new Set(DB.todos().map(o => o.imagen).filter(Boolean));
      const imgs = (await DB.todasImagenes()).filter(i => !i.subida && usadas.has(i.id));
      for (const img of imgs) {
        await llamar({ accion: 'subirImagen', id: img.id, mime: img.blob.type || 'image/jpeg', datos: await Imagenes.aBase64(img.blob) });
        img.subida = true;
        await DB.guardarImagen(img);
      }
      // 2) cambios de datos, por lotes. Los tipos primero.
      let cola = await DB.cola();
      const peso = e => (e.img ? 3 : (DB.get(e.id) || {}).col === 'tipo' ? 0 : 1);
      cola.sort((a, b) => peso(a) - peso(b));
      for (let i = 0; i < cola.length; i += LOTE) {
        const lote = cola.slice(i, i + LOTE);
        await llamar({ accion: 'guardar', cambios: lote.map(cambioPara) });
        await DB.quitarDeCola(lote);
      }
      App.ajustes.ultimaSync = Date.now();
      App.guardarAjustes();
      if (manual) App.aviso('Todo guardado en Drive ✔');
    } catch (e) {
      estado.error = e.message;
      if (manual) App.aviso(e.message);
    } finally {
      enCurso = false;
      avisar();
    }
  }

  async function probar() {
    const j = await llamar({ accion: 'probar' }, 30000);
    return j;
  }

  // Trae todo de Drive y sustituye lo que hay en el móvil
  async function restaurar(progreso) {
    const j = await llamar({ accion: 'bajarTodo' }, 120000);
    const h = j.hojas || {};
    const objs = [].concat(h.tipos || [], h.registros || [], h.entrenamientos || [], h.pendientes || []);
    if (!objs.length) throw new Error('La hoja de Drive está vacía.');
    await DB.reemplazar(objs);
    const tengo = new Set(await DB.idsImagenes());
    const faltan = [...new Set(objs.map(o => o.imagen).filter(Boolean))].filter(id => !tengo.has(id));
    let hechas = 0, fallos = 0;
    for (const id of faltan) {
      if (progreso) progreso(hechas, faltan.length);
      try {
        const r = await llamar({ accion: 'bajarImagen', id });
        await Imagenes.crear(Imagenes.deBase64(r.datos, r.mime), { subida: true, original: true, id });
      } catch (e) { fallos++; }
      hechas++;
    }
    if (progreso) progreso(hechas, faltan.length);
    return { datos: objs.length, imagenes: faltan.length - fallos, fallos };
  }

  function alCambiar(fn) { oyente = fn; }
  function avisar() { if (oyente) oyente(); }

  // Envío automático: poco después de cada cambio, al volver la conexión y al salir de la app
  let temporizador = null;
  function programar(ms = 4000) {
    if (!App.ajustes.auto || !configurado()) return;
    clearTimeout(temporizador);
    temporizador = setTimeout(() => ahora(), ms);
  }
  window.addEventListener('online', () => { estado.error = null; programar(1000); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { clearTimeout(temporizador); if (App.ajustes.auto && configurado()) ahora(); } });

  return { ahora, probar, restaurar, programar, configurado, alCambiar, get enCurso() { return enCurso; }, get estado() { return estado; } };
})();
