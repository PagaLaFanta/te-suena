// Sala en red: conecta en directo las páginas de este juego que estén
// abiertas a la vez en varios móviles.
//
// Cada página publica su estado completo (su «presencia») y ve el de las
// demás. No se guarda nada: el móvil que lleva la partida decide y los demás
// solo dicen qué color llevan y cuándo pulsan.
//
// Hay dos formas de conectar, con la misma interfaz:
//   - Dentro de Claude: la sala («room») de la propia plataforma.
//   - Como web normal: servidores MQTT públicos. Se usan varios a la vez y se
//     toma lo más reciente que llegue por cualquiera, de modo que si uno
//     falla la partida sigue por los otros. Son servicios gratuitos y
//     abiertos: lo que se envía (nombres y puntos) no es privado.
(function () {
  'use strict';

  const PRUEBA = window.TS_PRUEBA || null;
  // Tres servidores de operadores distintos, comprobados con herramientas/comprobar-en-vivo.js.
  // El de shiftr.io exige el usuario público «public».
  const SERVIDORES = ((PRUEBA && PRUEBA.servidores) || [
    { url: 'wss://broker.hivemq.com:8884/mqtt' },
    { url: 'wss://broker.emqx.io:8084/mqtt' },
    { url: 'wss://public.cloud.shiftr.io', usuario: 'public', clave: 'public' },
  ]).map(function (s) { return typeof s === 'string' ? { url: s } : s; });
  const RAIZ = 'tesuena/1/';
  // No todos los servidores guardan el último estado para quien llega después,
  // así que cada página repite el suyo a menudo.
  const LATIDO_MS = 4000;        // cada cuánto repite su estado cada página
  const CADUCA_MS = 20000;       // sin noticias en este tiempo, esa página se da por ida
  const CADUCA_GUARDADO_MS = 9000;    // un estado guardado en el servidor vale menos: puede ser de alguien que ya no está
  const GRACIA_MS = 1500;        // margen ante un corte breve antes de dar a alguien por ido

  function enClaude() {
    return !!(window.claude && typeof window.claude.use === 'function');
  }

  function clave(largo) {
    let s = '';
    while (s.length < largo) s += Math.random().toString(36).slice(2);
    return s.slice(0, largo);
  }

  const guiones = {};

  function cargarGuion(src) {
    if (!guiones[src]) {
      guiones[src] = new Promise(function (resolver, rechazar) {
        const s = document.createElement('script');
        s.src = src;
        s.onload = function () { resolver(); };
        s.onerror = function () { delete guiones[src]; rechazar(new Error('no carga ' + src)); };
        document.head.appendChild(s);
      });
    }
    return guiones[src];
  }

  // Lo común a las dos formas de conectar: oyentes y estado de la conexión.
  function base(tipo, codigo) {
    const oyentes = [];
    const oyentesEstado = [];
    const c = {
      tipo: tipo,
      codigo: codigo,
      _pares: [],
      _estado: 'conectando',   // conectando | conectado | no
      alCambiar: function (fn) { oyentes.push(fn); fn(c._pares); },
      alEstado: function (fn) { oyentesEstado.push(fn); fn(c._estado); },
      estado: function () { return c._estado; },
      _avisar: function () {
        oyentes.forEach(function (fn) {
          try { fn(c._pares); } catch (e) { /* un oyente roto no detiene a los demás */ }
        });
      },
      _ponerEstado: function (e) {
        if (e === c._estado) return;
        c._estado = e;
        c._avisarDetalle();
      },
      // Repite el estado a los oyentes (también cuando cambia cuántos servidores responden).
      _avisarDetalle: function () {
        oyentesEstado.forEach(function (fn) {
          try { fn(c._estado); } catch (err) { /* igual */ }
        });
      },
      detalle: function () { return null; },
    };
    return c;
  }

  // ---------- dentro de Claude ----------

  let canalClaude = null;

  function abrirClaude() {
    if (canalClaude) return canalClaude;
    const c = base('claude', '');
    let sala = null;
    let pendiente;   // lo último que se quiso publicar antes de tener sala

    const leer = function (lista) {
      c._pares = [];
      (lista || []).forEach(function (p) {
        if (!p || p.kind === 'agent' || typeof p.peer !== 'string') return;
        const datos = p.presence && p.presence.ts;
        c._pares.push({ id: p.peer, yo: !!(p.isMe && p.sameTab), datos: datos && typeof datos === 'object' ? datos : null });
      });
    };
    const enviar = function (datos) {
      try {
        const p = sala.presence({ ts: datos });
        if (p && p.catch) p.catch(function () {});
      } catch (e) { /* se reintenta con el siguiente cambio */ }
    };

    c.publicar = function (datos) {
      if (c._estado === 'no') return;
      if (!sala) { pendiente = datos; return; }
      enviar(datos);
    };
    c.yo = function () {
      for (let i = 0; i < c._pares.length; i++) if (c._pares[i].yo) return c._pares[i].id;
      return null;
    };
    c.cerrar = function () { c.publicar(null); };   // la sala de Claude no se abandona: solo se retira el estado

    Promise.resolve()
      .then(function () { return window.claude.use('room'); })
      .then(function (s) {
        if (!s) { c._ponerEstado('no'); return; }
        sala = s;
        s.onPeers(function (cambio) {
          leer(cambio && cambio.peers);
          c._avisar();
        }, function () {
          // Error definitivo: esta página ya no puede usar la sala.
          c._pares = [];
          c._ponerEstado('no');
          c._avisar();
        });
        if (pendiente !== undefined) enviar(pendiente);
        c._ponerEstado('conectado');
      })
      .catch(function () { c._ponerEstado('no'); });

    canalClaude = c;
    return c;
  }

  // ---------- como web normal ----------

  function abrirWeb(codigo) {
    const c = base('web', codigo);
    const yo = clave(10);
    const tema = RAIZ + codigo + '/';
    const otros = new Map();   // id -> { n, datos, limite, en: servidores por los que se le oye }
    const clientes = [];
    let mio = null;
    let n = 0;
    let cerrado = false;
    let relojLatido = 0, relojLimpieza = 0;

    const listar = function () {
      c._pares = [{ id: yo, yo: true, datos: mio }];
      otros.forEach(function (o, id) { c._pares.push({ id: id, yo: false, datos: o.datos }); });
    };
    listar();

    const carga = function () {
      return mio === null ? '' : JSON.stringify({ n: n, d: mio });
    };
    const enviar = function (cliente) {
      if (!cliente.connected) return;
      try { cliente.publish(tema + yo, carga(), { qos: 1, retain: true }); } catch (e) { /* llegará con el siguiente latido */ }
    };
    const revisarEstado = function () {
      if (cerrado) return;
      c._ponerEstado(clientes.some(function (x) { return x.connected; }) ? 'conectado' : 'conectando');
    };

    const recibir = function (i, asunto, contenido, paquete) {
      if (cerrado || asunto.slice(0, tema.length) !== tema) return;
      const id = asunto.slice(tema.length);
      if (!id || id === yo || id.length > 24 || id.indexOf('/') >= 0) return;
      const texto = contenido ? contenido.toString() : '';
      let o = otros.get(id);
      const ahora = Date.now();
      if (!texto) {
        // Esa página se ha despedido de este servidor (o se le ha caído la conexión).
        if (o) {
          o.en.delete(i);
          if (!o.en.size) o.limite = Math.min(o.limite, ahora + GRACIA_MS);
        }
        return;
      }
      let m;
      try { m = JSON.parse(texto); } catch (e) { return; }
      if (!m || typeof m !== 'object' || !Number.isFinite(m.n)) return;
      const guardado = !!(paquete && paquete.retain);
      if (!o) {
        o = { n: -1, datos: null, limite: 0, en: new Set() };
        otros.set(id, o);
      }
      o.en.add(i);
      if (guardado) o.limite = Math.max(o.limite, ahora + CADUCA_GUARDADO_MS);
      else o.limite = ahora + CADUCA_MS;
      if (m.n > o.n) {
        o.n = m.n;
        o.datos = m.d && typeof m.d === 'object' ? m.d : null;
        listar();
        c._avisar();
      }
    };

    const limpiar = function () {
      const ahora = Date.now();
      let cambio = false;
      otros.forEach(function (o, id) {
        if (o.limite < ahora) { otros.delete(id); cambio = true; }
      });
      if (cambio) { listar(); c._avisar(); }
    };

    c.publicar = function (datos) {
      if (cerrado) return;
      mio = datos && typeof datos === 'object' ? datos : null;
      n++;
      listar();
      clientes.forEach(enviar);
    };
    c.yo = function () { return yo; };
    // Cuántos servidores responden ahora mismo, para mostrarlo y para diagnosticar.
    c.detalle = function () {
      return { conectados: clientes.filter(function (x) { return x.connected; }).length, total: SERVIDORES.length };
    };
    c.cerrar = function () {
      if (cerrado) return;
      cerrado = true;
      clearInterval(relojLatido);
      clearInterval(relojLimpieza);
      window.removeEventListener('pagehide', despedida);
      mio = null;
      clientes.forEach(function (cliente) {
        try {
          if (cliente.connected) cliente.publish(tema + yo, '', { qos: 1, retain: true }, function () { cliente.end(true); });
          setTimeout(function () { try { cliente.end(true); } catch (e) { /* ya cerrado */ } }, 1200);
        } catch (e) { /* ya cerrado */ }
      });
    };
    // Al cerrar la pestaña se intenta avisar; si no da tiempo, el servidor lo hace por nosotros.
    const despedida = function () {
      clientes.forEach(function (cliente) {
        try { if (cliente.connected) cliente.publish(tema + yo, '', { qos: 0, retain: true }); } catch (e) { /* sin tiempo */ }
      });
    };
    window.addEventListener('pagehide', despedida);

    if (!('WebSocket' in window)) {
      c._estado = 'no';
      return c;
    }

    cargarGuion('vendor/mqtt.min.js').then(function () {
      if (cerrado) return;
      SERVIDORES.forEach(function (servidor, i) {
        let cliente;
        try {
          cliente = window.mqtt.connect(servidor.url, {
            clientId: 'ts' + yo + i,
            username: servidor.usuario,
            password: servidor.clave,
            clean: true,
            keepalive: 15,
            reconnectPeriod: 2500,
            connectTimeout: 9000,
            resubscribe: true,
            // Si esta página desaparece sin despedirse, el servidor borra su estado.
            will: { topic: tema + yo, payload: '', qos: 1, retain: true },
          });
        } catch (e) {
          return;
        }
        clientes.push(cliente);
        cliente.on('connect', function () {
          if (cerrado) return;
          cliente.subscribe(tema + '+', { qos: 1 });
          enviar(cliente);
          revisarEstado();
          c._avisarDetalle();
        });
        cliente.on('message', function (asunto, contenido, paquete) { recibir(i, asunto, contenido, paquete); });
        cliente.on('close', function () { revisarEstado(); c._avisarDetalle(); });
        cliente.on('error', function () { /* mqtt.js reintenta solo */ });
      });
      if (!clientes.length) { c._ponerEstado('no'); return; }
      relojLatido = setInterval(function () { if (mio !== null) clientes.forEach(enviar); }, LATIDO_MS);
      relojLimpieza = setInterval(limpiar, 500);
    }, function () {
      if (!cerrado) c._ponerEstado('no');
    });

    return c;
  }

  let ultimo = null;

  window.TSRed = {
    enClaude: enClaude,
    // Abre la sala. Dentro de Claude hay una sola para todos; como web, una por código.
    abrir: function (codigo) {
      ultimo = enClaude() ? abrirClaude() : abrirWeb(String(codigo || ''));
      return ultimo;
    },
    // La conexión abierta ahora mismo (para pruebas y depuración).
    actual: function () { return ultimo; },
  };
})();
