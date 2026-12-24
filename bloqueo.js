// Experiencia · pantalla de bloqueo: PIN de 6 cifras, frase de cifrado y huella
// La clave de datos (DEK) solo se abre aquí y vive en memoria, no extraíble.
'use strict';

const Bloqueo = (() => {
  const K = { frase: 'exp-cripto-frase', pin: 'exp-cripto-pin', huella: 'exp-cripto-huella', fallos: 'exp-pin-fallos' };
  const MAX_FALLOS = 5;
  const leer = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const guardar = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const activo = () => !!leer(K.frase);
  const escH = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let el = null, resolver = null;

  function pedir() {
    return new Promise(res => {
      resolver = res;
      el = document.createElement('div');
      el.id = 'bloqueo';
      document.body.appendChild(el);
      document.body.classList.add('bloqueada');
      if (leer(K.pin)) modoPin(); else modoFrase('Escribe tu frase de cifrado para entrar y elegir un PIN.');
    });
  }
  function terminar(dek) {
    localStorage.setItem(K.fallos, '0');
    el.remove(); el = null;
    document.body.classList.remove('bloqueada');
    resolver(dek);
  }
  const cabecera = msg => `<div class="bl-cab"><img src="icon-192.png" alt=""><h1>Experiencia</h1><p id="bl-msg">${escH(msg)}</p></div>`;

  // Teclado numérico de 6 cifras. alCompletar(pin) devuelve una promesa.
  function teclado(msg, alCompletar, { huella = false, olvido = false, volver = null } = {}) {
    let pin = '';
    el.innerHTML = cabecera(msg) + `<div class="bl-puntos">${'<i></i>'.repeat(6)}</div>
      <div class="bl-teclado">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-n="${n}">${n}</button>`).join('')}
        ${huella ? '<button data-h="1" aria-label="Usar huella">' + ico('fingerprint-simple') + '</button>' : '<span></span>'}<button data-n="0">0</button><button data-b="1" aria-label="Borrar">${ico('backspace')}</button></div>
      ${olvido ? '<button class="bl-enlace" data-o="1">¿Olvidaste el PIN?</button>' : ''}
      ${volver ? '<button class="bl-enlace" data-v="1">Cancelar</button>' : ''}`;
    const puntos = () => el.querySelectorAll('.bl-puntos i').forEach((p, i) => p.classList.toggle('on', i < pin.length));
    let ocupado = false;
    el.onclick = async e => {
      const b = e.target.closest('button');
      if (!b || ocupado) return;
      if (b.dataset.h) return usarHuella();
      if (b.dataset.o) return modoFrase('Escribe tu frase de cifrado para elegir un PIN nuevo.');
      if (b.dataset.v) return volver();
      if (b.dataset.b) { pin = pin.slice(0, -1); return puntos(); }
      if (b.dataset.n === undefined || pin.length >= 6) return;
      pin += b.dataset.n;
      puntos();
      if (pin.length === 6) {
        ocupado = true;
        const p = pin;
        pin = '';
        await alCompletar(p);
        ocupado = false;
        if (el) puntos();
      }
    };
  }
  const msg = (t, error) => { const m = el && el.querySelector('#bl-msg'); if (m) { m.textContent = t; m.classList.toggle('error', !!error); } };
  const temblar = () => { const p = el && el.querySelector('.bl-puntos'); if (p) { p.classList.remove('mal'); void p.offsetWidth; p.classList.add('mal'); } };

  async function modoPin() {
    const conHuella = !!leer(K.huella) && await Huella.disponible();
    teclado('Escribe tu PIN', async pin => {
      msg('Abriendo…');
      try {
        terminar(await Cripto.abrir(leer(K.pin), pin, false));
      } catch (e) {
        const f = (Number(localStorage.getItem(K.fallos)) || 0) + 1;
        localStorage.setItem(K.fallos, String(f));
        if (f >= MAX_FALLOS) {
          localStorage.removeItem(K.pin);
          return modoFrase(`Has fallado el PIN ${MAX_FALLOS} veces. Escribe tu frase para elegir uno nuevo.`);
        }
        msg(`PIN incorrecto. Te quedan ${MAX_FALLOS - f} intentos.`, true);
        temblar();
      }
    }, { huella: conHuella, olvido: true });
    if (conHuella) setTimeout(() => { if (el) usarHuella(true); }, 300);
  }

  async function usarHuella(automatico) {
    try {
      msg('Pon el dedo en el sensor…');
      terminar(await Huella.abrir(leer(K.huella)));
    } catch (e) {
      if (!el) return;
      if (e && e.name === 'NotAllowedError') msg(automatico ? 'Escribe tu PIN o toca el icono de la huella para usar la huella.' : 'Huella cancelada. Usa el PIN.');
      else msg('No se pudo usar la huella (quizá borraste la llave). Usa el PIN y vuelve a activarla en Ajustes.', true);
    }
  }

  function modoFrase(texto) {
    el.onclick = null;
    el.innerHTML = cabecera(texto) + `<form class="bl-frase" autocomplete="off">
        <input type="password" id="bl-frase" placeholder="Frase de cifrado" autocomplete="current-password" autocapitalize="off" spellcheck="false">
        <button class="btn primario ancho" type="submit">Abrir</button></form>
      ${leer(K.pin) ? '<button class="bl-enlace" data-p="1">Volver al PIN</button>' : ''}`;
    const inp = el.querySelector('#bl-frase');
    setTimeout(() => inp.focus(), 100);
    el.querySelector('form').onsubmit = async e => {
      e.preventDefault();
      if (!inp.value) return;
      msg('Abriendo…');
      try {
        const dekX = await Cripto.abrir(leer(K.frase), inp.value, true);
        inp.value = '';
        nuevoPin(dekX);
      } catch (err) { msg('Frase incorrecta.', true); }
    };
    el.onclick = e => { if (e.target.closest('[data-p]')) modoPin(); };
  }

  // Elegir PIN nuevo (dos veces) a partir de la DEK extraíble
  function nuevoPin(dekX) {
    let primero = null;
    teclado('Elige un PIN de 6 cifras', async pin => {
      if (!primero) { primero = pin; msg('Repite el PIN'); return; }
      if (pin !== primero) { primero = null; msg('No coinciden. Elige el PIN otra vez.', true); temblar(); return; }
      msg('Guardando…');
      const s = await Cripto.sobre(dekX, pin);
      guardar(K.pin, s);
      terminar(await Cripto.abrir(s, pin, false));
    });
  }

  return { K, leer, guardar, activo, pedir, MAX_FALLOS };
})();

(self.EXP_V = self.EXP_V || {}).bloqueo = 'v12';
