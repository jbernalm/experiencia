// Experiencia · tipos de registro, fechas y textos de resumen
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
    enlace: 'Enlace'
  };

  const COLORES = ['#3F6FC4', '#C0392B', '#8E44AD', '#E07A1F', '#16A085', '#D4AC0D', '#5D6D7E', '#C2185B', '#00897B', '#6D4C41', '#3949AB', '#7CB342'];

  const DEPORTES = {
    natacion: { nombre: 'Natación', icono: '🏊', color: '#1E88E5' },
    fuerza: { nombre: 'Fuerza / fitness', icono: '🏋️', color: '#6D4C41' },
    otro: { nombre: 'Otro entrenamiento', icono: '🏃', color: '#43A047' }
  };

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

  // Campo a partir de su columna de Notion, con el nombre que toca en cada tipo
  const f = (col, nombre) => {
    const d = COLUMNAS[col];
    return { id: d.id, nombre: nombre || d.nombre, tipo: d.tipo, col };
  };
  const T = (id, nombre, plural, notion, icono, color, orden, sub, campos) => ({ id, nombre, plural, notion, icono, color, orden, sub, campos, v: 2 });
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
    T('t-videojuego', 'Videojuego', 'Videojuegos', 'Videojuego', '🎮', COLORES[11], 11, 'editorial', [f('Name'), f('Author', 'Estudio'), f('Publisher', 'Plataforma'), f('Genre'), f('Score /5'), f('Summary')])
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
  const mayus = s => s.charAt(0).toUpperCase() + s.slice(1);

  // ----- tipos y textos -----
  function tipo(id) { return DB.get(id); }
  function tipos() { return DB.todos('tipo').sort((a, b) => (a.orden || 0) - (b.orden || 0) || a.nombre.localeCompare(b.nombre)); }
  function plural(t) { return t.plural || (t.nombre + (/[aeiouáéó]$/i.test(t.nombre) ? 's' : 'es')); }

  function campoTitulo(t) { return t && (t.campos.find(x => x.tipo === 'texto') || t.campos[0]); }
  function campoSub(t) {
    if (!t) return null;
    const ct = campoTitulo(t);
    return (t.sub && t.campos.find(x => x.id === t.sub && x !== ct)) || t.campos.find(x => (x.tipo === 'texto' || x.tipo === 'multi') && x !== ct);
  }
  function campoValoracion(t) { return t && t.campos.find(x => x.tipo === 'valoracion'); }

  function valorTexto(campo, v) {
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return '';
    if (Array.isArray(v)) return v.join(', ');
    switch (campo.tipo) {
      case 'valoracion': return v ? '★'.repeat(v) + '☆'.repeat(5 - v) : '';
      case 'fecha': return corta(v);
      case 'sino': return v ? 'Sí' : 'No';
      case 'numero': return String(v).replace('.', ',');
      default: return String(v);
    }
  }

  function titulo(o) {
    if (o.clase === 'entreno') {
      const d = DEPORTES[o.deporte] || DEPORTES.otro;
      if (o.deporte === 'natacion') return o.metros && o.metros.total ? `${d.nombre} · ${miles(o.metros.total)} m` : d.nombre;
      return (o.descripcion && o.descripcion.split('\n')[0].trim()) || d.nombre;
    }
    const t = tipo(o.tipoId);
    const ct = campoTitulo(t);
    const v = ct && o.valores ? o.valores[ct.id] : '';
    return (v && String(v).trim()) || 'Sin título';
  }

  function subtitulo(o) {
    if (o.clase === 'entreno') {
      if (o.deporte === 'natacion') return o.descripcion ? o.descripcion.split('\n')[0] : '';
      if (o.deporte === 'fuerza' && o.ejercicios && o.ejercicios.length) return o.ejercicios.map(e => e.nombre).filter(Boolean).join(', ');
      return o.duracion ? `${o.duracion} min` : '';
    }
    const t = tipo(o.tipoId);
    const cs = campoSub(t);
    const v = cs && o.valores ? o.valores[cs.id] : '';
    return Array.isArray(v) ? v.join(', ') : (v || '');
  }

  function estrellas(o) {
    if (o.clase === 'entreno') return 0;
    const cv = campoValoracion(tipo(o.tipoId));
    return cv && o.valores ? (Number(o.valores[cv.id]) || 0) : 0;
  }

  function icono(o) {
    if (o.clase === 'entreno') return (DEPORTES[o.deporte] || DEPORTES.otro).icono;
    const t = tipo(o.tipoId);
    return t ? t.icono : '❔';
  }
  function color(o) {
    if (o.clase === 'entreno') return (DEPORTES[o.deporte] || DEPORTES.otro).color;
    const t = tipo(o.tipoId);
    return t ? t.color : '#888';
  }
  function nombreTipo(o) {
    if (o.clase === 'entreno') return (DEPORTES[o.deporte] || DEPORTES.otro).nombre;
    const t = tipo(o.tipoId);
    return t ? t.nombre : 'Tipo borrado';
  }

  // «Autor: X · Páginas: 300 · …» sin el título ni la valoración
  function detalles(o) {
    const t = tipo(o.tipoId);
    if (!t) return '';
    const ct = campoTitulo(t);
    return t.campos.filter(x => x !== ct && x.tipo !== 'valoracion')
      .map(x => { const v = valorTexto(x, o.valores && o.valores[x.id]); return v ? `${x.nombre}: ${v}` : ''; })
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

  const miles = n => Number(n || 0).toLocaleString('es-ES');

  function normalizar(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }
  function textoBusqueda(o) {
    const partes = [nombreTipo(o), o.descripcion];
    if (o.valores) Object.values(o.valores).forEach(v => partes.push(Array.isArray(v) ? v.join(' ') : v));
    if (o.ejercicios) o.ejercicios.forEach(e => partes.push(e.nombre));
    return normalizar(partes.filter(Boolean).join(' '));
  }

  return {
    TIPOS_CAMPO, COLORES, DEPORTES, TIPOS_INICIALES, MESES, DIAS, COLUMNAS, COL_DE_ID, ESTADOS_PROCESO,
    iso, hoy, deIso, corta, larga, mayus, pad,
    tipo, tipos, plural, campoTitulo, campoSub, campoValoracion, valorTexto,
    titulo, subtitulo, estrellas, icono, color, nombreTipo, detalles,
    otrosMetros, ejerciciosTexto, miles, normalizar, textoBusqueda
  };
})();
