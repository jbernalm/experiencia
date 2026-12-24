// Experiencia · categorías (tipos de registro), fechas y textos de resumen
// Dos grupos: «puntual» (libros, películas, conciertos…) y «diario» (entrenamientos y otras cosas del día).
// Cada categoría tiene un formato: campos propios, metros por estilo, ejercicios con series o distancia.
'use strict';

const Modelo = (() => {
  const TIPOS_CAMPO = {
    texto: 'Texto',
    largo: 'Texto largo',
    numero: 'Número',
    fecha: 'Fecha',
    valoracion: 'Valoración (estrellas)',
    opciones: 'Lista de opciones',
    multi: 'Varias opciones',
    sino: 'Sí / No',
    enlace: 'Enlace',
    lugar: 'Ubicación (se abre en Google Maps)'
  };

  const FORMATOS = {
    campos: { nombre: 'Campos propios', desc: 'Como los tipos puntuales: texto, números, estrellas…' },
    natacion: { nombre: 'Metros por estilo', desc: 'Total, crol, espalda, braza y otros' },
    ejercicios: { nombre: 'Ejercicios con series', desc: 'Repeticiones y kg' },
    distancia: { nombre: 'Distancia', desc: 'Km, desnivel y duración' }
  };
  const FORMATOS_ENTRENO = ['natacion', 'ejercicios', 'distancia'];

  const COLORES = ['#3F6FC4', '#C0392B', '#8E44AD', '#E07A1F', '#16A085', '#D4AC0D', '#5D6D7E', '#C2185B', '#00897B', '#6D4C41', '#3949AB', '#7CB342', '#1E88E5', '#9C27B0', '#43A047', '#00ACC1', '#E91E63', '#9E9E9E'];
  const ICONOS_MISC = ['✏️', '🎉', '🍽️', '✈️', '🎂', '🏺', '👥', '💡', '🛠️', '🌱', '🎲', '❤️'];

  // Columnas del CSV de Notion → campo de la app (id fijo, tipo de campo y nombre por defecto)
  const COLUMNAS = {
    'Name': { id: 'titulo', tipo: 'texto', nombre: 'Título' },
    'Author': { id: 'autor', tipo: 'multi', nombre: 'Autor' },
    'Capítulos': { id: 'capitulos', tipo: 'numero', nombre: 'Capítulos' },
    'Gay': { id: 'gay', tipo: 'sino', nombre: 'Gay' },
    'Genre': { id: 'genero', tipo: 'multi', nombre: 'Género' },
    'Language': { id: 'idioma', tipo: 'multi', nombre: 'Idioma' },
    'Link': { id: 'enlace', tipo: 'enlace', nombre: 'Enlace' },
    'Publisher': { id: 'editorial', tipo: 'texto', nombre: 'Editorial' },
    'Páginas': { id: 'paginas', tipo: 'numero', nombre: 'Páginas' },
    'Score /5': { id: 'valoracion', tipo: 'valoracion', nombre: 'Valoración' },
    'Sitio': { id: 'sitio', tipo: 'texto', nombre: 'Sitio' },
    'Summary': { id: 'resumen', tipo: 'largo', nombre: 'Resumen' },
    'Temporada': { id: 'temporada', tipo: 'texto', nombre: 'Temporada' }
  };
  const COL_DE_ID = {};
  Object.entries(COLUMNAS).forEach(([col, d]) => { COL_DE_ID[d.id] = col; });

  const f = (col, nombre) => {
    const d = COLUMNAS[col];
    return { id: d.id, nombre: nombre || d.nombre, tipo: d.tipo, col };
  };
  const T = (id, nombre, plural, notion, icono, color, orden, sub, campos) => ({ id, nombre, plural, notion, icono, color, orden, sub, campos, grupo: 'puntual', formato: 'campos', v: 3 });
  const D = (id, nombre, plural, icono, color, orden, formato, extra, campos) => Object.assign({ id, nombre, plural, icono, color, orden, grupo: 'diario', formato, campos, v: 3 }, extra);
  const c = (id, nombre, tipo) => ({ id, nombre, tipo });
  const TIPOS_INICIALES = [
    T('t-libro', 'Libro', 'Libros', 'Libros', '📚', COLORES[0], 1, 'autor', [f('Name'), f('Author'), f('Score /5'), f('Publisher', 'Editorial'), f('Páginas'), f('Genre'), f('Language'), f('Gay'), f('Summary')]),
    T('t-comic', 'Cómic', 'Cómics', 'Comic', '💬', COLORES[5], 2, 'autor', [f('Name'), f('Author'), f('Score /5'), f('Publisher', 'Editorial'), f('Páginas'), f('Genre'), f('Language'), f('Gay'), f('Summary')]),
    T('t-articulo', 'Artículo', 'Artículos', 'Artículo', '📄', COLORES[6], 3, 'autor', [f('Name'), f('Author'), f('Publisher', 'Revista'), f('Páginas'), f('Language'), f('Score /5'), f('Summary')]),
    T('t-serie', 'Serie', 'Series', 'TV Series', '📺', COLORES[2], 4, 'editorial', [f('Name'), f('Temporada'), f('Author', 'Creador'), f('Capítulos'), f('Publisher', 'Plataforma'), f('Genre'), f('Language'), f('Gay'), f('Score /5'), f('Summary')]),
    T('t-pelicula', 'Película', 'Películas', 'Cine', '🎬', COLORES[1], 5, 'autor', [f('Name'), f('Author', 'Director'), f('Sitio', 'Sala'), f('Genre'), f('Language'), f('Gay'), f('Score /5'), f('Summary')]),
    T('t-teatro', 'Teatro', 'Teatro', 'Teatro', '🎭', COLORES[7], 6, 'sitio', [f('Name'), f('Author', 'Autor / compañía'), f('Sitio', 'Teatro'), f('Genre'), f('Language'), f('Gay'), f('Score /5'), f('Summary')]),
    T('t-opera', 'Ópera', 'Óperas', 'Ópera', '🎼', COLORES[10], 7, 'sitio', [f('Name'), f('Author', 'Compositor'), f('Sitio', 'Teatro'), f('Language'), f('Score /5'), f('Summary')]),
    T('t-concierto', 'Concierto', 'Conciertos', 'Concierto', '🎤', COLORES[3], 8, 'sitio', [f('Name', 'Artista'), f('Author', 'Músicos'), f('Sitio', 'Sala'), f('Genre'), f('Language'), f('Score /5'), f('Summary')]),
    T('t-podcast', 'Podcast', 'Podcasts', 'Podcast', '🎧', COLORES[4], 9, 'autor', [f('Name'), f('Author'), f('Publisher', 'Productora'), f('Genre'), f('Link'), f('Score /5'), f('Summary')]),
    T('t-youtube', 'YouTube', 'YouTube', 'Youtube', '▶️', COLORES[8], 10, 'autor', [f('Name', 'Canal'), f('Author'), f('Link'), f('Score /5'), f('Summary')]),
    T('t-videojuego', 'Videojuego', 'Videojuegos', 'Videojuego', '🎮', COLORES[11], 11, 'editorial', [f('Name'), f('Author', 'Estudio'), f('Publisher', 'Plataforma'), f('Genre'), f('Score /5'), f('Summary')]),
    Object.assign(T('t-viaje', 'Viaje', 'Viajes', 'Viaje', '🧳', COLORES[10], 12, 'ubicacion', [f('Name', 'Destino'), c('ubicacion', 'Ubicación', 'lugar'), f('Score /5'), f('Summary', 'Notas')]), { rango: true, sinFoto: true }),
    D('d-natacion', 'Natación', 'Natación', '🏊', '#1E88E5', 101, 'natacion', { entreno: true }, []),
    D('d-fuerza', 'Fuerza', 'Fuerza', '🏋️', '#6D4C41', 102, 'ejercicios', { entreno: true }, []),
    D('d-yoga', 'Yoga', 'Yoga', '🧘', '#9C27B0', 103, 'campos', { entreno: true }, [c('duracion', 'Duración (min)', 'numero'), c('descripcion', 'Descripción', 'largo')]),
    D('d-senderismo', 'Senderismo', 'Senderismo', '🥾', '#43A047', 104, 'distancia', { entreno: true }, []),
    D('d-ferula', 'Limp. férula', 'Limp. férula', '🦷', '#00ACC1', 105, 'campos', {}, [c('notas', 'Notas', 'largo')]),
    D('d-dibujo', 'Dibujo', 'Dibujos', '🎨', '#E91E63', 106, 'campos', { conFoto: true }, [c('titulo', 'Qué', 'texto'), c('tecnica', 'Técnica', 'multi'), c('duracion', 'Duración (min)', 'numero'), c('valoracion', 'Valoración', 'valoracion'), c('notas', 'Notas', 'largo')]),
    D('d-misc', 'Miscelánea', 'Miscelánea', '✏️', '#9E9E9E', 199, 'campos', { conFoto: true, conIcono: true, fijo: true }, [c('titulo', 'Qué', 'texto'), c('notas', 'Notas', 'largo'), c('valoracion', 'Valoración', 'valoracion')])
  ];

  // Estados de Notion que no son «Finished»
  const ESTADOS_PROCESO = ['listening', 'watching', 'reading', 'playing', 'in progress'];

  // ----- fechas (siempre en hora local) -----
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const hoy = () => iso(new Date());
  const deIso = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const corta = s => { if (!s) return ''; const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; };
  const larga = s => { const d = deIso(s); return `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`; };
  // ----- eventos de varios días: `fecha` es el inicio y `fechaFin`, opcional, el último día -----
  const esRango = t => !!(t && t.rango) && grupo(t) === 'puntual';
  const esFecha = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  const fin = o => (esFecha(o.fecha) && esFecha(o.fechaFin) && o.fechaFin > o.fecha && esRango(tipo(o.tipoId)) ? o.fechaFin : o.fecha || '');
  const variosDias = o => !!o.fecha && fin(o) > o.fecha;
  const entre = (a, b) => { const x = deIso(a), y = deIso(b); return Math.round((Date.UTC(y.getFullYear(), y.getMonth(), y.getDate()) - Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())) / 864e5); };
  const nDias = o => (o.fecha ? entre(o.fecha, fin(o)) + 1 : 0);
  // Todos los días que ocupa (como mucho, diez años)
  function diasDe(o) {
    if (!esFecha(o.fecha)) return [];
    const r = [], d = deIso(o.fecha), n = Math.min(nDias(o), 3660);
    for (let i = 0; i < n; i++) { r.push(iso(d)); d.setDate(d.getDate() + 1); }
    return r;
  }
  // «12–16/03/2027», «28/02–03/03/2027» o «30/12/2026–02/01/2027»
  function rangoTxt(o) {
    if (!variosDias(o)) return corta(o.fecha);
    const a = o.fecha.split('-'), b = fin(o).split('-');
    const ini = a[0] !== b[0] ? corta(o.fecha) : a[1] !== b[1] ? `${a[2]}/${a[1]}` : a[2];
    return `${ini}–${corta(fin(o))}`;
  }
  const mayus = s => s.charAt(0).toUpperCase() + s.slice(1);
  const numTxt = v => (v === '' || v === undefined || v === null ? '' : String(v).replace('.', ','));

  // ----- categorías -----
  function tipo(id) { return DB.get(id); }
  const grupo = t => (t && t.grupo) || 'puntual';
  const formato = t => (t && t.formato) || 'campos';
  const esEntreno = t => FORMATOS_ENTRENO.includes(formato(t));
  function tipos(g) {
    return DB.todos('tipo').filter(t => !g || grupo(t) === g)
      .sort((a, b) => (a.orden || 0) - (b.orden || 0) || a.nombre.localeCompare(b.nombre));
  }
  function plural(t) { return t.plural || (t.nombre + (/[aeiouáéó]$/i.test(t.nombre) ? 's' : 'es')); }
  const colorSeguro = c => (/^#[0-9a-f]{3,8}$/i.test(String(c || '')) ? c : '#888888');
  // Color de la gama Casa Nostra para pintar (los datos guardan el original): claro y oscuro en styles.css
  const tono = c => { const i = COLORES.findIndex(x => x.toLowerCase() === String(c || '').toLowerCase()); return i < 0 ? colorSeguro(c) : `var(--k${i})`; };
  const iconoSeguro = i => String(i || '').slice(0, 8);

  function campoTitulo(t) { return t && t.campos.find(x => x.tipo === 'texto'); }
  function campoSub(t) {
    if (!t) return null;
    const ct = campoTitulo(t);
    return (t.sub && t.campos.find(x => x.id === t.sub && x !== ct)) || t.campos.find(x => (x.tipo === 'texto' || x.tipo === 'multi') && x !== ct);
  }
  function campoValoracion(t) { return t && t.campos.find(x => x.tipo === 'valoracion'); }

  function valorTexto(campo, v) {
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return '';
    if (Array.isArray(v)) return v.join(campo.tipo === 'lugar' ? ' · ' : ', ');
    switch (campo.tipo) {
      case 'valoracion': return v ? '★'.repeat(v) + '☆'.repeat(5 - v) : '';
      case 'fecha': return corta(v);
      case 'sino': return v ? 'Sí' : 'No';
      case 'numero': return String(v).replace('.', ',');
      default: return String(v);
    }
  }

  const primeraLinea = s => String(s || '').split('\n')[0].trim();
  function nombreDesde(o) { const p = o.desde && DB.get(o.desde); return p ? p.nombre : ''; }

  function titulo(o) {
    const t = tipo(o.tipoId);
    if (!t) return 'Sin título';
    if (o.col === 'plantilla') return o.nombre || 'Sin nombre';
    switch (formato(t)) {
      case 'natacion': return o.metros && o.metros.total ? `${t.nombre} · ${miles(o.metros.total)} m` : t.nombre;
      case 'ejercicios': return primeraLinea(o.descripcion) || t.nombre;
      case 'distancia': return o.km ? `${t.nombre} · ${numTxt(o.km)} km` : t.nombre;
      default: {
        const ct = campoTitulo(t);
        const v = ct && o.valores ? o.valores[ct.id] : '';
        if (v && String(v).trim()) return String(v).trim();
        const dur = o.valores && o.valores.duracion;
        return grupo(t) === 'diario' ? (dur ? `${t.nombre} · ${numTxt(dur)} min` : t.nombre) : 'Sin título';
      }
    }
  }

  function subtitulo(o) {
    const t = tipo(o.tipoId);
    if (!t) return '';
    switch (formato(t)) {
      case 'natacion': return Natacion.resumen(o.descripcion) || nombreDesde(o);
      case 'ejercicios': return (o.ejercicios || []).map(e => e.nombre).filter(Boolean).join(', ') || nombreDesde(o);
      case 'distancia': return primeraLinea(o.descripcion) || [o.desnivel ? `+${miles(o.desnivel)} m` : '', o.duracion ? `${numTxt(o.duracion)} min` : ''].filter(Boolean).join(' · ');
      default: {
        const cs = campoSub(t);
        const v = cs && o.valores ? o.valores[cs.id] : '';
        if (v && (!Array.isArray(v) || v.length)) return Array.isArray(v) ? v.join(cs.tipo === 'lugar' ? ' · ' : ', ') : String(v);
        if (grupo(t) === 'diario') {
          const largo = t.campos.find(x => x.tipo === 'largo' && o.valores && o.valores[x.id]);
          return (largo && primeraLinea(o.valores[largo.id])) || nombreDesde(o);
        }
        return '';
      }
    }
  }

  function estrellas(o) {
    const cv = campoValoracion(tipo(o.tipoId));
    return cv && o.valores ? (Number(o.valores[cv.id]) || 0) : 0;
  }
  function icono(o) {
    const t = tipo(o.tipoId);
    if (o.icono && t && t.conIcono) return iconoSeguro(o.icono);
    return t ? iconoSeguro(t.icono) : '❔';
  }
  function color(o) { const t = tipo(o.tipoId); return tono(t && t.color); }
  function nombreTipo(o) { const t = tipo(o.tipoId); return t ? t.nombre : 'Categoría borrada'; }

  // Resumen en texto («Autor: X · Páginas: 300 · …» o «2000 m · crol 1200…»)
  function detalles(o) {
    const t = tipo(o.tipoId);
    if (!t) return '';
    const partes = [];
    const fm = formato(t);
    if (fm === 'natacion' && o.metros) {
      const m = o.metros;
      if (m.total) partes.push(`${miles(m.total)} m`);
      ['crol', 'espalda', 'braza'].forEach(k => { if (m[k]) partes.push(`${k} ${miles(m[k])}`); });
      if (otrosMetros(m)) partes.push(`otros ${miles(otrosMetros(m))}`);
    }
    if (fm === 'ejercicios' && o.ejercicios && o.ejercicios.length) partes.push(ejerciciosTexto(o.ejercicios));
    if (fm === 'distancia') {
      if (o.km) partes.push(`${numTxt(o.km)} km`);
      if (o.desnivel) partes.push(`+${miles(o.desnivel)} m`);
    }
    if (FORMATOS_ENTRENO.includes(fm)) {
      if (o.duracion) partes.push(`${numTxt(o.duracion)} min`);
      if (o.descripcion) partes.push(fm === 'natacion' ? Natacion.resumen(o.descripcion) : o.descripcion);
      return partes.join(' · ');
    }
    const ct = campoTitulo(t);
    return (variosDias(o) ? [`Del ${corta(o.fecha)} al ${corta(fin(o))}`] : []).concat(t.campos.filter(x => x !== ct && x.tipo !== 'valoracion')
      .map(x => { const v = valorTexto(x, o.valores && o.valores[x.id]); return v ? `${x.nombre}: ${v}` : ''; }))
      .filter(Boolean).join(' · ');
  }

  function otrosMetros(m) {
    if (!m) return 0;
    return Math.max(0, (Number(m.total) || 0) - (Number(m.crol) || 0) - (Number(m.espalda) || 0) - (Number(m.braza) || 0));
  }
  function serieTexto(s) {
    const r = s.reps ? String(s.reps) : '–';
    return s.kg ? `${r}×${String(s.kg).replace('.', ',')} kg` : r;
  }
  // «Press banca: 3×10×40 kg; Sentadilla: 12, 10, 8×60 kg»
  function ejerciciosTexto(ejs) {
    return (ejs || []).filter(e => e.nombre || (e.series && e.series.length)).map(e => {
      const ss = e.series || [];
      const iguales = ss.length > 1 && ss.every(s => s.reps === ss[0].reps && s.kg === ss[0].kg);
      const txt = iguales ? `${ss.length}×${serieTexto(ss[0])}` : ss.map(serieTexto).join(', ');
      return `${e.nombre || 'Ejercicio'}${txt ? ': ' + txt : ''}`;
    }).join('; ');
  }

  const miles = n => Number(n || 0).toLocaleString('es-ES', { useGrouping: 'always' });
  function normalizar(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }
  function textoBusqueda(o) {
    const partes = [nombreTipo(o), o.descripcion, o.nombre];
    if (o.valores) Object.values(o.valores).forEach(v => partes.push(Array.isArray(v) ? v.join(' ') : v));
    if (o.ejercicios) o.ejercicios.forEach(e => partes.push(e.nombre));
    return normalizar(partes.filter(x => x !== undefined && x !== null && typeof x !== 'boolean').join(' '));
  }

  return {
    TIPOS_CAMPO, FORMATOS, FORMATOS_ENTRENO, COLORES, ICONOS_MISC, TIPOS_INICIALES, MESES, DIAS, COLUMNAS, COL_DE_ID, ESTADOS_PROCESO,
    esRango, fin, variosDias, nDias, diasDe, rangoTxt, entre,
    iso, hoy, deIso, corta, larga, mayus, pad, numTxt,
    tipo, tipos, grupo, formato, esEntreno, plural, colorSeguro, tono, iconoSeguro,
    campoTitulo, campoSub, campoValoracion, valorTexto,
    titulo, subtitulo, estrellas, icono, color, nombreTipo, nombreDesde, detalles,
    otrosMetros, ejerciciosTexto, miles, normalizar, textoBusqueda
  };
})();

(self.EXP_V = self.EXP_V || {}).modelo = 'v12';
