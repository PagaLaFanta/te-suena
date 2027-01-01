// Sonido de ¿Te suena?: contexto de audio, efectos sintetizados, melodías
// y la voz pregrabada del presentador.
//
// La voz va en archivos MP3:
//   audio/frases.mp3      todas las frases fijas, una detrás de otra
//   audio/q/<id>.mp3      la pregunta y, a continuación, su respuesta
//   audio/k/<n>.mp3       (solo en la versión agrupada) varias preguntas seguidas
// Los cortes en bytes están en TS_FRASES (js/frases.js) y en el campo "s" de
// cada pregunta (js/preguntas.js).
(function () {
  'use strict';

  const T = window.TSTiempo;
  const VEL = T.VEL;
  const FRASES = window.TS_FRASES || {};
  const RUTA = 'audio/';
  const PAUSA_ENTRE_CLIPS = 140;   // ms de silencio entre dos frases seguidas
  const ESPERA_CLIP = 2500;        // ms máximos esperando a que cargue un clip

  const cortes = {};
  // Si la voz viene agrupada (varias preguntas por archivo), "k" dice dónde está cada una:
  // [número de paquete, primer byte, longitud]. Lo escribe herramientas/empaquetar.js.
  const paquetes = {};
  (window.TS_PREGUNTAS || []).forEach(function (q) {
    cortes[q.id] = q.s || 0;
    if (q.k) paquetes[q.id] = q.k;
  });

  let ctx = null;
  let canalVoz = null, canalFx = null, canalMusica = null, canalGrabado = null;
  const prefs = { voz: true, efectos: true };

  // ---------- contexto ----------

  function disponible() {
    return !!(window.AudioContext || window.webkitAudioContext);
  }

  function crear() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      // Compresor suave: evita que voz, efectos y melodía saturen al coincidir.
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.knee.value = 12;
      comp.ratio.value = 3;
      comp.attack.value = 0.005;
      comp.release.value = 0.2;
      comp.connect(ctx.destination);
      canalVoz = ctx.createGain();
      canalFx = ctx.createGain();
      canalFx.gain.value = 0.9;
      // Las melodías pasan por un filtro que redondea las ondas más ásperas.
      const filtro = ctx.createBiquadFilter();
      filtro.type = 'lowpass';
      filtro.frequency.value = 3200;
      canalMusica = ctx.createGain();
      canalMusica.gain.value = 0.9;
      canalMusica.connect(filtro);
      filtro.connect(comp);
      // Las melodías grabadas ya vienen mezcladas: van directas, sin ese filtro.
      canalGrabado = ctx.createGain();
      canalGrabado.gain.value = 1;
      canalGrabado.connect(comp);
      canalVoz.connect(comp);
      canalFx.connect(comp);
    } catch (e) {
      ctx = null;
    }
    // Las sintonías grabadas se piden ya, para que estén listas cuando toquen.
    if (ctx) GRABADOS.forEach(function (n) { clip('x:' + n); });
    return ctx;
  }

  function sinError(promesa) {
    if (promesa && promesa.catch) promesa.catch(function () {});
  }

  // Hay que llamarla desde un toque del usuario: el navegador no deja sonar antes.
  function desbloquear() {
    const c = crear();
    if (c && c.state !== 'running') {
      try { sinError(c.resume()); } catch (e) { /* el navegador lo impide: se juega sin sonido */ }
    }
  }

  function activo() {
    return !!ctx && ctx.state === 'running';
  }

  function suspender() {
    if (ctx && ctx.state === 'running') {
      try { sinError(ctx.suspend()); } catch (e) { /* nada que hacer */ }
    }
  }

  // ---------- efectos ----------

  function nota(f, t, dur, o) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const vol = o.vol || 0.2;
    const subida = Math.min(0.012, dur * 0.3);
    const bajada = Math.max(subida, dur * (o.cola || 0.6));
    osc.type = o.tipo || 'sine';
    osc.frequency.setValueAtTime(f, t);
    if (o.hasta) osc.frequency.exponentialRampToValueAtTime(o.hasta, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + subida);
    g.gain.setValueAtTime(vol, t + bajada);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(o.canal || canalFx);
    osc.start(t);
    osc.stop(t + dur + 0.03);
    return osc;
  }

  function efecto(fn) {
    if (!activo() || !prefs.efectos) return;
    try { fn(ctx.currentTime + 0.01); } catch (e) { /* un efecto perdido no detiene el juego */ }
  }

  // Sintonías grabadas con instrumentos reales (audio/x/). Mientras no hayan cargado,
  // o si fallan, suena en su lugar el efecto sintetizado de siempre.
  const GRABADOS = ['entrada', 'fanfarria', 'acierto', 'fallo', 'listo', 'tension', 'redoble'];

  // Hace sonar la grabación si está lista. Devuelve lo que dura en ms, o 0 si no la hay.
  function grabado(nombre) {
    const buf = listos.get('x:' + nombre);
    if (!buf) return 0;
    const fuente = ctx.createBufferSource();
    fuente.buffer = buf;
    fuente.connect(canalFx);
    fuente.start();
    return Math.round(buf.duration * 1000);
  }

  // Redoble antes de descubrir la respuesta: un redoble de caja que acaba en un golpe.
  const REDOBLE_GOLPE_MS = 900;   // cuándo cae el golpe final, desde que empieza
  let redoble = null;

  function pararRedoble() {
    if (!redoble) return;
    const r = redoble;
    redoble = null;
    apagar(r, 0.06);
  }

  // Apaga enseguida, sin chasquido, algo que está sonando ({ fuente, gana }).
  function apagar(x, seg) {
    try {
      x.fuente.onended = null;
      // (en pausa el reloj del sonido está parado: se corta sin más)
      if (ctx.state !== 'running') { x.gana.disconnect(); x.fuente.stop(); return; }
      const ahora = ctx.currentTime;
      x.gana.gain.cancelScheduledValues(ahora);
      x.gana.gain.setValueAtTime(x.gana.gain.value, ahora);
      x.gana.gain.linearRampToValueAtTime(0.0001, ahora + seg);
      x.fuente.stop(ahora + seg + 0.02);
    } catch (e) { /* ya había terminado */ }
  }

  // Pone a sonar una grabación por su propio regulador de volumen, para poder apagarla.
  function sonar(nombre, volumen, desde) {
    const buf = listos.get('x:' + nombre);
    if (!buf || !activo() || !prefs.efectos) return null;
    try {
      const fuente = ctx.createBufferSource(), gana = ctx.createGain();
      fuente.buffer = buf;
      gana.gain.value = volumen;
      fuente.connect(gana);
      gana.connect(canalFx);
      fuente.start(0, Math.max(0, Math.min(desde || 0, buf.duration - 0.05)));
      return { fuente: fuente, gana: gana };
    } catch (e) {
      return null;
    }
  }

  // Música de tensión de la cuenta atrás. Dura TENSION_S segundos y está hecha para acabar justo
  // cuando la cuenta llega a cero: en una cuenta más corta se empieza más adelante. (Con el
  // reloj acelerado de las pruebas va igual de acelerada.)
  const TENSION_S = 15;
  const VOL_TENSION = 0.7;
  let tension = null;

  function pararTension() {
    if (!tension) return;
    const t = tension;
    tension = null;
    apagar(t, 0.14);
  }

  function empezarTension(segundos) {
    pararTension();
    const t = sonar('tension', VOL_TENSION, TENSION_S - segundos);
    if (!t) return false;
    try { t.fuente.playbackRate.value = VEL; } catch (e) { /* a su velocidad */ }
    t.fuente.onended = function () { if (tension === t) tension = null; };
    tension = t;
    return true;
  }

  const fx = {
    // Devuelve cuánto falta (ms) para el golpe final, o 0 si no hay redoble que tocar.
    redoble: function () {
      pararRedoble();
      const r = sonar('redoble', 1, 0);
      if (!r) return 0;
      r.fuente.onended = function () { if (redoble === r) redoble = null; };
      redoble = r;
      return REDOBLE_GOLPE_MS;
    },
    pararRedoble: pararRedoble,
    toque: function () {
      efecto(function (t) { nota(880, t, 0.05, { tipo: 'triangle', vol: 0.06 }); });
    },
    // Cada jugador tiene su propio tono al pulsar.
    pulsador: function (i) {
      efecto(function (t) {
        const f = 330 * Math.pow(2, (i * 2) / 12);
        nota(f, t, 0.09, { tipo: 'square', vol: 0.15 });
        nota(f * 1.5, t + 0.09, 0.24, { tipo: 'square', vol: 0.15 });
      });
    },
    acierto: function () {
      efecto(function (t) {
        if (grabado('acierto')) return;
        [523.25, 659.25, 783.99, 1046.5].forEach(function (f, k) {
          nota(f, t + k * 0.085, k === 3 ? 0.36 : 0.1, { tipo: 'triangle', vol: 0.2 });
        });
      });
    },
    fallo: function () {
      efecto(function (t) {
        if (grabado('fallo')) return;
        nota(196, t, 0.22, { tipo: 'sawtooth', vol: 0.13, hasta: 170 });
        nota(146.8, t + 0.24, 0.42, { tipo: 'sawtooth', vol: 0.13, hasta: 110 });
      });
    },
    tic: function (urgente) {
      efecto(function (t) {
        nota(urgente ? 1320 : 880, t, 0.045, { tipo: 'square', vol: urgente ? 0.085 : 0.045 });
      });
    },
    // Aviso de que los pulsadores ya están activos.
    listo: function () {
      efecto(function (t) {
        if (grabado('listo')) return;
        nota(1174.66, t, 0.09, { tipo: 'triangle', vol: 0.2 });
        nota(1567.98, t + 0.09, 0.2, { tipo: 'triangle', vol: 0.2 });
      });
    },
    // entrada y fanfarria devuelven cuánto conviene esperar (ms) antes de que hable el presentador.
    entrada: function () {
      let ms = 0;
      efecto(function (t) {
        ms = grabado('entrada');
        if (ms) return;
        [392, 523.25, 659.25].forEach(function (f, k) {
          nota(f, t + k * 0.07, 0.14, { tipo: 'triangle', vol: 0.14 });
        });
      });
      return ms ? Math.max(350, ms - 1300) : 350;
    },
    fanfarria: function () {
      let ms = 0;
      efecto(function (t) {
        ms = grabado('fanfarria');
        if (ms) return;
        const sec = [[392, 0.16], [523.25, 0.16], [659.25, 0.16], [783.99, 0.34], [659.25, 0.16], [783.99, 0.7]];
        let cuando = t;
        sec.forEach(function (par) {
          nota(par[0], cuando, par[1], { tipo: 'sawtooth', vol: 0.11, cola: 0.8 });
          nota(par[0] / 2, cuando, par[1], { tipo: 'triangle', vol: 0.12, cola: 0.8 });
          cuando += par[1];
        });
      });
      return ms ? Math.max(1500, ms - 3000) : 1500;
    },
  };

  // ---------- melodías ----------

  const SEMITONOS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  function frecuencia(nombre) {
    const m = /^([A-G])([#b]?)(-?\d)$/.exec(nombre);
    if (!m) return 0;
    const alteracion = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
    const midi = 12 * (parseInt(m[3], 10) + 1) + SEMITONOS[m[1]] + alteracion;
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  let melodia = null;

  function pararMelodia() {
    if (!melodia) return;
    const m = melodia;
    melodia = null;
    m.nodos.forEach(function (n) {
      try { n.onended = null; n.stop(); } catch (e) { /* ya había terminado */ }
    });
  }

  function sintetizar(m, alTerminar) {
    if (!m || !ctx || !m.notas) return false;
    try {
      const negra = 60 / m.tempo / VEL;
      const volumen = m.wave === 'triangle' ? 0.26 : 0.12;
      const nodos = [];
      const inicio = ctx.currentTime;
      let t = inicio + 0.08;
      m.notas.forEach(function (par) {
        const n = par[0];
        const dur = par[1] * negra;
        if (n !== 'REST') {
          const alta = Array.isArray(n) ? n[0] : n;
          const baja = Array.isArray(n) ? n[1] : null;
          const fa = frecuencia(alta);
          if (fa) nodos.push(nota(fa, t, dur * 0.96, { tipo: m.wave, vol: volumen, canal: canalMusica, cola: 0.75 }));
          const fb = baja ? frecuencia(baja) : 0;
          if (fb) nodos.push(nota(fb, t, dur, { tipo: 'triangle', vol: 0.15, canal: canalMusica, cola: 0.8 }));
        }
        t += dur;
      });
      // Marcador mudo: su final avisa de que la melodía ha terminado, y se
      // detiene con el contexto cuando el juego está en pausa.
      const fin = ctx.createOscillator();
      const mudo = ctx.createGain();
      mudo.gain.value = 0;
      fin.connect(mudo);
      mudo.connect(ctx.destination);
      fin.start();
      fin.stop(t + 0.2);
      nodos.push(fin);
      const yo = { nodos: nodos };
      melodia = yo;
      fin.onended = function () {
        if (melodia !== yo) return;
        melodia = null;
        if (alTerminar) alTerminar();
      };
      // Duración en milisegundos de juego, para que quien llama pueda poner una guardia.
      return Math.round((t - inicio) * 1000 * VEL);
    } catch (e) {
      pararMelodia();
      return false;
    }
  }

  // Las melodías son grabaciones con instrumentos reales (audio/m/<id>.mp3). Si la
  // grabación no llega a tiempo, suena una versión sencilla hecha con el sintetizador:
  // { tempo, wave, notas: [[nota | [nota, bajo] | 'REST', tiempos], ...] }.
  // Devuelve lo que dura en milisegundos, o false si no puede sonar. Suena
  // aunque los efectos estén apagados, porque la melodía es la pregunta.
  function tocarMelodia(m, alTerminar) {
    pararMelodia();
    if (!m || !ctx) return false;
    if (!m.d || !m.id) return sintetizar(m, alTerminar);
    const clave = 'm:' + m.id;
    const yo = { nodos: [] };
    melodia = yo;
    const sonar = function (buf) {
      if (melodia !== yo) return;            // la han parado mientras cargaba
      if (!buf) {
        melodia = null;
        if (sintetizar(m, alTerminar) === false && alTerminar) alTerminar();
        return;
      }
      try {
        const fuente = ctx.createBufferSource();
        fuente.buffer = buf;
        fuente.playbackRate.value = VEL;
        fuente.connect(canalGrabado);
        fuente.onended = function () {
          if (melodia !== yo) return;
          melodia = null;
          if (alTerminar) alTerminar();
        };
        yo.nodos.push(fuente);
        fuente.start();
      } catch (e) {
        melodia = null;
        if (alTerminar) alTerminar();
      }
    };
    const lista = listos.get(clave);
    if (lista) { sonar(lista); return Math.round(m.d * 1000); }
    conLimite(clip(clave), ESPERA_CLIP).then(sonar);
    return Math.round(m.d * 1000) + ESPERA_CLIP;
  }

  // ---------- voz ----------

  const brutos = new Map();   // url   -> Promise<ArrayBuffer|null>
  const clips = new Map();    // clave -> Promise<AudioBuffer|null>
  const listos = new Map();   // clave -> AudioBuffer de las melodías ya decodificadas
  let alFallar = null;
  let avisado = false;

  function descargar(url, reintento) {
    return fetch(url)
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.arrayBuffer();
      })
      .catch(function () {
        if (reintento) return null;
        return new Promise(function (res) { setTimeout(res, 700); })
          .then(function () { return descargar(url, true); });
      });
  }

  function bruto(url) {
    if (!brutos.has(url)) {
      brutos.set(url, descargar(url, false).then(function (b) {
        if (!b) {
          brutos.delete(url);   // se volverá a intentar la próxima vez
          if (!avisado && alFallar) { avisado = true; alFallar(); }
        }
        return b;
      }));
    }
    return brutos.get(url);
  }

  function decodificar(trozo) {
    return new Promise(function (res) {
      if (!ctx || !trozo || !trozo.byteLength) { res(null); return; }
      let hecho = false;
      const fin = function (b) { if (!hecho) { hecho = true; res(b || null); } };
      try {
        const p = ctx.decodeAudioData(trozo, fin, function () { fin(null); });
        if (p && p.then) p.then(fin, function () { fin(null); });
      } catch (e) {
        fin(null);
      }
    });
  }

  function urlDe(clave) {
    if (clave[0] === 'm' || clave[0] === 'x') return RUTA + clave[0] + '/' + clave.slice(2) + '.mp3';
    if (clave[0] === 'f') return RUTA + 'frases.mp3';
    const k = paquetes[clave.slice(2)];
    return k ? RUTA + 'k/' + k[0] + '.mp3' : RUTA + 'q/' + clave.slice(2) + '.mp3';
  }

  // Claves: 'f:<frase>', 'p:<id de pregunta>', 'r:<id de pregunta>', 'm:<id de melodía>', 'x:<sintonía>'.
  function clip(clave) {
    if (clips.has(clave)) return clips.get(clave);
    const tipo = clave[0];
    const id = clave.slice(2);
    let p;
    if (tipo === 'f') {
      const tramo = FRASES[id];
      p = !tramo ? Promise.resolve(null) : bruto(urlDe(clave)).then(function (b) {
        return b ? decodificar(b.slice(tramo[0], tramo[1])) : null;
      });
    } else if (tipo === 'x') {
      // Sintonías: si no cargan no se avisa de nada, porque hay efecto de reserva.
      p = descargar(urlDe(clave), false).then(function (b) {
        return b ? decodificar(b) : null;
      }).then(function (buf) {
        if (buf) listos.set(clave, buf);
        return buf;
      });
    } else if (tipo === 'm') {
      p = bruto(urlDe(clave)).then(function (b) {
        return b ? decodificar(b.slice(0)) : null;
      }).then(function (buf) {
        if (buf && clips.get(clave) === p) listos.set(clave, buf);
        return buf;
      });
    } else {
      const corte = cortes[id] || 0;
      const k = paquetes[id];
      p = bruto(urlDe(clave)).then(function (b) {
        if (!b) return null;
        const de = k ? k[1] : 0;
        const hasta = k ? k[1] + k[2] : b.byteLength;
        return decodificar(tipo === 'p' ? b.slice(de, de + corte) : b.slice(de + corte, hasta));
      });
    }
    p = p.then(function (buf) {
      if (!buf && clips.get(clave) === p) clips.delete(clave);   // permite reintentar
      return buf;
    });
    clips.set(clave, p);
    return p;
  }

  // Adelanta la descarga (y la decodificación, si ya hay contexto de audio).
  function precargar(claves) {
    claves.forEach(function (clave) {
      if (ctx) clip(clave); else bruto(urlDe(clave));
    });
  }

  // Libera lo que ocupa una pregunta que ya no va a sonar.
  function soltar(id, melodiaId) {
    clips.delete('p:' + id);
    clips.delete('r:' + id);
    brutos.delete(urlDe('p:' + id));
    if (melodiaId) {
      clips.delete('m:' + melodiaId);
      listos.delete('m:' + melodiaId);
      brutos.delete(RUTA + 'm/' + melodiaId + '.mp3');
    }
  }

  function conLimite(promesa, ms) {
    return new Promise(function (res) {
      const reloj = setTimeout(function () { res(null); }, ms / VEL);
      promesa.then(function (v) { clearTimeout(reloj); res(v); });
    });
  }

  let turno = 0;
  let sonando = null;   // { fuente, guardia }

  function callar() {
    turno++;
    if (!sonando) return;
    const s = sonando;
    sonando = null;
    if (s.guardia) s.guardia.cancelar();
    try { s.fuente.onended = null; s.fuente.stop(); } catch (e) { /* ya había terminado */ }
  }

  function hayVoz() {
    return prefs.voz && !!ctx;
  }

  // Dice una lista de clips seguidos y avisa al terminar. Si un clip no está
  // disponible se lo salta: el juego nunca se queda esperando a la voz.
  function decir(claves, alTerminar) {
    callar();
    const mio = turno;
    let i = 0;
    const fin = function () { if (mio === turno && alTerminar) alTerminar(); };
    if (!hayVoz()) { T.despues(0, fin); return; }

    const siguiente = function () {
      if (mio !== turno) return;
      if (i >= claves.length) { fin(); return; }
      const clave = claves[i++];
      conLimite(clip(clave), ESPERA_CLIP).then(function (buf) {
        if (mio !== turno) return;
        if (!buf) { siguiente(); return; }
        let fuente;
        try {
          fuente = ctx.createBufferSource();
          fuente.buffer = buf;
          fuente.playbackRate.value = VEL;
          fuente.connect(canalVoz);
        } catch (e) {
          siguiente();
          return;
        }
        const yo = { fuente: fuente, guardia: null };
        let hecho = false;
        const seguir = function () {
          if (hecho) return;
          hecho = true;
          if (yo.guardia) yo.guardia.cancelar();
          if (sonando === yo) sonando = null;
          if (mio === turno) T.despues(PAUSA_ENTRE_CLIPS, siguiente);
        };
        fuente.onended = seguir;
        // Por si el navegador no deja sonar o no avisa del final: el juego sigue.
        yo.guardia = T.despues(buf.duration * 1000 + 1500, function () {
          try { fuente.onended = null; fuente.stop(); } catch (e) { /* no llegó a empezar */ }
          seguir();
        });
        sonando = yo;
        try { fuente.start(); } catch (e) { seguir(); }
      });
    };
    siguiente();
  }

  window.TSSonido = {
    disponible: disponible,
    desbloquear: desbloquear,
    activo: activo,
    suspender: suspender,
    reanudar: desbloquear,
    prefs: prefs,
    fx: fx,
    tension: { empezar: empezarTension, parar: pararTension, sonando: function () { return !!tension; } },
    tocarMelodia: tocarMelodia,
    pararMelodia: pararMelodia,
    decir: decir,
    callar: callar,
    hayVoz: hayVoz,
    precargar: precargar,
    soltar: soltar,
    alFallarCarga: function (fn) { alFallar = fn; },
    rearmarAviso: function () { avisado = false; },
  };
})();
