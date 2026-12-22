// Experiencia · portadas: reducir, miniaturas, pegar y convertir
'use strict';

const Imagenes = (() => {
  const MAX = 1000;      // lado mayor de la portada guardada
  const MAX_MINI = 180;  // lado mayor de la miniatura (calendario y listas)
  const urls = new Map(); // 'id' o 'id:mini' → objectURL

  function cargar(blob) {
    return new Promise((ok, ko) => {
      const u = URL.createObjectURL(blob);
      const im = new Image();
      im.onload = () => { ok(im); setTimeout(() => URL.revokeObjectURL(u), 1000); };
      im.onerror = () => { URL.revokeObjectURL(u); ko(new Error('No es una imagen válida')); };
      im.src = u;
    });
  }

  function aJpeg(im, max, calidad) {
    const w0 = im.naturalWidth || im.width, h0 = im.naturalHeight || im.height;
    const k = Math.min(1, max / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, w, h);
    x.drawImage(im, 0, 0, w, h);
    return new Promise((ok, ko) => c.toBlob(b => b ? ok(b) : ko(new Error('No se pudo convertir la imagen')), 'image/jpeg', calidad));
  }

  // Crea la portada (reducida) y su miniatura y las guarda. Devuelve el id.
  // original: true → se guarda tal cual (viene de Drive o de una copia y ya está reducida)
  async function crear(blob, { subida = false, original = false, id = null } = {}) {
    const im = await cargar(blob);
    const grande = original ? blob : await aJpeg(im, MAX, 0.86);
    const mini = await aJpeg(im, MAX_MINI, 0.78);
    id = id || DB.uid();
    await DB.guardarImagen({ id, blob: grande, mini, subida });
    return id;
  }

  async function url(id, mini = true) {
    if (!id) return null;
    const k = id + (mini ? ':mini' : '');
    if (urls.has(k)) return urls.get(k);
    const img = await DB.imagen(id);
    if (!img) return null;
    const u = URL.createObjectURL(mini ? (img.mini || img.blob) : img.blob);
    urls.set(k, u);
    return u;
  }
  function olvidar(id) {
    [id, id + ':mini'].forEach(k => { if (urls.has(k)) { URL.revokeObjectURL(urls.get(k)); urls.delete(k); } });
  }

  // Rellena todas las <img data-img="id"> que haya dentro de un elemento
  function pintar(raiz) {
    raiz.querySelectorAll('img[data-img]').forEach(async el => {
      const u = await url(el.dataset.img, el.dataset.grande !== '1');
      if (u) el.src = u; else el.removeAttribute('data-img');
    });
  }

  function aBase64(blob) {
    return new Promise((ok, ko) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result).split(',')[1] || '');
      r.onerror = () => ko(r.error);
      r.readAsDataURL(blob);
    });
  }
  function deBase64(b64, mime = 'image/jpeg') {
    const bin = atob(b64);
    const a = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return new Blob([a], { type: mime });
  }

  // ----- pegar -----
  const errorWeb = 'Esa web no deja descargar la imagen. En Chrome, mantén pulsada la imagen → «Descargar imagen» y elígela con «Galería».';

  async function desdeUrl(texto) {
    const t = (texto || '').trim();
    if (!/^(https?:|data:image\/|blob:)/i.test(t)) return null;
    let r;
    try { r = await fetch(t, { mode: 'cors' }); } catch (e) { throw new Error(errorWeb); }
    if (!r.ok) throw new Error(errorWeb);
    const b = await r.blob();
    if (!b.type.startsWith('image/') && b.size < 200) throw new Error('El enlace no es una imagen');
    return b;
  }

  function srcDeHtml(html) {
    const m = /<img[^>]+src\s*=\s*["']([^"']+)["']/i.exec(html || '');
    return m ? m[1].replace(/&amp;/g, '&') : null;
  }

  // Botón «Pegar»: lee el portapapeles con permiso del navegador
  async function leerPortapapeles() {
    if (!navigator.clipboard) throw new Error('Este navegador no deja leer el portapapeles. Usa la zona «Mantén pulsado y pega».');
    if (navigator.clipboard.read) {
      const items = await navigator.clipboard.read();
      for (const it of items) {
        const t = it.types.find(x => x.startsWith('image/'));
        if (t) return it.getType(t);
      }
      for (const it of items) {
        if (it.types.includes('text/html')) {
          const src = srcDeHtml(await (await it.getType('text/html')).text());
          if (src) { const b = await desdeUrl(src); if (b) return b; }
        }
        if (it.types.includes('text/plain')) {
          const b = await desdeUrl(await (await it.getType('text/plain')).text());
          if (b) return b;
        }
      }
    } else if (navigator.clipboard.readText) {
      const b = await desdeUrl(await navigator.clipboard.readText());
      if (b) return b;
    }
    throw new Error('No hay ninguna imagen copiada.');
  }

  // Zona editable donde se mantiene pulsado y se elige «Pegar» (o se inserta desde el teclado)
  function prepararZona(zona, alObtener, alFallar) {
    const limpiar = () => { zona.innerHTML = ''; };
    zona.addEventListener('paste', async e => {
      e.preventDefault();
      const cd = e.clipboardData;
      try {
        let blob = null;
        if (cd) {
          for (const it of cd.items || []) {
            if (it.kind === 'file' && it.type.startsWith('image/')) { blob = it.getAsFile(); break; }
          }
          if (!blob && cd.files && cd.files.length && cd.files[0].type.startsWith('image/')) blob = cd.files[0];
          if (!blob) { const src = srcDeHtml(cd.getData('text/html')); if (src) blob = await desdeUrl(src); }
          if (!blob) blob = await desdeUrl(cd.getData('text/plain'));
        }
        if (!blob) throw new Error('Lo pegado no es una imagen.');
        alObtener(blob);
      } catch (err) { alFallar(err); }
      limpiar();
      zona.blur();
    });
    // Algunos teclados insertan la imagen directamente sin evento «paste»
    zona.addEventListener('input', async () => {
      const im = zona.querySelector('img');
      if (im && im.src) {
        try { const b = await desdeUrl(im.src); if (b) alObtener(b); } catch (err) { alFallar(err); }
      }
      limpiar();
    });
    zona.addEventListener('drop', e => {
      e.preventDefault();
      const f = e.dataTransfer && e.dataTransfer.files[0];
      if (f && f.type.startsWith('image/')) alObtener(f);
    });
  }

  return { crear, url, olvidar, pintar, aBase64, deBase64, leerPortapapeles, prepararZona };
})();

(self.EXP_V = self.EXP_V || {}).imagenes = 'v10';
