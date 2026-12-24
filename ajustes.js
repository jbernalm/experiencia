// Experiencia · ajustes, seguridad (cifrado, PIN y huella), Drive, Notion, copias y migraciones
'use strict';

// ---------- tema ----------
function aplicarTema() {
  const tema = App.ajustes.tema || 'auto';
  const oscuro = tema === 'oscuro' || (tema === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  $('meta[name="theme-color"]').setAttribute('content', oscuro ? '#121714' : '#ebdcc8');
  document.documentElement.dataset.tema = oscuro ? 'oscuro' : 'claro';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', aplicarTema);

// ---------- pantalla de ajustes ----------
function pintarAjustes() {
  const a = App.ajustes;
  const cif = Bloqueo.activo();
  const seguridad = cif
    ? `<div class="bloque"><h3>${ico('shield-check')}Seguridad</h3>
        <p>Cifrado activado. Tus datos, en este móvil, en la hoja y en Drive, solo se pueden leer con tu frase o con tu PIN. La app se bloquea al abrirla y si pasa más de 5 minutos en segundo plano.</p>
        <div class="fila-btn"><button class="btn" data-accion="cambiar-pin">Cambiar el PIN</button><button class="btn" data-accion="cambiar-frase">Cambiar la frase</button></div>
        <div id="huella-fila"></div>
        <button class="btn ancho" data-accion="bloquear">${ico('lock-simple')}Bloquear ahora</button>
        <button class="btn ancho" data-accion="desactivar-cifrado">${ico('lock-simple-open')}Desactivar el cifrado</button>
        <p>Si olvidas el PIN, puedes entrar con la frase. <b>Si olvidas la frase, no hay forma de recuperar los datos.</b></p></div>`
    : `<div class="bloque"><h3>${ico('lock-simple-open')}Seguridad</h3>
        <p>Tus datos están sin cifrar${Sync.configurado() ? ', también en la hoja de Google' : ''}. Al activar el cifrado, solo se podrán leer con tu frase o con un PIN de 6 cifras, y la app pedirá el PIN al abrirse.</p>
        <button class="btn primario ancho" data-accion="activar-cifrado">${ico('lock-simple')}Activar cifrado y PIN</button></div>`;
  $('#p-ajustes').innerHTML = seguridad + `
    <div class="bloque"><button class="fila-ir" data-accion="ir-tipos"><span class="con-i">${ico('tag')}Categorías</span>${ico('caret-right')}</button><p>${tiposV('puntual').length} puntuales y ${tiposV('diario').length} diarias. Cambia sus campos, sus entrenamientos precargados o crea nuevas.</p></div>
    <div class="bloque"><h3>${ico('cloud-arrow-up')}Guardar en Drive</h3>
      <label class="campo"><span>URL del script (termina en /exec)</span><input id="a-url" type="url" value="${esc(a.url)}" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off"></label>
      <label class="campo"><span>Clave del script (la misma que en CLAVE, 16 caracteres o más)</span><input id="a-clave" type="password" value="${esc(a.clave)}" autocomplete="off"></label>
      <label class="interruptor"><span>Enviar los cambios automáticamente</span><input type="checkbox" id="a-auto"${a.auto ? ' checked' : ''}></label>
      <div class="estado-sync" id="estado-sync"></div>
      <div class="fila-btn"><button class="btn" data-accion="probar">Probar</button><button class="btn primario" data-accion="sync">Enviar ahora</button></div>
      <button class="btn ancho" data-accion="restaurar">${ico('download-simple')}Restaurar desde Drive</button>
      <button class="fila-ir" data-accion="ir-ayuda"><span class="con-i">${ico('question')}Cómo preparar la hoja de Google</span>${ico('caret-right')}</button>
    </div>
    <div class="bloque"><h3>${ico('note')}Importar de Notion</h3><p>Exporta tu base de datos de Notion como CSV y elígelo aquí. Puedes importarlo las veces que quieras: lo que ya esté se actualiza y no se duplica.</p>
      <button class="btn ancho" data-accion="importar-notion">${ico('download-simple')}Importar CSV de Notion</button></div>
    <div class="bloque"><h3>${ico('palette')}Tema</h3><div class="segmentos">${[['auto', 'Automático'], ['claro', 'Claro'], ['oscuro', 'Oscuro']].map(([k, t]) => `<button data-accion="tema" data-t="${k}" class="${a.tema === k ? 'activo' : ''}">${t}</button>`).join('')}</div></div>
    <div class="bloque"><h3>${ico('floppy-disk')}Copia de seguridad</h3><p>Un archivo con todos los registros, listas, categorías, precargados y portadas${cif ? ', cifrado con tu frase' : ''}.</p>
      <div class="fila-btn"><button class="btn" data-accion="exportar">Exportar</button><button class="btn" data-accion="importar">Importar</button></div></div>
    <div class="bloque"><h3>${ico('hard-drives')}Datos del móvil</h3><p id="espacio">${verDe('registro').length} registros y ${verDe('pendiente').length} en tus listas.</p>
      <button class="btn peligro ancho" data-accion="borrar-todo">${ico('trash')}Borrar todos los datos del móvil</button></div>
    <details class="bloque" id="diag"><summary><b>Diagnóstico del almacenamiento</b></summary><div id="diag-txt"><p>Cargando…</p></div>
      <div class="fila-btn"><button class="btn" data-accion="diag-probar">Probar guardado</button></div></details>
    <div class="bloque"><button class="fila-ir" data-accion="ir-ayuda"><span class="con-i">${ico('question')}Ayuda</span>${ico('caret-right')}</button></div>
    <div class="version" id="version"></div>`;
  let urlAntes = App.ajustes.url;
  $('#a-url').addEventListener('change', e => {
    const nueva = e.target.value.trim();
    const antes = urlAntes;
    urlAntes = nueva;
    App.ajustes.url = nueva;
    App.guardarAjustes();
    pintarNube();
    if (nueva && nueva !== antes && Sync.configurado()) comprobarHoja(false);
  });
  $('#a-clave').addEventListener('change', e => {
    App.ajustes.clave = e.target.value.trim();
    App.guardarAjustes();
    pintarNube();
    if (App.ajustes.clave && App.ajustes.clave.length < 16) aviso('La clave tiene que tener 16 caracteres o más (la misma que pusiste en el script).', 5000);
    else if (App.ajustes.url && App.ajustes.clave) comprobarHoja(false);
  });
  // Se guarda mientras se escribe (sin esperar a salir del campo), para no perderlo si se cierra la app
  ['url', 'clave'].forEach(k => $('#a-' + k).addEventListener('input', e => { App.ajustes[k] = e.target.value.trim(); App.guardarAjustes(); }));
  $('#a-auto').addEventListener('change', e => { App.ajustes.auto = e.target.checked; App.guardarAjustes(); if (e.target.checked) Sync.programar(500); });
  pintarEstadoSync();
  pintarVersion();
  Diag.pintar();
  if (cif) pintarHuella();
  if (navigator.storage && navigator.storage.estimate) {
    navigator.storage.estimate().then(s => { const p = $('#espacio'); if (p && s.usage) p.textContent += ` Ocupan unos ${(s.usage / 1048576).toLocaleString('es-ES', { maximumFractionDigits: 1 })} MB.`; });
  }
}

async function pintarHuella() {
  const caja = $('#huella-fila');
  if (!caja || !(await Huella.disponible())) return;
  const on = !!Bloqueo.leer(Bloqueo.K.huella);
  caja.innerHTML = on
    ? `<div class="interruptor"><span class="con-i">${ico('fingerprint-simple')}Desbloquear con huella</span><button class="btn peque" data-accion="huella-off">Desactivar</button></div>`
    : `<div class="interruptor"><span class="con-i">${ico('fingerprint-simple')}Desbloquear con huella</span><button class="btn peque" data-accion="huella-on">Activar</button></div>`;
}

async function pintarEstadoSync() {
  const el = $('#estado-sync');
  if (!el) return;
  const n = await DB.contarCola();
  const a = App.ajustes;
  const partes = [];
  if (!a.url) partes.push('Sin configurar: los datos solo están en este móvil.');
  else if (!a.clave) partes.push('<span class="err">Falta la clave del script.</span>');
  else {
    if (Sync.enCurso) partes.push('Enviando…');
    if (a.ultimaSync) { const d = new Date(a.ultimaSync); partes.push(`Último envío: ${M.corta(M.iso(d))} a las ${M.pad(d.getHours())}:${M.pad(d.getMinutes())}.`); }
    partes.push(n ? `${n} ${n === 1 ? 'cambio' : 'cambios'} sin enviar.` : 'Todo enviado.');
    if (DB.cifrado()) partes.push('Se envía cifrado.');
    if (Sync.estado.error) {
      const e = Sync.estado.error;
      partes.push(`<span class="err">${esc(e.includes('Falta la CLAVE') ? 'El script no tiene clave: escribe una frase de 16 caracteres o más en CLAVE, publica una versión nueva y pon la misma aquí.' : e)}</span>`);
    }
  }
  el.innerHTML = partes.join(' ');
}

async function pintarNube() {
  const n = await DB.contarCola();
  const b = $('#b-nube');
  const conf = Sync.configurado();
  b.classList.toggle('apagada', !conf);
  b.classList.toggle('girando', Sync.enCurso);
  b.classList.toggle('error', conf && !!Sync.estado.error);
  b.classList.toggle('ok', conf && !n && !Sync.estado.error);
  $('#n-cola').textContent = n ? String(n) : '';
  $('.nube-ic', b).innerHTML = ico(!conf ? 'cloud-slash' : Sync.estado.error ? 'cloud-x' : n || Sync.enCurso ? 'cloud-arrow-up' : 'cloud-check');
  pintarEstadoSync();
}

async function pintarVersion() {
  let v = '';
  try { const k = (await caches.keys()).find(x => /^experiencia-v\d+$/.test(x)); if (k) v = k.split('-')[1]; } catch (e) { /* sin caché */ }
  const el = $('#version');
  if (el) el.textContent = `Experiencia ${v}`.trim();
}

// ---------- Drive ----------
async function comprobarHoja(manual) {
  try {
    const r = await Sync.probar();
    const f = r.filas || {};
    const enClaro = (f.registros || 0) + (f.entrenamientos || 0) + (f.pendientes || 0) + (f.plantillas || 0);
    const cifradas = f.datos || 0;
    const enMovil = DB.todos('registro').length + DB.todos('pendiente').length;
    if (manual) aviso(`Conectado con la hoja «${r.hoja}»${r.cripto ? ' (cifrada)' : ''}`);
    if (r.cripto && !DB.cifrado()) {
      const q = await modal(`<h3>Esta hoja está cifrada</h3><p>Sus datos solo se pueden leer con tu frase de cifrado.</p>
        <p><b>Dejarla sin cifrar:</b> con tu frase, la app ${enMovil ? 'envía lo que hay en este móvil a la hoja' : 'trae tus datos al móvil'} y deja la hoja legible, sin PIN.</p>
        <p><b>Seguir con el cifrado:</b> con tu frase y un PIN nuevo; lo de este móvil se sustituye por lo de la hoja.</p>
        <div class="modal-botones"><button class="btn" data-r="no">Ahora no</button><button class="btn" data-r="cifrado">Seguir cifrada</button><button class="btn primario" data-r="claro">Dejarla sin cifrar</button></div>`);
      if (q.v === 'cifrado') await unirseAHojaCifrada();
      else if (q.v === 'claro') await quitarCifradoDeHoja(!enMovil);
      return;
    }
    const hayEnHoja = r.cripto ? cifradas : enClaro;
    if ((hayEnHoja || enClaro) && !enMovil) {
      if (await confirmar('La hoja ya tiene datos', `Hay ${hayEnHoja || enClaro} filas guardadas en Drive y este móvil está vacío. ¿Las traigo al móvil?`, 'Restaurar')) await restaurar(true);
    } else if (!manual) {
      Sync.programar(500);
    }
  } catch (e) {
    aviso(e.message, 6000);
  }
}

async function restaurar(yaConfirmado) {
  if (!Sync.configurado()) { aviso('Primero pon la URL y la clave del script.'); return; }
  if (!yaConfirmado) {
    const n = await DB.contarCola();
    const txt = 'Se sustituye todo lo que hay en este móvil por lo que está guardado en Drive.' + (n ? ` <b>Hay ${n} cambios sin enviar que se perderán.</b>` : '');
    if (!(await confirmar('¿Restaurar desde Drive?', txt, 'Restaurar', 'peligro'))) return;
  }
  try {
    aviso('Bajando los datos de Drive…', 60000);
    const r = await Sync.restaurar((h, t) => { if (t) aviso(`Bajando portadas: ${h} de ${t}…`, 60000); });
    await asegurarTipos();
    aviso(`Restaurado: ${r.datos} datos y ${r.imagenes} portadas${r.fallos ? ` (${r.fallos} no se pudieron bajar)` : ''}`, 5000);
    if (r.enClaro) {
      await modal(`<h3>Datos sin cifrar en la hoja</h3><p>La hoja tenía datos de una versión anterior, sin cifrar. Ya están en el móvil, cifrados, y se enviarán cifrados a la pestaña «datos».</p>
        <p>Para que no quede nada legible, lo mejor es usar <b>una hoja nueva</b>: mira «Cómo preparar la hoja de Google» en la Ayuda.</p><div class="modal-botones"><button class="btn primario" data-r="ok">Entendido</button></div>`);
      Sync.programar(500);
    }
  } catch (e) { aviso(e.message, 6000); }
  E.mes = null; E.dia = M.hoy();
  mostrar();
  pintarNube();
}

// ---------- seguridad ----------
const validaFrase = (a, b) => (a.length < 16 ? 'La frase tiene que tener 16 caracteres o más (mejor 4 palabras o más).' : a !== b ? 'Las dos frases no coinciden.' : '');
const validaPin = (a, b) => (!/^\d{6}$/.test(a) ? 'El PIN tiene que tener 6 cifras.' : a !== b ? 'Los dos PIN no coinciden.' : '');
const campoSecreto = (name, txt, pin, extra = '') => `<label class="campo"><span>${txt}</span><input type="password" name="${name}" ${pin ? 'inputmode="numeric" maxlength="6" pattern="[0-9]*"' : 'autocapitalize="off" spellcheck="false"'} autocomplete="new-password" ${extra}></label>`;

async function ofrecerCifrado() {
  if (Bloqueo.activo() || pila.length > 1 || modalActual) return;
  const r = await modal(`<h3>${ico('shield-check')}Protege tus datos</h3>
    <p>Puedes cifrar todo lo que guardas: en este móvil, en la hoja de Google y en las portadas de Drive. Solo se podrá leer con tu <b>frase de cifrado</b> o con un <b>PIN</b> de 6 cifras, que la app pedirá al abrirse.</p>
    <p>Si olvidas la frase, nadie podrá recuperar los datos.</p>
    <div class="modal-botones"><button class="btn" data-r="luego">Más tarde</button><button class="btn primario" data-r="si">Activar ahora</button></div>`);
  localStorage.setItem('exp-asistente', 'pospuesto'); // no vuelve a salir aunque se cancele a medias
  if (r.v === 'si') return activarCifrado();
  if (r.v === 'luego') aviso('Puedes activarlo cuando quieras en Ajustes → Seguridad.', 4000);
}

async function activarCifrado() {
  const r = await modal(`<h3>Activar cifrado y PIN</h3>
    <p class="aviso-fuerte">Si olvidas la frase, nadie podrá recuperar tus datos: ni tú, ni Google. Guárdala en un gestor de contraseñas o en papel.</p>
    ${campoSecreto('frase', 'Frase de cifrado (16 caracteres o más)', false, 'autofocus')}${campoSecreto('frase2', 'Repite la frase', false)}
    ${campoSecreto('pin', 'PIN de 6 cifras', true)}${campoSecreto('pin2', 'Repite el PIN', true)}
    <div class="modal-botones"><button class="btn" data-r="no">Cancelar</button><button class="btn primario" data-r="si">Activar</button></div>`);
  if (r.v !== 'si') return;
  const d = r.datos;
  const error = validaFrase(d.frase || '', d.frase2 || '') || validaPin(d.pin || '', d.pin2 || '');
  if (error) { aviso(error, 4500); return; }
  aviso('Cifrando tus datos…', 60000);
  const dekX = await Cripto.nuevaDek();
  const sF = await Cripto.sobre(dekX, d.frase);
  const sP = await Cripto.sobre(dekX, d.pin);
  const dek = await Cripto.abrir(sP, d.pin, false);
  // primero los sobres (si se corta, al abrir se termina de cifrar con el PIN)
  Bloqueo.guardar(Bloqueo.K.frase, sF);
  Bloqueo.guardar(Bloqueo.K.pin, sP);
  localStorage.setItem(Bloqueo.K.fallos, '0');
  localStorage.setItem('exp-asistente', 'hecho');
  await DB.cifrarTodo(dek);
  App.ajustes.criptoUrl = '';
  await App.guardarAjustes();
  let drive = '';
  if (Sync.configurado()) {
    try {
      if (await Sync.leerCripto()) drive = 'La hoja configurada ya estaba cifrada con otra frase: usa una hoja nueva.';
      else {
        aviso('Enviando todo cifrado a Drive…', 60000);
        await Sync.ahora();
        if (Sync.estado.error) throw new Error(Sync.estado.error);
        await Sync.verificarCifrado();
        drive = 'Todo se ha enviado cifrado a la hoja y se ha comprobado que se puede leer con tu clave.';
      }
    } catch (e) { drive = 'No se pudo enviar a Drive ahora (' + e.message + '). Se enviará más tarde.'; }
  }
  aviso('Cifrado activado', 2500);
  Diag.testigo(); // la conexión con la hoja ya no se guarda fuera de lo cifrado
  mostrar();
  await modal(`<h3>Cifrado activado</h3>
    <p>Desde ahora la app pedirá el PIN al abrirse.${drive ? ' ' + esc(drive) : ''}</p>
    ${Sync.configurado() ? `<p><b>Recomendado:</b> la hoja antigua guarda en su historial de versiones tus datos sin cifrar.</p>
    <ol class="pasos"><li>Crea una <b>hoja nueva</b>, pega el <code>Codigo.gs</code> de la v3 con una CLAVE nueva y publícalo.</li>
    <li>Pon aquí la URL y la clave nuevas: se enviará todo cifrado.</li>
    <li>Borra la hoja antigua y las portadas <code>.jpg</code> de la carpeta «Experiencia - portadas», y vacía la papelera de Drive.</li>
    <li>En el script antiguo: Implementar → Gestionar implementaciones → Archivar.</li></ol>` : ''}
    <div class="modal-botones"><button class="btn primario" data-r="ok">Entendido</button></div>`);
}

// Móvil nuevo con una hoja ya cifrada: frase → PIN nuevo → restaurar
async function unirseAHojaCifrada() {
  let sobre;
  try { sobre = await Sync.leerCripto(); } catch (e) { return aviso(e.message, 5000); }
  if (!sobre) return aviso('La hoja no tiene cifrado.');
  const r = await modal(`<h3>Frase de cifrado</h3><p>Escribe la frase que elegiste al activar el cifrado.</p>${campoSecreto('frase', 'Frase', false, 'autofocus')}
    <div class="modal-botones"><button class="btn" data-r="no">Cancelar</button><button class="btn primario" data-r="si">Seguir</button></div>`);
  if (r.v !== 'si') return;
  aviso('Comprobando…', 20000);
  let dekX;
  try { dekX = await Cripto.abrir(sobre, r.datos.frase || '', true); } catch (e) { return aviso('Frase incorrecta. No se ha cambiado nada.', 5000); }
  const p = await modal(`<h3>Elige un PIN</h3><p>Lo pedirá la app al abrirse en este móvil.</p>${campoSecreto('pin', 'PIN de 6 cifras', true, 'autofocus')}${campoSecreto('pin2', 'Repite el PIN', true)}
    <div class="modal-botones"><button class="btn primario" data-r="si">Guardar</button></div>`);
  const err = validaPin(p.datos.pin || '', p.datos.pin2 || '');
  if (err) return aviso(err, 4500);
  const sP = await Cripto.sobre(dekX, p.datos.pin);
  const dek = await Cripto.abrir(sP, p.datos.pin, false);
  await DB.vaciar();
  Bloqueo.guardar(Bloqueo.K.frase, sobre);
  Bloqueo.guardar(Bloqueo.K.pin, sP);
  localStorage.setItem(Bloqueo.K.fallos, '0');
  localStorage.setItem('exp-asistente', 'hecho');
  DB.usarClave(dek);
  App.ajustes.criptoUrl = App.ajustes.url;
  await App.guardarAjustes();
  await restaurar(true);
  Diag.testigo();
}

// ---------- desactivar el cifrado ----------
// Desde Ajustes → Seguridad (el móvil está cifrado)
async function desactivarCifrado() {
  const r = await modal(`<h3>Desactivar el cifrado</h3><p>La hoja de Google volverá a tener columnas legibles y la app dejará de pedir el PIN. Quien entre en tu cuenta de Google o use tu móvil desbloqueado podrá leer tus datos.</p>
    ${Sync.configurado() ? '<p>Hace falta conexión y el <b>Codigo.gs v4</b> en la hoja.</p>' : ''}${campoSecreto('frase', 'Tu frase de cifrado', false, 'autofocus')}
    <div class="modal-botones"><button class="btn" data-r="no">Cancelar</button><button class="btn peligro" data-r="si">Desactivar</button></div>`);
  if (r.v !== 'si') return;
  aviso('Comprobando…', 20000);
  try { await Cripto.abrir(Bloqueo.leer(Bloqueo.K.frase), r.datos.frase || '', false); } catch (e) { return aviso('La frase no es correcta. No se ha cambiado nada.', 5000); }
  await terminarSinCifrado();
}

// Desde «Esta hoja está cifrada» (el móvil no lo está): con la frase de la hoja
async function quitarCifradoDeHoja(traerDatos) {
  let sobre;
  try { sobre = await Sync.leerCripto(); } catch (e) { return aviso(e.message, 5000); }
  if (!sobre) return aviso('La hoja no tiene cifrado.');
  const r = await modal(`<h3>Frase de cifrado</h3><p>Escribe la frase que elegiste al activar el cifrado. Con ella se ${traerDatos ? 'leen tus datos de la hoja y se' : ''} deja la hoja sin cifrar.</p>${campoSecreto('frase', 'Frase', false, 'autofocus')}
    <div class="modal-botones"><button class="btn" data-r="no">Cancelar</button><button class="btn primario" data-r="si">Seguir</button></div>`);
  if (r.v !== 'si') return;
  aviso('Comprobando…', 20000);
  let dek;
  try { dek = await Cripto.abrir(sobre, r.datos.frase || '', false); } catch (e) { return aviso('Frase incorrecta. No se ha cambiado nada.', 5000); }
  if (traerDatos) {
    await DB.vaciar();
    DB.usarClave(dek);
    try {
      aviso('Bajando tus datos de la hoja…', 60000);
      await Sync.restaurar((h, t) => { if (t) aviso(`Bajando portadas: ${h} de ${t}…`, 60000); });
    } catch (e) { DB.usarClave(null); return aviso('No se pudieron bajar los datos: ' + e.message, 7000); }
    await asegurarTipos();
  }
  await terminarSinCifrado();
}

// Descifra lo del móvil, quita el cifrado de la hoja y lo reenvía todo legible
async function terminarSinCifrado() {
  aviso('Descifrando los datos del móvil…', 60000);
  try { await DB.descifrarTodo(); } catch (e) { return aviso('No se pudieron descifrar los datos: ' + e.message, 7000); }
  [Bloqueo.K.frase, Bloqueo.K.pin, Bloqueo.K.huella, Bloqueo.K.fallos].forEach(k => localStorage.removeItem(k));
  localStorage.setItem('exp-asistente', 'hecho');
  App.ajustes.criptoUrl = '';
  await App.guardarAjustes();
  let enHoja = '';
  if (Sync.configurado()) {
    try {
      aviso('Quitando el cifrado de la hoja…', 60000);
      await Sync.llamar({ accion: 'quitarCifrado' });
      await DB.encolar(DB.todos().map(o => o.id));
      await DB.marcarTodasSinSubir();
      enHoja = ' Enviando todo a la hoja, ya legible.';
      Sync.programar(300);
    } catch (e) {
      enHoja = /desconocida/i.test(e.message)
        ? ' Falta la hoja: pega en ella el Codigo.gs v4, publica una versión nueva y vuelve a pulsar «Probar» en Ajustes.'
        : ' La hoja sigue cifrada (' + e.message + '): vuelve a pulsar «Probar» en Ajustes cuando haya conexión.';
    }
  }
  Diag.testigo();
  E.mes = null; E.dia = M.hoy();
  mostrar(); pintarNube();
  aviso('Cifrado desactivado.' + enHoja, 9000);
}

async function cambiarPin() {
  const r = await modal(`<h3>Cambiar el PIN</h3>${campoSecreto('actual', 'PIN actual', true, 'autofocus')}${campoSecreto('pin', 'PIN nuevo', true)}${campoSecreto('pin2', 'Repite el PIN nuevo', true)}
    <div class="modal-botones"><button class="btn" data-r="no">Cancelar</button><button class="btn primario" data-r="si">Cambiar</button></div>`);
  if (r.v !== 'si') return;
  const err = validaPin(r.datos.pin || '', r.datos.pin2 || '');
  if (err) return aviso(err, 4500);
  aviso('Comprobando…', 20000);
  let dekX;
  try { dekX = await Cripto.abrir(Bloqueo.leer(Bloqueo.K.pin), r.datos.actual || '', true); } catch (e) { return aviso('El PIN actual no es correcto.', 4000); }
  Bloqueo.guardar(Bloqueo.K.pin, await Cripto.sobre(dekX, r.datos.pin));
  aviso('PIN cambiado');
}

async function cambiarFrase() {
  const r = await modal(`<h3>Cambiar la frase</h3><p>Tus datos no se vuelven a cifrar: solo cambia la llave que los abre. En los otros móviles tendrás que usar la frase nueva.</p>
    ${campoSecreto('actual', 'Frase actual', false, 'autofocus')}${campoSecreto('frase', 'Frase nueva (16 caracteres o más)', false)}${campoSecreto('frase2', 'Repite la frase nueva', false)}
    <div class="modal-botones"><button class="btn" data-r="no">Cancelar</button><button class="btn primario" data-r="si">Cambiar</button></div>`);
  if (r.v !== 'si') return;
  const err = validaFrase(r.datos.frase || '', r.datos.frase2 || '');
  if (err) return aviso(err, 4500);
  aviso('Comprobando…', 20000);
  let dekX;
  try { dekX = await Cripto.abrir(Bloqueo.leer(Bloqueo.K.frase), r.datos.actual || '', true); } catch (e) { return aviso('La frase actual no es correcta.', 4000); }
  const nuevo = await Cripto.sobre(dekX, r.datos.frase);
  if (Sync.configurado()) {
    try { await Sync.guardarCripto(nuevo, true); } catch (e) { return aviso('Hace falta conexión con la hoja para cambiar la frase: ' + e.message, 6000); }
  }
  Bloqueo.guardar(Bloqueo.K.frase, nuevo);
  aviso('Frase cambiada');
}

async function activarHuella() {
  const r = await modal(`<h3>Desbloquear con huella</h3><p>La huella no sustituye al PIN: el PIN sigue sirviendo y la frase sigue siendo la llave maestra.</p>${campoSecreto('pin', 'Tu PIN', true, 'autofocus')}
    <div class="modal-botones"><button class="btn" data-r="no">Cancelar</button><button class="btn primario" data-r="si">Seguir</button></div>`);
  if (r.v !== 'si') return;
  let dekX;
  try { dekX = await Cripto.abrir(Bloqueo.leer(Bloqueo.K.pin), r.datos.pin || '', true); } catch (e) { return aviso('PIN incorrecto.', 4000); }
  try {
    Bloqueo.guardar(Bloqueo.K.huella, await Huella.registrar(dekX));
    aviso('Huella activada');
  } catch (e) {
    aviso(e && e.message === 'sin-prf' ? 'Tu móvil o tu gestor de contraseñas no permite desbloquear esta app con la huella.' : e && e.name === 'NotAllowedError' ? 'Cancelado.' : 'No se pudo activar la huella.', 6000);
  }
  pintarHuella();
}

// ---------- categorías: migraciones de versiones anteriores ----------
const RENOMBRAR = { notas: 'resumen', director: 'autor', plataforma: 'editorial', artista: 'titulo', lugar: 'sitio' };

function migrarTipoV1(ex, t0) {
  const nuevo = Object.assign(clonar(t0), { col: 'tipo', creado: ex.creado });
  const ids = new Set(nuevo.campos.map(c => c.id));
  ex.campos.forEach(c => { const id = RENOMBRAR[c.id] || c.id; if (!ids.has(id)) { nuevo.campos.push(c); ids.add(id); } });
  const cambiados = [nuevo];
  DB.todos().filter(o => o.tipoId === ex.id && o.valores).forEach(o0 => {
    const o = clonar(o0);
    let toca = false;
    Object.entries(RENOMBRAR).forEach(([a, b]) => {
      if (o.valores[a] !== undefined && o.valores[b] === undefined) { o.valores[b] = o.valores[a]; delete o.valores[a]; toca = true; }
    });
    nuevo.campos.forEach(c => {
      const v = o.valores[c.id];
      if (c.tipo === 'multi' && v && !Array.isArray(v)) { o.valores[c.id] = String(v).split(',').map(x => x.trim()).filter(Boolean); toca = true; }
    });
    if (toca) cambiados.push(o);
  });
  return cambiados;
}

async function asegurarTipos() {
  // entrenamientos de la v1/v2 → categorías diarias
  const DEP = { natacion: 'd-natacion', fuerza: 'd-fuerza' };
  const viejos = DB.todos('registro').filter(o => o.clase === 'entreno');
  const usados = new Set(DB.todos().map(o => o.tipoId).filter(Boolean));
  viejos.forEach(o => usados.add(DEP[o.deporte] || 'd-misc'));
  const hayTipos = DB.todos('tipo').length > 0;
  const primeraV3 = !App.ajustes.tiposV3;
  const sinCola = [], conCola = [];
  for (const t0 of M.TIPOS_INICIALES) {
    const ex = DB.get(t0.id);
    if (!ex) {
      if (!hayTipos || primeraV3 || usados.has(t0.id)) sinCola.push(Object.assign(clonar(t0), { col: 'tipo' }));
    } else if (!ex.v || ex.v < 2) conCola.push(...migrarTipoV1(ex, t0));
    else if (!ex.grupo) conCola.push(Object.assign(clonar(ex), { grupo: 'puntual', formato: 'campos', v: 3 }));
  }
  DB.todos('tipo').forEach(t => {
    if (!t.grupo && !M.TIPOS_INICIALES.some(x => x.id === t.id)) conCola.push(Object.assign(clonar(t), { grupo: 'puntual', formato: 'campos', v: 3 }));
  });
  // v11: la categoría Viaje se añade una vez a quien ya usaba la app. Si ya tenía una propia, se le activan los varios días
  if (hayTipos && !primeraV3 && !App.ajustes.tiposV11 && !DB.get('t-viaje')) {
    const suya = DB.todos('tipo').find(t => ['viaje', 'viajes'].includes(M.normalizar(t.nombre)));
    if (!suya) conCola.push(Object.assign(clonar(M.TIPOS_INICIALES.find(t => t.id === 't-viaje')), { col: 'tipo' }));
    else if (M.grupo(suya) === 'puntual' && !suya.rango) {
      const t = Object.assign(clonar(suya), { rango: true });
      if (!t.campos.some(c => c.tipo === 'lugar')) t.campos.push({ id: 'ubicacion', nombre: 'Ubicación', tipo: 'lugar' });
      conCola.push(t);
    }
  }
  if (sinCola.length) await DB.guardar(sinCola, { sinCola: true });
  if (conCola.length) await DB.guardar(conCola);
  if (viejos.length) {
    await DB.guardar(viejos.map(o0 => {
      const o = clonar(o0);
      const dep = o.deporte;
      delete o.clase; delete o.deporte;
      o.valores = o.valores || {};
      if (DEP[dep]) o.tipoId = DEP[dep];
      else {
        o.tipoId = 'd-misc';
        o.valores = { titulo: (o.descripcion || '').split('\n')[0].trim() || 'Entrenamiento', notas: [o.descripcion, o.duracion ? o.duracion + ' min' : ''].filter(Boolean).join('\n') };
        ['descripcion', 'duracion', 'metros', 'ejercicios'].forEach(k => delete o[k]);
      }
      return o;
    }));
  }
  if (primeraV3 || !App.ajustes.tiposV11) { App.ajustes.tiposV3 = true; App.ajustes.tiposV11 = true; App.guardarAjustes(); }
  await repararIconos();
}

// Categorías que se quedaron con ⭐ (o sin icono): se les devuelve el suyo por id o por nombre
async function repararIconos() {
  const porNombre = new Map();
  M.TIPOS_INICIALES.forEach(t0 => [t0.nombre, t0.plural, t0.notion].forEach(k => { if (k) porNombre.set(M.normalizar(k), t0); }));
  const arreglos = [];
  DB.todos('tipo').forEach(t => {
    if (t.icono && t.icono !== '⭐' && t.icono !== '⭐️') return;
    const t0 = M.TIPOS_INICIALES.find(x => x.id === t.id) || [t.nombre, t.plural, t.notion].map(k => k && porNombre.get(M.normalizar(k))).find(Boolean);
    if (t0 && t0.icono !== t.icono) arreglos.push(Object.assign(clonar(t), { icono: t0.icono }));
  });
  if (arreglos.length) await DB.guardar(arreglos);
}

// ---------- Notion ----------
async function importarNotion(archivo) {
  let plan;
  try { plan = Notion.analizar(await archivo.text()); } catch (e) { aviso(e.message, 6000); return; }
  const r = plan.resumen;
  const lineas = [
    [r.calendario, 'nuevos en el calendario'],
    [r.terminados, 'pasan de tus listas al calendario'],
    [r.proceso, 'nuevos en «En proceso»'],
    [r.pendientes, 'nuevos en «Pendientes»'],
    [r.actualizados, 'ya estaban y se actualizan'],
    [r.sinCambios, 'ya estaban, sin cambios'],
    [r.yaHechos, 'de tus listas en Notion ya están terminados en la app (no se tocan)'],
    [r.sinFecha, 'terminados sin fecha (irán a Registros → «Sin fecha»)']
  ].filter(x => x[0]).map(([n, t]) => `<li><b>${n}</b> ${t}</li>`).join('');
  const extra = (r.tiposNuevos.length ? `<p>Categorías nuevas: ${esc(r.tiposNuevos.join(', '))}.</p>` : '')
    + (r.camposNuevos.length ? `<p>Campos nuevos: ${esc(r.camposNuevos.join('; '))}.</p>` : '');
  const hay = plan.cambios.length || plan.borrar.length;
  const res = await modal(`<h3>Importar de Notion</h3><p>${plan.filas} filas en el archivo.</p><ul>${lineas || '<li>Nada que importar.</li>'}</ul>${extra}
    <div class="modal-botones"><button class="btn" data-r="no">Cancelar</button>${hay ? '<button class="btn primario" data-r="si">Importar</button>' : ''}</div>`);
  if (res.v !== 'si') return;
  aviso('Importando…', 20000);
  try { await Notion.aplicar(plan); } catch (e) { aviso('No se pudo guardar la importación en el móvil: ' + e.message, 8000); return; }
  Diag.testigo();
  E.mes = null;
  mostrar();
  pintarNube();
  aviso('Importado', 2500);
}

// ---------- copias de seguridad ----------
async function exportar() {
  let cifrada = DB.cifrado();
  if (cifrada) {
    const r = await modal(`<h3>Exportar copia</h3><p>La copia cifrada solo se puede abrir con tu frase. La copia en claro la puede leer cualquiera que tenga el archivo.</p>
      <div class="modal-botones"><button class="btn" data-r="claro">En claro</button><button class="btn primario" data-r="cifrada">Cifrada (recomendado)</button></div>`);
    if (!r.v) return;
    if (r.v === 'claro') {
      if (!(await confirmar('¿Exportar sin cifrar?', 'Cualquiera que tenga el archivo podrá leer todos tus datos.', 'Exportar en claro', 'peligro'))) return;
      cifrada = false;
    }
  }
  aviso('Preparando la copia…');
  const datos = DB.todos();
  const usadas = new Set(datos.map(o => o.imagen).filter(Boolean));
  const imagenes = [];
  for (const i of await DB.todasImagenes()) {
    if (usadas.has(i.id)) imagenes.push({ id: i.id, mime: 'image/jpeg', datos: await Imagenes.aBase64(i.blob) });
  }
  const contenido = { datos, imagenes };
  const archivo = cifrada
    ? { app: 'experiencia', version: 3, cifrada: true, fecha: new Date().toISOString(), sobre: Bloqueo.leer(Bloqueo.K.frase), c: await Cripto.cifrar(DB.clave(), contenido, 'copia') }
    : Object.assign({ app: 'experiencia', version: 3, fecha: new Date().toISOString() }, contenido);
  const blob = new Blob([JSON.stringify(archivo)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `experiencia-copia-${M.hoy()}${cifrada ? '-cifrada' : ''}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  aviso(`Copia exportada${cifrada ? ' (cifrada)' : ''}: ${datos.length} datos y ${imagenes.length} portadas.`);
}

async function importar(archivo) {
  let j;
  try { j = JSON.parse(await archivo.text()); } catch (e) { aviso('Ese archivo no es una copia de Experiencia.'); return; }
  if (!j || j.app !== 'experiencia') { aviso('Ese archivo no es una copia de Experiencia.'); return; }
  if (j.cifrada) {
    const r = await modal(`<h3>Copia cifrada</h3><p>Escribe la frase con la que se hizo la copia.</p>${campoSecreto('frase', 'Frase', false, 'autofocus')}
      <div class="modal-botones"><button class="btn" data-r="no">Cancelar</button><button class="btn primario" data-r="si">Abrir</button></div>`);
    if (r.v !== 'si') return;
    try {
      const dek = await Cripto.abrir(j.sobre, r.datos.frase || '', false);
      Object.assign(j, await Cripto.descifrar(dek, j.c, 'copia'));
    } catch (e) { aviso('Frase incorrecta. No se ha cambiado nada.', 5000); return; }
  }
  if (!Array.isArray(j.datos)) { aviso('La copia está dañada.'); return; }
  if (!(await confirmar('¿Importar la copia?', `Del ${M.corta(String(j.fecha).slice(0, 10))}: ${j.datos.length} datos y ${(j.imagenes || []).length} portadas. Se sustituye lo que hay en este móvil y se envía a Drive.`, 'Importar', 'peligro'))) return;
  await DB.vaciar();
  await DB.reemplazar(j.datos.filter(o => o && typeof o.id === 'string' && /^[\w-]+$/.test(o.id)), { conCola: true });
  for (const i of j.imagenes || []) {
    if (!/^[\w-]+$/.test(String(i.id))) continue;
    try { await Imagenes.crear(Imagenes.deBase64(i.datos, 'image/jpeg'), { id: i.id, original: true }); } catch (e) { /* imagen dañada */ }
  }
  await asegurarTipos();
  E.mes = null;
  aviso('Copia importada');
  mostrar();
  pintarNube();
  Sync.programar(1500);
}

async function borrarTodo() {
  const cif = Bloqueo.activo();
  if (!(await confirmar('¿Borrar todos los datos del móvil?', `Se borran registros, listas, categorías, precargados y portadas de este móvil${cif ? ', y también el PIN, la huella y la conexión con Drive' : ''}. Lo que ya esté en Drive no se toca.`, 'Borrar todo', 'peligro'))) return;
  await DB.vaciar();
  if (cif) {
    DB.usarClave(null);
    [AJ, Bloqueo.K.frase, Bloqueo.K.pin, Bloqueo.K.huella, Bloqueo.K.fallos, 'exp-asistente'].forEach(k => localStorage.removeItem(k));
    location.reload();
    return;
  }
  await asegurarTipos();
  E.mes = null; E.dia = M.hoy();
  aviso('Datos borrados');
  mostrar();
  pintarNube();
}

// ---------- acciones de ajustes ----------
async function accionAjustes(a, el) {
  switch (a) {
    case 'diag-probar': return Diag.probar();
    case 'tema':
      App.ajustes.tema = el.dataset.t; App.guardarAjustes(); aplicarTema();
      $$('[data-accion="tema"]').forEach(b => b.classList.toggle('activo', b.dataset.t === App.ajustes.tema));
      return;
    case 'probar':
      if (!Sync.configurado()) return aviso('Primero pega la URL y la clave del script.');
      aviso('Probando…', 20000);
      return comprobarHoja(true);
    case 'sync': return Sync.ahora({ manual: true });
    case 'restaurar': return restaurar(false);
    case 'exportar': return exportar();
    case 'importar': return $('#f-copia').click();
    case 'importar-notion': return $('#f-notion').click();
    case 'borrar-todo': return borrarTodo();
    case 'activar-cifrado': return activarCifrado();
    case 'desactivar-cifrado': return desactivarCifrado();
    case 'cambiar-pin': return cambiarPin();
    case 'cambiar-frase': return cambiarFrase();
    case 'huella-on': return activarHuella();
    case 'huella-off':
      localStorage.removeItem(Bloqueo.K.huella);
      aviso('Huella desactivada. La llave sigue en el Gestor de contraseñas de Google; puedes borrarla desde ahí.', 5000);
      return pintarHuella();
    case 'bloquear': return location.reload();
  }
}

(self.EXP_V = self.EXP_V || {}).ajustes = 'v12';
