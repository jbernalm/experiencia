// Experiencia · guardado en Drive (hoja de Google + Apps Script)
// El móvil manda: los cambios solo van del móvil a la hoja. «Restaurar desde Drive» trae todo de vuelta.
// Dos modos:
//  · sin cifrar (hasta activar el cifrado): pestañas legibles registros, entrenamientos, pendientes, plantillas y tipos.
//  · cifrado: pestaña «datos» con textos «c1:…», portadas «.bin» cifradas y el sobre de la frase en «_cripto».
'use strict';

const Sync = (() => {
  const CAB = {
    registros: ['id', 'fecha', 'grupo', 'categoría', 'título', 'detalles', 'valoración', 'portada', 'datos'],
    entrenamientos: ['id', 'fecha', 'categoría', 'descripción', 'duración (min)', 'metros', 'crol', 'espalda', 'braza', 'otros', 'ejercicios', 'km', 'desnivel', 'datos'],
    pendientes: ['id', 'estado', 'categoría', 'título', 'detalles', 'apuntado', 'portada', 'datos'],
    plantillas: ['id', 'categoría', 'nombre', 'resumen', 'datos'],
    tipos: ['id', 'grupo', 'nombre', 'icono', 'formato', 'campos', 'datos']
  };
  const LOTE = 40;
  let enCurso = false;
  const estado = { error: null };
  let oyente = null;

  const aj = () => App.ajustes;
  function configurado() { return !!((aj().url || '').trim() && (aj().clave || '').trim()); }

  async function llamar(cuerpo, ms = 90000) {
    const url = aj().url.trim();
    if (!/^https:\/\/script\.google\.com\//.test(url)) throw new Error('La URL tiene que ser la del script de Google (https://script.google.com/…/exec).');
    const ctrl = new AbortController();
    const temporizador = setTimeout(() => ctrl.abort(), ms);
    let r;
    try {
      r = await fetch(url, { method: 'POST', body: JSON.stringify(Object.assign({ clave: aj().clave || '' }, cuerpo)), signal: ctrl.signal, redirect: 'follow' });
    } catch (e) {
      throw new Error(navigator.onLine ? 'No se pudo conectar con el script. Revisa la URL y que el acceso sea «Cualquier usuario».' : 'Sin conexión');
    } finally { clearTimeout(temporizador); }
    let j;
    try { j = await r.json(); } catch (e) { throw new Error('El script no ha respondido bien. ¿La URL termina en /exec?'); }
    if (!j.ok) throw new Error(j.error === 'ya-hay-cripto' ? 'Esta hoja ya tiene cifrado con otra frase.' : (j.error || 'Error del script'));
    return j;
  }

  // ----- filas legibles (modo sin cifrar) -----
  function fila(o) {
    const portada = o.imagen ? o.imagen + '.jpg' : '';
    const t = Modelo.tipo(o.tipoId);
    if (o.col === 'tipo') {
      return { hoja: 'tipos', fila: [Modelo.grupo(o) === 'diario' ? 'Diario' : 'Puntual', o.nombre, o.icono, (Modelo.FORMATOS[Modelo.formato(o)] || {}).nombre || '',
        o.campos.map(c => `${c.nombre} (${Modelo.TIPOS_CAMPO[c.tipo] || c.tipo})`).join(' · ')] };
    }
    if (o.col === 'plantilla') return { hoja: 'plantillas', fila: [Modelo.nombreTipo(o), o.nombre || '', Modelo.detalles(o)] };
    if (o.col === 'pendiente') {
      return { hoja: 'pendientes', fila: [o.estado === 'proceso' ? 'En proceso' : 'Pendiente', Modelo.nombreTipo(o), Modelo.titulo(o), Modelo.detalles(o), Modelo.corta(Modelo.iso(new Date(o.creado))), portada] };
    }
    if (Modelo.esEntreno(t)) {
      const m = o.metros || {}, nat = Modelo.formato(t) === 'natacion';
      return { hoja: 'entrenamientos', fila: [Modelo.corta(o.fecha), Modelo.nombreTipo(o), o.descripcion || '', o.duracion || '',
        nat ? m.total || '' : '', nat ? m.crol || '' : '', nat ? m.espalda || '' : '', nat ? m.braza || '' : '', nat ? Modelo.otrosMetros(m) || '' : '',
        Modelo.formato(t) === 'ejercicios' ? Modelo.ejerciciosTexto(o.ejercicios) : '', o.km || '', o.desnivel || ''] };
    }
    const e = Modelo.estrellas(o);
    return { hoja: 'registros', fila: [Modelo.corta(o.fecha), Modelo.grupo(t) === 'diario' ? 'Diario' : 'Puntual', Modelo.nombreTipo(o), Modelo.titulo(o), Modelo.detalles(o),
      (e ? String(e) : '') + (o.imprescindible ? ' 🌟' : ''), portada] };
  }

  async function cambioPara(entrada) {
    if (entrada.img) return { imagen: entrada.img, borrar: true };
    if (entrada.borrar) return { id: entrada.id, borrar: true };
    const o = DB.get(entrada.id);
    if (!o) return { id: entrada.id, borrar: true };
    if (DB.cifrado()) return { id: o.id, tipo: o.col, c: await Cripto.cifrar(DB.clave(), o, o.id) };
    const f = fila(o);
    return { id: o.id, hoja: f.hoja, cabeceras: CAB[f.hoja], fila: f.fila, datos: o };
  }

  // ----- modo cifrado -----
  const sobreLocal = () => { try { return JSON.parse(localStorage.getItem('exp-cripto-frase')); } catch (e) { return null; } };

  // La primera vez que se usa una hoja con el cifrado: sube el sobre y vuelve a enviar todo
  async function asegurarHojaCifrada() {
    const a = aj();
    if (a.criptoUrl === a.url) return;
    const mio = sobreLocal();
    const r = await llamar({ accion: 'leerCripto' });
    if (!r.sobre) {
      await llamar({ accion: 'guardarCripto', sobre: mio });
    } else if (JSON.stringify(r.sobre) !== JSON.stringify(mio)) {
      // ¿Es la misma clave de datos con otra frase (cambiada en otro móvil)? Se comprueba con una fila.
      const f = (await llamar({ accion: 'bajarC' })).filas[0];
      let misma = false;
      if (f) { try { await Cripto.descifrar(DB.clave(), f.c, f.id); misma = true; } catch (e) { misma = false; } }
      if (!misma) throw new Error('Esta hoja está cifrada con otra frase. Usa una hoja nueva o restaura con esa frase.');
      localStorage.setItem('exp-cripto-frase', JSON.stringify(r.sobre));
    }
    await DB.encolar(DB.todos().map(o => o.id));
    await DB.marcarTodasSinSubir();
    a.criptoUrl = a.url;
    App.guardarAjustes();
  }

  async function ahora({ manual = false } = {}) {
    if (enCurso) return;
    if (!configurado()) { if (manual) App.aviso('Primero pon la URL y la clave del script en Ajustes → Guardar en Drive.'); return; }
    if (!navigator.onLine) { estado.error = 'Sin conexión'; avisar(); if (manual) App.aviso('Sin conexión. Se enviará al volver internet.'); return; }
    enCurso = true; estado.error = null; avisar();
    try {
      if (DB.cifrado()) await asegurarHojaCifrada();
      // 1) portadas que faltan por subir (solo las que se usan)
      const usadas = new Set(DB.todos().map(o => o.imagen).filter(Boolean));
      const imgs = (await DB.estadoImagenes()).filter(i => !i.subida && usadas.has(i.id));
      for (const i of imgs) {
        let datos, ext;
        if (DB.cifrado()) { const r = await DB.crudaImagen(i.id); datos = Cripto.b64(r.b); ext = 'bin'; }
        else { const r = await DB.imagen(i.id); datos = await Imagenes.aBase64(r.blob); ext = 'jpg'; }
        await llamar({ accion: 'subirImagen', id: i.id, ext, datos });
        await DB.marcarSubida(i.id);
      }
      // 2) cambios de datos, por lotes; las categorías primero
      const cola = await DB.cola();
      const peso = e => (e.img ? 3 : (DB.get(e.id) || {}).col === 'tipo' ? 0 : 1);
      cola.sort((a, b) => peso(a) - peso(b));
      for (let i = 0; i < cola.length; i += LOTE) {
        const lote = cola.slice(i, i + LOTE);
        const cambios = [];
        for (const e of lote) cambios.push(await cambioPara(e));
        await llamar({ accion: DB.cifrado() ? 'guardarC' : 'guardar', cambios });
        await DB.quitarDeCola(lote);
      }
      aj().ultimaSync = Date.now();
      App.guardarAjustes();
      if (manual) App.aviso('Todo guardado en Drive ✔');
    } catch (e) {
      estado.error = e.message;
      if (manual) App.aviso(e.message, 6000);
    } finally {
      enCurso = false;
      avisar();
    }
  }

  const probar = () => llamar({ accion: 'probar' }, 30000);
  const leerCripto = async () => (await llamar({ accion: 'leerCripto' }, 30000)).sobre || null;
  const guardarCripto = (sobre, cambiarFrase) => llamar({ accion: 'guardarCripto', sobre, cambiarFrase: !!cambiarFrase }, 30000);

  // Comprueba que lo que hay en la hoja se descifra con la clave de este móvil
  async function verificarCifrado() {
    const f = (await llamar({ accion: 'bajarC' })).filas[0];
    if (!f) return true;
    await Cripto.descifrar(DB.clave(), f.c, f.id);
    return true;
  }

  // Trae todo de Drive y sustituye lo que hay en el móvil
  async function restaurar(progreso) {
    let objs = [], enClaro = false;
    if (DB.cifrado()) {
      const j = await llamar({ accion: 'bajarC' }, 120000);
      for (const f of j.filas) {
        try { objs.push(await Cripto.descifrar(DB.clave(), f.c, f.id)); }
        catch (e) { throw new Error('Los datos de la hoja no se pueden abrir con tu frase. No se ha borrado nada.'); }
      }
    }
    if (!objs.length) {
      // Hoja de una versión anterior (sin cifrar)
      const j = await llamar({ accion: 'bajarTodo' }, 120000);
      const h = j.hojas || {};
      objs = [].concat(h.tipos || [], h.registros || [], h.entrenamientos || [], h.pendientes || [], h.plantillas || []);
      enClaro = objs.length > 0 && DB.cifrado();
    }
    if (!objs.length) throw new Error('La hoja de Drive está vacía.');
    await DB.reemplazar(objs, { conCola: enClaro });
    const tengo = new Set(await DB.idsImagenes());
    const faltan = [...new Set(objs.map(o => o.imagen).filter(Boolean))].filter(id => !tengo.has(id) && /^[\w-]+$/.test(id));
    const binario = DB.cifrado() && !enClaro;
    let hechas = 0, fallos = 0;
    for (const id of faltan) {
      if (progreso) progreso(hechas, faltan.length);
      try {
        const r = await llamar({ accion: 'bajarImagen', id, ext: binario ? 'bin' : 'jpg' });
        let blob = Imagenes.deBase64(r.datos, 'image/jpeg');
        if (binario) blob = new Blob([await Cripto.descifrarBytes(DB.clave(), Cripto.deb64(r.datos), 'img:' + id)], { type: 'image/jpeg' });
        await Imagenes.crear(blob, { subida: !enClaro, original: true, id });
      } catch (e) { fallos++; }
      hechas++;
    }
    if (progreso) progreso(hechas, faltan.length);
    if (DB.cifrado() && !enClaro) { aj().criptoUrl = aj().url; App.guardarAjustes(); }
    return { datos: objs.length, imagenes: faltan.length - fallos, fallos, enClaro };
  }

  function alCambiar(fn) { oyente = fn; }
  function avisar() { if (oyente) oyente(); }

  // Envío automático: poco después de cada cambio, al volver la conexión y al salir de la app
  let temporizador = null;
  function programar(ms = 4000) {
    if (!aj().auto || !configurado()) return;
    clearTimeout(temporizador);
    temporizador = setTimeout(() => ahora(), ms);
  }
  window.addEventListener('online', () => { estado.error = null; programar(1000); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && App.listo) { clearTimeout(temporizador); if (aj().auto && configurado()) ahora(); }
  });

  return { ahora, probar, restaurar, programar, configurado, alCambiar, leerCripto, guardarCripto, verificarCifrado, llamar,
    get enCurso() { return enCurso; }, get estado() { return estado; } };
})();

(self.EXP_V = self.EXP_V || {}).sync = 'v6';
