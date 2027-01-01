// Canciones de ¿Te suena?: el fragmento de 30 segundos que Apple Music ofrece de cada canción.
//
// En el juego no hay música guardada. De cada canción solo se conoce el número de su pista en
// el catálogo de Apple (campo "ap" de la pregunta). Cuando toca, se le pregunta a Apple dónde
// está el fragmento y se reproduce desde sus servidores, sin descargarlo ni copiarlo aquí.
//
// Suena en un elemento <audio> normal y no por el contexto de audio del resto del juego,
// porque así no hace falta permiso para leer el archivo desde otra web.
(function () {
  'use strict';

  const VEL = (window.TSTiempo && window.TSTiempo.VEL) || 1;
  const CONSULTA = 'https://itunes.apple.com/lookup';
  const PAIS = 'es';
  const LOTE = 40;                // pistas por consulta
  const ESPERA_FICHA = 3500;      // ms máximos esperando cada respuesta de Apple (hay dos intentos)
  const ESPERA_SONIDO = 8000;     // ms máximos, después, hasta que empieza a sonar
  const DESCANSO = 15000;         // tras un fallo de Apple, ms sin volver a preguntarle por su cuenta
  const DURACION = 30000;         // lo que dura un fragmento
  const VOLUMEN = 0.85;
  const RITMO = Math.min(VEL, 16);   // (las pruebas van aceleradas)

  const real = function (ms) { return Math.max(60, ms / VEL); };

  const fichas = new Map();    // pista -> { url, enlace }, o null si Apple no tiene fragmento
  const pedidas = new Map();   // pista -> Promise de la consulta en curso
  let audio = null;            // el elemento que suena
  let previa = null;           // otro, mudo, que va descargando la canción siguiente
  let actual = null;           // la canción que suena o se está cargando
  let abierto = false;         // ¿se ha tocado ya el elemento desde un toque del usuario?
  let silencio = '';
  let ultimoFallo = 0;         // cuándo falló la última consulta a Apple (0: la última fue bien)

  let puede = null;            // ¿sabe este navegador reproducir los fragmentos? (se mira una vez)

  function disponible() {
    if (puede === null) {
      puede = false;
      try {
        if (typeof window.Audio === 'function') {
          const a = new window.Audio();
          puede = !!(a.canPlayType('audio/mp4; codecs="mp4a.40.2"') || a.canPlayType('audio/aac'));
        }
      } catch (e) { /* sin audio: no hay canciones */ }
    }
    return puede;
  }

  // Solo se aceptan direcciones seguras de Apple.
  function deApple(u) {
    try {
      const x = new URL(String(u));
      return x.protocol === 'https:' && /(^|\.)(apple\.com|mzstatic\.com)$/.test(x.hostname) ? x.href : '';
    } catch (e) {
      return '';
    }
  }

  // ---------- consulta a Apple ----------

  let nGuion = 0;

  // Apple no siempre deja leer su respuesta desde otra web. Para eso ofrece esta otra vía:
  // la respuesta llega como un guion que llama a la función que se le diga.
  function porGuion(url) {
    return new Promise(function (res) {
      const nombre = 'tsCancion' + (++nGuion);
      const guion = document.createElement('script');
      let hecho = false;
      const borrar = function () { try { delete window[nombre]; } catch (e) { window[nombre] = undefined; } };
      const fin = function (d, tarde) {
        if (hecho) return;
        hecho = true;
        clearTimeout(t);
        // Si la respuesta llega cuando ya no se espera, que encuentre a quién llamar y no dé error.
        if (tarde) window[nombre] = borrar; else borrar();
        guion.remove();
        res(d && typeof d === 'object' ? d : null);
      };
      const t = setTimeout(function () { fin(null, true); }, real(ESPERA_FICHA));
      window[nombre] = function (d) { fin(d, false); };
      guion.onerror = function () { fin(null, false); };
      guion.referrerPolicy = 'no-referrer';
      guion.src = url + '&callback=' + nombre;
      document.head.appendChild(guion);
    });
  }

  function pedir(url) {
    const directo = new Promise(function (res, rej) {
      if (!window.fetch) { rej(new Error('sin fetch')); return; }
      const corte = window.AbortController ? new AbortController() : null;
      const t = setTimeout(function () {
        if (corte) corte.abort();
        rej(new Error('tarda demasiado'));
      }, real(ESPERA_FICHA));
      const opciones = { referrerPolicy: 'no-referrer', credentials: 'omit' };
      if (corte) opciones.signal = corte.signal;
      fetch(url, opciones)
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        })
        .then(function (d) { clearTimeout(t); res(d); }, function (e) { clearTimeout(t); rej(e); });
    });
    return directo.catch(function () { return porGuion(url); });
  }

  // Averigua dónde está el fragmento de cada pista. La promesa se cumple cuando se sabe algo
  // de todas (o cuando Apple no contesta): nunca falla. Si Apple acaba de fallar no se le vuelve
  // a preguntar enseguida, para no parar la partida en cada canción, salvo que se insista.
  function resolver(ids, insistir) {
    const faltan = [];
    const descansa = !insistir && ultimoFallo > 0 && performance.now() - ultimoFallo < real(DESCANSO);
    (ids || []).forEach(function (id) {
      if (descansa) return;
      if (Number.isInteger(id) && id > 0 && !fichas.has(id) && !pedidas.has(id) && faltan.indexOf(id) < 0) faltan.push(id);
    });
    for (let i = 0; i < faltan.length; i += LOTE) {
      const lote = faltan.slice(i, i + LOTE);
      const soltar = function () { lote.forEach(function (id) { pedidas.delete(id); }); };
      const p = pedir(CONSULTA + '?id=' + lote.join(',') + '&country=' + PAIS).then(function (d) {
        soltar();
        if (!d || !Array.isArray(d.results)) {           // sin respuesta: se volverá a preguntar
          ultimoFallo = performance.now();
          return;
        }
        ultimoFallo = 0;
        d.results.forEach(function (r) {
          if (!r || lote.indexOf(r.trackId) < 0) return;
          const url = deApple(r.previewUrl);
          if (url) fichas.set(r.trackId, { url: url, enlace: deApple(r.trackViewUrl) });
        });
        // Apple ha contestado: la que no venga es que ya no tiene fragmento.
        lote.forEach(function (id) { if (!fichas.has(id)) fichas.set(id, null); });
      }, soltar);
      lote.forEach(function (id) { pedidas.set(id, p); });
    }
    const esperas = [];
    (ids || []).forEach(function (id) { if (pedidas.has(id)) esperas.push(pedidas.get(id)); });
    return Promise.all(esperas).then(function () {});
  }

  // ---------- reproducción ----------

  // Un instante de silencio, para estrenar el elemento de audio desde un toque del usuario.
  function crearSilencio() {
    const n = 800, b = new Uint8Array(44 + n), v = new DataView(b.buffer);
    const letras = function (pos, s) { for (let i = 0; i < s.length; i++) b[pos + i] = s.charCodeAt(i); };
    letras(0, 'RIFF'); v.setUint32(4, 36 + n, true); letras(8, 'WAVEfmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
    letras(36, 'data'); v.setUint32(40, n, true);
    b.fill(128, 44);
    return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
  }

  function crear() {
    if (audio || !disponible()) return audio;
    try {
      audio = new window.Audio();
      audio.preload = 'auto';
    } catch (e) {
      audio = null;
    }
    return audio;
  }

  // Hay que llamarla desde un toque del usuario. En el iPhone un elemento de audio solo puede
  // sonar más tarde por su cuenta si antes ha sonado, aunque sea un instante, con un toque.
  function desbloquear() {
    if (abierto || actual) return;
    const a = crear();
    if (!a) return;
    abierto = true;
    try {
      if (!silencio) silencio = crearSilencio();
      a.src = silencio;
      const p = a.play();
      if (p && p.catch) p.catch(function () { if (!actual) abierto = false; });
    } catch (e) {
      abierto = false;
    }
  }

  function parar() {
    const yo = actual;
    if (!yo) return;
    actual = null;
    clearTimeout(yo.limite);
    try { audio.pause(); } catch (e) { /* ya estaba parada */ }
  }

  function vigilar(yo) {
    clearTimeout(yo.limite);
    yo.limite = setTimeout(function () { yo.fallar('sin'); }, real(ESPERA_FICHA * 2 + ESPERA_SONIDO));
  }

  function arrancar(yo) {
    const a = audio;
    a.onplaying = function () {
      if (actual !== yo || yo.empezada) return;
      yo.empezada = true;
      clearTimeout(yo.limite);
      if (yo.o.alEmpezar) yo.o.alEmpezar();
    };
    a.onended = function () {
      if (actual !== yo) return;
      actual = null;
      clearTimeout(yo.limite);
      if (yo.o.alTerminar) yo.o.alTerminar();
    };
    a.onerror = function () { yo.fallar('sin'); };
    try {
      if (a.getAttribute('src') !== yo.url || a.error) a.src = yo.url; else a.currentTime = 0;
      a.volume = VOLUMEN;
      a.defaultPlaybackRate = RITMO;
      a.playbackRate = RITMO;
      const p = a.play();
      if (p && p.catch) {
        p.catch(function (e) {
          if (actual !== yo || yo.empezada) return;
          if (e && e.name === 'AbortError') return;     // la han parado mientras cargaba
          // El navegador no deja que suene sola: hará falta un toque («Oír otra vez»).
          yo.fallar(e && e.name === 'NotAllowedError' ? 'bloqueo' : 'sin');
        });
      }
    } catch (e) {
      yo.fallar('sin');
    }
  }

  // Hace sonar el fragmento de una pista. Avisa con o.alEmpezar cuando de verdad suena, con
  // o.alTerminar cuando acaba y con o.alFallar(motivo) si no puede: 'sin' (no hay fragmento o
  // no hay conexión con Apple) o 'bloqueo' (el navegador exige un toque). Devuelve lo máximo
  // que puede tardar todo, en milisegundos. Con o.insistir se pregunta a Apple aunque acabe de fallar.
  function tocar(id, o) {
    parar();
    const yo = { id: id, o: o || {}, url: '', lista: false, empezada: false, pausada: false, limite: 0 };
    yo.fallar = function (motivo) {
      if (actual !== yo) return;
      parar();
      if (yo.o.alFallar) yo.o.alFallar(motivo);
    };
    actual = yo;
    if (!crear()) {
      setTimeout(function () { yo.fallar('sin'); }, 0);
      return ESPERA_FICHA;
    }
    vigilar(yo);
    resolver([id], yo.o.insistir === true).then(function () {
      if (actual !== yo) return;
      const f = fichas.get(id);
      if (!f) { yo.fallar('sin'); return; }
      yo.url = f.url;
      yo.lista = true;
      if (!yo.pausada) arrancar(yo);
    });
    return DURACION + ESPERA_FICHA * 2 + ESPERA_SONIDO;
  }

  function pausar() {
    const yo = actual;
    if (!yo || yo.pausada) return;
    yo.pausada = true;
    clearTimeout(yo.limite);
    if (yo.lista) { try { audio.pause(); } catch (e) { /* nada que parar */ } }
  }

  function reanudar() {
    const yo = actual;
    if (!yo || !yo.pausada) return;
    yo.pausada = false;
    if (!yo.empezada) {
      vigilar(yo);
      if (yo.lista) arrancar(yo);
      return;
    }
    try {
      const p = audio.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) { /* seguirá la cuenta atrás sin música */ }
  }

  // Va pidiendo la canción siguiente para que empiece a sonar sin esperas.
  function preparar(ids) {
    const lista = (ids || []).filter(function (id) { return Number.isInteger(id) && id > 0; });
    if (!lista.length || !disponible()) return;
    resolver(lista).then(function () {
      const f = fichas.get(lista[0]);
      if (!f) return;
      try {
        if (!previa) {
          previa = new window.Audio();
          previa.preload = 'auto';
          previa.muted = true;
        }
        if (previa.getAttribute('src') !== f.url) previa.src = f.url;
      } catch (e) { /* se cargará cuando toque */ }
    });
  }

  window.TSCanciones = {
    disponible: disponible,
    desbloquear: desbloquear,
    resolver: resolver,
    preparar: preparar,
    tocar: tocar,
    parar: parar,
    pausar: pausar,
    reanudar: reanudar,
    // ¿Se sabe que esta pista tiene fragmento?
    lista: function (id) { return !!fichas.get(id); },
    // ¿Ha dicho Apple que no lo tiene?
    falta: function (id) { return fichas.get(id) === null; },
    // La página de la canción en Apple Music.
    enlace: function (id) { const f = fichas.get(id); return f ? f.enlace : ''; },
    // (para las pruebas)
    estado: function () {
      return {
        pista: actual ? actual.id : null,
        empezada: !!actual && actual.empezada,
        pausada: !!actual && actual.pausada,
        enPausa: !audio || audio.paused,
        segundo: audio ? audio.currentTime : 0,
        conocidas: fichas.size,
      };
    },
  };
})();
