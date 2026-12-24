// Experiencia · importar el CSV exportado de Notion
// Se puede importar varias veces: cada fila se reconoce por nombre + tipo (+ fecha si está terminada).
// Lo que trae el CSV sustituye a lo que hay; las celdas vacías no borran nada, y la portada se conserva.
'use strict';

const Notion = (() => {
  const IGNORAR = ['type', 'status', 'terminado', 'completado', 'revisar'];

  // CSV con comillas, saltos de línea dentro de celdas y BOM
  function leerCSV(texto) {
    texto = texto.replace(/^﻿/, '');
    const filas = [];
    let fila = [], celda = '', comillas = false;
    for (let i = 0; i < texto.length; i++) {
      const c = texto[i];
      if (comillas) {
        if (c === '"') { if (texto[i + 1] === '"') { celda += '"'; i++; } else comillas = false; }
        else celda += c;
      } else if (c === '"') comillas = true;
      else if (c === ',') { fila.push(celda); celda = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && texto[i + 1] === '\n') i++;
        fila.push(celda); celda = '';
        if (fila.some(x => x !== '')) filas.push(fila);
        fila = [];
      } else celda += c;
    }
    fila.push(celda);
    if (fila.some(x => x !== '')) filas.push(fila);
    return filas;
  }

  const norm = s => Modelo.normalizar(s).replace(/\s+/g, ' ').trim();

  function fecha(s) {
    s = (s || '').trim();
    if (!s) return '';
    let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
    if (m) return `${m[3]}-${Modelo.pad(+m[2])}-${Modelo.pad(+m[1])}`;
    m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (m) return m[0];
    const d = new Date(s.replace(/\s*\(.*\)$/, '').replace(/ \d{1,2}:\d{2}.*$/, ''));
    return isNaN(d) ? '' : Modelo.iso(d);
  }

  // ⭐️⭐️⭐️⭐️ → 4; 🌟 🌟 🌟 🌟 🌟 🌟 → 5 + imprescindible
  function puntuacion(s) {
    const n = (String(s || '').match(/⭐|🌟|★/gu) || []).length || (parseInt(s, 10) || 0);
    if (!n) return null;
    return { valor: Math.min(5, n), top: n >= 6 };
  }

  function valor(def, txt) {
    txt = (txt || '').trim();
    if (!txt) return undefined;
    switch (def.tipo) {
      case 'multi': { const l = txt.split(',').map(x => x.trim()).filter(Boolean); return l.length ? l : undefined; }
      case 'numero': { const n = Number(txt.replace(',', '.')); return isFinite(n) ? n : txt; }
      case 'sino': return /^(yes|sí|si|true|x|✓|✔)$/i.test(txt) ? true : undefined;
      default: return txt;
    }
  }

  function slug(s) { return 'c_' + norm(s).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30); }

  // Prepara la importación sin tocar nada. Devuelve el resumen y los cambios.
  function analizar(texto) {
    const filas = leerCSV(texto);
    if (filas.length < 2) throw new Error('El archivo está vacío.');
    const cab = filas[0].map(x => x.trim());
    const idx = n => cab.findIndex(c => norm(c) === norm(n));
    const iName = idx('Name'), iType = idx('Type'), iStatus = idx('Status'), iFecha = idx('Terminado');
    if (iName < 0 || iType < 0) throw new Error('No parece un CSV de Notion: faltan las columnas «Name» y «Type».');

    const cambios = new Map(); // id → objeto nuevo o modificado
    const borrar = new Set();
    const tipos = new Map(Modelo.tipos('puntual').map(t => [t.id, JSON.parse(JSON.stringify(t))]));
    const tiposTocados = new Set();
    const r = { calendario: 0, actualizados: 0, terminados: 0, proceso: 0, pendientes: 0, sinCambios: 0, yaHechos: 0, sinFecha: 0, tiposNuevos: [], camposNuevos: [], vacias: 0 };

    const tipoPara = nombre => {
      const n = norm(nombre);
      for (const t of tipos.values()) if ([t.notion, t.nombre, t.plural].some(x => x && norm(x) === n)) return t;
      const orden = Math.max(0, ...[...tipos.values()].map(t => t.orden || 0)) + 1;
      const t = { id: 't-' + DB.uid().slice(0, 10), col: 'tipo', nombre: nombre.trim(), plural: nombre.trim(), notion: nombre.trim(), icono: '⭐', color: Modelo.COLORES[orden % Modelo.COLORES.length], orden, grupo: 'puntual', formato: 'campos', v: 3, campos: [] };
      tipos.set(t.id, t); tiposTocados.add(t.id); r.tiposNuevos.push(t.nombre);
      return t;
    };
    const campoPara = (t, col) => {
      const def = Modelo.COLUMNAS[col] || { id: slug(col), tipo: 'texto', nombre: col };
      let c = t.campos.find(x => x.id === def.id || (x.col && x.col === col));
      if (!c) {
        c = { id: def.id, nombre: def.nombre, tipo: def.tipo, col };
        t.campos.push(c);
        tiposTocados.add(t.id);
        if (!r.tiposNuevos.includes(t.nombre)) r.camposNuevos.push(`${def.nombre} en ${t.nombre}`);
      }
      return c;
    };

    // Índices de lo que ya hay
    const tit = o => { const t = tipos.get(o.tipoId); const ct = Modelo.campoTitulo(t); return ct && o.valores ? norm(o.valores[ct.id]) : ''; };
    const regKF = new Map(), regK = new Map(), pendK = new Map();
    const indexar = o => {
      if (!o.tipoId || !tipos.has(o.tipoId)) return;
      const k = tit(o) + '|' + o.tipoId;
      if (o.col === 'pendiente') pendK.set(k, o);
      else { regKF.set(k + '|' + (o.fecha || ''), o); if (!regK.has(k)) regK.set(k, []); regK.get(k).push(o); }
    };
    DB.todos('registro').forEach(indexar);
    DB.todos('pendiente').forEach(indexar);

    for (const f of filas.slice(1)) {
      const nombre = (f[iName] || '').trim();
      if (!nombre) { r.vacias++; continue; }
      const t = tipoPara((f[iType] || '').trim() || 'Sin tipo');
      const estado = iStatus >= 0 ? norm(f[iStatus]) : 'finished';
      const terminado = estado === 'finished' || estado === 'done' || estado === 'terminado';
      const fe = iFecha >= 0 ? fecha(f[iFecha]) : '';

      // valores de la fila
      const vals = {}; let top = null;
      cab.forEach((col, i) => {
        if (IGNORAR.includes(norm(col))) return;
        const txt = f[i];
        if (!txt || !txt.trim()) return;
        // el campo solo se añade al tipo si la celda trae un valor de verdad (un «No» no cuenta)
        const def = Modelo.COLUMNAS[col] || { tipo: 'texto' };
        if (def.tipo === 'valoracion') { const p = puntuacion(txt); if (p) { vals[campoPara(t, col).id] = p.valor; top = p.top; } return; }
        const v = valor(def, txt);
        if (v !== undefined) vals[campoPara(t, col).id] = v;
      });
      const ct = Modelo.campoTitulo(t);
      if (ct && !vals[ct.id]) vals[ct.id] = nombre;
      const k = norm(nombre) + '|' + t.id;

      const mezclar = (o, extra) => {
        const antes = JSON.stringify(o);
        const n = JSON.parse(antes);
        n.valores = Object.assign({}, n.valores || {}, vals);
        if (top !== null) { if (top) n.imprescindible = true; else delete n.imprescindible; }
        Object.assign(n, extra || {});
        return JSON.stringify(n) === antes ? null : n;
      };

      if (terminado) {
        if (!fe) r.sinFecha++;
        const ex = regKF.get(k + '|' + fe);
        if (ex) {
          const n = mezclar(ex);
          if (n) { cambios.set(n.id, n); regKF.set(k + '|' + fe, n); if (DB.get(n.id)) r.actualizados++; } else r.sinCambios++;
          continue;
        }
        const p = pendK.get(k);
        const nuevo = { id: DB.uid(), col: 'registro', clase: 'item', tipoId: t.id, fecha: fe, valores: {}, imagen: null };
        if (p) {
          nuevo.valores = Object.assign({}, p.valores); nuevo.imagen = p.imagen || null;
          if (p.imprescindible) nuevo.imprescindible = true;
          if (DB.get(p.id)) borrar.add(p.id); cambios.delete(p.id);
          pendK.delete(k); r.terminados++;
        } else r.calendario++;
        const n = mezclar(nuevo) || nuevo;
        cambios.set(n.id, n); indexar(n);
      } else {
        const destino = Modelo.ESTADOS_PROCESO.includes(estado) ? 'proceso' : 'pendiente';
        const p = pendK.get(k);
        if (p) {
          const n = mezclar(p, { estado: destino });
          if (n) { cambios.set(n.id, n); pendK.set(k, n); if (DB.get(n.id)) r.actualizados++; } else r.sinCambios++;
        } else if (regK.has(k)) {
          r.yaHechos++; // ya está terminado en la app: no se vuelve a poner en la lista
        } else {
          const base = { id: DB.uid(), col: 'pendiente', tipoId: t.id, estado: destino, valores: {}, imagen: null };
          const n = mezclar(base) || base;
          cambios.set(n.id, n); pendK.set(k, n);
          if (destino === 'proceso') r.proceso++; else r.pendientes++;
        }
      }
    }
    tiposTocados.forEach(id => cambios.set(id, tipos.get(id)));
    return { resumen: r, cambios: [...cambios.values()], borrar: [...borrar], filas: filas.length - 1 };
  }

  async function aplicar(plan) {
    // los tipos primero, para que todo lo demás tenga a qué agarrarse
    const tipos = plan.cambios.filter(o => o.col === 'tipo');
    const resto = plan.cambios.filter(o => o.col !== 'tipo');
    if (tipos.length) await DB.guardar(tipos);
    if (resto.length) await DB.guardar(resto);
    if (plan.borrar.length) await DB.borrar(plan.borrar);
  }

  return { leerCSV, analizar, aplicar, puntuacion, fecha };
})();

(self.EXP_V = self.EXP_V || {}).notion = 'v12';
