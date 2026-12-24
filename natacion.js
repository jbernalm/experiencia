// Experiencia · natación: entiende el texto de la descripción para la vista de lectura
// Solo sirve para pintar: el texto original se guarda tal como se escribió.
'use strict';

const Natacion = (() => {
  // ----- texto sin marcas de Markdown (respeta «4*50») -----
  function plano(s) {
    return String(s || '').replace(/\[([^\]]+)\]\([^)\s]+\)/g, '$1').replace(/`/g, '')
      .replace(/\*+/g, (m, i, t) => (m.length === 1 && /\d\s*$/.test(t.slice(0, i)) && /^\s*\d/.test(t.slice(i + 1)) ? '×' : ''))
      .replace(/(^|[^\w])_+|_+(?=[^\w]|$)/g, '$1').replace(/\s+/g, ' ').trim();
  }
  const orillas = s => s.replace(/^[\s–—:,;.·-]+|[\s–—:,;·-]+$/g, '').trim();
  const aNumero = s => (/^\d{1,3}(\.\d{3})+$/.test(s) ? Number(s.replace(/\./g, '')) : Number(s));
  const mayus = s => s.charAt(0).toUpperCase() + s.slice(1);

  // ----- descanso: 20", 20'', 20 s, 1', 1'30", 1 min 30 s -----
  const SEG = '(?:"|″|”|\'\'|’’|s(?:eg(?:undos?)?)?\\b\\.?)', MIN = '(?:\'|′|’|min(?:utos?)?\\b\\.?)';
  const TIEMPO = `(?:(\\d+)\\s*${MIN}(?:\\s*(\\d+)\\s*${SEG}?)?|(\\d+)\\s*${SEG})`;
  const PAL = '(?:descansos?|desc\\b\\.?|recuperaci[oó]n|rec\\b\\.?|pausa)';
  const DESC = [new RegExp(`\\(?${TIEMPO}\\s*(?:de\\s+)?${PAL}\\)?`, 'i'), new RegExp(`\\(?${PAL}\\s*(?:de|:)?\\s*${TIEMPO}\\)?`, 'i')];
  const tiempo = m => (m[1] ? `${m[1]}′${m[2] ? m[2] + '″' : ''}` : `${m[3]}″`);

  const NADO = /^(?:(?:de|a)\s+)?(crol|crawl|espalda|braza|mariposa|pies|piernas|brazos|suaves?|pull|palas|estilos?|libres?|t[eé]cnica|nado|r[aá]pidos?|progresiv[oa]s?|f[aá]cil|calentamiento|aflojar)/i;

  // «- 1 x 200 m Crol (Constante) – 20" descanso (**200 m**)» → { n, m, que, como, descanso }
  function serie(t) {
    const r = t.match(/^(?:(\d{1,3})\s*[x×]\s*)?(\d{1,3}(?:\.\d{3})+|\d{1,5})(?:\s*(?:metros|mts?|m)\b\.?)?(?=$|[\s(,:–—-])/i);
    if (!r) return null;
    const conM = /m/i.test(r[0].replace(/[x×]/gi, '')) && /(metros|mts?|m)\b\.?$/i.test(r[0]);
    let resto = t.slice(r[0].length);
    if (!conM && !(r[1] ? !/^\s*(?:"|'|″|′|min|s\b|seg|km|rep|veces|x|×)/i.test(resto) : NADO.test(resto.trim()))) return null;
    const m = aNumero(r[2]), n = r[1] ? Number(r[1]) : 0;
    if (!m || (!conM && m < 10)) return null;
    let descanso = '';
    for (const d of DESC) { const x = resto.match(d); if (x) { descanso = tiempo(x); resto = resto.slice(0, x.index) + ' ' + resto.slice(x.index + x[0].length); break; } }
    // «(200 m)» repetido al final: se quita solo si coincide con la serie
    resto = resto.replace(/\(\s*=?\s*([\d.]+)\s*(?:metros|mts?|m)\s*\)\s*\.?\s*$/i, (x, k) => (aNumero(k) === m * (n || 1) ? '' : x));
    resto = orillas(resto.replace(/\s+/g, ' ')).replace(/^(?:de|a)\s+/i, '');
    const p = resto.match(/^([^()]+?)\s*\(([^()]+)\)$/);
    return { n, m, total: m * (n || 1), que: mayus(p ? orillas(p[1]) : resto), como: p ? mayus(p[2].trim()) : '', descanso };
  }

  // Varias series en una línea: «4×100 crol, 8×50 pies, 200 suaves»
  function series(t) {
    const partes = t.split(/\s*[;,]\s+|\s+\+\s+/).filter(Boolean);
    if (partes.length > 1) { const l = partes.map(serie); if (l.every(Boolean)) return l; }
    const s = serie(t);
    return s ? [s] : null;
  }

  function cabecera(txt) {
    let metros = 0;
    let t = orillas(txt);
    const x = t.match(/(?:\(\s*([\d.]+)\s*(?:metros|mts?|m)\s*\)|[–—:-]\s*([\d.]+)\s*(?:metros|mts?|m))$/i);
    if (x) { metros = aNumero(x[1] || x[2]) || 0; t = orillas(t.slice(0, x.index)); }
    return { titulo: mayus(t), metros, filas: [] };
  }

  const CONOCIDAS = /^(?:calentamiento|parte\s+\S+|bloque\b|serie\s+principal|principal|t[eé]cnica|vuelta a la calma|enfriamiento|final|aflojar|soltar|estiramientos)/i;

  function leer(texto) {
    const bloques = [];
    let b = null;
    const actual = () => { if (!b) { b = { titulo: '', metros: 0, filas: [] }; bloques.push(b); } return b; };
    const nueva = c => { b = c; bloques.push(b); };
    const suelta = (t, nota) => { if (t) actual().filas.push(nota ? { nota: t } : { texto: t }); };
    const nota = s => { const t = plano(s).replace(/^\((.*)\)\.?$/, '$1').trim(); suelta(t, true); };

    String(texto || '').split(/\r?\n/).forEach(cruda => {
      let l = cruda.trim();
      if (!l || /^[-–—_*=\s|:]{3,}$/.test(l)) return;
      if (/^\|.*\|$/.test(l)) l = l.slice(1, -1).split('|').map(x => x.trim()).filter(Boolean).join(' · ');
      const vin = l.match(/^(?:[-–—•·▪]\s*(?!\d+\s*$)|[*+]\s+|\d{1,2}[.)]\s+)(.*)$/);
      const cuerpo = vin ? vin[1].replace(/^\[[ xX]\]\s*/, '') : l;
      const p = plano(cuerpo);
      if (!p) return;
      const ss = series(p);
      if (ss) { actual().filas.push(...ss); return; }
      if (!vin) {
        const almohadilla = l.match(/^#{1,6}\s*(.+?)\s*#*$/);
        if (almohadilla) return nueva(cabecera(plano(almohadilla[1])));
        const negrita = l.match(/^(?:\*\*|__)(.+?)(?:\*\*|__)(.*)$/);
        if (negrita && (/[:)]\s*$/.test(negrita[1]) || !orillas(plano(negrita[2])) || /^\s*:/.test(negrita[2]))) {
          nueva(cabecera(plano(negrita[1])));
          const r = negrita[2].replace(/^\s*:\s*/, ''), q = orillas(plano(r));
          if (q) { const s2 = series(q); if (s2) b.filas.push(...s2); else if (/^\(\s*[\d.]+\s*m\s*\)$/.test(q)) b.metros = aNumero(q.replace(/[^\d.]/g, '')); else nota(r); }
          return;
        }
        if (/^(\*|_)[^*_].*\1\.?$/.test(l) || /^\(.*\)\.?$/.test(p)) return nota(l);
        const dos = p.match(/^([^:]{3,50}):\s+(.+)$/);
        if (dos) { const s2 = series(dos[2]); if (s2) { nueva(cabecera(dos[1])); b.filas.push(...s2); return; } }
        if (/:$/.test(p) || (CONOCIDAS.test(p) && p.length < 60 && !/[.]$/.test(p))) return nueva(cabecera(p));
      }
      suelta(p, false);
    });
    // Metros del bloque: los escritos o, si todo son series, su suma
    bloques.forEach(x => {
      if (!x.metros && x.filas.length && x.filas.every(f => f.m || f.nota)) x.metros = x.filas.reduce((a, f) => a + (f.total || 0), 0);
    });
    return bloques;
  }

  // Una línea para las tarjetas: «Calentamiento 400 · Parte principal 1.400»
  function resumen(texto) {
    const bs = leer(texto);
    const con = bs.filter(x => x.titulo);
    if (con.length) return con.map(x => x.titulo.split(/\s+[–—-]\s+|:/)[0] + (x.metros ? ' ' + x.metros.toLocaleString('es-ES', { useGrouping: 'always' }) : '')).join(' · ');
    const ss = bs.length ? bs[0].filas : [];
    if (ss.length && ss.every(f => f.m)) return ss.map(serieTexto).join(' · ');
    return plano(String(texto || '').trim().split('\n')[0]);
  }
  const serieTexto = f => `${f.n ? f.n + '×' : ''}${f.m.toLocaleString('es-ES', { useGrouping: 'always' })}${f.que ? ' ' + f.que.toLowerCase() : ' m'}`;

  return { leer, resumen, plano };
})();

(self.EXP_V = self.EXP_V || {}).natacion = 'v11';
