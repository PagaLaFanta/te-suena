// ¿Te suena? — lógica de la partida e interfaz.
//
// Una partida se planifica entera al empezar (qué pregunta toca en cada
// ronda y cuáles son duelos o retos). Así se puede guardar, recuperar tras
// recargar la página y adelantar la descarga de la voz de la ronda siguiente.
(function () {
  'use strict';

  const S = window.TSSonido;
  const T = window.TSTiempo;
  const PREGUNTAS = window.TS_PREGUNTAS || [];
  // (una pregunta sin nivel se toma por fácil o media, según su dificultad de antes)
  PREGUNTAS.forEach(function (q) { if (!q.n) q.n = q.d === 'familiar' ? 1 : 2; });
  const CATEGORIAS = window.TS_CATEGORIAS || [];
  const MELODIAS = window.TS_MELODIAS || {};
  const F = window.TSFotos || null;       // las fotos del tema «Fotos»
  const C = window.TSCanciones || null;   // fragmentos de canciones, que se piden a Apple Music

  const COLORES = [
    { id: 'amarillo', nombre: 'Amarillo', css: '#f5d90a', tinta: '#2b2200' },
    { id: 'verde', nombre: 'Verde', css: '#22c55e', tinta: '#03260f' },
    { id: 'azul', nombre: 'Azul', css: '#4f8ff7', tinta: '#06173a' },
    { id: 'rojo', nombre: 'Rojo', css: '#f25757', tinta: '#3a0606' },
    { id: 'morado', nombre: 'Morado', css: '#b06cf8', tinta: '#22073f' },
    { id: 'naranja', nombre: 'Naranja', css: '#ff9838', tinta: '#3a1a00' },
    { id: 'rosa', nombre: 'Rosa', css: '#ff8fd0', tinta: '#3f0626' },
    { id: 'turquesa', nombre: 'Turquesa', css: '#2fd6cb', tinta: '#032f2c' },
  ];

  // Modo por equipos: dos, con nombre fijo para que el presentador pueda nombrarlos.
  const EQUIPOS = [
    { id: 'sol', nombre: 'Sol', css: '#ffd98a',
      icono: '<svg class="icono-equipo" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.7"/><path class="rayos" d="M12 1.9v3M12 19.1v3M1.9 12h3M19.1 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1"/></svg>' },
    { id: 'luna', nombre: 'Luna', css: '#c3ceff',
      icono: '<svg class="icono-equipo" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.6 14.4A9 9 0 0 1 9.6 3.4a9 9 0 1 0 11 11z"/></svg>' },
  ];

  const PUNTOS_ACIERTO = 100;
  const PUNTOS_FALLO = -100;
  const RACHA_MINIMA = 3;       // desde el tercer acierto seguido hay premio
  const BONUS_RACHA = 50;
  const CADA_DUELO = 4;         // una de cada cuatro preguntas es un duelo
  const CADA_RETO = 5;          // una de cada cinco, un reto
  // En el último cuarto de la partida (tres preguntas como mínimo) no hay duelos
  // ni retos: ahí decidirían el resultado a favor de quien le toque.
  const TRAMO_FINAL = 0.25;
  const TRAMO_FINAL_MIN = 3;
  const SEG_PULSAR = 15;
  const SEG_RESPONDER = 10;
  // Los premios, como se le dicen a cada uno en su móvil: «Te llevas el premio …».
  const PREMIOS_MANDO = [['rapido', 'al más rápido'], ['racha', 'a la mejor racha'], ['experto', ''], ['nervioso', 'al pulsador nervioso'],
    ['prudente', 'a quien menos se arriesga'], ['punteria', 'a la mejor puntería'], ['fallon', 'al más fallón']];
  const MAX_PREMIOS = 5;        // con menos premios que estos, se da también el de la mejor puntería
  const SEG_VOTAR = 15;         // lo que tienen los demás para elegir el tema de un reto
  const OPCIONES_RETO = 3;      // temas entre los que eligen
  const RESERVAS = 6;           // canciones de repuesto que se piden por si alguna de la partida falla
  const MAX_CAMBIOS_CANCION = 2;   // tras cambiar de canción estas veces en una ronda, va una pregunta de otro tema
  const PARTE_ARTISTA = 1 / 3;  // de las canciones, cuántas preguntan quién la canta en vez del título
  const MAX_DESEMPATES = 3;     // preguntas de desempate, como mucho; si sigue el empate, se queda en empate
  const PREGUNTA_ARTISTA = '¿Quién la canta?';
  const ARMADO_MS = 700;        // los pulsadores ignoran toques al aparecer la pregunta
  const FOTO_MS = 12000;        // lo que tarda una foto en verse nítida
  const FOTO_PASO_MS = 100;     // cada cuánto se aclara un poco
  const FOTO_ESPERA_MS = 6000;  // lo que se espera a que cargue una foto antes de cambiar de pregunta
  const FOTO_MOVILES_MS = 2500; // lo más que se espera a que los móviles tengan cargada la foto
  // Con móviles, para que nadie pulse con ventaja (tampoco quien lleva la partida):
  const RETARDO_SUPUESTO_MS = 300;   // ida y vuelta con un móvil del que aún no hay medida
  const RETARDO_MAX_MS = 1500;       // a un móvil con peor conexión que esto no se le espera más
  const ADELANTO_MAX_MS = 350;       // lo más que espera esta pantalla a que los móviles sepan que ya se puede pulsar
  const MARGEN_PULSO_MS = 120;       // holgura al esperar las pulsaciones que aún vienen de camino
  const GUARDA_MS = 450;        // tras cambiar de panel se ignoran toques de rebote
  const MIN_JUGADORES = 2;
  const MAX_JUGADORES = COLORES.length;
  const MIN_PREGUNTAS = 5;
  const MAX_NOMBRE = 12;
  const TOTALES = [10, 16, 24];
  const TEXTO_ESPERAR = {
    si: 'Los pulsadores se activan, con un aviso, cuando el presentador termina de leer.',
    no: 'Se puede pulsar mientras el presentador lee, para adelantarse a los demás.',
  };
  // Cada pregunta lleva un nivel: 1, fácil (la sabe casi todo el mundo); 2, media (cultura general
  // de un adulto); 3, difícil (solo quien sabe bastante del tema). Y la partida se juega a uno de
  // cuatro niveles: Fácil (solo las de nivel 1), Normal (1 y 2), Difícil (2 y 3) y Expertos (casi
  // todas de nivel 3, con alguna de nivel 2).
  const NIVELES = [1, 2, 3, 4];
  const NIVEL_EXPERTOS = 4;
  const PARTE_MEDIAS = 0.25;   // en Expertos, una de cada cuatro es de dificultad media
  const TEXTO_NIVEL = {
    1: 'Solo las fáciles: para jugar con niños o en familia.',
    2: 'Fáciles y de dificultad media. Las difíciles no salen.',
    3: 'De dificultad media y difíciles. Las fáciles no salen.',
    4: 'Casi todas difíciles, con alguna media: para gente que sabe mucho.',
  };
  // Los ajustes de antes tenían «dificultad» (familiar, adultos o mixta): su nivel de ahora.
  const NIVEL_DE_MODO = { familiar: 1, mixto: 2, adultos: 3 };
  const TEXTO_DIFUMINAR = {
    si: 'Cada foto sale borrosa y se va aclarando poco a poco: quien antes la reconoce, antes pulsa.',
    no: 'Cada foto se ve bien desde el primer momento.',
  };
  const ENUNCIADO = {
    musica: 'Escucha y adivina la obra',
    canciones: '¿Qué canción suena?',
    bandas: '¿De qué película o serie es?',
    frases: '¿A qué te suena?',
    peliculas: '¿Qué película es?',
    tv: '¿Qué serie es?',
  };

  const K_AJUSTES = 'tesuena.ajustes.v1';
  const K_USADAS = 'tesuena.usadas.v1';
  const K_PARTIDA = 'tesuena.partida.v1';
  const K_MANDO = 'tesuena.mando.v1';
  const K_SALA = 'tesuena.sala.v1';
  const SALA_CADUCA_MS = 12 * 60 * 60 * 1000;   // el enlace de invitación de este móvil vale medio día
  const MANDO_CADUCA_MS = 2 * 60 * 60 * 1000;   // un pulsador guardado vuelve a entrar solo durante dos horas

  const porId = new Map(PREGUNTAS.map(function (q) { return [q.id, q]; }));
  const catPorId = new Map(CATEGORIAS.map(function (c) { return [c.id, c]; }));
  const $ = function (id) { return document.getElementById(id); };
  const sinMovimiento = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- memoria del navegador (puede no existir) ----------

  const Memoria = {
    leer: function (clave) {
      try {
        const v = localStorage.getItem(clave);
        return v == null ? null : JSON.parse(v);
      } catch (e) {
        return null;
      }
    },
    guardar: function (clave, valor) {
      try { localStorage.setItem(clave, JSON.stringify(valor)); } catch (e) { /* se juega sin guardar */ }
    },
    borrar: function (clave) {
      try { localStorage.removeItem(clave); } catch (e) { /* nada que borrar */ }
    },
  };

  // ---------- estado ----------

  let ajustes = null;
  let usadas = new Set();   // preguntas que ya han salido en este navegador
  let partida = null;       // partida en curso (o la última terminada, para la revancha)
  let guardada = null;      // partida a medias que se puede continuar
  let pantalla = 'p-portada';

  // estado de la ronda (no se guarda: al recuperar una partida la ronda empieza de nuevo)
  let fase = null;          // null | entrada | votando | leyendo | abierta | respondiendo | juzgando | resultado
  let armado = false;
  let quien = null;         // jugador que ha pulsado
  let ultimo = null;        // último juicio, para poder deshacerlo
  let voto = null;          // votación del tema de un reto: { op, locales, remotos, elegida, suerte, narrado }
  let tArmado = 0;          // cuándo se activaron los pulsadores en esta pantalla: para saber quién pulsa más rápido
  let tAnuncio = 0;         // cuándo se dijo a los móviles que ya se puede pulsar (hora del sistema)
  let serieArmado = 0;
  let pulsos = null;        // quienes han pulsado, mientras se decide quién fue antes: { serie, lista: [{ j, ms, t }], reloj }
  let tPausa = 0;
  let premiosFinal = null;  // premios de la partida terminada, para los móviles
  let msDeEstePulso = null; // lo que tardó en pulsar quien está respondiendo (si se ha medido)
  let serie = 0;            // cambia en cada paso: invalida relojes y voces del paso anterior
  let relojes = [];
  let relojCuenta = null;
  let serieCuenta = 0;
  let guardaHasta = 0;

  // sala en red (varios móviles)
  let canal = null;             // conexión con los demás móviles; null si aquí no hay sala
  let redEstado = 'buscando';   // buscando | lista | no
  let rol = null;               // null: la partida se lleva aquí | 'jugador': este móvil es un pulsador
  let salaId = '';              // identifica la partida que lleva este móvil
  let llave = '';               // cambia en cada pregunta: descarta toques atrasados
  let reservas = [];            // canciones de repuesto de esta partida
  let cambiosDeCancion = 0;     // canciones cambiadas por otra en la ronda actual
  let fotoNitidez = 0;          // lo nítida que se ve la foto de la ronda: de 0 (borrosa) a 1
  let fotoALaVista = false;     // la foto de la ronda ya se ha enseñado
  let fotoEnCamino = -1;        // paso («serie») en el que la foto ya se ha anunciado a los móviles y aquí aún no se ve
  let llaveAnunciada = '';      // la última pregunta anunciada a los móviles, y cuándo (hora del sistema)
  let tLlave = 0;
  const sincro = new Map();     // móvil -> { llave, muestras: [{ iv, desfase }] }: su retraso y lo que adelanta su reloj
  let paresActuales = [];
  let ultimoResultado = null;
  let ultimoDifundido = '';
  const remotos = new Map();        // color -> móvil que lleva ese pulsador
  const toquesVistos = new Map();   // móvil -> último toque atendido
  const caidos = new Set();         // colores cuyo móvil se desconectó durante la partida
  let mando = { sala: null, color: null, nombre: '', toque: null, voto: null, n: 0, dentro: false, eco: null, fl: null };
  const fotosFallidas = new Set();  // fotos que este móvil no ha podido cargar
  let tListoMando = 0;              // cuándo se pudo pulsar en este móvil
  let llaveListoMando = '';         // en qué pregunta
  let tPausaMando = 0;              // cuándo se paró la partida con el pulsador ya activo
  let vista = null;                 // lo último que se sabe de la partida a la que se ha unido este móvil
  const fotoMando = { clave: '', q: null, n: 0, visible: false, reloj: 0, fnVisto: null };   // la foto, en este móvil
  let salasVistas = [];
  let avisoUnirse = '';
  let relojPerdido = 0;
  let relojEntrada = 0;
  let relojBusqueda = 0;
  let busquedaLarga = false;

  function limpiarNombre(n) {
    return typeof n === 'string' ? n.replace(/\s+/g, ' ').trim().slice(0, MAX_NOMBRE) : '';
  }

  // Temas que ya existían antes de que los ajustes guardaran la lista de temas conocidos.
  const TEMAS_DE_SIEMPRE = ['musica', 'peliculas', 'tv', 'frases', 'cultura', 'primaria', 'ciencia',
    'historia', 'geografia', 'deportes', 'literatura', 'economia'];

  function ajustesIniciales() {
    return {
      jugadores: [0, 1, 2, 3].map(function (c) { return { color: c, nombre: '', eq: c % 2 }; }),
      equipos: false,   // por equipos (Sol contra Luna) o cada uno por su cuenta
      total: 16,
      categorias: CATEGORIAS.map(function (c) { return c.id; }),
      vistas: CATEGORIAS.map(function (c) { return c.id; }),   // temas que había al guardar
      esperar: true,   // los pulsadores se activan cuando el presentador termina de leer
      difuminar: true, // las fotos salen borrosas y se van aclarando
      nivel: 2,        // 1 Fácil, 2 Normal, 3 Difícil, 4 Expertos
      voz: true,
      efectos: true,
    };
  }

  function sanearAjustes(a) {
    const b = ajustesIniciales();
    if (!a || typeof a !== 'object') return b;
    if (Array.isArray(a.jugadores)) {
      const vistos = new Set();
      const lista = [];
      a.jugadores.forEach(function (j) {
        if (!j || !Number.isInteger(j.color) || !COLORES[j.color]) return;
        if (vistos.has(j.color) || lista.length >= MAX_JUGADORES) return;
        vistos.add(j.color);
        lista.push({ color: j.color, nombre: limpiarNombre(j.nombre), eq: j.eq === 0 || j.eq === 1 ? j.eq : lista.length % 2 });
      });
      if (lista.length >= MIN_JUGADORES) b.jugadores = lista;
    }
    b.equipos = a.equipos === true;
    if (TOTALES.indexOf(a.total) >= 0) b.total = a.total;
    if (Array.isArray(a.categorias)) {
      // Un tema añadido después de guardar los ajustes entra marcado: si no, quien ya jugaba
      // no vería nunca las preguntas nuevas.
      const vistas = Array.isArray(a.vistas) ? a.vistas : TEMAS_DE_SIEMPRE;
      b.categorias = CATEGORIAS.map(function (c) { return c.id; })
        .filter(function (id) { return a.categorias.indexOf(id) >= 0 || vistas.indexOf(id) < 0; });
    }
    b.esperar = a.esperar !== false;
    b.difuminar = a.difuminar !== false;
    // (unos ajustes guardados con la «dificultad» de antes pasan a su nivel de ahora)
    if (NIVEL_DE_MODO[a.modo]) b.nivel = NIVEL_DE_MODO[a.modo];
    else if (NIVELES.indexOf(a.nivel) >= 0) b.nivel = a.nivel;
    b.voz = a.voz !== false;
    b.efectos = a.efectos !== false;
    return b;
  }

  function sanearPartida(p) {
    if (!p || typeof p !== 'object' || p.v !== 1) return null;
    if (!Array.isArray(p.jugadores) || !Array.isArray(p.rondas) || !p.rondas.length) return null;
    const n = p.jugadores.length;
    if (n < MIN_JUGADORES || n > MAX_JUGADORES) return null;
    const colores = new Set();
    for (let k = 0; k < n; k++) {
      const j = p.jugadores[k];
      if (!j || !Number.isInteger(j.color) || !COLORES[j.color] || colores.has(j.color)) return null;
      colores.add(j.color);
      j.nombre = limpiarNombre(j.nombre) || COLORES[j.color].nombre;
      ['puntos', 'racha', 'aciertos', 'fallos', 'mejor', 'pulsos', 'msPulso', 'malas'].forEach(function (campo) {
        if (!Number.isFinite(j[campo])) j[campo] = 0;
      });
      // Aciertos por tema (para el premio al especialista).
      const temas = {};
      if (j.temas && typeof j.temas === 'object') {
        CATEGORIAS.forEach(function (c) { if (Number.isInteger(j.temas[c.id]) && j.temas[c.id] > 0) temas[c.id] = j.temas[c.id]; });
      }
      j.temas = temas;
    }
    // Lo que el presentador lleva comentado, y las puntuaciones de las últimas rondas.
    if (!Array.isArray(p.marcas) || !p.marcas.every(function (m) { return Array.isArray(m) && m.every(Number.isFinite); })) delete p.marcas;
    if (!Number.isInteger(p.sinPulsar)) delete p.sinPulsar;
    if (typeof p.comentario !== 'string' || !Number.isInteger(p.comentada)) { delete p.comentario; delete p.comentada; }
    // Por equipos solo si cada jugador tiene el suyo y ninguno de los dos está vacío.
    p.equipos = p.equipos === true && [0, 1].every(function (e) { return p.jugadores.some(function (j) { return j.eq === e; }); }) &&
      p.jugadores.every(function (j) { return j.eq === 0 || j.eq === 1; });
    const valido = function (x) { return Number.isInteger(x) && x >= 0 && x < n; };
    for (let k = 0; k < p.rondas.length; k++) {
      const r = p.rondas[k];
      if (!r || !porId.has(r.q)) return null;
      if (typeof r.art !== 'boolean') delete r.art;
      if (r.tipo === 'duelo') {
        if (!valido(r.a) || !valido(r.b) || r.a === r.b) return null;
      } else if (r.tipo === 'reto') {
        if (!valido(r.j)) return null;
        // Temas entre los que eligen los demás (mientras no se haya votado).
        if (r.op !== undefined) {
          const bien = Array.isArray(r.op) && r.op.length >= 2 && r.op.length <= OPCIONES_RETO &&
            new Set(r.op).size === r.op.length && r.op.indexOf(r.q) >= 0 &&
            r.op.every(function (id) { return typeof id === 'string' && porId.has(id); });
          if (!bien) delete r.op;
        }
      } else if (r.tipo === 'desempate') {
        // Solo al final, y entre dos jugadores o más.
        if (!Array.isArray(r.js) || r.js.length < 2 || !r.js.every(valido) || new Set(r.js).size !== r.js.length) return null;
      } else if (r.tipo !== 'normal') {
        return null;
      }
      if (k > 0 && p.rondas[k - 1].tipo === 'desempate' && r.tipo !== 'desempate') return null;
    }
    if (p.rondas[0].tipo === 'desempate') return null;
    if (!Number.isInteger(p.i) || p.i < 0 || p.i >= p.rondas.length) return null;
    p.resuelta = !!p.resuelta;
    if (typeof p.sala !== 'string' || !/^[a-z0-9]{4,12}$/.test(p.sala)) p.sala = nuevaClave();
    return p;
  }

  function guardarAjustes() { Memoria.guardar(K_AJUSTES, ajustes); }
  function guardarUsadas() { Memoria.guardar(K_USADAS, Array.from(usadas)); }
  function guardarPartida() { if (partida) Memoria.guardar(K_PARTIDA, partida); }

  function nombreDe(j) { return j.nombre || COLORES[j.color].nombre; }
  // Nombres que el presentador tiene grabados. Quien se pone uno de ellos (con o sin tilde, en
  // mayúsculas o en minúsculas) oye su nombre en vez del color de su pulsador.
  const NOMBRES_CON_VOZ = { jeny: 'jeny', jenny: 'jeny', yeni: 'jeny', dani: 'dani', antonio: 'antonio', juan: 'juan',
    chispa: 'chispa', mami: 'mami', mariam: 'mariam', carmen: 'carmen', victor: 'victor', papa: 'papa', mama: 'mama',
    yasmina: 'yasmina', amira: 'amira', leila: 'leila', leyla: 'leila', maria: 'maria', soto: 'soto',
    vicky: 'vicky', viki: 'vicky', vicki: 'vicky', viky: 'vicky' };
  function nombreLlano(t) {
    return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
  }
  // ¿Tiene jugadores cada equipo? (lista de jugadores con su equipo en «eq»)
  function equiposCompletos(js) {
    return [0, 1].every(function (e) { return js.some(function (j) { return j.eq === e; }); });
  }
  // El equipo con menos gente: ahí entra quien llega nuevo.
  function equipoCorto(js) {
    const n = [0, 0];
    js.forEach(function (j) { if (j.eq === 0 || j.eq === 1) n[j.eq]++; });
    return n[1] < n[0] ? 1 : 0;
  }
  function puntosDeEquipo(js, e, campo) {
    return js.reduce(function (t, j) { return t + (j.eq === e ? j[campo] : 0); }, 0);
  }
  function iconoEquipo(e) {
    const s = crear('span', 'equipo-icono');
    s.innerHTML = EQUIPOS[e].icono;
    return s;
  }
  function inicial(nombre) { return (nombre.trim().charAt(0) || '?').toUpperCase(); }
  function puntosTexto(n) { return n < 0 ? '\u2212' + Math.abs(n) : String(n); }
  function conSigno(n) { return n < 0 ? '\u2212' + Math.abs(n) : '+' + n; }

  function crear(etiqueta, clase, texto) {
    const el = document.createElement(etiqueta);
    if (clase) el.className = clase;
    if (texto != null) el.textContent = texto;
    return el;
  }

  // ---------- marcos de bombillas ----------

  const marcos = {};

  function crearMarco(el) {
    const n = parseInt(el.dataset.bombillas, 10) || 24;
    const caja = crear('div', 'bombillas');
    caja.setAttribute('aria-hidden', 'true');
    const luces = [];
    for (let i = 0; i < n; i++) {
      const b = document.createElement('i');
      caja.appendChild(b);
      luces.push(b);
    }
    el.insertBefore(caja, el.firstChild);

    const marco = {
      // Reparte las bombillas por el contorno, empezando arriba en el centro
      // y en el sentido de las agujas del reloj.
      colocar: function () {
        const ancho = el.clientWidth, alto = el.clientHeight;
        if (!ancho || !alto) return;
        const margen = 10;
        const W = ancho - 2 * margen, H = alto - 2 * margen;
        if (W <= 0 || H <= 0) return;
        const R = Math.min(18, W / 2, H / 2);
        const arco = Math.PI * R / 2;
        const tramos = [W / 2 - R, arco, H - 2 * R, arco, W - 2 * R, arco, H - 2 * R, arco, W / 2 - R];
        const total = tramos.reduce(function (a, b) { return a + b; }, 0);
        luces.forEach(function (luz, i) {
          let s = (i + 0.5) * total / n;
          let k = 0;
          while (k < tramos.length - 1 && s > tramos[k]) { s -= tramos[k]; k++; }
          const giro = tramos[k] ? (s / tramos[k]) * (Math.PI / 2) : 0;
          let x, y;
          switch (k) {
            case 0: x = W / 2 + s; y = 0; break;
            case 1: x = W - R + R * Math.sin(giro); y = R - R * Math.cos(giro); break;
            case 2: x = W; y = R + s; break;
            case 3: x = W - R + R * Math.cos(giro); y = H - R + R * Math.sin(giro); break;
            case 4: x = W - R - s; y = H; break;
            case 5: x = R - R * Math.sin(giro); y = H - R + R * Math.cos(giro); break;
            case 6: x = 0; y = H - R - s; break;
            case 7: x = R - R * Math.cos(giro); y = R - R * Math.sin(giro); break;
            default: x = R + s; y = 0;
          }
          luz.style.left = (x + margen).toFixed(1) + 'px';
          luz.style.top = (y + margen).toFixed(1) + 'px';
        });
      },
      // Apaga las primeras "apagadas" bombillas (cuenta atrás).
      apagar: function (apagadas) {
        luces.forEach(function (luz, i) { luz.classList.toggle('apagada', i < apagadas); });
      },
      // modo: reposo | baile | cuenta | urgente | acierto | fallo | jugador
      modo: function (nombre, colorCss) {
        caja.className = 'bombillas ' + nombre;
        if (colorCss) caja.style.setProperty('--luz', colorCss); else caja.style.removeProperty('--luz');
        if (nombre !== 'cuenta' && nombre !== 'urgente') marco.apagar(0);
      },
      total: n,
    };
    marco.colocar();
    if (window.ResizeObserver) new ResizeObserver(marco.colocar).observe(el);
    return marco;
  }

  function recolocarMarcos() {
    ajustarTexto();
    partirNombres();
    Object.keys(marcos).forEach(function (k) { marcos[k].colocar(); });
    if (enJuego() && fase !== 'entrada' && fase !== 'votando') pintarFoto();
    dibujarFotoMando();
  }

  // Si el texto no cabe en el panel (pantalla baja, marcador de dos filas…), se encoge la letra
  // hasta que quepa. Cuando cabe, que es lo normal, no toca nada.
  function ajustarTexto() {
    const caja = $('panel-contenido'), texto = $('panel-texto');
    texto.style.fontSize = '';
    if (pantalla !== 'p-juego' || texto.hidden) return;
    let px = parseFloat(getComputedStyle(texto).fontSize);
    for (let k = 0; k < 12 && px > 11 && caja.scrollHeight > caja.clientHeight + 1; k++) {
      px -= 1;
      texto.style.fontSize = px + 'px';
    }
  }

  // ---------- pantallas, capas y avisos ----------

  function guarda() { guardaHasta = performance.now() + GUARDA_MS / T.VEL; }

  // Registra un botón. Ignora los toques de rebote justo después de un cambio
  // de panel: el dedo que pulsó lo anterior no debe activar lo que aparece.
  function alTocar(id, fn) {
    $(id).addEventListener('click', function (e) {
      if (performance.now() < guardaHasta && e.detail !== 0) return;
      fn(e);
    });
  }

  function mostrar(id) {
    pantalla = id;
    document.querySelectorAll('.pantalla').forEach(function (s) {
      s.classList.toggle('activa', s.id === id);
    });
    guarda();
    recolocarMarcos();
    const foco = document.querySelector('#' + id + ' [tabindex="-1"]');
    if (foco) { try { foco.focus({ preventScroll: true }); } catch (e) { /* sin foco */ } }
    if (rol !== 'jugador') {
      if (alojando()) abrirSala(salaId);
      if (canal) atenderMoviles();
    }
  }

  function abrirCapa(id) {
    const capa = $(id);
    capa.hidden = false;
    guarda();
    const foco = capa.querySelector('[tabindex="-1"]');
    if (foco) { try { foco.focus({ preventScroll: true }); } catch (e) { /* sin foco */ } }
  }

  function cerrarCapa(id) {
    $(id).hidden = true;
    guarda();
  }

  let cierreDialogo = null;

  // Sustituye a confirm(), que la página no puede usar. Devuelve una promesa.
  function confirmar(texto, textoSi) {
    if (cierreDialogo) cierreDialogo(false);
    $('dialogo-texto').textContent = texto;
    $('dialogo-si').textContent = textoSi || 'Aceptar';
    abrirCapa('capa-dialogo');
    return new Promise(function (resolver) {
      cierreDialogo = function (respuesta) {
        cierreDialogo = null;
        cerrarCapa('capa-dialogo');
        resolver(respuesta);
      };
    });
  }

  let relojAviso = 0;

  function avisar(texto) {
    const a = $('aviso');
    a.textContent = texto;
    a.classList.add('visible');
    clearTimeout(relojAviso);
    relojAviso = setTimeout(function () { a.classList.remove('visible'); }, 5000);
  }

  function vibrar(ms) {
    try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* sin vibración */ }
  }

  function destello(colorCss) {
    const d = $('destello');
    d.style.setProperty('--c', colorCss);
    d.classList.remove('activo');
    void d.offsetWidth;   // reinicia la animación
    d.classList.add('activo');
  }

  let cerrojo = null;

  function pedirPantallaEncendida() {
    try {
      if (!navigator.wakeLock || cerrojo) return;
      navigator.wakeLock.request('screen').then(function (c) {
        cerrojo = c;
        c.addEventListener('release', function () { if (cerrojo === c) cerrojo = null; });
      }, function () { /* no permitido: el móvil se apagará como siempre */ });
    } catch (e) { /* sin bloqueo de pantalla */ }
  }

  function soltarPantalla() {
    const c = cerrojo;
    cerrojo = null;
    try { if (c) c.release().catch(function () {}); } catch (e) { /* ya estaba suelto */ }
  }

  // ---------- banco de preguntas y planificación ----------

  function banco(a) {
    const cats = new Set(a.categorias);
    const conMelodias = S.disponible();
    const conCanciones = conMelodias && !!C && C.disponible();
    return PREGUNTAS.filter(function (q) {
      return cats.has(q.c) && entraEnNivel(q, a.nivel) && (!q.m || conMelodias) && (!q.ap || conCanciones) && (!q.f || !!F);
    });
  }

  // ¿Sale esta pregunta en una partida de ese nivel?
  function entraEnNivel(q, nivel) {
    return nivel === 1 ? q.n === 1 : (nivel === 3 || nivel === NIVEL_EXPERTOS ? q.n >= 2 : q.n <= 2);
  }

  // Las difíciles de cada nivel son las que se guardan para los retos.
  function dificilEn(nivel) {
    const minimo = nivel >= 3 ? 3 : 2;
    return function (q) { return q.n >= minimo; };
  }

  // En Expertos, una pregunta suelta (un desempate, la que sustituye a otra) es difícil si queda alguna.
  function mejorDificiles(lista) {
    if (ajustes.nivel !== NIVEL_EXPERTOS) return lista;
    const duras = lista.filter(function (q) { return q.n >= 3; });
    return duras.length ? duras : lista;
  }

  // Nivel Expertos: el montón de un tema lleva tres difíciles por cada media, mientras queden
  // difíciles (las listas llegan ya barajadas).
  function mezclaDeExpertos(duras, medias) {
    const pila = [];
    while (duras.length || medias.length) {
      const media = medias.length && (!duras.length || Math.random() < PARTE_MEDIAS);
      pila.push(media ? medias.shift() : duras.shift());
    }
    return pila;
  }

  function barajar(v) {
    for (let i = v.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const x = v[i]; v[i] = v[j]; v[j] = x;
    }
    return v;
  }

  // Mazo variado: evita repetir categoría dos veces seguidas y no repite
  // preguntas ya vistas hasta que se agota su categoría.
  function construirMazo(a, cuantas) {
    const todo = banco(a);
    const mazo = [];
    const dentro = new Set();
    let ultimaCat = null;

    const apilar = function () {
      const grupos = new Map();
      todo.forEach(function (q) {
        if (dentro.has(q.id)) return;
        if (!grupos.has(q.c)) grupos.set(q.c, []);
        grupos.get(q.c).push(q);
      });
      // Las que aún no han salido; si ya han salido todas, vuelven a valer.
      const sinVer = function (lista) {
        let libres = lista.filter(function (q) { return !usadas.has(q.id); });
        if (!libres.length) {
          lista.forEach(function (q) { usadas.delete(q.id); });
          libres = lista.slice();
        }
        return barajar(libres);
      };
      const pilas = [];
      grupos.forEach(function (lista) {
        if (a.nivel !== NIVEL_EXPERTOS) { pilas.push(sinVer(lista)); return; }
        pilas.push(mezclaDeExpertos(sinVer(lista.filter(function (q) { return q.n >= 3; })), sinVer(lista.filter(function (q) { return q.n < 3; }))));
      });
      return pilas;
    };

    const robar = function (pilas) {
      while (mazo.length < cuantas) {
        const vivas = pilas.filter(function (p) { return p.length; });
        if (!vivas.length) return;
        let candidatas = vivas.filter(function (p) { return p[0].c !== ultimaCat; });
        if (!candidatas.length) candidatas = vivas;
        // Las categorías con más preguntas pendientes salen algo más a menudo.
        const pesos = candidatas.map(function (p) { return Math.sqrt(p.length); });
        let tirada = Math.random() * pesos.reduce(function (x, y) { return x + y; }, 0);
        let k = 0;
        while (k < candidatas.length - 1 && tirada > pesos[k]) { tirada -= pesos[k]; k++; }
        const q = candidatas[k].shift();
        mazo.push(q);
        dentro.add(q.id);
        ultimaCat = q.c;
      }
    };

    robar(apilar());
    if (mazo.length < cuantas && mazo.length < todo.length) {
      // No quedaban suficientes sin usar: se recuperan las ya vistas.
      todo.forEach(function (q) { if (!dentro.has(q.id)) usadas.delete(q.id); });
      robar(apilar());
    }
    return mazo;
  }

  function elegirSinRepetir(opciones, vistos, clave) {
    let libres = opciones.filter(function (o) { return vistos.indexOf(clave(o)) < 0; });
    if (!libres.length) {
      vistos.length = 0;
      libres = opciones;
    }
    const elegido = libres[Math.floor(Math.random() * libres.length)];
    vistos.push(clave(elegido));
    return elegido;
  }

  // Temas entre los que los demás eligen la pregunta de un reto: la que ya le tocaba y otras
  // de temas distintos que no estén en la partida. Devuelve los ids de las preguntas.
  function opcionesDeReto(a, q0, ocupadas) {
    const grupos = new Map();
    banco(a).forEach(function (q) {
      if (q.c === q0.c || ocupadas.has(q.id)) return;
      if (!grupos.has(q.c)) grupos.set(q.c, []);
      grupos.get(q.c).push(q);
    });
    // Mejor una que no haya salido aún y, como en todos los retos, de las difíciles.
    const dificil = dificilEn(a.nivel);
    const nota = function (q) { return (usadas.has(q.id) ? 0 : 2) + (dificil(q) ? 1 : 0); };
    const candidatas = barajar(Array.from(grupos.keys())).map(function (c) {
      const lista = barajar(grupos.get(c));
      let mejor = lista[0];
      lista.forEach(function (q) { if (nota(q) > nota(mejor)) mejor = q; });
      return mejor;
    });
    // Primero los temas que tienen una pregunta difícil que ofrecer.
    const op = [q0.id];
    candidatas.filter(dificil)
      .concat(candidatas.filter(function (q) { return !dificil(q); }))
      .slice(0, OPCIONES_RETO - 1).forEach(function (q) {
        ocupadas.add(q.id);
        op.push(q.id);
      });
    return barajar(op);
  }

  function planificar(a) {
    const n = a.jugadores.length;
    const mazo = construirMazo(a, Math.min(a.total, banco(a).length));
    const ocupadas = new Set(mazo.map(function (q) { return q.id; }));
    const pares = [];
    const todos = [];
    for (let x = 0; x < n; x++) {
      todos.push(x);
      for (let y = x + 1; y < n; y++) {
        if (!a.equipos || a.jugadores[x].eq !== a.jugadores[y].eq) pares.push([x, y]);
      }
    }
    const duelosVistos = [], retosVistos = [];
    const rondas = [];
    const total = mazo.length;
    const ultimaEspecial = total - Math.max(TRAMO_FINAL_MIN, Math.ceil(total * TRAMO_FINAL));
    let paraDuelo = 0, paraReto = 0;
    while (mazo.length) {
      paraDuelo++;
      paraReto++;
      if (rondas.length >= ultimaEspecial) {
        // Tramo final: todas las preguntas son para todos.
        rondas.push({ tipo: 'normal', q: mazo.shift().id });
      } else if (paraDuelo >= CADA_DUELO) {
        paraDuelo = 0;
        const par = elegirSinRepetir(pares, duelosVistos, function (p) { return p[0] + '-' + p[1]; });
        rondas.push({ tipo: 'duelo', a: par[0], b: par[1], q: mazo.shift().id });
      } else if (paraReto >= CADA_RETO) {
        paraReto = 0;
        const retado = elegirSinRepetir(todos, retosVistos, String);
        // El reto usa una pregunta difícil si queda alguna en el mazo.
        let k = mazo.findIndex(dificilEn(a.nivel));
        if (k < 0) k = 0;
        const q0 = mazo.splice(k, 1)[0];
        const reto = { tipo: 'reto', j: retado, q: q0.id };
        const op = opcionesDeReto(a, q0, ocupadas);
        if (op.length >= 2) reto.op = op;
        rondas.push(reto);
      } else {
        rondas.push({ tipo: 'normal', q: mazo.shift().id });
      }
    }
    return rondas;
  }

  // ---------- portada ----------

  function pintarPortada() {
    const hay = !!guardada;
    $('btn-continuar').hidden = !hay;
    $('continuar-detalle').hidden = !hay;
    if (hay) {
      const hecha = guardada.i + (guardada.resuelta ? 1 : 0);
      const plan = planeadas(guardada);
      $('continuar-detalle').textContent = hecha >= guardada.rondas.length
        ? (tocaDesempate(guardada) ? 'Falta el desempate' : 'Solo falta ver el podio')
        : (hecha >= plan ? 'Pregunta de desempate' : 'Pregunta ' + (hecha + 1) + ' de ' + plan);
    }
    $('btn-jugar').textContent = hay ? 'Partida nueva' : 'Crear partida';
    $('btn-jugar').classList.toggle('boton-grande', !hay);
    $('btn-jugar').classList.toggle('boton-principal', !hay);
    $('btn-jugar').classList.toggle('boton-linea', hay);
  }

  function irAPortada() {
    pintarPortada();
    mostrar('p-portada');
  }

  // ---------- ajustes ----------

  function pintarJugadores() {
    const lista = $('lista-jugadores');
    // Si llega un móvil mientras se escribe un nombre, el cursor no se pierde.
    const activo = document.activeElement;
    const foco = activo && lista.contains(activo) ? { id: activo.id, a: activo.selectionStart, b: activo.selectionEnd } : null;
    lista.textContent = '';
    lista.classList.toggle('por-equipos', ajustes.equipos);
    const fila = function (j, pos) {
      const c = COLORES[j.color];
      const li = crear('li', 'fila-jugador');
      li.style.setProperty('--c', c.css);
      const etiqueta = crear('label', 'fila-color');
      etiqueta.htmlFor = 'nombre-' + c.id;
      etiqueta.appendChild(crear('span', 'oculto', 'Nombre del jugador ' + c.nombre.toLowerCase()));
      const campo = document.createElement('input');
      campo.type = 'text';
      campo.id = 'nombre-' + c.id;
      campo.maxLength = MAX_NOMBRE;
      campo.placeholder = c.nombre;
      campo.value = j.nombre;
      campo.autocomplete = 'off';
      campo.spellcheck = false;
      campo.enterKeyHint = 'done';
      campo.addEventListener('input', function () {
        j.nombre = limpiarNombre(campo.value);
        guardarAjustes();
        difundir();   // los móviles conectados ven el nombre al momento
      });
      campo.addEventListener('keydown', function (e) { if (e.key === 'Enter') campo.blur(); });
      campo.addEventListener('blur', function () { campo.value = j.nombre; });
      const quitar = crear('button', 'boton-icono boton-quitar');
      quitar.type = 'button';
      quitar.id = 'quitar-' + c.id;
      quitar.setAttribute('aria-label', 'Quitar al jugador ' + c.nombre.toLowerCase());
      quitar.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
      const conMovil = remotos.has(j.color);
      campo.disabled = conMovil;   // el nombre lo pone esa persona desde su móvil
      quitar.disabled = conMovil || ajustes.jugadores.length <= MIN_JUGADORES;
      quitar.addEventListener('click', function () {
        if (ajustes.jugadores.length <= MIN_JUGADORES) return;
        ajustes.jugadores.splice(pos, 1);
        guardarAjustes();
        pintarJugadores();
      });
      li.append(etiqueta, campo);
      if (conMovil) li.appendChild(crear('span', 'fila-movil', ajustes.equipos ? 'Móvil' : 'Con su móvil'));
      if (ajustes.equipos) {
        const otro = EQUIPOS[1 - j.eq];
        const cambiar = crear('button', 'boton-icono boton-equipo');
        cambiar.type = 'button';
        cambiar.id = 'equipo-' + c.id;
        cambiar.dataset.eq = String(j.eq);
        cambiar.setAttribute('aria-label', 'Pasar a ' + nombreDe(j) + ' al equipo ' + otro.nombre);
        cambiar.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16M7 20l-4-4M7 20l4-4M17 20V4M17 4l-4 4M17 4l4 4"/></svg>';
        cambiar.addEventListener('click', function () {
          j.eq = 1 - j.eq;
          guardarAjustes();
          pintarJugadores();
          const nuevo = $('equipo-' + c.id);
          if (nuevo) { try { nuevo.focus({ preventScroll: true }); } catch (e) { /* sin foco */ } }
        });
        li.appendChild(cambiar);
      }
      li.appendChild(quitar);
      lista.appendChild(li);
    };
    if (ajustes.equipos) {
      EQUIPOS.forEach(function (eq, e) {
        const titulo = crear('li', 'fila-equipo');
        titulo.id = 'titulo-equipo-' + eq.id;
        titulo.style.setProperty('--e', eq.css);
        titulo.append(iconoEquipo(e), crear('span', 'fila-equipo-nombre', 'Equipo ' + eq.nombre));
        lista.appendChild(titulo);
        let hay = false;
        ajustes.jugadores.forEach(function (j, pos) { if (j.eq === e) { hay = true; fila(j, pos); } });
        if (!hay) lista.appendChild(crear('li', 'fila-vacia nota', 'Sin jugadores: pasa a alguien a este equipo.'));
      });
    } else {
      ajustes.jugadores.forEach(fila);
    }
    $('btn-mezclar').hidden = !ajustes.equipos;
    const lleno = ajustes.jugadores.length >= MAX_JUGADORES;
    $('btn-mas-jugador').disabled = lleno;
    $('btn-mas-jugador').textContent = lleno ? 'Máximo de ' + MAX_JUGADORES + ' jugadores' : 'Añadir jugador';
    if (foco && foco.id && $(foco.id) && !$(foco.id).disabled) {
      const campo = $(foco.id);
      try { campo.focus({ preventScroll: true }); campo.setSelectionRange(foco.a, foco.b); } catch (e) { /* sin cursor */ }
    }
    pintarAvisoAjustes();
    difundir();
  }

  function pintarSegmentos() {
    document.querySelectorAll('#grupo-total button').forEach(function (b) {
      b.setAttribute('aria-checked', String(Number(b.dataset.total) === ajustes.total));
    });
    document.querySelectorAll('#grupo-esperar button').forEach(function (b) {
      b.setAttribute('aria-checked', String((b.dataset.esperar === '1') === ajustes.esperar));
    });
    document.querySelectorAll('#grupo-difuminar button').forEach(function (b) {
      b.setAttribute('aria-checked', String((b.dataset.difuminar === '1') === ajustes.difuminar));
    });
    document.querySelectorAll('#grupo-nivel button').forEach(function (b) {
      b.setAttribute('aria-checked', String(Number(b.dataset.nivel) === ajustes.nivel));
    });
    document.querySelectorAll('#grupo-equipos button').forEach(function (b) {
      b.setAttribute('aria-checked', String((b.dataset.equipos === '1') === ajustes.equipos));
    });
    $('equipos-detalle').textContent = ajustes.equipos
      ? 'Sol contra Luna: los puntos de cada jugador suman para su equipo. Con las flechas se cambia a alguien de equipo.'
      : 'Cada jugador suma sus propios puntos.';
    $('esperar-detalle').textContent = ajustes.esperar ? TEXTO_ESPERAR.si : TEXTO_ESPERAR.no;
    $('difuminar-detalle').textContent = ajustes.difuminar ? TEXTO_DIFUMINAR.si : TEXTO_DIFUMINAR.no;
    $('nivel-detalle').textContent = TEXTO_NIVEL[ajustes.nivel];
  }

  function pintarCategorias() {
    const caja = $('lista-categorias');
    if (!caja.childElementCount) {
      CATEGORIAS.forEach(function (c) {
        const b = crear('button', 'ficha', c.nombre);
        b.type = 'button';
        b.id = 'cat-' + c.id;
        b.style.setProperty('--cat', c.color);
        b.addEventListener('click', function () {
          const k = ajustes.categorias.indexOf(c.id);
          if (k >= 0) ajustes.categorias.splice(k, 1); else ajustes.categorias.push(c.id);
          guardarAjustes();
          pintarCategorias();
        });
        caja.appendChild(b);
      });
    }
    // Un tema sin preguntas en el nivel elegido no se puede marcar (conserva su marca para otros niveles).
    const conPreguntas = new Set(banco(Object.assign({}, ajustes, { categorias: CATEGORIAS.map(function (c) { return c.id; }) })).map(function (q) { return q.c; }));
    CATEGORIAS.forEach(function (c) {
      const b = $('cat-' + c.id), vacio = !conPreguntas.has(c.id);
      b.setAttribute('aria-pressed', String(ajustes.categorias.indexOf(c.id) >= 0));
      b.disabled = vacio;
      b.title = vacio ? 'No tiene preguntas de este nivel' : '';
    });
    pintarAvisoAjustes();
  }

  function pintarAvisoAjustes() {
    const hay = banco(ajustes).length;
    const aviso = $('ajustes-aviso');
    let texto, puede = true;
    if (ajustes.equipos && !equiposCompletos(ajustes.jugadores)) {
      texto = 'Cada equipo necesita al menos un jugador.';
      puede = false;
    } else if (!ajustes.categorias.length) {
      texto = 'Elige al menos una categoría.';
      puede = false;
    } else if (hay < MIN_PREGUNTAS) {
      texto = 'Con estos ajustes solo hay ' + hay + (hay === 1 ? ' pregunta' : ' preguntas') + '. Añade categorías o cambia el nivel.';
      puede = false;
    } else if (hay < ajustes.total) {
      texto = 'Con estos ajustes hay ' + hay + ' preguntas: la partida será más corta.';
    } else {
      texto = hay + ' preguntas disponibles';
    }
    aviso.textContent = texto;
    aviso.classList.toggle('nota-alerta', !puede);
    $('btn-empezar').disabled = !puede;
  }

  function pintarAjustes() {
    pintarJugadores();
    pintarSegmentos();
    pintarCategorias();
  }

  // ---------- partida ----------

  function colorDe(j) { return COLORES[partida.jugadores[j].color]; }

  // ---------- el presentador comenta la partida ----------
  // Varias formas de decir lo de siempre («¡Correcto!», «¡Exacto!»…) y comentarios según lo que
  // pasa: una racha, un cambio de líder, una remontada… Son frases de audio/frases.mp3; la que no
  // esté grabada, no se usa.
  const VARIANTES = { correcto: ['correcto', 'ok_1', 'ok_2', 'ok_3', 'ok_4', 'ok_5'], incorrecto: ['incorrecto', 'mal_1', 'mal_2', 'mal_3', 'mal_4'],
    tiempo_agotado: ['tiempo_agotado', 'tiempo'], nadie_pulso: ['nadie_pulso', 'nadie_1', 'nadie_2'] };
  ['reto_ok', 'reto_mal', 'duelo_ok', 'racha3', 'racha4', 'racha5', 'racha_mas', 'finracha', 'remontada', 'empate_cabeza', 'reflejos',
    'prisas', 'animo', 'callados', 'rojos', 'mitad', 'apretado', 'escapada'].forEach(function (g) { VARIANTES[g] = [g + '_1', g + '_2']; });
  VARIANTES.lider = ['lider_1', 'lider_2', 'lider_3'];
  // Comentarios de poca monta: solo de vez en cuando, y nunca dos rondas seguidas con comentario.
  const FLOJOS = ['reflejos', 'prisas', 'animo'];
  // Cambios en cabeza: si dos van a la par y se adelantan uno a otro, no se comenta cada vez.
  const EN_CABEZA = ['lider', 'empate_cabeza'];
  const PUNTOS_PARA_CABEZA = 200;   // con menos puntos que estos, la partida acaba de empezar
  const MS_REFLEJOS = 400;       // pulsar antes de esto es pulsar rapidísimo
  const VENTAJA_ESCAPADA = 500;  // puntos de ventaja con los que el primero «se escapa»
  const ATRAS_REMONTADA = 300;   // puntos por detrás desde los que adelantar es una remontada
  const ultimaVariante = {};
  function hayFrase(k) { return !!(window.TS_FRASES || {})[k]; }
  // Una de las formas de decir «grupo», distinta de la última vez ('' si no hay ninguna grabada).
  function frase(grupo) {
    const v = (VARIANTES[grupo] || []).filter(hayFrase);
    if (!v.length) return '';
    let libres = v.filter(function (k) { return k !== ultimaVariante[grupo]; });
    if (!libres.length) libres = v;
    const k = libres[Math.floor(Math.random() * libres.length)];
    ultimaVariante[grupo] = k;
    return k;
  }
  // Los puntos de cada bando: de cada equipo si se juega por equipos, o de cada jugador.
  function puntosPorBando() {
    if (!partida.equipos) return partida.jugadores.map(function (j) { return j.puntos; });
    return [0, 1].map(function (e) { return partida.jugadores.reduce(function (t, j) { return t + (j.eq === e ? j.puntos : 0); }, 0); });
  }
  // Quién va primero en solitario (-1 si hay empate en cabeza).
  function liderDe(pts) {
    const max = Math.max.apply(null, pts);
    return pts.indexOf(max) === pts.lastIndexOf(max) ? pts.indexOf(max) : -1;
  }
  // La ventaja del primero sobre el segundo.
  function ventajaDe(pts) {
    const v = pts.slice().sort(function (a, b) { return b - a; });
    return v.length > 1 ? v[0] - v[1] : 0;
  }
  // Qué comentar de la ronda que acaba de resolverse: el grupo de frases, o ''. Como mucho un
  // comentario por ronda, y el mismo no se repite en dos rondas seguidas.
  function comentarioDe(j, acierto, porTiempo, antes, ptsAntes, ms) {
    const jug = partida.jugadores[j], pts = puntosPorBando();
    const lAntes = liderDe(ptsAntes), lAhora = liderDe(pts);
    const maxAntes = Math.max.apply(null, ptsAntes), max = Math.max.apply(null, pts);
    const bando = partida.equipos ? jug.eq : j;
    const c = [];
    if (lAhora >= 0 && lAhora !== lAntes && Math.max(maxAntes, max) >= PUNTOS_PARA_CABEZA) {
      // ¿Venía de muy atrás? (en las últimas rondas)
      const lejos = lAntes >= 0 && acierto && (partida.marcas || []).some(function (m) {
        return Math.max.apply(null, m) - m[lAhora] >= ATRAS_REMONTADA;
      });
      if (lejos) c.push('remontada');
      c.push('lider');
    }
    if (lAntes >= 0 && lAhora < 0 && max >= PUNTOS_PARA_CABEZA) c.push('empate_cabeza');
    if (acierto && jug.racha >= 3) c.push(jug.racha === 3 ? 'racha3' : (jug.racha === 4 ? 'racha4' : (jug.racha === 5 ? 'racha5' : 'racha_mas')));
    if (!acierto && antes.racha >= 3) c.push('finracha');
    // Números rojos: el primero que se queda por debajo de cero (pasadas las dos primeras preguntas).
    if (ptsAntes[bando] >= 0 && pts[bando] < 0 && partida.i >= 2 && pts.filter(function (x) { return x < 0; }).length === 1) c.push('rojos');
    if (lAhora >= 0 && ventajaDe(pts) >= VENTAJA_ESCAPADA && !(lAntes === lAhora && ventajaDe(ptsAntes) >= VENTAJA_ESCAPADA) && !esUltima()) c.push('escapada');
    if (!acierto && jug.malas === 3) c.push('animo');
    if (ms !== null && ms < MS_REFLEJOS) c.push(acierto ? 'reflejos' : (porTiempo ? '' : 'prisas'));
    const seguidas = partida.comentada === partida.i - 1;
    return c.filter(function (g) {
      if (!g || !(VARIANTES[g] || []).some(hayFrase)) return false;
      if (seguidas && (g === partida.comentario || (EN_CABEZA.indexOf(g) >= 0 && EN_CABEZA.indexOf(partida.comentario) >= 0))) return false;
      return FLOJOS.indexOf(g) < 0 || (!seguidas && Math.random() < 0.5);
    })[0] || '';
  }
  // «¡Llegamos a la mitad de la partida!»: al empezar la ronda que abre la segunda mitad, en
  // partidas de ocho preguntas o más.
  function fraseDeMitad() {
    const n = planeadas(partida);
    return n >= 8 && partida.i === Math.floor(n / 2) ? frase('mitad') : '';
  }
  // Apunta el comentario de la ronda (para no repetirse) y devuelve su frase.
  function comentar(grupo) {
    if (!grupo) return '';
    partida.comentario = grupo;
    partida.comentada = partida.i;
    return frase(grupo);
  }
  // Las puntuaciones de las últimas rondas, para saber si alguien remonta.
  function apuntarMarcas(ptsAntes) {
    partida.marcas = (partida.marcas || []).concat([ptsAntes]).slice(-5);
  }
  // Cómo nombra el presentador a un jugador: por su nombre ('n_dani') si es uno de los que tiene
  // grabados y nadie más en la partida se llama igual; si no, por el color de su pulsador ('rojo').
  function nombreConVoz(j) {
    const id = NOMBRES_CON_VOZ[nombreLlano(j.nombre)];
    return id && (window.TS_FRASES || {})['pulsa_n_' + id] ? id : '';
  }
  function vozDe(j) {
    const jug = partida.jugadores[j], id = nombreConVoz(jug);
    if (id && !partida.jugadores.some(function (o, k) { return k !== j && nombreConVoz(o) === id; })) return 'n_' + id;
    return COLORES[jug.color].id;
  }
  // El anuncio de un duelo: la frase entera si los dos van por color; si alguno va por su nombre,
  // en dos trozos («¡Duelo! Dani contra…» y «¡Rojo!»).
  function clavesDeDuelo(a, b) {
    const x = vozDe(a), y = vozDe(b);
    if (x.indexOf('n_') && y.indexOf('n_')) return ['f:duelo_' + parDeColores(a, b)];
    return ['f:duelo1_' + x, 'f:color_' + y];
  }
  function ronda() { return partida.rondas[partida.i]; }
  function preguntaActual() { return porId.get(ronda().q); }
  // ¿Es una pregunta para escuchar (una melodía o una canción) y no para leer?
  function sonora(q) { return !!(q.m || q.ap); }
  // Las del tema «Fotos»: en vez de una pregunta leída, una foto que se va aclarando.
  function visual(q) { return !!q.f; }
  // En «Cine» y en «Series» casi todo son descripciones («Un niño mago…») y se pide el título;
  // pero hay también preguntas normales («¿Qué director…?»): con esas no se anuncia «¿Qué película es?».
  function conPregunta(q) { return !!ENUNCIADO[q.c] && !q.m && !q.ap && !q.f && q.p.charAt(0) === '¿'; }
  // De una canción se pregunta unas veces el título y otras quién la canta («art» en la ronda).
  // (Solo en el tema «Canciones», que lleva el artista aparte; en las bandas sonoras, nunca.)
  function porArtista() { return !!partida && !!preguntaActual().ar && ronda().art === true; }
  // Lo que se pregunta, escrito. (art: si de la canción se pide el artista)
  function enunciadoDe(q, art) { return q.ar && art ? PREGUNTA_ARTISTA : q.p; }
  // Cómo llamar a lo que suena en una pregunta con fragmento de Apple.
  function loQueSuena(q) { return q.c === 'bandas' ? 'la música' : 'la canción'; }
  // La respuesta, escrita. Si se preguntaba por el artista, él va delante: «Mecano («Hijo de la luna»)».
  function respuestaDe(q, art) {
    if (!art || !q.ar) return q.r;
    const cola = ', de ' + q.ar;
    return q.r.slice(-cola.length) === cola ? q.ar + ' («' + q.r.slice(0, -cola.length) + '»)' : q.r;
  }
  // «A, B y C» (o «A e Indiana Jones»).
  function enLista(v) {
    if (v.length < 2) return v.join('');
    const ultimo = v[v.length - 1];
    return v.slice(0, -1).join(', ') + (/^h?i(?!e)/i.test(ultimo) ? ' e ' : ' y ') + ultimo;
  }
  // Una música puede sonar en más de una película o serie famosa: todas valen como respuesta.
  function tambienDe(q) { return q.tb && q.tb.length ? 'También suena en ' + enLista(q.tb) : ''; }
  // Pone la respuesta en su cartel: lo principal en grande y debajo, si las hay, las otras que valen.
  function ponRespuesta(idTexto, idTambien, q, art) {
    const mas = tambienDe(q);
    $(idTexto).textContent = respuestaDe(q, art);
    $(idTambien).textContent = mas;
    $(idTambien).hidden = !mas;
  }
  // La frase con la que el presentador anuncia el tema.
  function fraseDeTema(q, art) {
    if (q.ar && art) return 'f:cat_' + q.c + '_quien';
    return 'f:cat_' + q.c + (conPregunta(q) && hayFrase('cat_' + q.c + '_solo') ? '_solo' : '');
  }
  // Lo que dice el presentador para anunciar una pregunta: el tema y, si hace falta, qué se pide.
  // (En «Instrumentos» y en las canciones el anuncio del tema ya hace la pregunta.)
  function anuncioDe(q, art) {
    const claves = [fraseDeTema(q, art)];
    if (q.m && q.c !== 'instrumentos') claves.push('f:escucha_melodia');
    if (q.f) claves.push('f:foto_' + q.ft);
    return claves;
  }
  function esUltima() { return partida.i >= partida.rondas.length - 1; }
  function enJuego() { return pantalla === 'p-juego' && fase !== null; }

  function puedePulsar(j) {
    const r = ronda();
    if (r.tipo === 'duelo') return j === r.a || j === r.b;
    if (r.tipo === 'reto') return j === r.j;
    if (r.tipo === 'desempate') return r.js.indexOf(j) >= 0;
    return true;
  }

  // ---------- desempate ----------

  // Las preguntas de la partida sin contar las de desempate, que se añaden al final si hacen falta.
  function planeadas(p) { return p.rondas.filter(function (r) { return r.tipo !== 'desempate'; }).length; }
  function desempates(p) { return p.rondas.length - planeadas(p); }

  // Los que van primeros con los mismos puntos (por equipos, todos si los dos equipos van igualados).
  function empatados(p) {
    const todos = p.jugadores.map(function (_, j) { return j; });
    if (p.equipos) {
      return puntosDeEquipo(p.jugadores, 0, 'puntos') === puntosDeEquipo(p.jugadores, 1, 'puntos') ? todos : [];
    }
    const mas = Math.max.apply(null, p.jugadores.map(function (j) { return j.puntos; }));
    const primeros = todos.filter(function (j) { return p.jugadores[j].puntos === mas; });
    return primeros.length > 1 ? primeros : [];
  }

  // ¿Acabadas las preguntas, hay que desempatar?
  function tocaDesempate(p) {
    return desempates(p) < MAX_DESEMPATES && empatados(p).length > 1;
  }

  // Una pregunta para el desempate: mejor de las que se leen (no hay que cargar nada) y sin ver.
  function preguntaDeDesempate() {
    const dentro = new Set();
    partida.rondas.forEach(function (r) { (r.op || [r.q]).forEach(function (id) { dentro.add(id); }); });
    const libres = mejorDificiles(banco(ajustes).filter(function (q) { return !dentro.has(q.id); }));
    const gustos = [
      function (q) { return !sonora(q) && !usadas.has(q.id); },
      function (q) { return !sonora(q); },
      function (q) { return !usadas.has(q.id); },
      function () { return true; },
    ];
    for (let k = 0; k < gustos.length; k++) {
      const lista = libres.filter(gustos[k]);
      if (lista.length) return barajar(lista)[0];
    }
    return null;
  }

  // Tras la última pregunta, con empate en cabeza: una más, solo para los empatados. Quien
  // acierte se pone por delante; quien falle, por detrás. Devuelve si la ha añadido.
  function anadirDesempate() {
    if (!esUltima() || !tocaDesempate(partida)) return false;
    const q = preguntaDeDesempate();
    if (!q) return false;
    partida.rondas.push({ tipo: 'desempate', js: empatados(partida), q: q.id });
    return true;
  }

  // Corta todo lo que estuviera en marcha del paso anterior.
  function limpiarRonda() {
    serie++;
    pararCuenta();
    relojes.forEach(function (r) { r.cancelar(); });
    relojes = [];
    S.callar();
    S.pararMelodia();
    if (C) C.parar();
  }

  function luego(ms, fn) {
    const mia = serie;
    const r = T.despues(ms, function () { if (mia === serie) fn(); });
    relojes.push(r);
    return r;
  }

  // Dice los clips y sigue. Sin voz, espera lo que se tardaría en leerlo.
  function narrar(claves, msSinVoz, fn) {
    if (!S.hayVoz()) { luego(msSinVoz, fn); return; }
    const mia = serie;
    S.decir(claves, function () { if (mia === serie) fn(); });
  }

  function clavesDeRonda(k) {
    const r = partida.rondas[k];
    if (!r) return [];
    const claves = [];
    // En un reto por votar puede salir cualquiera de los temas que se ofrecen.
    (r.op || [r.q]).forEach(function (id) {
      const q = porId.get(id);
      claves.push(fraseDeTema(q, false), 'r:' + q.id);
      if (q.m) claves.push('m:' + q.m); else if (q.ar) claves.push('f:cat_' + q.c + '_quien'); else if (q.f) claves.push('f:foto_' + q.ft); else if (!q.ap) claves.push('p:' + q.id);
    });
    if (r.tipo === 'duelo') clavesDeDuelo(r.a, r.b).forEach(function (c) { claves.push(c); });
    if (r.tipo === 'reto') claves.push('f:reto_' + vozDe(r.j));
    if (r.tipo === 'desempate') claves.push('f:desempate', 'f:desempate_otra');
    return claves;
  }

  function parDeColores(a, b) {
    const x = partida.jugadores[a].color, y = partida.jugadores[b].color;
    return COLORES[Math.min(x, y)].id + '_' + COLORES[Math.max(x, y)].id;
  }

  function empezarPartida(conBienvenida) {
    if (ajustes.jugadores.length < MIN_JUGADORES || banco(ajustes).length < MIN_PREGUNTAS) return;
    if (ajustes.equipos && !equiposCompletos(ajustes.jugadores)) return;
    S.desbloquear();
    if (C) C.desbloquear();
    S.rearmarAviso();
    pedirPantallaEncendida();
    limpiarRonda();
    if (!salaId) salaId = nuevaClave();
    partida = {
      v: 1,
      sala: salaId,
      jugadores: ajustes.jugadores.map(function (j) {
        return { color: j.color, nombre: nombreDe(j), eq: j.eq, puntos: 0, racha: 0, aciertos: 0, fallos: 0, mejor: 0, pulsos: 0, msPulso: 0, malas: 0, temas: {} };
      }),
      equipos: ajustes.equipos,
      rondas: planificar(ajustes),
      i: 0,
      resuelta: false,
    };
    guardada = null;
    guardarUsadas();
    entrarEnJuego(conBienvenida);
  }

  function continuarPartida() {
    if (!guardada) return;
    S.desbloquear();
    if (C) C.desbloquear();
    S.rearmarAviso();
    pedirPantallaEncendida();
    limpiarRonda();
    partida = guardada;
    guardada = null;
    salaId = partida.sala;
    if (partida.resuelta) {
      if (esUltima() && !anadirDesempate()) { irAlFinal(); return; }
      partida.i++;
      partida.resuelta = false;
    }
    entrarEnJuego(false);
  }

  function entrarEnJuego(conBienvenida) {
    const fijas = ['correcto', 'incorrecto', 'tiempo_agotado', 'nadie_pulso', 'suma_100', 'suma_150',
      'resta_100', 'enhorabuena', 'empate', 'desempate', 'ultima', 'escucha_melodia', 'reto_tema',
      'premios', 'premio_rapido', 'premio_racha', 'premio_fallon'];
    if (partida.equipos) fijas.push('equipos', 'gana_sol', 'gana_luna');
    // Las otras formas de decir lo mismo, los comentarios y los premios nuevos.
    Object.keys(VARIANTES).forEach(function (g) { VARIANTES[g].forEach(function (k) { if (fijas.indexOf(k) < 0 && hayFrase(k)) fijas.push(k); }); });
    ['premio_punteria', 'premio_nervioso', 'premio_prudente'].forEach(function (k) { if (hayFrase(k)) fijas.push(k); });
    partida.jugadores.forEach(function (j, k) {
      const v = vozDe(k);
      fijas.push('pulsa_' + v, 'gana_' + v, 'color_' + v);
    });
    reservas = [];
    if (C && cancionesDesde(0).length) {
      fijas.push('sin_cancion', 'sin_musica');
      // Unas canciones de reserva, por si alguna de la partida ya no se puede poner: a partes
      // iguales de cada tema con fragmentos (canciones, bandas sonoras) que salga en la partida.
      const dentro = new Set(), temas = [];
      partida.rondas.forEach(function (r) {
        (r.op || [r.q]).forEach(function (id) {
          dentro.add(id);
          const q = porId.get(id);
          if (q.ap && temas.indexOf(q.c) < 0) temas.push(q.c);
        });
      });
      const libres = barajar(banco(ajustes).filter(function (q) { return q.ap && !dentro.has(q.id); }));
      const montones = temas.map(function (c) { return libres.filter(function (q) { return q.c === c; }); });
      while (reservas.length < RESERVAS && montones.some(function (m) { return m.length; })) {
        montones.forEach(function (m) { if (m.length && reservas.length < RESERVAS) reservas.push(m.shift()); });
      }
      pedirCanciones(0);
    }
    S.precargar(fijas.map(function (f) { return 'f:' + f; }));
    pintarPartida();
    mostrar('p-juego');
    if (conBienvenida) entrada(); else empezarRonda();
  }

  function entrada() {
    limpiarRonda();
    fase = 'entrada';
    armado = false;
    quien = null;
    ultimo = null;
    voto = null;
    S.precargar(clavesDeRonda(partida.i));
    pintarEntrada();
    const saludo = partida.equipos ? ['f:bienvenida', 'f:equipos'] : ['f:bienvenida'];
    luego(S.fx.entrada() || 350, function () { narrar(saludo, 1600, empezarRonda); });
  }

  function empezarRonda(trasVoto) {
    // En un reto, antes de la pregunta los demás eligen el tema.
    if (ronda().tipo === 'reto' && ronda().op && trasVoto !== true) { abrirVotacion(); return; }
    limpiarRonda();
    const r = ronda(), q = preguntaActual();
    voto = null;
    fase = 'leyendo';
    armado = false;
    quien = null;
    ultimo = null;
    partida.resuelta = false;
    // Canción: ¿título o artista? Se decide una vez y se guarda con la partida.
    if (q.ar && typeof r.art !== 'boolean') r.art = Math.random() < PARTE_ARTISTA;
    usadas.add(q.id);
    guardarUsadas();
    guardarPartida();
    llave = nuevaClave();
    ultimoResultado = null;
    S.precargar(clavesDeRonda(partida.i));
    S.precargar(clavesDeRonda(partida.i + 1));
    cambiosDeCancion = 0;
    fotoNitidez = 0;
    if (F) fotosDeRonda(partida.i).concat(fotosDeRonda(partida.i + 1)).forEach(function (x) { F.cargar(x).catch(function () { /* se verá al ir a enseñarla */ }); });
    if (C) {
      // Si la primera vez Apple no contestó, se vuelve a preguntar.
      pedirCanciones(partida.i);
      C.preparar(q.ap ? [q.ap] : cancionesDeRonda(partida.i + 1));
    }
    pintarRonda();

    const previas = [];
    if (r.tipo === 'desempate') previas.push(desempates(partida) > 1 ? 'f:desempate_otra' : 'f:desempate');
    else if (planeadas(partida) > 1 && partida.i === planeadas(partida) - 1) {
      previas.push('f:ultima');
      // Si el primero y el segundo están a un acierto, todo puede cambiar.
      const pts = puntosPorBando();
      const apretado = Math.max.apply(null, pts) > 0 && ventajaDe(pts) <= PUNTOS_ACIERTO ? frase('apretado') : '';
      if (apretado) previas.push('f:' + apretado);
    } else if (trasVoto !== true) {
      const mitad = fraseDeMitad();
      if (mitad) previas.push('f:' + mitad);
    }
    if (r.tipo === 'duelo') clavesDeDuelo(r.a, r.b).forEach(function (c) { previas.push(c); });
    if (r.tipo === 'reto' && trasVoto !== true) previas.push('f:reto_' + vozDe(r.j));
    anuncioDe(q, r.art).forEach(function (c) { previas.push(c); });

    // La pregunta empieza cuando ha pasado el tiempo de armado y el
    // presentador ha terminado de anunciar la ronda.
    let pasoArmado = false, pasoAnuncio = false;
    const intentar = function () { if (pasoArmado && pasoAnuncio) leerPregunta(); };
    luego(ARMADO_MS, function () { pasoArmado = true; intentar(); });
    narrar(previas, 900, function () { pasoAnuncio = true; intentar(); });
  }

  // ---------- reto: los demás eligen el tema ----------

  function abrirVotacion() {
    limpiarRonda();
    const r = ronda();
    fase = 'votando';
    armado = false;
    quien = null;
    ultimo = null;
    partida.resuelta = false;
    guardarPartida();
    llave = nuevaClave();
    ultimoResultado = null;
    voto = { op: r.op.slice(), locales: [], remotos: new Map(), elegida: null, suerte: false, narrado: false };
    S.precargar(clavesDeRonda(partida.i));
    pintarVotacion();
    // Se puede votar mientras el presentador lo anuncia; la cuenta atrás empieza cuando termina.
    const mitad = fraseDeMitad();
    narrar((mitad ? ['f:' + mitad] : []).concat(['f:reto_' + vozDe(r.j), 'f:reto_tema']), 1200, function () {
      voto.narrado = true;
      const e = estadoVoto();
      if (e.hechos >= e.total) cerrarVotacion(); else cuenta(SEG_VOTAR, cerrarVotacion);
    });
  }

  // Quién falta por votar. Los que juegan con su móvil votan en él; el resto, en esta pantalla,
  // un toque por persona.
  // ¿Vota este jugador el tema del reto? Los demás; por equipos, solo los rivales del retado.
  function puedeVotar(j) {
    const r = ronda();
    if (r.tipo !== 'reto' || j === r.j) return false;
    return !partida.equipos || partida.jugadores[j].eq !== partida.jugadores[r.j].eq;
  }

  function estadoVoto() {
    let huecos = 0, moviles = 0, total = 0;
    partida.jugadores.forEach(function (jug, j) {
      if (!puedeVotar(j)) return;
      total++;
      if (voto.remotos.has(j)) return;
      if (remotos.has(jug.color)) moviles++; else huecos++;
    });
    const locales = Math.min(voto.locales.length, huecos);
    return { huecos: huecos, faltanAqui: huecos - locales, faltanMoviles: moviles,
      hechos: voto.remotos.size + locales, total: total };
  }

  function recuentoVotos() {
    const n = voto.op.map(function () { return 0; });
    voto.locales.slice(0, estadoVoto().huecos).forEach(function (k) { n[k]++; });
    voto.remotos.forEach(function (k) { n[k]++; });
    return n;
  }

  function votarAqui(k) {
    if (fase !== 'votando' || !voto || voto.elegida !== null || T.enPausa()) return;
    if (estadoVoto().faltanAqui <= 0) return;
    voto.locales.push(k);
    S.fx.tic(false);
    vibrar(30);
    revisarVotacion();
  }

  function revisarVotacion() {
    refrescarVotacion();
    const e = estadoVoto();
    // Con todos los votos se cierra en cuanto el presentador termina de anunciarlo.
    if (e.hechos >= e.total && voto.narrado) cerrarVotacion();
  }

  function cerrarVotacion() {
    if (fase !== 'votando' || !voto || voto.elegida !== null) return;
    limpiarRonda();
    const n = recuentoVotos();
    const max = Math.max.apply(null, n);
    const empatadas = [];
    n.forEach(function (x, k) { if (x === max) empatadas.push(k); });
    // Con empate (o si nadie ha votado), a suertes entre los temas más votados.
    voto.elegida = empatadas[Math.floor(Math.random() * empatadas.length)];
    voto.suerte = empatadas.length > 1;
    voto.cuenta = n;
    const r = ronda();
    voto.op.forEach(function (id, k) { if (k !== voto.elegida) S.soltar(id, porId.get(id).m); });
    r.q = voto.op[voto.elegida];
    delete r.op;
    guardarPartida();
    S.fx.listo();
    refrescarVotacion();
    luego(1600, function () { empezarRonda(true); });
  }

  // Activa los pulsadores. Con aviso sonoro, salvo que vaya a sonar una melodía.
  // Si alguien juega con su móvil, primero se avisa a los móviles y esta pantalla espera lo que
  // tarda el aviso en llegar: así se puede pulsar a la vez en todas partes, y quien pulsa en esta
  // pantalla no sale con ventaja. «aqui» se llama cuando ya se puede pulsar en esta pantalla.
  function armar(conAviso, aqui) {
    if (armado) { if (aqui) aqui(); return; }
    armado = true;
    tArmado = 0;
    tAnuncio = Date.now();
    difundir();
    const mia = ++serieArmado, deRonda = serie;
    const listo = function () {
      if (mia !== serieArmado || !armado) return;
      tArmado = performance.now();
      $('pulsadores').classList.remove('sin-armar');
      if (conAviso) S.fx.listo();
      if (aqui && deRonda === serie) aqui();
    };
    const espera = adelantoDeRed();
    if (espera > 0) T.despues(espera * T.VEL, listo); else listo();
  }

  // ---------- con móviles: que nadie pulse con ventaja ----------

  // Cada móvil contesta a la pregunta recién anunciada con la hora de su reloj. Con eso se mide lo
  // que tarda la ida y vuelta y cuánto adelanta su reloj respecto al de esta pantalla.
  function anotarEco(id, eco) {
    if (!llaveAnunciada || !Array.isArray(eco) || eco[0] !== llaveAnunciada || !Number.isFinite(eco[1])) return;
    let m = sincro.get(id);
    if (!m) { m = { llave: '', muestras: [] }; sincro.set(id, m); }
    if (m.llave === llaveAnunciada) return;   // una medida por pregunta
    m.llave = llaveAnunciada;
    const iv = Date.now() - tLlave;
    if (iv < 0 || iv > RETARDO_MAX_MS * 2) return;   // contestó tarde (acababa de conectarse): no vale de medida
    // (el móvil contestó a mitad de camino entre el anuncio y ahora)
    m.muestras.push({ iv: iv, desfase: eco[1] - (tLlave + iv / 2) });
    if (m.muestras.length > 6) m.muestras.shift();
  }

  // La mejor medida de un móvil: la de menos retraso, que es la más fiable.
  function medidaDe(id) {
    const m = id ? sincro.get(id) : null;
    if (!m || !m.muestras.length) return null;
    return m.muestras.reduce(function (a, b) { return b.iv < a.iv ? b : a; });
  }

  function retardoDe(id) {
    const m = medidaDe(id);
    return Math.min(RETARDO_MAX_MS, m ? m.iv : RETARDO_SUPUESTO_MS);
  }

  // Lo que tarda en llegar a los móviles el aviso de que ya se puede pulsar: la mitad de la ida y
  // vuelta. Se toma el móvil de en medio: esta pantalla va a la par de un móvil normal, y uno con
  // muy mala conexión no hace esperar a los demás.
  function adelantoDeRed() {
    const v = [];
    partida.jugadores.forEach(function (jug, j) {
      const id = remotos.get(jug.color);
      if (id && puedePulsar(j)) v.push(retardoDe(id));
    });
    if (!v.length) return 0;
    v.sort(function (x, y) { return x - y; });
    return Math.min(ADELANTO_MAX_MS, Math.round(v[Math.floor((v.length - 1) / 2)] / 2));
  }

  // ¿Algún móvil de la partida no tiene cargada todavía la foto? (los que no lo dicen no cuentan)
  function faltaFotoEnMoviles(q) {
    const ids = Array.from(remotos.values());
    return paresActuales.some(function (p) {
      const d = p.datos;
      return !p.yo && !!d && d.rol === 'jugador' && d.sala === salaId && d.fl !== undefined && ids.indexOf(p.id) >= 0 && d.fl !== q.id;
    });
  }

  // ¿Hay que esperar a que el presentador termine de leer para poder pulsar?
  // Es una opción de la partida; con la voz apagada no hay a quién esperar.
  function esperaAlPresentador() {
    return ajustes.esperar && S.hayVoz();
  }

  function leerPregunta() {
    const q = preguntaActual();
    if (q.f) { mostrarFoto(); return; }
    // Con una melodía se puede pulsar en cuanto empieza a sonar.
    if (q.ap) { sonarCancion(); return; }
    if (q.m) { armar(false); sonarMelodia(); return; }
    const esperar = esperaAlPresentador();
    if (!esperar) armar(true);
    ponerEstado(esperar ? 'Espera a que termine la pregunta' : (S.hayVoz() ? 'El presentador lee la pregunta' : 'Lee la pregunta'), '');
    marcos.panel.modo('baile');
    narrar(['p:' + q.id], 1200 + q.p.length * 55, abrirCuenta);
  }

  function sonarMelodia() {
    const q = preguntaActual();
    const mia = serie;
    S.desbloquear();
    const ms = S.tocarMelodia(MELODIAS[q.m], function () { if (mia === serie) abrirCuenta(); });
    $('panel-melodia').classList.toggle('sonando', !!ms);
    marcos.panel.modo('baile');
    if (ms) {
      ponerEstado(q.c === 'instrumentos' ? '¿Qué instrumento suena?' : 'Suena la melodía', '');
      // Por si el navegador no avisa del final de la melodía.
      luego(ms + 2000, function () { S.pararMelodia(); abrirCuenta(); });
    } else {
      ponerEstado('No se puede reproducir ' + (q.c === 'instrumentos' ? 'el sonido' : 'la melodía') + '. Toca «Oír otra vez».', '');
      luego(1500, abrirCuenta);
    }
  }

  function repetirMelodia() {
    const q = preguntaActual();
    if ((fase !== 'leyendo' && fase !== 'abierta') || !sonora(q) || T.enPausa()) return;
    limpiarRonda();
    fase = 'leyendo';
    if (q.ap) {
      // (este toque sirve además para que el navegador deje sonar la canción)
      if (C) C.desbloquear();
      difundir();
      sonarCancion(true);
      return;
    }
    armar(false);
    difundir();
    sonarMelodia();
  }

  // ---------- fotos ----------

  // Las preguntas con foto de una ronda (en un reto por votar, las de todos los temas que se ofrecen).
  function fotosDeRonda(k) {
    const r = partida.rondas[k];
    return r ? (r.op || [r.q]).map(function (id) { return porId.get(id); }).filter(visual) : [];
  }

  function pintarFoto() {
    if (!F || !partida || !fotoALaVista || !visual(preguntaActual())) return;
    if (fotoEnCamino === serie) return;   // (se enseña aquí cuando el aviso ha llegado a los móviles)
    $('panel-foto').classList.toggle('vista', F.pintar($('foto-lienzo'), preguntaActual(), fotoNitidez));
  }

  // De quién es la foto: se enseña con la respuesta.
  function ponerCredito(id, q, visible) {
    const c = visible && F && q ? F.credito(q) : null, a = $(id);
    a.hidden = !c;
    a.textContent = c ? c.texto : '';
    if (c) a.href = c.enlace; else a.removeAttribute('href');
  }

  // El presentador ya ha dicho qué se pide: toca enseñar la foto. Si hace falta, se espera a que
  // cargue aquí y en los móviles (a los móviles no mucho), para que todos la vean a la vez.
  function mostrarFoto() {
    const q = preguntaActual();
    marcos.panel.modo('baile');
    const mia = serie;
    let hecho = false, vueltas = 0;
    const fin = function (bien) {
      if (hecho || mia !== serie) return;
      hecho = true;
      if (bien) destaparFoto(); else fotoFallida();
    };
    const lista = function () { return F.lista(q) && (!faltaFotoEnMoviles(q) || vueltas * 100 >= FOTO_MOVILES_MS); };
    if (lista()) { destaparFoto(); return; }
    if (!F.lista(q)) {
      ponerEstado('Cargando la foto…', '');
      F.cargar(q).then(function () { if (lista()) fin(true); }, function () { fin(false); });
    }
    const mirar = function () {
      if (hecho || mia !== serie) return;
      if (lista()) { fin(true); return; }
      if (++vueltas === 5) ponerEstado('Cargando la foto…', '');
      luego(100, mirar);
    };
    luego(100, mirar);
    luego(FOTO_ESPERA_MS, function () { fin(F.lista(q)); });
  }

  // La foto aparece borrosa y se va aclarando. Se puede pulsar desde el primer momento: quien se
  // adelanta se la juega. Si en los ajustes de la partida se ha pedido que las fotos no se
  // difuminen, sale nítida y empieza ya la cuenta atrás.
  function destaparFoto() {
    fotoALaVista = true;
    if (!ajustes.difuminar) { abrirCuenta(); return; }
    fotoNitidez = 0;
    const avanzar = function () {
      fotoNitidez = Math.min(1, fotoNitidez + FOTO_PASO_MS / FOTO_MS);
      pintarFoto();
      if (fotoNitidez >= 1) abrirCuenta(); else luego(FOTO_PASO_MS, avanzar);
    };
    // (los móviles la enseñan en cuanto les llega el aviso; aquí, a la vez que ellos)
    fotoEnCamino = serie;
    armar(true, function () {
      fotoEnCamino = -1;
      pintarFoto();
      ponerEstado('La foto se va aclarando', '');
      luego(FOTO_PASO_MS, avanzar);
    });
  }

  // La foto no carga: la ronda sigue con otra pregunta, como cuando no se puede poner una canción.
  function fotoFallida() {
    limpiarRonda();
    fase = 'leyendo';
    const otra = sustituta();
    if (otra) { cambiarPregunta(otra); return; }
    // No hay con qué cambiarla (solo se juega con fotos): la ronda sigue, y si la foto llega
    // tarde se enseña igual.
    ponerEstado('La foto no se puede ver', '');
    const mia = serie;
    F.cargar(preguntaActual()).then(function () { if (mia === serie) pintarFoto(); }, function () {});
    luego(1500, abrirCuenta);
  }

  // ---------- canciones ----------

  // Las pistas de Apple de una ronda (en un reto por votar, las de todos los temas que se ofrecen).
  function cancionesDeRonda(k) {
    const r = partida.rondas[k];
    const ids = [];
    if (r) (r.op || [r.q]).forEach(function (id) { if (porId.get(id).ap) ids.push(porId.get(id).ap); });
    return ids;
  }

  function cancionesDesde(k) {
    let ids = [];
    for (let i = k; i < partida.rondas.length; i++) ids = ids.concat(cancionesDeRonda(i));
    return ids;
  }

  // Pregunta a Apple, de una vez, dónde están las canciones que quedan y las de reserva.
  function pedirCanciones(k) {
    const ids = cancionesDesde(k);
    if (ids.length) C.resolver(ids.concat(reservas.map(function (q) { return q.ap; })));
  }

  // «insistir»: lo pide alguien con «Oír otra vez», así que se intenta aunque Apple acabe de fallar.
  function sonarCancion(insistir) {
    const q = preguntaActual();
    const mia = serie;
    const panel = $('panel-melodia');
    panel.classList.remove('sonando');
    marcos.panel.modo('baile');
    if (!C) { cancionFallida('sin'); return; }
    S.desbloquear();
    ponerEstado('Cargando ' + loQueSuena(q) + '…', '');
    const ms = C.tocar(q.ap, {
      insistir: insistir === true,
      alEmpezar: function () {
        if (mia !== serie) return;
        // Se puede pulsar cuando suena de verdad, no mientras se carga.
        armar(false);
        panel.classList.add('sonando');
        ponerEstado('Suena ' + loQueSuena(q), '');
      },
      alTerminar: function () { if (mia === serie) abrirCuenta(); },
      alFallar: function (motivo) { if (mia === serie) cancionFallida(motivo); },
    });
    // Por si el navegador no avisa del final de la canción.
    luego(ms + 2000, function () { C.parar(); abrirCuenta(); });
  }

  // La canción no suena. Si es que no se puede cargar (Apple ya no la tiene o no hay conexión
  // con Apple), la ronda sigue con otra pregunta. Si es el navegador, que exige un toque, vale
  // con «Oír otra vez».
  function cancionFallida(motivo) {
    limpiarRonda();
    fase = 'leyendo';
    $('panel-melodia').classList.remove('sonando');
    const otra = motivo === 'bloqueo' ? null : sustituta();
    if (otra) { cambiarPregunta(otra); return; }
    const cosa = loQueSuena(preguntaActual());
    ponerEstado(motivo === 'bloqueo' ? 'Toca «Oír otra vez» para escuchar ' + cosa : 'No se puede cargar ' + cosa + '. Toca «Oír otra vez».', '');
    luego(1500, abrirCuenta);
  }

  // Con qué cambiar una canción que no se puede poner: mejor otra del mismo tema que se sepa
  // que tiene fragmento; si no la hay (Apple no contesta), una pregunta de otro tema.
  function sustituta() {
    const dentro = new Set();
    partida.rondas.forEach(function (r) { (r.op || [r.q]).forEach(function (id) { dentro.add(id); }); });
    if (cambiosDeCancion < MAX_CAMBIOS_CANCION) {
      const tema = preguntaActual().c;
      const lista = reservas.filter(function (q) { return q.c === tema && !dentro.has(q.id) && C && C.lista(q.ap); });
      if (lista.length) return lista[0];
    }
    const libres = mejorDificiles(banco(ajustes).filter(function (q) { return !q.ap && !q.f && !dentro.has(q.id); }));
    const nuevas = libres.filter(function (q) { return !usadas.has(q.id); });
    return barajar(nuevas.length ? nuevas : libres)[0] || null;
  }

  function cambiarPregunta(nueva) {
    const r = ronda(), vieja = preguntaActual();
    usadas.delete(vieja.id);
    S.soltar(vieja.id, vieja.m);
    r.q = nueva.id;
    usadas.add(nueva.id);
    guardarUsadas();
    guardarPartida();
    S.precargar(clavesDeRonda(partida.i));
    pintarRonda();
    difundir();
    if (nueva.ap) {
      // Otra canción: nadie sabía cuál iba a sonar, así que no hace falta anunciar el cambio.
      cambiosDeCancion++;
      sonarCancion();
      return;
    }
    const que = vieja.f ? 'foto' : (vieja.c === 'bandas' ? 'musica' : 'cancion');
    const aviso = { foto: 'Esa foto no se puede ver', musica: 'Esa música no se puede poner', cancion: 'Esa canción no se puede poner' };
    ponerEstado(aviso[que] + ': cambio de pregunta', '');
    narrar(['f:sin_' + que].concat(anuncioDe(nueva, false)), 1800, leerPregunta);
  }

  // «Repetir pregunta»: solo si la lee el presentador, y cuando ha terminado de leerla.
  function pintarReleer() {
    const cabe = !!partida && fase !== 'votando' && !sonora(preguntaActual()) && !visual(preguntaActual()) && S.hayVoz();
    $('btn-releer').hidden = !cabe;
    $('btn-releer').disabled = fase !== 'abierta';
  }

  // El presentador lee otra vez la pregunta y la cuenta atrás vuelve a empezar.
  function repetirPregunta() {
    if (fase !== 'abierta' || sonora(preguntaActual()) || visual(preguntaActual()) || T.enPausa() || !S.hayVoz()) return;
    limpiarRonda();
    fase = 'leyendo';
    pintarReleer();
    ponerEstado('El presentador repite la pregunta', '');
    marcos.panel.modo('baile');
    difundir();
    narrar(['p:' + preguntaActual().id], 0, abrirCuenta);
  }

  function abrirCuenta() {
    if (fase !== 'leyendo') return;
    fase = 'abierta';
    pintarReleer();
    $('panel-melodia').classList.remove('sonando');
    // Si aún no lo estaban, se activan los pulsadores: el presentador ha terminado y ya se puede
    // pulsar. (Una foto que sale ya nítida se enseña aquí a la vez que en los móviles.)
    const foto = visual(preguntaActual());
    if (foto) { fotoNitidez = 1; fotoALaVista = true; }
    if (foto && !armado) fotoEnCamino = serie;
    armar(true, function () { fotoEnCamino = -1; pintarFoto(); });
    difundir();
    const r = ronda();
    cuenta(SEG_PULSAR, function () {
      if (r.tipo === 'reto') resolver(r.j, false, true); else nadie(false);
    }, undefined, !sonora(preguntaActual()));
  }

  // Cuenta atrás: las bombillas del panel se apagan una a una.
  // (musica: con la música de tensión de fondo; no mientras suena una canción o se vota)
  function cuenta(segundos, alAgotar, colorCss, musica) {
    pararCuenta();
    if (musica) S.tension.empezar(segundos);
    const mia = ++serieCuenta;
    const n = marcos.panel.total;
    const paso = segundos * 1000 / n;
    let apagadas = 0;
    let mostrado = segundos;
    marcos.panel.modo('cuenta', colorCss);
    ponerEstado(String(segundos), 'cuenta');
    const avanzar = function () {
      if (mia !== serieCuenta) return;
      apagadas++;
      marcos.panel.apagar(apagadas);
      const quedan = Math.ceil(segundos * (1 - apagadas / n) - 1e-6);
      if (quedan !== mostrado) {
        mostrado = quedan;
        const urgente = quedan <= 5;
        ponerEstado(String(quedan), urgente ? 'cuenta urgente' : 'cuenta');
        if (urgente) marcos.panel.modo('urgente');
        marcos.panel.apagar(apagadas);
        if (quedan > 0) S.fx.tic(urgente);
      }
      if (apagadas >= n) {
        relojCuenta = null;
        alAgotar();
        return;
      }
      relojCuenta = T.despues(paso, avanzar);
    };
    relojCuenta = T.despues(paso, avanzar);
  }

  function pararCuenta() {
    serieCuenta++;
    S.tension.parar();
    if (relojCuenta) relojCuenta.cancelar();
    relojCuenta = null;
  }

  // Alguien pulsa: en esta pantalla, o en su móvil («toque», con la hora de su reloj y lo que tardó
  // desde que pudo pulsar allí). No gana la pulsación que llega antes, sino la que se hizo antes:
  // por eso, con móviles, se espera un instante por si viene de camino una anterior.
  function pulsar(j, toque) {
    if (!partida || pantalla !== 'p-juego' || T.enPausa()) return;
    if (!armado || (fase !== 'leyendo' && fase !== 'abierta') || !puedePulsar(j)) return;
    if (pulsos && pulsos.serie !== serie) pulsos = null;
    if (pulsos && pulsos.lista.some(function (p) { return p.j === j; })) return;
    const ahora = Date.now();
    const p = { j: j, ms: 0, t: ahora };
    if (toque) {
      const id = remotos.get(partida.jugadores[j].color), m = medidaDe(id);
      // La hora a la que pulsó, en el reloj de esta pantalla (sin medida de su reloj, se descuenta el viaje).
      p.t = m && Number.isFinite(toque.t) ? toque.t - m.desfase : ahora - retardoDe(id) / 2;
      p.t = Math.max(tAnuncio, Math.min(ahora, p.t));
      // Lo que tardó desde que pudo pulsar en su móvil.
      const tope = (ahora - tAnuncio) * T.VEL;
      p.ms = Number.isFinite(toque.ms) && toque.ms >= 0 ? Math.min(toque.ms, tope) : Math.min((p.t - tAnuncio) * T.VEL, tope);
    } else {
      if (!tArmado) return;   // los móviles ya lo saben; en esta pantalla aún no se puede
      p.ms = (performance.now() - tArmado) * T.VEL;
    }
    if (!pulsos) {
      limpiarRonda();
      pulsos = { serie: serie, lista: [], reloj: null };
    }
    pulsos.lista.push(p);
    decidirPulso();
  }

  // Con una foto cuenta lo que tardó cada uno desde que la vio en su pantalla; en lo demás (lo que
  // se oye por el altavoz de quien lleva la partida), la hora a la que pulsó.
  function valorDePulso(p) {
    return visual(preguntaActual()) ? p.ms / T.VEL : p.t - tAnuncio;
  }

  // Se decide cuando ya no puede llegar de ningún móvil una pulsación anterior a la mejor que hay.
  function decidirPulso() {
    const mia = pulsos;
    const foto = visual(preguntaActual());
    const mejor = Math.min.apply(null, mia.lista.map(valorDePulso));
    let limite = 0;
    partida.jugadores.forEach(function (jug, j) {
      const id = remotos.get(jug.color);
      if (!id || !puedePulsar(j) || mia.lista.some(function (p) { return p.j === j; })) return;
      // (con una foto, el aviso tuvo que ir y la pulsación volver; en lo demás, solo volver)
      limite = Math.max(limite, tAnuncio + mejor + retardoDe(id) * (foto ? 1 : 0.5) + MARGEN_PULSO_MS);
    });
    if (mia.reloj) mia.reloj.cancelar();
    mia.reloj = null;
    const fin = function () {
      if (pulsos !== mia || mia.serie !== serie) return;
      pulsos = null;
      const menor = Math.min.apply(null, mia.lista.map(valorDePulso));
      // (si coinciden al milisegundo, a suertes)
      adjudicar(barajar(mia.lista.filter(function (p) { return valorDePulso(p) <= menor + 1; }))[0]);
    };
    const falta = limite - Date.now();
    if (falta > 0) mia.reloj = T.despues(falta * T.VEL, fin); else fin();
  }

  function adjudicar(p) {
    const j = p.j;
    fase = 'respondiendo';
    quien = j;
    // Lo que ha tardado en pulsar, para el premio al más rápido. No cuentan los retos (no compite
    // con nadie), ni las melodías y canciones (hay que escuchar un rato antes de saberla), ni las
    // fotos (empiezan borrosas).
    msDeEstePulso = null;
    if (ronda().tipo !== 'reto' && !sonora(preguntaActual()) && !visual(preguntaActual())) {
      partida.jugadores[j].pulsos++;
      partida.jugadores[j].msPulso += Math.round(p.ms);
      msDeEstePulso = p.ms;
    }
    fotoEnCamino = -1;
    pintarFoto();
    const c = colorDe(j);
    S.fx.pulsador(j);
    vibrar(60);
    destello(c.css);
    pintarJuez(false);
    narrar(['f:pulsa_' + vozDe(j)], 300, function () {
      cuenta(SEG_RESPONDER, function () { resolver(j, false, true); }, c.css, true);
    });
  }

  function verRespuesta() {
    if (fase !== 'respondiendo') return;
    limpiarRonda();
    fase = 'juzgando';
    pintarJuez(true);
  }

  function juzgar(acierto) {
    if (fase !== 'juzgando') return;
    resolver(quien, acierto, false);
  }

  function resolver(j, acierto, porTiempo) {
    limpiarRonda();
    fase = 'resultado';
    quien = j;
    const jug = partida.jugadores[j];
    const q = preguntaActual();
    const antes = { puntos: jug.puntos, racha: jug.racha, aciertos: jug.aciertos, fallos: jug.fallos, mejor: jug.mejor,
      malas: jug.malas || 0, temas: Object.assign({}, jug.temas),
      partida: { marcas: partida.marcas, sinPulsar: partida.sinPulsar, comentario: partida.comentario, comentada: partida.comentada } };
    const ptsAntes = puntosPorBando();
    let delta;
    if (acierto) {
      jug.racha++;
      jug.aciertos++;
      jug.malas = 0;
      // (los aciertos de cada tema, para el premio al especialista)
      jug.temas = Object.assign({}, jug.temas);
      jug.temas[q.c] = (jug.temas[q.c] || 0) + 1;
      if (jug.racha > jug.mejor) jug.mejor = jug.racha;
      delta = PUNTOS_ACIERTO + (jug.racha >= RACHA_MINIMA ? BONUS_RACHA : 0);
    } else {
      jug.racha = 0;
      jug.fallos++;
      jug.malas = (jug.malas || 0) + 1;
      delta = PUNTOS_FALLO;
    }
    jug.puntos += delta;
    partida.sinPulsar = 0;
    // Qué decir: en un reto o en un duelo, lo suyo; y al final, si viene a cuento, un comentario.
    const tipo = ronda().tipo;
    let cabeza = acierto ? 'correcto' : (porTiempo ? 'tiempo_agotado' : 'incorrecto');
    if (tipo === 'reto') cabeza = (acierto ? frase('reto_ok') : frase('reto_mal')) || cabeza;
    else if (tipo === 'duelo' && acierto && Math.random() < 0.5) cabeza = frase('duelo_ok') || cabeza;
    if (VARIANTES[cabeza]) cabeza = frase(cabeza);
    const chispa = tipo === 'desempate' ? '' : comentar(comentarioDe(j, acierto, porTiempo, antes, ptsAntes, porTiempo ? null : msDeEstePulso));
    apuntarMarcas(ptsAntes);
    ultimo = { j: j, antes: antes };
    partida.resuelta = true;
    guardarPartida();
    if (acierto) S.fx.acierto(); else S.fx.fallo();
    pintarMarcador(j);
    pintarResultado({ tipo: acierto ? 'acierto' : (porTiempo ? 'tiempo' : 'fallo'), j: j, delta: delta, racha: jug.racha });
    const claves = [
      'f:' + cabeza,
      'r:' + q.id,
      acierto ? (delta > PUNTOS_ACIERTO ? 'f:suma_150' : 'f:suma_100') : 'f:resta_100',
    ];
    if (chispa) claves.push('f:' + chispa);
    luego(450, function () { narrar(claves, 0, function () {}); });
  }

  function nadie(saltada) {
    if (fase !== 'leyendo' && fase !== 'abierta') return;
    if (saltada && ronda().tipo === 'reto') return;
    limpiarRonda();
    fase = 'resultado';
    quien = null;
    ultimo = null;
    partida.resuelta = true;
    guardarPartida();
    if (!saltada) S.fx.fallo();
    pintarMarcador(null);
    pintarResultado({ tipo: saltada ? 'saltada' : 'nadie' });
    const q = preguntaActual();
    const claves = saltada ? ['r:' + q.id] : ['f:' + frase('nadie_pulso'), 'r:' + q.id];
    if (!saltada) {
      // Dos rondas seguidas sin que nadie pulse: el presentador lo comenta.
      partida.sinPulsar = (partida.sinPulsar || 0) + 1;
      apuntarMarcas(puntosPorBando());
      const chispa = partida.sinPulsar % 2 === 0 && ronda().tipo !== 'desempate' ? comentar('callados') : '';
      if (chispa) claves.push('f:' + chispa);
      guardarPartida();
    }
    luego(saltada ? 150 : 450, function () { narrar(claves, 0, function () {}); });
  }

  // Si el juez se equivocó de botón: devuelve los puntos y vuelve a preguntar.
  function deshacer() {
    if (fase !== 'resultado' || !ultimo) return;
    limpiarRonda();
    const jug = partida.jugadores[ultimo.j];
    jug.puntos = ultimo.antes.puntos;
    jug.racha = ultimo.antes.racha;
    jug.aciertos = ultimo.antes.aciertos;
    jug.fallos = ultimo.antes.fallos;
    jug.mejor = ultimo.antes.mejor;
    jug.malas = ultimo.antes.malas;
    jug.temas = ultimo.antes.temas;
    Object.assign(partida, ultimo.antes.partida);
    quien = ultimo.j;
    ultimo = null;
    fase = 'juzgando';
    partida.resuelta = false;
    guardarPartida();
    pintarMarcador(quien);
    pintarJuez(true);
  }

  function siguiente() {
    if (fase !== 'resultado') return;
    S.soltar(ronda().q, porId.get(ronda().q).m);
    if (esUltima() && !anadirDesempate()) { irAlFinal(); return; }
    partida.i++;
    empezarRonda();
  }

  // ---------- pintado de la partida ----------

  function ponerEstado(texto, clase) {
    const e = $('panel-estado');
    e.textContent = texto;
    e.className = 'panel-estado' + (clase ? ' ' + clase : '');
  }

  function zona(nombre) {
    ['pulsadores', 'juez', 'resultado', 'entrada', 'voto'].forEach(function (z) {
      $('zona-' + z).hidden = z !== nombre;
    });
    ajustarTexto();
    if (nombre === 'pulsadores') partirNombres();
    guarda();
    difundir();
  }

  function pintarPartida() {
    const marcador = $('marcador');
    const caja = $('pulsadores');
    caja.textContent = '';
    const n = partida.jugadores.length;
    caja.dataset.n = String(n);
    caja.classList.toggle('muchos', n > 6);   // siete u ocho: cuatro pulsadores por fila
    montarMarcador(marcador, partida.jugadores.map(function (jug, j) {
      return { id: 'marca-' + j, color: jug.color, nombre: jug.nombre, puntos: jug.puntos, eq: jug.eq };
    }), partida.equipos, 'equipo-');
    partida.jugadores.forEach(function (jug, j) {
      const c = COLORES[jug.color];

      const b = crear('button', 'pulsador');
      b.type = 'button';
      b.id = 'pulsador-' + j;
      b.style.setProperty('--c', c.css);
      b.style.setProperty('--tinta', c.tinta);
      const rotulo = crear('span', 'pulsador-nombre', jug.nombre);
      rotulo.dataset.nombre = jug.nombre;
      b.appendChild(rotulo);
      b.setAttribute('aria-label', jug.nombre);
      b.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        pulsar(j);
      });
      // Con teclado no hay pointerdown: llega solo el clic.
      b.addEventListener('click', function (e) { if (e.detail === 0) pulsar(j); });
      b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      caja.appendChild(b);
    });
    pintarMarcador(null);
    partirNombres();
  }

  // Un nombre de una sola palabra que no cabe en su pulsador se reparte en líneas parejas,
  // para que no quede una letra suelta en la última.
  function partirNombres() {
    document.querySelectorAll('#pulsadores .pulsador-nombre').forEach(function (s) {
      const nombre = s.dataset.nombre || '';
      const boton = s.parentNode;
      const cs = getComputedStyle(boton);
      const ancho = boton.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      s.textContent = nombre;
      if (!(ancho > 0) || /\s/.test(nombre)) return;
      s.classList.add('midiendo');
      for (let lineas = 1; lineas <= 4; lineas++) {
        const trozo = Math.ceil(nombre.length / lineas), partes = [];
        for (let k = 0; k < nombre.length; k += trozo) partes.push(nombre.slice(k, k + trozo));
        s.textContent = partes.join('\n');
        if (s.offsetWidth <= ancho + 0.5) break;
      }
      s.classList.remove('midiendo');
    });
  }

  // Monta un marcador: una ficha por jugador o, por equipos, una caja por equipo con su total
  // y sus jugadores dentro. «js» lleva { id, color, nombre, puntos, eq, clase } de cada uno.
  function montarMarcador(ul, js, porEquipos, prefijo) {
    ul.textContent = '';
    ul.dataset.n = String(js.length);
    ul.classList.toggle('por-equipos', !!porEquipos);
    ul.classList.toggle('muchos', js.length > 5);   // de seis en adelante, en dos filas
    const ficha = function (x) {
      const c = COLORES[x.color];
      const li = crear('li', 'marca' + (x.clase ? ' ' + x.clase : ''));
      if (x.id) li.id = x.id;
      li.style.setProperty('--c', c.css);
      li.style.setProperty('--tinta', c.tinta);
      li.append(crear('span', 'marca-inicial', inicial(x.nombre)), crear('span', 'marca-nombre', x.nombre), crear('strong', 'marca-puntos', puntosTexto(x.puntos)));
      li.setAttribute('aria-label', x.nombre + ': ' + puntosTexto(x.puntos) + ' puntos');
      return li;
    };
    if (!porEquipos) {
      js.forEach(function (x) { ul.appendChild(ficha(x)); });
      return;
    }
    const totales = EQUIPOS.map(function (_, e) { return puntosDeEquipo(js, e, 'puntos'); });
    EQUIPOS.forEach(function (eq, e) {
      const li = crear('li', 'equipo' + (totales[e] > totales[1 - e] ? ' lider' : ''));
      li.id = prefijo + e;
      li.style.setProperty('--e', eq.css);
      const cabecera = crear('div', 'equipo-cabecera');
      const total = crear('strong', 'equipo-puntos', puntosTexto(totales[e]));
      total.id = prefijo + 'puntos-' + e;
      cabecera.append(iconoEquipo(e), crear('span', 'equipo-nombre', eq.nombre), total);
      const miembros = crear('ul', 'equipo-miembros');
      js.forEach(function (x) { if (x.eq === e) miembros.appendChild(ficha(x)); });
      // El equipo con más gente se lleva algo más de ancho para sus fichas.
      li.style.flexGrow = String(miembros.children.length + 1);
      li.classList.toggle('muchos', miembros.children.length > 3);   // sin sitio para los nombres: solo el color
      li.append(cabecera, miembros);
      li.setAttribute('aria-label', 'Equipo ' + eq.nombre + ': ' + puntosTexto(totales[e]) + ' puntos');
      ul.appendChild(li);
    });
  }

  function pintarMarcador(cambiado) {
    const puntos = partida.jugadores.map(function (j) { return j.puntos; });
    const max = Math.max.apply(null, puntos), min = Math.min.apply(null, puntos);
    if (partida.equipos) {
      const totales = EQUIPOS.map(function (_, e) { return puntosDeEquipo(partida.jugadores, e, 'puntos'); });
      EQUIPOS.forEach(function (eq, e) {
        const li = $('equipo-' + e);
        $('equipo-puntos-' + e).textContent = puntosTexto(totales[e]);
        li.classList.toggle('lider', totales[e] > totales[1 - e]);
        li.setAttribute('aria-label', 'Equipo ' + eq.nombre + ': ' + puntosTexto(totales[e]) + ' puntos');
        if (cambiado != null && partida.jugadores[cambiado].eq === e) {
          li.classList.remove('cambia');
          void li.offsetWidth;
          li.classList.add('cambia');
        }
      });
    }
    partida.jugadores.forEach(function (jug, j) {
      const li = $('marca-' + j);
      li.querySelector('.marca-puntos').textContent = puntosTexto(jug.puntos);
      li.classList.toggle('lider', !partida.equipos && max > min && jug.puntos === max);
      li.classList.toggle('activo', fase !== 'resultado' && quien === j);
      li.classList.toggle('en-racha', jug.racha >= RACHA_MINIMA);
      li.classList.toggle('remoto', remotos.has(jug.color));
      li.classList.toggle('caido', caidos.has(jug.color) && !remotos.has(jug.color));
      li.setAttribute('aria-label', jug.nombre + ': ' + puntosTexto(jug.puntos) + ' puntos');
      if (cambiado === j) {
        li.classList.remove('cambia');
        void li.offsetWidth;
        li.classList.add('cambia');
      }
    });
  }

  function pintarCabecera(hechas) {
    const total = planeadas(partida);
    $('hud-numero').textContent = partida.i >= total ? 'Desempate' : (partida.i + 1) + '/' + total;
    $('hud-barra').style.width = (Math.min(hechas, total) / total * 100).toFixed(1) + '%';
  }

  function pintarEntrada() {
    pintarCabecera(0);
    $('cartel').hidden = true;
    $('panel-rotulo').textContent = 'Empieza la partida';
    $('panel-texto').textContent = '¡Dedos en los pulsadores!';
    $('panel-texto').className = 'panel-texto corta';
    $('panel-melodia').hidden = true;
    ponerEstado('', '');
    ajustarTexto();
    marcos.panel.modo('baile');
    $('pulsadores').classList.add('sin-armar');
    zona('entrada');
  }

  function pintarRonda() {
    const r = ronda(), q = preguntaActual(), cat = catPorId.get(q.c);
    pintarCabecera(partida.i);

    const cartel = $('cartel');
    cartel.textContent = '';
    cartel.hidden = r.tipo === 'normal';
    cartel.className = 'cartel ' + r.tipo;
    if (r.tipo === 'duelo') {
      cartel.append(crear('strong', '', 'Duelo'), nombreConColor(r.a), crear('span', 'cartel-contra', 'contra'), nombreConColor(r.b));
    } else if (r.tipo === 'reto') {
      cartel.append(crear('strong', '', 'Reto'), nombreConColor(r.j), crear('span', 'cartel-contra', 'tiene que responder'));
    } else if (r.tipo === 'desempate') {
      cartel.append(crear('strong', '', 'Desempate'));
      if (partida.equipos) cartel.append(crear('span', 'cartel-contra', 'el equipo que acierte, gana'));
      else if (r.js.length === 2) cartel.append(nombreConColor(r.js[0]), crear('span', 'cartel-contra', 'contra'), nombreConColor(r.js[1]));
      else cartel.append(crear('span', 'cartel-contra', 'entre ' + r.js.length + ': quien acierte, gana'));
    }

    const pide = porArtista() ? PREGUNTA_ARTISTA : (visual(q) ? q.p : (conPregunta(q) ? '' : ENUNCIADO[q.c]));
    $('panel-rotulo').textContent = cat.nombre + (pide ? ' · ' + pide : '');
    const texto = $('panel-texto');
    const sinTexto = sonora(q) || visual(q);
    texto.textContent = sinTexto ? '' : q.p;
    texto.className = 'panel-texto' + (q.p.length > 90 ? ' larga' : q.p.length < 40 ? ' corta' : '');
    texto.hidden = sinTexto;
    // La foto no se enseña todavía: primero el presentador dice qué se pide.
    fotoALaVista = false;
    $('panel-foto').hidden = !visual(q);
    $('panel-foto').classList.remove('vista');
    ponerCredito('foto-credito', q, false);
    if (F) F.borrar($('foto-lienzo'));
    $('panel-melodia').hidden = !sonora(q);
    $('panel-melodia').classList.remove('sonando');
    $('btn-repetir').hidden = false;
    ponerEstado('Atención', '');
    ajustarTexto();
    marcos.panel.modo('reposo');

    const caja = $('pulsadores');
    caja.classList.add('sin-armar');
    partida.jugadores.forEach(function (jug, j) {
      const dentro = puedePulsar(j);
      $('pulsador-' + j).disabled = !dentro;
      $('marca-' + j).classList.toggle('fuera', !dentro);
    });
    $('btn-nadie').hidden = r.tipo === 'reto';
    pintarReleer();
    pintarMarcador(null);
    zona('pulsadores');
  }

  function cartelDeReto(j) {
    const cartel = $('cartel');
    cartel.textContent = '';
    cartel.hidden = false;
    cartel.className = 'cartel reto';
    cartel.append(crear('strong', '', 'Reto'), nombreConColor(j), crear('span', 'cartel-contra', 'tiene que responder'));
  }

  function pintarVotacion() {
    const r = ronda();
    pintarCabecera(partida.i);
    cartelDeReto(r.j);
    $('panel-melodia').hidden = true;
    $('panel-texto').hidden = false;
    $('panel-texto').className = 'panel-texto corta';
    ponerEstado('', '');
    marcos.panel.modo('baile');
    const caja = $('voto-opciones');
    caja.textContent = '';
    voto.op.forEach(function (id, k) {
      const cat = catPorId.get(porId.get(id).c);
      const b = crear('button', 'voto-opcion');
      b.type = 'button';
      b.id = 'voto-' + k;
      b.style.setProperty('--c', cat.color);
      b.append(crear('span', 'voto-nombre', cat.nombre), crear('span', 'voto-n', '0'));
      b.addEventListener('click', function (e) {
        if (performance.now() < guardaHasta && e.detail !== 0) return;
        votarAqui(k);
      });
      caja.appendChild(b);
    });
    partida.jugadores.forEach(function (_, j) { $('marca-' + j).classList.remove('fuera'); });
    pintarMarcador(null);
    refrescarVotacion();
    zona('voto');
  }

  function refrescarVotacion() {
    const r = ronda(), e = estadoVoto();
    const n = voto.cuenta || recuentoVotos();
    const hecha = voto.elegida !== null;
    $('panel-rotulo').textContent = hecha ? (voto.suerte ? 'Empate: se elige a suertes' : 'Tema elegido') : 'Reto para ' + partida.jugadores[r.j].nombre;
    $('panel-texto').textContent = hecha ? catPorId.get(porId.get(voto.op[voto.elegida]).c).nombre
      : (partida.equipos ? 'El equipo ' + EQUIPOS[1 - partida.jugadores[r.j].eq].nombre + ' elige el tema' : 'Los demás eligen el tema');
    if (hecha) ponerEstado('', '');
    ajustarTexto();
    voto.op.forEach(function (_, k) {
      const b = $('voto-' + k);
      b.disabled = hecha || e.faltanAqui <= 0;
      b.classList.toggle('elegida', hecha && voto.elegida === k);
      b.classList.toggle('descartada', hecha && voto.elegida !== k);
      b.querySelector('.voto-n').textContent = String(n[k]);
      b.setAttribute('aria-label', b.querySelector('.voto-nombre').textContent + ': ' + n[k] + (n[k] === 1 ? ' voto' : ' votos'));
    });
    let guia;
    if (hecha) guia = 'Pregunta de ' + catPorId.get(porId.get(voto.op[voto.elegida]).c).nombre;
    else if (e.faltanAqui > 0) guia = e.huecos === 1 ? 'Elige el tema' : 'Votad el tema: un toque cada uno';
    else guia = e.faltanMoviles > 0 ? 'Faltan votos desde los móviles' : 'Votación completa';
    $('voto-guia').textContent = guia;
    $('voto-cuenta').textContent = hecha ? '' : 'Votos: ' + e.hechos + ' de ' + e.total;
    $('btn-cerrar-voto').hidden = hecha;
    difundir();
  }

  function nombreConColor(j) {
    const s = crear('span', 'cartel-jugador', partida.jugadores[j].nombre);
    s.style.setProperty('--c', colorDe(j).css);
    return s;
  }

  function pintarJuez(revelada) {
    const jug = partida.jugadores[quien], c = COLORES[jug.color], q = preguntaActual();
    const z = $('zona-juez');
    z.style.setProperty('--c', c.css);
    $('juez-quien').textContent = jug.nombre;
    $('juez-guia').textContent = revelada ? '¿Ha acertado?' : 'Responde en voz alta';
    $('juez-respuesta').hidden = !revelada;
    ponRespuesta('juez-respuesta-texto', 'juez-tambien', q, porArtista());
    $('btn-ver').hidden = revelada;
    $('btn-fallo').hidden = !revelada;
    $('btn-acierto').hidden = !revelada;
    $('panel-melodia').classList.remove('sonando');
    $('btn-repetir').hidden = true;   // ya no se puede volver a oír: alguien ha pulsado
    ponerEstado(revelada ? '' : 'Ha pulsado ' + jug.nombre, '');
    marcos.panel.modo('jugador', c.css);
    pintarMarcador(null);
    zona('juez');
  }

  function pintarResultado(info) {
    const q = preguntaActual();
    const titulos = {
      acierto: '¡Correcto!',
      fallo: 'Incorrecto',
      tiempo: 'Se acabó el tiempo',
      nadie: 'Nadie ha pulsado',
      saltada: 'Pregunta saltada',
    };
    const z = $('zona-resultado');
    z.dataset.tipo = info.tipo;
    $('res-titulo').textContent = titulos[info.tipo];
    let puntos = 'Nadie puntúa', equipo = '';
    if (info.j != null) {
      puntos = conSigno(info.delta) + ' para ' + partida.jugadores[info.j].nombre;
      if (partida.equipos) equipo = ' (equipo ' + EQUIPOS[partida.jugadores[info.j].eq].nombre + ')';
      if (info.delta > PUNTOS_ACIERTO) puntos += ', racha de ' + info.racha + ' aciertos';
    }
    $('res-puntos').textContent = puntos;
    // El equipo va aparte: en pantallas muy bajas se omite para no ocupar otra línea.
    if (equipo) $('res-puntos').appendChild(crear('span', 'res-equipo', equipo));
    ponRespuesta('res-respuesta', 'res-tambien', q, porArtista());
    // De las canciones, de dónde sale el fragmento (y dónde oírla entera).
    const enlace = q.ap && C ? C.enlace(q.ap) : '';
    $('res-apple').hidden = !enlace;
    if (enlace) $('res-apple').href = enlace; else $('res-apple').removeAttribute('href');
    // La foto, ya nítida y con su crédito.
    if (visual(q)) { fotoNitidez = 1; fotoALaVista = true; pintarFoto(); }
    ponerCredito('foto-credito', q, visual(q));
    $('btn-deshacer').hidden = !ultimo;
    $('btn-siguiente').textContent = !esUltima() ? 'Siguiente' : (tocaDesempate(partida) ? 'Desempate' : 'Ver el podio');
    $('panel-melodia').classList.remove('sonando');
    $('btn-repetir').hidden = true;
    ponerEstado('', '');
    marcos.panel.modo(info.tipo === 'acierto' ? 'acierto' : (info.tipo === 'saltada' ? 'reposo' : 'fallo'));
    pintarCabecera(partida.i + 1);
    ultimoResultado = { tipo: info.tipo, j: info.j == null ? null : info.j, delta: info.delta || 0 };
    zona('resultado');
  }

  // ---------- final ----------

  function clasificar() {
    const orden = partida.jugadores.map(function (jug, j) { return { jug: jug, j: j, puesto: 0 }; });
    orden.sort(function (x, y) { return y.jug.puntos - x.jug.puntos || x.j - y.j; });
    orden.forEach(function (o, k) {
      o.puesto = k > 0 && o.jug.puntos === orden[k - 1].jug.puntos ? orden[k - 1].puesto : k + 1;
    });
    return orden;
  }

  // Premios de la partida: el más rápido al pulsar, la mejor racha y el que más ha fallado.
  // Si lo comparten todos los jugadores, ese premio no se da.
  function premios() {
    const js = partida.jugadores;
    const lista = [];
    // (tope: cuántos pueden compartirlo como mucho; si no se dice, todos menos uno)
    const dar = function (id, titulo, valor, medida, detalle, tope) {
      const quienes = [];
      js.forEach(function (jug, j) { if (medida(jug) === valor) quienes.push(j); });
      if (quienes.length && quienes.length <= (tope || js.length - 1)) lista.push({ id: id, titulo: titulo, js: quienes, detalle: detalle });
    };
    // Los premios a una forma de jugar son para quien destaca: uno solo, o dos si son seis o más.
    const pocos = Math.max(1, Math.floor(js.length / 3));
    // Con dos pulsaciones medidas como mínimo, si alguien las tiene: una sola puede ser suerte.
    const minimo = js.some(function (j) { return j.pulsos >= 2; }) ? 2 : 1;
    const decimas = function (j) { return j.pulsos >= minimo ? Math.round(j.msPulso / j.pulsos / 100) : -1; };
    const medias = js.map(decimas).filter(function (x) { return x >= 0; });
    if (medias.length) {
      const mejor = Math.min.apply(null, medias);
      dar('rapido', 'El más rápido', mejor, decimas, (mejor / 10).toFixed(1).replace('.', ',') + ' s de media al pulsar');
    }
    const racha = Math.max.apply(null, js.map(function (j) { return j.mejor; }));
    if (racha >= 2) dar('racha', 'La mejor racha', racha, function (j) { return j.mejor; }, racha + ' aciertos seguidos');
    // Especialista: quien más ha acertado de un mismo tema (con dos aciertos como mínimo). Si hay
    // varios temas así, el de más aciertos y, a igualdad, aquel en el que destaca uno solo.
    const de = function (j, c) { return (j.temas && j.temas[c]) || 0; };
    let tema = null, nota = 0;
    CATEGORIAS.forEach(function (c) {
      const v = js.map(function (j) { return de(j, c.id); });
      const m = Math.max.apply(null, v), con = v.filter(function (x) { return x === m; }).length;
      if (m >= 2 && con < js.length && m * 10 + (con === 1 ? 1 : 0) > nota) { nota = m * 10 + (con === 1 ? 1 : 0); tema = c; }
    });
    if (tema) {
      const m = Math.floor(nota / 10);
      dar('experto', 'Especialista en ' + tema.nombre, m, function (j) { return de(j, tema.id); }, m + ' aciertos en este tema');
      lista[lista.length - 1].voz = 'premio_experto_' + tema.id;
      lista[lista.length - 1].tema = tema.id;
    }
    // Quien más veces ha respondido y, con tres jugadores o más, quien menos (si hay diferencia).
    const veces = function (j) { return j.aciertos + j.fallos; };
    const muchas = Math.max.apply(null, js.map(veces)), pocas = Math.min.apply(null, js.map(veces));
    if (muchas >= 3) dar('nervioso', 'Pulsador nervioso', muchas, veces, muchas + ' respuestas', pocos);
    if (js.length >= 3 && muchas >= 3 && muchas - pocas >= 2) {
      dar('prudente', 'Quien menos se arriesga', pocas, veces, pocas === 0 ? 'ninguna respuesta' : (pocas === 1 ? 'solo 1 respuesta' : 'solo ' + pocas + ' respuestas'), pocos);
    }
    const fallos = Math.max.apply(null, js.map(function (j) { return j.fallos; }));
    // La mejor puntería (con tres respuestas como mínimo) entra cuando hay pocos premios que dar.
    const punteria = function (j) { return veces(j) >= 3 ? Math.round(100 * j.aciertos / veces(j)) : -1; };
    const fina = Math.max.apply(null, js.map(punteria));
    if (fina >= 50 && lista.length + (fallos >= 1 ? 1 : 0) < MAX_PREMIOS) dar('punteria', 'La mejor puntería', fina, punteria, fina + ' % de respuestas acertadas', pocos);
    if (fallos >= 1) dar('fallon', 'El más fallón', fallos, function (j) { return j.fallos; }, fallos + (fallos === 1 ? ' fallo' : ' fallos'));
    return lista;
  }

  function pintarPremios(lista) {
    const caja = $('premios');
    caja.textContent = '';
    caja.hidden = !lista.length;
    lista.forEach(function (p) {
      const li = crear('li', 'premio premio-' + p.id);
      li.id = 'premio-' + p.id;
      li.hidden = true;   // aparecen de uno en uno, cuando el presentador los anuncia
      const nombres = crear('span', 'premio-nombres');
      p.js.forEach(function (j, k) {
        if (k) nombres.appendChild(document.createTextNode(k === p.js.length - 1 ? ' y ' : ', '));
        nombres.appendChild(nombreConColor(j));
      });
      li.append(crear('span', 'premio-titulo', p.titulo), nombres, crear('span', 'premio-detalle', p.detalle));
      li.setAttribute('aria-label', p.titulo + ': ' + p.js.map(function (j) { return partida.jugadores[j].nombre; }).join(', ') + ', ' + p.detalle);
      caja.appendChild(li);
    });
  }

  // Descubre los premios de uno en uno, al ritmo del presentador.
  function anunciarPremios(lista, k) {
    if (k >= lista.length) return;
    const p = lista[k];
    const uno = function () {
      const li = $('premio-' + p.id);
      li.hidden = false;
      premiosFinal[p.id] = p.js;   // y cada móvil se entera del suyo
      if (p.tema) premiosFinal.tema = p.tema;
      difundir();
      try { li.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) { /* sin desplazamiento suave */ }
      S.fx.tic(false);
      const claves = ['f:' + (p.voz || 'premio_' + p.id)].concat(p.js.map(function (j) { return 'f:color_' + vozDe(j); }));
      narrar(claves, 1100, function () { anunciarPremios(lista, k + 1); });
    };
    if (k === 0) narrar(['f:premios'], 700, uno); else uno();
  }

  function irAlFinal() {
    limpiarRonda();
    fase = null;
    voto = null;
    guardada = null;
    Memoria.borrar(K_PARTIDA);
    soltarPantalla();
    const orden = clasificar();
    let ganadores = orden.filter(function (o) { return o.puesto === 1; });
    const podio = $('podio');
    podio.textContent = '';
    podio.classList.toggle('por-equipos', !!partida.equipos);
    let claveGanador;
    if (partida.equipos) {
      // Gana el equipo que más suma; en el podio, los dos equipos.
      const totales = EQUIPOS.map(function (_, e) { return puntosDeEquipo(partida.jugadores, e, 'puntos'); });
      const empate = totales[0] === totales[1];
      const primero = totales[1] > totales[0] ? 1 : 0;
      $('final-titulo').textContent = empate ? '¡Empate!' : '¡Gana el equipo ' + EQUIPOS[primero].nombre + '!';
      claveGanador = empate ? 'f:empate' : 'f:gana_' + EQUIPOS[primero].id;
      ganadores = orden.filter(function (o) { return empate || o.jug.eq === primero; });
      (empate ? [0, 1] : [1 - primero, primero]).forEach(function (e) {
        const puesto = empate || e === primero ? 1 : 2;
        const li = crear('li', 'podio-plaza podio-equipo puesto-' + puesto);
        li.id = 'podio-' + EQUIPOS[e].id;
        li.style.setProperty('--c', EQUIPOS[e].css);
        li.style.setProperty('--tinta', '#2a1c00');
        const marca = crear('span', 'podio-inicial');
        marca.innerHTML = EQUIPOS[e].icono;
        const nombres = partida.jugadores.filter(function (j) { return j.eq === e; }).map(function (j) { return j.nombre; });
        li.append(marca, crear('span', 'podio-nombre', 'Equipo ' + EQUIPOS[e].nombre), crear('span', 'podio-miembros', nombres.join(', ')),
          crear('strong', 'podio-puntos', puntosTexto(totales[e])), crear('span', 'podio-base', String(puesto)));
        li.setAttribute('aria-label', 'Puesto ' + puesto + ': equipo ' + EQUIPOS[e].nombre + ' (' + nombres.join(', ') + '), ' + puntosTexto(totales[e]) + ' puntos');
        podio.appendChild(li);
      });
    } else {
      $('final-titulo').textContent = ganadores.length === 1 ? '¡Gana ' + ganadores[0].jug.nombre + '!' : '¡Empate!';
      claveGanador = ganadores.length === 1 ? 'f:gana_' + vozDe(ganadores[0].j) : 'f:empate';
    }
    // En el podio el primero va en el centro: segundo, primero, tercero.
    (partida.equipos ? [] : [1, 0, 2]).forEach(function (k) {
      const o = orden[k];
      if (!o) return;
      const c = COLORES[o.jug.color];
      const li = crear('li', 'podio-plaza puesto-' + o.puesto);
      li.style.setProperty('--c', c.css);
      li.style.setProperty('--tinta', c.tinta);
      li.append(crear('span', 'podio-inicial', inicial(o.jug.nombre)), crear('span', 'podio-nombre', o.jug.nombre),
        crear('strong', 'podio-puntos', puntosTexto(o.jug.puntos)), crear('span', 'podio-base', String(o.puesto)));
      li.setAttribute('aria-label', 'Puesto ' + o.puesto + ': ' + o.jug.nombre + ', ' + puntosTexto(o.jug.puntos) + ' puntos');
      podio.appendChild(li);
    });

    const lista = $('clasificacion');
    lista.textContent = '';
    orden.forEach(function (o) {
      const li = crear('li', 'clasificado');
      li.style.setProperty('--c', COLORES[o.jug.color].css);
      const detalle = (partida.equipos ? EQUIPOS[o.jug.eq].nombre + ' · ' : '') +
        o.jug.aciertos + (o.jug.aciertos === 1 ? ' acierto' : ' aciertos') + ' · ' +
        o.jug.fallos + (o.jug.fallos === 1 ? ' fallo' : ' fallos');
      li.append(crear('span', 'clasificado-puesto', String(o.puesto)), crear('span', 'clasificado-nombre', o.jug.nombre),
        crear('span', 'clasificado-detalle', detalle), crear('strong', 'clasificado-puntos', puntosTexto(o.jug.puntos)));
      lista.appendChild(li);
    });

    const listaPremios = premios();
    pintarPremios(listaPremios);
    S.precargar(listaPremios.map(function (p) { return 'f:' + (p.voz || 'premio_' + p.id); }));
    premiosFinal = {};

    mostrar('p-final');
    const trasFanfarria = S.fx.fanfarria() || 1500;
    lanzarConfeti(ganadores.map(function (o) { return COLORES[o.jug.color].css; }));
    const claves = [claveGanador, 'f:enhorabuena'];
    luego(trasFanfarria, function () { narrar(claves, 600, function () { anunciarPremios(listaPremios, 0); }); });
  }

  let confetiVivo = 0;

  function lanzarConfeti(coloresGanadores) {
    const lienzo = $('confeti');
    const turno = ++confetiVivo;
    if (sinMovimiento || !lienzo.getContext) return;
    const g = lienzo.getContext('2d');
    const escala = Math.min(window.devicePixelRatio || 1, 2);
    const ancho = lienzo.width = Math.round(window.innerWidth * escala);
    const alto = lienzo.height = Math.round(window.innerHeight * escala);
    const paleta = coloresGanadores.concat(['#ffe7b0', '#ffffff']);
    const piezas = [];
    for (let i = 0; i < 130; i++) {
      piezas.push({
        x: Math.random() * ancho,
        y: -Math.random() * alto * 0.6,
        vx: (Math.random() - 0.5) * 2.2 * escala,
        vy: (2 + Math.random() * 3.5) * escala,
        lado: (5 + Math.random() * 6) * escala,
        giro: Math.random() * Math.PI,
        vg: (Math.random() - 0.5) * 0.3,
        color: paleta[i % paleta.length],
      });
    }
    lienzo.classList.add('activo');
    const inicio = performance.now();
    const cuadro = function (ahora) {
      if (turno !== confetiVivo) return;
      const t = ahora - inicio;
      g.clearRect(0, 0, ancho, alto);
      if (t > 5200) { lienzo.classList.remove('activo'); return; }
      g.globalAlpha = t > 4200 ? 1 - (t - 4200) / 1000 : 1;
      piezas.forEach(function (p) {
        p.x += p.vx;
        p.y += p.vy;
        p.giro += p.vg;
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.giro);
        g.fillStyle = p.color;
        g.fillRect(-p.lado / 2, -p.lado / 4, p.lado, p.lado / 2);
        g.restore();
      });
      requestAnimationFrame(cuadro);
    };
    requestAnimationFrame(cuadro);
  }

  function pararConfeti() {
    confetiVivo++;
    const lienzo = $('confeti');
    lienzo.classList.remove('activo');
    if (lienzo.getContext) lienzo.getContext('2d').clearRect(0, 0, lienzo.width, lienzo.height);
  }

  // ---------- pausa ----------

  function pintarInterruptores() {
    $('int-voz').setAttribute('aria-checked', String(ajustes.voz));
    $('int-efectos').setAttribute('aria-checked', String(ajustes.efectos));
  }

  function aplicarSonido() {
    S.prefs.voz = ajustes.voz;
    S.prefs.efectos = ajustes.efectos;
    // Si se quitan los efectos con la música de la cuenta atrás sonando, se calla.
    if (!ajustes.efectos) S.tension.parar();
  }

  function pausar() {
    if (!enJuego() || T.enPausa()) return;
    T.pausar();
    tPausa = performance.now();
    S.suspender();
    if (C) C.pausar();
    pintarInterruptores();
    abrirCapa('capa-pausa');
    difundir();
  }

  function reanudar() {
    if (!T.enPausa()) return;
    cerrarCapa('capa-pausa');
    S.reanudar();
    if (C) C.reanudar();
    T.reanudar();
    if (tPausa) {
      // (la pausa no cuenta en lo que tarda cada uno en pulsar)
      const parada = performance.now() - tPausa;
      if (tArmado) tArmado += parada;
      tAnuncio += parada;
      tPausa = 0;
    }
    pedirPantallaEncendida();
    difundir();
  }

  function salirDePausa(accion) {
    cerrarCapa('capa-pausa');
    S.reanudar();
    T.reanudar();
    tPausa = 0;
    accion();
    difundir();
  }

  function salirAPortada() {
    limpiarRonda();
    fase = null;
    voto = null;
    soltarPantalla();
    // La partida queda guardada: se puede continuar desde la portada.
    guardada = sanearPartida(JSON.parse(JSON.stringify(partida)));
    irAPortada();
  }

  // ---------- sala en red: este móvil lleva la partida ----------
  //
  // El móvil que lleva la partida publica el estado de la sala; los demás
  // dicen qué color quieren y cuándo pulsan. Lo que llega de otros móviles
  // no es de fiar: aquí se comprueba todo y este móvil decide.

  // Clave fácil de dictar: sin letras ni cifras que se confundan entre sí.
  function nuevaClave() {
    const letras = 'abcdefghjkmnpqrstuvwxyz23456789';
    let s = '';
    for (let i = 0; i < 6; i++) s += letras.charAt(Math.floor(Math.random() * letras.length));
    return s;
  }

  function limpiarCodigo(texto) {
    return String(texto || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12);
  }

  function enlaceDeSala() {
    return window.location.href.split('#')[0] + '#sala-' + salaId;
  }

  // Abre (o cambia) la conexión con los demás móviles.
  function abrirSala(codigo) {
    if (!window.TSRed) { redEstado = 'no'; return; }
    if (canal && (canal.tipo === 'claude' || canal.codigo === codigo)) return;
    if (canal) canal.cerrar();
    const mio = window.TSRed.abrir(codigo);
    canal = mio;
    ultimoDifundido = '';
    paresActuales = [];
    mio.alEstado(function (e) {
      if (canal !== mio) return;
      redEstado = e === 'conectado' ? 'lista' : (e === 'no' ? 'no' : 'buscando');
      pintarSala();
      if (rol === 'jugador') pintarMando();
    });
    mio.alCambiar(function (pares) { if (canal === mio) alCambiarPares(pares); });
  }

  // Fuera de Claude la conexión se cierra cuando ya no hace falta.
  function cerrarSala() {
    if (!canal || canal.tipo === 'claude') return;
    canal.cerrar();
    canal = null;
    redEstado = 'buscando';
    paresActuales = [];
    ultimoDifundido = '';
  }

  function alojando() {
    if (rol === 'jugador') return false;
    return pantalla === 'p-ajustes' || ((pantalla === 'p-juego' || pantalla === 'p-final') && !!partida);
  }

  function estadoDeSala() {
    if (!alojando()) return null;
    if (pantalla === 'p-ajustes') {
      return {
        etapa: 'sala',
        jugadores: ajustes.jugadores.map(function (j) {
          const x = { c: j.color, n: nombreDe(j), p: 0, par: remotos.get(j.color) || null };
          if (ajustes.equipos) x.eq = j.eq;
          return x;
        }),
        equipos: ajustes.equipos,
      };
    }
    const e = {
      etapa: pantalla === 'p-final' ? 'final' : 'jugando',
      jugadores: partida.jugadores.map(function (j) {
        const x = { c: j.color, n: j.nombre, p: j.puntos, par: remotos.get(j.color) || null };
        if (partida.equipos) x.eq = j.eq;
        return x;
      }),
      equipos: !!partida.equipos,
      ronda: partida.i,
      total: planeadas(partida),
      fase: fase,
      armado: armado,
      quien: quien,
      pausa: T.enPausa(),
      llave: llave,
      esperar: esperaAlPresentador(),
    };
    if (fase && fase !== 'entrada') {
      e.tipo = ronda().tipo;
      e.puede = partida.jugadores.map(function (_, j) { return puedePulsar(j); });
      // La pregunta, para que cada uno la lea en su móvil (en un reto, cuando ya se ha elegido el tema).
      if (fase !== 'votando') {
        e.q = ronda().q;
        if (porArtista()) e.art = true;
        // Con una foto, lo nítida que está: los móviles la aclaran por su cuenta desde ahí, y si
        // alguien pulsa se les queda como aquí.
        if (visual(preguntaActual()) && fotoALaVista && (fase === 'leyendo' || fase === 'respondiendo' || fase === 'juzgando')) e.fn = Math.round(fotoNitidez * 100) / 100;
      }
    }
    if (fase === 'votando' && voto) {
      e.voto = {
        j: ronda().j,
        v: partida.jugadores.map(function (_, j) { return puedeVotar(j); }),
        op: voto.op.map(function (id) { return porId.get(id).c; }),
        n: voto.cuenta || recuentoVotos(),
        hecho: partida.jugadores.map(function (_, j) { return voto.remotos.has(j); }),
        el: voto.elegida,
      };
    }
    if (fase === 'resultado' && ultimoResultado) e.res = ultimoResultado;
    if (pantalla === 'p-final' && premiosFinal) e.premios = premiosFinal;
    // Las fotos que vienen, para que los móviles las vayan cargando y luego salgan a la vez en todos.
    if (F && pantalla === 'p-juego') {
      const pre = fotosDeRonda(partida.i).concat(fotosDeRonda(partida.i + 1)).map(function (x) { return x.id; });
      if (pre.length) e.pre = pre;
    }
    return e;
  }

  // Publica el estado de la sala si ha cambiado.
  function difundir() {
    if (!canal || rol === 'jugador') return;
    const e = estadoDeSala();
    const datos = e ? { rol: 'anfitrion', v: 1, sala: salaId, e: e } : null;
    const texto = JSON.stringify(datos);
    if (texto === ultimoDifundido) return;
    ultimoDifundido = texto;
    // (cada pregunta nueva sirve además para medir el retraso con los móviles: ver anotarEco)
    if (e && e.llave && e.llave !== llaveAnunciada) { llaveAnunciada = e.llave; tLlave = Date.now(); }
    canal.publicar(datos);
  }

  function alCambiarPares(pares) {
    paresActuales = pares;
    if (rol === 'jugador') atenderAnfitrion(); else atenderMoviles();
  }

  function atenderMoviles() {
    if (!alojando()) {
      remotos.clear();
      caidos.clear();
      toquesVistos.clear();
      difundir();   // deja de anunciar la sala
      cerrarSala();
      pintarSala();
      return;
    }
    const enSala = pantalla === 'p-ajustes';
    const vivos = new Map();
    paresActuales.forEach(function (p) {
      const d = p.datos;
      if (p.yo || !d || d.rol !== 'jugador' || d.sala !== salaId) return;
      if (!Number.isInteger(d.c) || !COLORES[d.c]) return;
      vivos.set(p.id, d);
    });
    let cambio = false;

    // Quien se ha ido o ha cambiado de color deja libre su pulsador.
    Array.from(remotos.keys()).forEach(function (color) {
      const id = remotos.get(color);
      const d = vivos.get(id);
      if (d && d.c === color) return;
      remotos.delete(color);
      cambio = true;
      if (!d) {
        toquesVistos.delete(id);
        sincro.delete(id);
        if (!enSala && !caidos.has(color)) {
          caidos.add(color);
          const jug = partida.jugadores.find(function (x) { return x.color === color; });
          if (jug && pantalla === 'p-juego') avisar('Se ha desconectado el móvil de ' + jug.nombre + '. Puede pulsar en esta pantalla.');
        }
      }
    });

    // Un móvil pide un color libre.
    vivos.forEach(function (d, id) {
      if (remotos.has(d.c)) return;
      if (enSala) {
        if (!ajustes.jugadores.some(function (j) { return j.color === d.c; })) {
          if (ajustes.jugadores.length >= MAX_JUGADORES) return;
          ajustes.jugadores.push({ color: d.c, nombre: '', eq: equipoCorto(ajustes.jugadores) });
        }
      } else if (!partida.jugadores.some(function (j) { return j.color === d.c; })) {
        return;
      }
      remotos.set(d.c, id);
      caidos.delete(d.c);
      cambio = true;
    });

    // Antes de empezar, cada uno pone su nombre desde su móvil.
    if (enSala) {
      ajustes.jugadores.forEach(function (j) {
        const id = remotos.get(j.color);
        const n = id ? limpiarNombre(vivos.get(id).n) : '';
        if (n && n !== j.nombre) { j.nombre = n; cambio = true; }
      });
    }

    vivos.forEach(function (d, id) { anotarEco(id, d.eco); });

    // Toques de los pulsadores. No importa en qué orden lleguen: cuenta cuándo se hicieron.
    if (enJuego()) {
      const listos = [];
      vivos.forEach(function (d, id) {
        const t = d.toque;
        if (!t || typeof t !== 'object') return;
        const marca = String(t.id) + '/' + String(t.llave);
        if (toquesVistos.get(id) === marca) return;
        toquesVistos.set(id, marca);
        if (t.llave !== llave) return;   // toque de una pregunta anterior
        const j = partida.jugadores.findIndex(function (x) { return remotos.get(x.color) === id; });
        if (j >= 0) listos.push({ j: j, toque: { ms: t.ms, t: t.t } });
      });
      barajar(listos).forEach(function (x) { pulsar(x.j, x.toque); });
    }

    // Votos del tema de un reto.
    if (enJuego() && fase === 'votando' && voto && voto.elegida === null) {
      vivos.forEach(function (d, id) {
        const v = d.voto;
        if (!v || typeof v !== 'object' || v.llave !== llave) return;
        if (!Number.isInteger(v.k) || v.k < 0 || v.k >= voto.op.length) return;
        const j = partida.jugadores.findIndex(function (x) { return remotos.get(x.color) === id; });
        if (j < 0 || !puedeVotar(j) || voto.remotos.has(j)) return;
        voto.remotos.set(j, v.k);
      });
      // (también si alguien se ha conectado o desconectado: cambia quién vota en esta pantalla)
      revisarVotacion();
    }

    if (cambio) {
      if (enSala) {
        guardarAjustes();
        pintarJugadores();
        pintarAvisoAjustes();
      } else if (partida) {
        pintarMarcador(null);
      }
    }
    pintarSala();
    difundir();
  }

  function pintarSala() {
    const web = !!window.TSRed && !window.TSRed.enClaude();
    const n = remotos.size;
    const cuantos = n === 1 ? 'Sala abierta: 1 móvil conectado.' : 'Sala abierta: ' + n + ' móviles conectados.';
    let texto;
    if (redEstado === 'no') {
      texto = web
        ? 'Este navegador no puede abrir la sala. Se juega solo en este móvil.'
        : 'Ahora se juega solo en este móvil. Para que cada uno pulse en el suyo, este juego tiene que estar abierto en Claude y compartido con cada jugador.';
    } else if (redEstado === 'buscando') {
      texto = web ? 'Abriendo la sala… Ya puedes enviar la invitación.' : 'Buscando la sala para jugar con varios móviles…';
    } else if (n > 0) {
      texto = cuantos;
    } else {
      texto = web
        ? 'Sala abierta. Envía el enlace por WhatsApp, o que escaneen el QR o escriban el código. Quien no tenga móvil pulsa en esta pantalla.'
        : 'Sala abierta. Quien quiera su propio pulsador abre este juego en su móvil y toca «Unirme a una partida».';
    }
    $('sala-info').dataset.estado = redEstado;
    // Dentro de Claude no hay enlace de invitación: se ofrece el paso a la versión web.
    $('sala-titulo').textContent = web ? 'Invita a los jugadores' : 'Jugar con amigos';
    $('sala-titulo').hidden = web && redEstado === 'no';
    $('sala-web').hidden = web;
    $('sala-texto').textContent = texto;

    const invitar = web && redEstado !== 'no' && alojando();
    $('sala-invitar').hidden = !invitar;
    $('pausa-sala').hidden = !invitar;
    if (!invitar) return;
    const codigo = salaId.toUpperCase();
    const enlace = enlaceDeSala();
    $('sala-codigo').textContent = codigo;
    const d = canal && canal.detalle ? canal.detalle() : null;
    $('pausa-sala').textContent = 'Código de la sala: ' + codigo + (d ? ' · conexión ' + d.conectados + ' de ' + d.total : '');
    $('btn-whatsapp').href = 'https://wa.me/?text=' + encodeURIComponent('¿Jugamos a «¿Te suena?»? Abre este enlace en tu móvil y coge tu pulsador: ' + enlace);
    $('btn-compartir').textContent = navigator.share ? 'Compartir enlace' : 'Copiar enlace';
    pintarQr(enlace);
  }

  let qrPintado = '';

  function pintarQr(texto) {
    if (qrPintado === texto) return;
    const lienzo = $('sala-qr');
    const dibujar = function () {
      if (typeof window.qrcode !== 'function' || !lienzo.getContext) return;
      try {
        const qr = window.qrcode(0, 'M');
        qr.addData(texto);
        qr.make();
        const modulos = qr.getModuleCount();
        const margen = 4;
        const celda = Math.max(2, Math.floor(296 / (modulos + margen * 2)));
        const lado = celda * (modulos + margen * 2);
        lienzo.width = lado;
        lienzo.height = lado;
        const g = lienzo.getContext('2d');
        g.fillStyle = '#fff6e0';
        g.fillRect(0, 0, lado, lado);
        g.fillStyle = '#0a0f24';
        for (let f = 0; f < modulos; f++) {
          for (let k = 0; k < modulos; k++) {
            if (qr.isDark(f, k)) g.fillRect((k + margen) * celda, (f + margen) * celda, celda, celda);
          }
        }
        qrPintado = texto;
        lienzo.hidden = false;
      } catch (e) {
        lienzo.hidden = true;
      }
    };
    if (typeof window.qrcode === 'function') { dibujar(); return; }
    lienzo.hidden = true;
    const guion = document.createElement('script');
    guion.src = 'vendor/qrcode.js';
    guion.onload = dibujar;
    document.head.appendChild(guion);
  }

  function compartirEnlace() {
    const enlace = enlaceDeSala();
    const copiar = function () {
      const hecho = function () { avisar('Enlace copiado. Pégalo en el chat de tus amigos.'); };
      const aMano = function () { avisar('Copia este enlace: ' + enlace); };
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(enlace).then(hecho, aMano);
        else aMano();
      } catch (e) {
        aMano();
      }
    };
    if (navigator.share) {
      try {
        navigator.share({ title: '¿Te suena?', text: 'Entra con tu móvil y coge tu pulsador', url: enlace }).catch(function (e) {
          if (!e || e.name !== 'AbortError') copiar();
        });
        return;
      } catch (e) { /* se copia */ }
    }
    copiar();
  }

  // ---------- mando: este móvil es el pulsador de un jugador ----------

  function mandoVacio(nombre) {
    return { sala: null, color: null, nombre: nombre || '', toque: null, voto: null, n: 0, dentro: false, eco: null, fl: null };
  }

  function guardarMando() {
    Memoria.guardar(K_MANDO, { sala: mando.sala, color: mando.color, nombre: mando.nombre, t: Date.now() });
  }

  function publicarMando() {
    if (!canal) return;
    if (mando.color === null || !mando.sala) { canal.publicar(null); return; }
    canal.publicar({ rol: 'jugador', v: 1, sala: mando.sala, c: mando.color, n: mando.nombre, toque: mando.toque, voto: mando.voto,
      eco: mando.eco, fl: mando.fl });
  }

  // Lee con desconfianza lo que publica el móvil que lleva la partida.
  function leerSala(d) {
    if (!d || d.rol !== 'anfitrion' || typeof d.sala !== 'string' || !d.sala) return null;
    const e = d.e;
    if (!e || typeof e !== 'object' || !Array.isArray(e.jugadores)) return null;
    const vistos = new Set();
    const js = [];
    e.jugadores.slice(0, MAX_JUGADORES).forEach(function (j) {
      if (!j || !Number.isInteger(j.c) || !COLORES[j.c] || vistos.has(j.c)) return;
      vistos.add(j.c);
      js.push({
        c: j.c,
        n: limpiarNombre(j.n) || COLORES[j.c].nombre,
        p: Number.isFinite(j.p) ? j.p : 0,
        par: typeof j.par === 'string' ? j.par : null,
        eq: j.eq === 0 || j.eq === 1 ? j.eq : null,
      });
    });
    const indice = function (x) { return Number.isInteger(x) && x >= 0 && x < js.length ? x : null; };
    const s = {
      sala: d.sala.slice(0, 24),
      etapa: e.etapa === 'jugando' || e.etapa === 'final' ? e.etapa : 'sala',
      jugadores: js,
      // Por equipos solo si se sabe el equipo de todos.
      equipos: e.equipos === true && js.length > 0 && js.every(function (j) { return j.eq !== null; }),
      ronda: Number.isInteger(e.ronda) && e.ronda >= 0 ? e.ronda : 0,
      total: Number.isInteger(e.total) && e.total >= 0 ? e.total : 0,
      fase: typeof e.fase === 'string' ? e.fase : null,
      armado: e.armado === true,
      quien: indice(e.quien),
      pausa: e.pausa === true,
      esperar: e.esperar === true,
      llave: typeof e.llave === 'string' ? e.llave.slice(0, 12) : '',
      tipo: e.tipo === 'duelo' || e.tipo === 'reto' || e.tipo === 'desempate' ? e.tipo : 'normal',
      puede: js.map(function (_, k) { return !Array.isArray(e.puede) || e.puede[k] === true; }),
      res: null,
      q: typeof e.q === 'string' && porId.has(e.q) ? e.q : null,
      art: e.art === true,
      fn: typeof e.fn === 'number' && e.fn >= 0 && e.fn <= 1 ? e.fn : null,
      pre: (Array.isArray(e.pre) ? e.pre : []).filter(function (id) { return typeof id === 'string' && porId.has(id) && visual(porId.get(id)); }).slice(0, 8),
      voto: null,
      premios: null,
    };
    const v = e.voto;
    if (v && typeof v === 'object' && Array.isArray(v.op) && v.op.length >= 2 && v.op.length <= OPCIONES_RETO &&
        v.op.every(function (c) { return typeof c === 'string' && catPorId.has(c); })) {
      s.voto = {
        j: indice(v.j),
        v: js.map(function (_, k) { return Array.isArray(v.v) ? v.v[k] === true : k !== v.j; }),
        op: v.op.slice(),
        n: v.op.map(function (_, k) { return Array.isArray(v.n) && Number.isInteger(v.n[k]) && v.n[k] >= 0 ? v.n[k] : 0; }),
        hecho: js.map(function (_, k) { return Array.isArray(v.hecho) && v.hecho[k] === true; }),
        el: Number.isInteger(v.el) && v.el >= 0 && v.el < v.op.length ? v.el : null,
      };
    }
    if (e.premios && typeof e.premios === 'object') {
      const lista = function (x) { return Array.isArray(x) ? x.filter(function (j) { return indice(j) !== null; }) : []; };
      s.premios = {};
      PREMIOS_MANDO.forEach(function (par) { s.premios[par[0]] = lista(e.premios[par[0]]); });
      s.premios.tema = CATEGORIAS.filter(function (c) { return c.id === e.premios.tema; })[0] || null;
    }
    if (e.res && typeof e.res === 'object') {
      s.res = { tipo: String(e.res.tipo), j: indice(e.res.j), delta: Number.isFinite(e.res.delta) ? e.res.delta : 0 };
    }
    return s;
  }

  function atenderAnfitrion() {
    salasVistas = [];
    paresActuales.forEach(function (p) {
      if (p.yo) return;
      const s = leerSala(p.datos);
      if (s && !salasVistas.some(function (x) { return x.sala === s.sala; })) salasVistas.push(s);
    });
    if (canal && canal.tipo === 'web') {
      // En la web cada sala tiene su código: quien lleva la partida es quien esté en ella.
      vista = salasVistas[0] || null;
      if (vista) mando.sala = vista.sala;
      salasVistas = vista ? [vista] : [];
    } else {
      // En Claude todos comparten sala: mientras no se elige color, se sigue a la primera partida que haya.
      if (mando.color === null && !salasVistas.some(function (s) { return s.sala === mando.sala; })) {
        mando.sala = salasVistas.length ? salasVistas[0].sala : null;
      }
      vista = salasVistas.find(function (s) { return s.sala === mando.sala; }) || null;
    }
    if (vista) clearTimeout(relojBusqueda);
    prepararMando();
    pintarMando();
  }

  // Lo que hace este móvil para que todos jueguen a la vez: contesta a cada pregunta nueva con la
  // hora de su reloj (así se mide su retraso), va cargando las fotos que vienen y avisa cuando
  // tiene la de la pregunta.
  function prepararMando() {
    if (rol !== 'jugador' || !vista || miHueco() < 0) return;
    let cambio = false;
    if (vista.llave && (!mando.eco || mando.eco[0] !== vista.llave)) { mando.eco = [vista.llave, Date.now()]; cambio = true; }
    const q = vista.q ? porId.get(vista.q) : null;
    let fl = null;
    if (F) {
      vista.pre.map(function (id) { return porId.get(id); }).concat(q && visual(q) ? [q] : []).forEach(function (x) {
        if (F.lista(x) || fotosFallidas.has(x.id)) return;
        F.cargar(x).then(function () { fotoDeMandoLista(x, true); }, function () { fotoDeMandoLista(x, false); });
      });
      if (q && visual(q) && (F.lista(q) || fotosFallidas.has(q.id))) fl = q.id;
    }
    if (fl !== mando.fl) { mando.fl = fl; cambio = true; }
    if (cambio) publicarMando();
  }

  function fotoDeMandoLista(q, bien) {
    if (bien) fotosFallidas.delete(q.id); else fotosFallidas.add(q.id);
    if (rol !== 'jugador' || !vista || vista.q !== q.id) return;
    prepararMando();
    pintarMando();
  }

  // ¿Se está esperando en este móvil a que cargue la foto de la pregunta?
  function fotoPendienteMando() {
    const q = vista && vista.q ? porId.get(vista.q) : null;
    return !!q && visual(q) && !!F && !F.lista(q) && !fotosFallidas.has(q.id);
  }

  function miHueco() {
    if (!vista || !canal || mando.color === null) return -1;
    const yo = canal.yo();
    if (!yo) return -1;
    return vista.jugadores.findIndex(function (j) { return j.c === mando.color && j.par === yo; });
  }

  function pintarMando() {
    if (rol !== 'jugador') return;
    const k = miHueco();
    if (k >= 0) {
      mando.dentro = true;
      clearTimeout(relojPerdido);
      relojPerdido = 0;
      if (pantalla !== 'p-mando') mostrar('p-mando');
      pintarPulsador(k);
      return;
    }
    if (mando.dentro && mando.color !== null) {
      // Estaba dentro y ya no figura: puede ser un corte o una recarga del
      // otro móvil. Se espera un poco antes de darlo por perdido.
      if (vista && !relojPerdido) {
        relojPerdido = setTimeout(function () {
          relojPerdido = 0;
          if (rol !== 'jugador' || miHueco() >= 0) return;
          mando.color = null;
          mando.dentro = false;
          mando.toque = null;
          guardarMando();
          publicarMando();
          avisoUnirse = 'Tu pulsador ya no está en la partida. Elige color otra vez.';
          pintarMando();
        }, 4000);
      }
      if (pantalla !== 'p-mando') mostrar('p-mando');
      pintarPulsador(-1);
      return;
    }
    if (pantalla !== 'p-unirse') mostrar('p-unirse');
    pintarUnirse();
  }

  function pintarUnirse() {
    const web = !!window.TSRed && !window.TSRed.enClaude();
    const codigo = (mando.sala || '').toUpperCase();
    let texto, pedirCodigo = false;
    if (web && !mando.sala) {
      texto = 'Escribe el código que aparece en el móvil que lleva la partida. Si te han enviado un enlace, ábrelo y entras directamente.';
      pedirCodigo = true;
    } else if (redEstado === 'no') {
      texto = web
        ? 'Este navegador no puede conectarse a la sala. Prueba con otro navegador.'
        : 'Aquí no se puede conectar con otros móviles. Abre este juego dentro de Claude, con tu cuenta, y pide a quien lleva la partida que lo comparta contigo.';
    } else if (redEstado === 'buscando') {
      texto = 'Conectando con la sala…';
    } else if (!vista && web && busquedaLarga) {
      texto = 'No encuentro ninguna partida con el código ' + codigo + '. Comprueba que sigue abierta en el otro móvil o escribe el código otra vez.';
      pedirCodigo = true;
    } else if (!vista) {
      texto = web ? 'Buscando la partida ' + codigo + '…' : 'Todavía no hay ninguna partida abierta. Pide a quien lleva la partida que toque «Crear partida» en su móvil.';
    } else if (mando.color !== null) texto = 'Entrando en la partida…';
    else if (avisoUnirse) texto = avisoUnirse;
    else if (vista.etapa === 'sala') texto = 'Partida encontrada. Escribe tu nombre y elige tu color.';
    else texto = 'La partida ya ha empezado. Puedes coger el pulsador de un jugador.';
    $('unirse-codigo').hidden = !pedirCodigo;
    $('unirse-estado').textContent = texto;

    const salas = $('unirse-salas');
    salas.hidden = salasVistas.length < 2;
    salas.textContent = '';
    if (salasVistas.length > 1) {
      salasVistas.forEach(function (s) {
        const b = crear('button', 'ficha ficha-sala', 'Partida de ' + s.jugadores.map(function (j) { return j.n; }).join(', '));
        b.type = 'button';
        b.setAttribute('aria-pressed', String(s.sala === mando.sala));
        b.addEventListener('click', function () {
          if (mando.color !== null) return;
          mando.sala = s.sala;
          atenderAnfitrion();
        });
        salas.appendChild(b);
      });
    }

    $('unirse-datos').hidden = !vista;
    $('unirse-eleccion').hidden = !vista;
    const caja = $('unirse-colores');
    caja.textContent = '';
    if (!vista) return;
    const yo = canal ? canal.yo() : null;
    COLORES.forEach(function (c, color) {
      const hueco = vista.jugadores.find(function (j) { return j.c === color; });
      const b = crear('button', 'color-opcion');
      b.type = 'button';
      b.id = 'color-' + c.id;
      b.style.setProperty('--c', c.css);
      b.style.setProperty('--tinta', c.tinta);
      let detalle = 'Libre', libre = true;
      if (hueco && hueco.par && hueco.par !== yo) { detalle = 'Ocupado'; libre = false; }
      else if (!hueco && (vista.etapa !== 'sala' || vista.jugadores.length >= MAX_JUGADORES)) { detalle = 'No juega'; libre = false; }
      if (mando.color === color) detalle = 'Entrando…';
      b.append(crear('span', '', hueco ? hueco.n : c.nombre), crear('small', '', detalle));
      b.disabled = !libre || mando.color !== null;
      b.setAttribute('aria-pressed', String(mando.color === color));
      b.addEventListener('click', function () { elegirColor(color); });
      caja.appendChild(b);
    });
  }

  function elegirColor(color) {
    if (rol !== 'jugador' || !vista || mando.color !== null) return;
    S.desbloquear();
    pedirPantallaEncendida();
    mando.color = color;
    mando.sala = vista.sala;
    mando.nombre = limpiarNombre($('nombre-mando').value);
    mando.toque = null;
    mando.dentro = false;
    avisoUnirse = '';
    guardarMando();
    publicarMando();
    pintarMando();
    // Si quien lleva la partida no contesta, se puede volver a elegir.
    clearTimeout(relojEntrada);
    relojEntrada = setTimeout(function () {
      if (rol !== 'jugador' || mando.color !== color || mando.dentro) return;
      mando.color = null;
      guardarMando();
      publicarMando();
      avisoUnirse = 'No se ha podido coger ese color. Prueba otra vez.';
      pintarMando();
    }, 8000);
  }

  // k: posición de este jugador en la partida, o -1 si ahora no se sabe.
  // Marcador de todos, en pequeño, en el móvil de cada jugador.
  function pintarMarcadorMando(k) {
    const ul = $('mando-marcador');
    const ver = k >= 0 && vista.etapa !== 'sala';
    ul.hidden = !ver;
    if (!ver) return;
    const firma = k + '/' + vista.equipos + '/' + vista.jugadores.map(function (j) { return j.c + ':' + j.n + ':' + j.p + ':' + j.eq; }).join('|');
    if (ul.dataset.firma === firma) return;
    ul.dataset.firma = firma;
    const puntos = vista.jugadores.map(function (j) { return j.p; });
    const max = Math.max.apply(null, puntos), min = Math.min.apply(null, puntos);
    montarMarcador(ul, vista.jugadores.map(function (j, i) {
      const clases = (i === k ? 'yo' : '') + (!vista.equipos && max > min && j.p === max ? ' lider' : '');
      return { color: j.c, nombre: j.n, puntos: j.p, eq: j.eq, clase: clases.trim() };
    }), vista.equipos, 'mando-equipo-');
  }

  // Por equipos: el total del equipo de cada uno, tal como lo ve este móvil.
  function totalesVistos() {
    return EQUIPOS.map(function (_, e) {
      return vista.jugadores.reduce(function (t, j) { return t + (j.eq === e ? j.p : 0); }, 0);
    });
  }

  // La pregunta escrita, para leerla sin mirar el móvil que lleva la partida.
  function pintarPreguntaMando(dentro) {
    const fases = ['leyendo', 'abierta', 'respondiendo', 'juzgando', 'resultado'];
    const q = dentro && vista.etapa === 'jugando' && !vista.pausa && vista.q && fases.indexOf(vista.fase) >= 0 ? porId.get(vista.q) : null;
    $('mando-pregunta').hidden = !q;
    pintarFotoMando(q);
    if (!q) return;
    const tipo = vista.tipo === 'duelo' ? 'Duelo · ' : (vista.tipo === 'reto' ? 'Reto · ' : (vista.tipo === 'desempate' ? 'Desempate · ' : ''));
    $('mando-tema').textContent = tipo + catPorId.get(q.c).nombre;
    $('mando-enunciado').textContent = enunciadoDe(q, vista.art);
    $('mando-enunciado').className = 'mando-enunciado' + (q.p.length > 90 ? ' larga' : '');
    // La respuesta, solo cuando ya se ha resuelto la pregunta.
    const hecha = vista.fase === 'resultado';
    $('mando-respuesta').hidden = !hecha;
    $('mando-respuesta').textContent = hecha ? 'Respuesta: ' + respuestaDe(q, vista.art) : '';
    if (hecha && tambienDe(q)) $('mando-respuesta').appendChild(crear('span', 'mando-tambien', tambienDe(q)));
  }

  function dibujarFotoMando() {
    const m = fotoMando;
    if (!m.q || !F) return;
    const hay = m.visible && F.pintar($('mando-lienzo'), m.q, m.n);
    if (!hay) F.borrar($('mando-lienzo'));
    $('mando-foto').classList.toggle('vista', hay);
  }

  function pararFotoMando() {
    clearInterval(fotoMando.reloj);
    fotoMando.reloj = 0;
  }

  // La foto en el móvil de un jugador. Se aclara aquí al mismo ritmo que en la pantalla principal,
  // desde que se puede pulsar; si alguien pulsa, se queda como estaba allí en ese momento.
  function pintarFotoMando(q) {
    const m = fotoMando;
    const conFoto = !!q && visual(q) && !!F;
    $('mando-foto').hidden = !conFoto;
    if (!conFoto) {
      // (con la partida en pausa la pregunta se esconde: lo aclarado hasta ahora se conserva)
      pararFotoMando();
      m.q = null;
      ponerCredito('mando-credito', null, false);
      return;
    }
    const f = vista.fase, clave = vista.llave + '/' + q.id;
    if (m.clave !== clave) { m.clave = clave; m.n = 0; m.fnVisto = null; }
    m.q = q;
    m.visible = f !== 'leyendo' || vista.armado;
    if (f === 'abierta' || f === 'resultado') m.n = 1;
    else if (f === 'leyendo' && !vista.armado) m.n = 0;
    else if (vista.fn !== null && (f !== 'leyendo' || m.fnVisto !== vista.fn)) m.n = vista.fn;   // (mientras se aclara, solo si llega un dato nuevo)
    m.fnVisto = vista.fn;
    const corre = f === 'leyendo' && vista.armado && m.n < 1;
    if (!corre) pararFotoMando();
    else if (!m.reloj) {
      m.reloj = setInterval(function () {
        m.n = Math.min(1, m.n + FOTO_PASO_MS / FOTO_MS);
        dibujarFotoMando();
        if (m.n >= 1) pararFotoMando();
      }, FOTO_PASO_MS / T.VEL);
    }
    ponerCredito('mando-credito', q, f === 'resultado');
    // (si aún no ha cargado, prepararMando ya la ha pedido y volverá a pintar cuando llegue)
    dibujarFotoMando();
  }

  // Los temas del reto: quien no es el retado elige uno en su móvil.
  function pintarVotoMando(k) {
    const caja = $('mando-voto');
    const v = k >= 0 && vista.etapa === 'jugando' && !vista.pausa && vista.fase === 'votando' ? vista.voto : null;
    caja.hidden = !v;
    $('mando-boton').hidden = !!v;
    if (!v) return;
    const firma = vista.llave + '/' + v.op.join();
    if (caja.dataset.firma !== firma) {
      caja.dataset.firma = firma;
      caja.textContent = '';
      v.op.forEach(function (c, i) {
        const cat = catPorId.get(c);
        const b = crear('button', 'voto-opcion');
        b.type = 'button';
        b.id = 'mando-voto-' + i;
        b.style.setProperty('--c', cat.color);
        b.append(crear('span', 'voto-nombre', cat.nombre), crear('span', 'voto-n', '0'));
        b.addEventListener('click', function () { votarMando(i); });
        caja.appendChild(b);
      });
    }
    const mio = mando.voto && mando.voto.llave === vista.llave ? mando.voto.k : null;
    v.op.forEach(function (_, i) {
      const b = caja.children[i];
      b.disabled = !v.v[k] || mio !== null || v.el !== null;
      b.classList.toggle('mia', mio === i && v.el === null);
      b.classList.toggle('elegida', v.el === i);
      b.classList.toggle('descartada', v.el !== null && v.el !== i);
      b.querySelector('.voto-n').textContent = String(v.n[i]);
    });
  }

  function votarMando(i) {
    if (rol !== 'jugador' || !vista || !canal || vista.fase !== 'votando' || !vista.voto) return;
    const k = miHueco();
    if (k < 0 || !vista.voto.v[k] || vista.voto.el !== null) return;
    if (mando.voto && mando.voto.llave === vista.llave) return;   // un voto por persona
    mando.voto = { llave: vista.llave, k: i };
    publicarMando();
    S.desbloquear();
    S.fx.tic(false);
    vibrar(40);
    pintarMando();
  }

  function pintarPulsador(k) {
    const c = COLORES[mando.color];
    const seccion = $('p-mando');
    seccion.style.setProperty('--c', c.css);
    seccion.style.setProperty('--tinta', c.tinta);
    const yo = k >= 0 ? vista.jugadores[k] : null;
    $('mando-nombre').textContent = yo ? yo.n : (mando.nombre || c.nombre);
    const miEquipo = yo && vista.equipos ? EQUIPOS[yo.eq] : null;
    $('mando-puntos').textContent = !yo || vista.etapa === 'sala' ? ''
      : (miEquipo ? 'Equipo ' + miEquipo.nombre + ': ' + puntosTexto(totalesVistos()[yo.eq]) : puntosTexto(yo.p) + ' puntos');
    $('mando-ronda').textContent = !(yo && vista.etapa === 'jugando' && vista.total) ? '' : (vista.ronda >= vista.total ? 'Desempate' : (vista.ronda + 1) + '/' + vista.total);

    let estado = 'espera', aviso = 'Esperando a quien lleva la partida…', texto = 'Espera';
    if (yo && vista.etapa === 'sala') {
      aviso = (miEquipo ? 'Estás dentro, en el equipo ' + miEquipo.nombre + '.' : 'Estás dentro.') + ' La partida empieza cuando lo diga quien la lleva.';
      texto = 'Listo';
    } else if (yo && vista.etapa === 'final') {
      const mejores = vista.jugadores.filter(function (j) { return j.p > yo.p; }).length;
      estado = 'final';
      if (miEquipo) {
        const t = totalesVistos(), mio = t[yo.eq], otro = t[1 - yo.eq];
        if (mio === otro) aviso = 'Fin de la partida. Empate a ' + puntosTexto(mio) + ' puntos.';
        else if (mio > otro) aviso = 'Fin de la partida. ¡Gana tu equipo, ' + miEquipo.nombre + ', con ' + puntosTexto(mio) + ' puntos!';
        else aviso = 'Fin de la partida. Gana el equipo ' + EQUIPOS[1 - yo.eq].nombre + ' con ' + puntosTexto(otro) + ' puntos; el tuyo se queda en ' + puntosTexto(mio) + '.';
        texto = mio === otro ? 'Empate' : (mio > otro ? '¡Bien!' : '2');
      } else {
        aviso = 'Fin de la partida. Has quedado en el puesto ' + (mejores + 1) + ' con ' + puntosTexto(yo.p) + ' puntos.';
        texto = mejores === 0 ? '¡Bien!' : String(mejores + 1);
      }
      const mios = [];
      if (vista.premios) {
        PREMIOS_MANDO.forEach(function (par) {
          if (vista.premios[par[0]].indexOf(k) < 0) return;
          mios.push(par[0] === 'experto' ? (vista.premios.tema ? 'de especialista en ' + vista.premios.tema.nombre : 'de especialista') : par[1]);
        });
      }
      if (mios.length) aviso += ' Te llevas el premio ' + (mios.length > 1 ? mios.slice(0, -1).join(', ') + ' y ' : '') + mios[mios.length - 1] + '.';
    } else if (yo && vista.pausa) {
      aviso = 'Partida en pausa';
      texto = 'Pausa';
    } else if (yo && vista.fase === 'votando' && vista.voto) {
      const v = vista.voto;
      if (v.el !== null) aviso = 'Tema elegido: ' + catPorId.get(v.op[v.el]).nombre;
      else if (v.j === k) aviso = miEquipo ? '¡Reto para ti! El equipo ' + EQUIPOS[1 - yo.eq].nombre + ' elige el tema.' : '¡Reto para ti! Los demás eligen el tema.';
      else if (!v.v[k]) aviso = 'Reto para ' + (v.j !== null ? vista.jugadores[v.j].n : 'un compañero') + ', de tu equipo. Los rivales eligen el tema.';
      else if (mando.voto && mando.voto.llave === vista.llave) aviso = 'Has votado. Esperando a los demás…';
      else aviso = 'Elige el tema del reto' + (v.j !== null ? ' de ' + vista.jugadores[v.j].n : '');
      texto = 'Reto';
    } else if (yo && (vista.fase === 'entrada' || vista.fase === null)) {
      // (sin fase todavía: la partida acaba de arrancar en el otro móvil)
      aviso = 'Empieza la partida';
      texto = 'Atento';
    } else if (yo && (vista.fase === 'leyendo' || vista.fase === 'abierta')) {
      if (!vista.puede[k]) {
        estado = 'fuera';
        aviso = (vista.tipo === 'duelo' ? 'Duelo' : (vista.tipo === 'desempate' ? 'Desempate' : 'Reto')) + ': esta pregunta no es para ti.';
      } else if (!vista.armado) {
        aviso = vista.tipo === 'reto' ? '¡Reto! Esta pregunta es para ti.' : (vista.tipo === 'duelo' ? '¡Duelo! Prepárate.' :
          (vista.tipo === 'desempate' ? '¡Desempate! Si aciertas, ganas.' : (vista.esperar ? 'Espera a que termine la pregunta' : 'Atento a la pregunta')));
        texto = 'Atento';
      } else if (mando.toque && mando.toque.llave === vista.llave) {
        estado = 'enviado';
        aviso = 'Enviado…';
        texto = 'Pulsa';
      } else if (fotoPendienteMando()) {
        // (se puede pulsar cuando se ve la foto: desde entonces se cuenta lo que tarda cada uno)
        aviso = 'Cargando la foto…';
        texto = 'Atento';
      } else {
        estado = 'listo';
        aviso = vista.tipo === 'reto' ? 'Pulsa cuando vayas a responder' : (vista.tipo === 'desempate' ? 'Desempate: pulsa si te la sabes' : 'Pulsa si te la sabes');
        texto = 'Pulsa';
      }
    } else if (yo && (vista.fase === 'respondiendo' || vista.fase === 'juzgando')) {
      if (vista.quien === k) {
        estado = 'mio';
        aviso = '¡Has pulsado primero! Responde en voz alta.';
        texto = '¡Tú!';
      } else {
        estado = 'otro';
        aviso = vista.quien !== null ? 'Ha pulsado ' + vista.jugadores[vista.quien].n : 'Alguien ha pulsado';
      }
    } else if (yo && vista.fase === 'resultado') {
      const r = vista.res;
      if (r && r.j === k) {
        estado = r.tipo === 'acierto' ? 'acierto' : 'fallo';
        aviso = r.tipo === 'acierto' ? '¡Correcto!' : (r.tipo === 'tiempo' ? 'Se acabó el tiempo' : 'Incorrecto');
        texto = conSigno(r.delta);
      } else {
        estado = 'otro';
        if (r && r.j !== null) aviso = (r.tipo === 'acierto' ? 'Acierta ' : 'Falla ') + vista.jugadores[r.j].n;
        else aviso = r && r.tipo === 'saltada' ? 'Pregunta saltada' : 'Nadie ha pulsado';
      }
    }

    // Mientras se espera en la sala, cada uno puede cambiarse el nombre desde su móvil.
    const enSala = !!yo && vista.etapa === 'sala';
    const campo = $('mando-campo');
    $('mando-nombre-caja').hidden = !enSala;
    if (enSala && document.activeElement !== campo) campo.value = mando.nombre;
    if (enSala) campo.placeholder = yo.n;

    const boton = $('mando-boton');
    if (estado === 'mio' && boton.dataset.estado !== 'mio') {
      vibrar([90, 50, 90]);
      destello(c.css);
    }
    if (estado === 'listo' && boton.dataset.estado !== 'listo' && boton.dataset.estado !== 'enviado') {
      // Aviso de que ya se puede pulsar.
      S.fx.listo();
      vibrar(30);
      // Desde aquí se cuenta lo que tarda en pulsar (al volver de una pausa se sigue contando, sin la pausa).
      if (tPausaMando && llaveListoMando === vista.llave) tListoMando += performance.now() - tPausaMando;
      else tListoMando = performance.now();
      llaveListoMando = vista.llave;
      tPausaMando = 0;
    }
    if (vista && vista.pausa && boton.dataset.estado === 'listo' && !tPausaMando) tPausaMando = performance.now();
    pintarMarcadorMando(yo ? k : -1);
    pintarPreguntaMando(!!yo);
    pintarVotoMando(yo ? k : -1);
    boton.dataset.estado = estado;
    boton.disabled = !(estado === 'listo' || estado === 'enviado');
    $('mando-texto').textContent = texto;
    $('mando-aviso').textContent = aviso;
  }

  function pulsarMando() {
    if (rol !== 'jugador' || !vista || !canal || $('mando-boton').disabled) return;
    if (miHueco() < 0) return;
    mando.n++;
    // Con la hora a la que se pulsa y lo que se ha tardado desde que se pudo: con eso se decide
    // quién fue antes, tarde lo que tarde en llegar el aviso.
    mando.toque = { id: mando.n + '-' + Date.now().toString(36), llave: vista.llave, t: Date.now(),
      ms: tListoMando ? Math.round((performance.now() - tListoMando) * T.VEL) : null };
    publicarMando();
    S.desbloquear();
    S.fx.pulsador(mando.color);
    vibrar(40);
    pintarMando();
  }

  function entrarComoJugador() {
    S.desbloquear();
    limpiarRonda();
    rol = 'jugador';
    remotos.clear();
    ultimoDifundido = '';
    mando = mandoVacio(mando.nombre);
    avisoUnirse = '';
    $('nombre-mando').value = mando.nombre;
    $('codigo-sala').value = '';
    if (window.TSRed && window.TSRed.enClaude()) abrirSala('');
    else cerrarSala();
    if (canal) canal.publicar(null);
    mostrar('p-unirse');
    atenderAnfitrion();
  }

  // Fuera de Claude: entra en la sala de un código (escrito o llegado por enlace).
  function entrarConCodigo(codigo) {
    codigo = limpiarCodigo(codigo);
    if (codigo.length < 4) {
      avisar('Escribe el código completo de la partida.');
      return;
    }
    S.desbloquear();
    rol = 'jugador';
    mando = mandoVacio(mando.nombre);
    mando.sala = codigo;
    vista = null;
    salasVistas = [];
    avisoUnirse = '';
    abrirSala(codigo);
    esperarPartida();
    if (pantalla !== 'p-unirse') mostrar('p-unirse');
    pintarMando();
  }

  // Si la partida no aparece en unos segundos, se avisa y se deja cambiar el código.
  function esperarPartida() {
    busquedaLarga = false;
    clearTimeout(relojBusqueda);
    relojBusqueda = setTimeout(function () {
      if (rol !== 'jugador' || vista) return;
      busquedaLarga = true;
      pintarMando();
    }, 9000);
  }

  function salirDelMando() {
    clearTimeout(relojPerdido);
    clearTimeout(relojEntrada);
    relojPerdido = 0;
    const nombre = mando.nombre;
    mando = mandoVacio(nombre);
    vista = null;
    Memoria.guardar(K_MANDO, { sala: null, color: null, nombre: nombre, t: Date.now() });
    if (canal) canal.publicar(null);
    cerrarSala();
    clearTimeout(relojBusqueda);
    busquedaLarga = false;
    // El enlace de invitación ya no debe volver a meter a este móvil en la sala.
    try { if (/^#sala-/.test(window.location.hash)) window.history.replaceState(null, '', window.location.href.split('#')[0]); } catch (e) { /* se queda el enlace */ }
    rol = null;
    soltarPantalla();
    irAPortada();
  }

  // ---------- arranque ----------

  function conectar() {
    // portada
    alTocar('btn-jugar', function () {
      S.desbloquear();
      S.fx.toque();
      const abrir = function () { pintarAjustes(); mostrar('p-ajustes'); };
      if (!guardada) { abrir(); return; }
      confirmar('Hay una partida a medias. Si empiezas otra, se pierde.', 'Empezar otra').then(function (si) {
        if (!si) return;
        guardada = null;
        Memoria.borrar(K_PARTIDA);
        pintarPortada();
        abrir();
      });
    });
    alTocar('btn-continuar', continuarPartida);
    alTocar('btn-ayuda', function () { abrirCapa('capa-ayuda'); });
    alTocar('btn-unirse', entrarComoJugador);
    alTocar('btn-compartir', compartirEnlace);
    $('unirse-codigo').addEventListener('submit', function (e) {
      e.preventDefault();
      entrarConCodigo($('codigo-sala').value);
    });
    alTocar('btn-unirse-atras', salirDelMando);
    alTocar('btn-mando-salir', function () {
      confirmar('¿Salir de la partida? Tu pulsador queda libre.', 'Salir').then(function (si) { if (si && rol === 'jugador') salirDelMando(); });
    });
    $('nombre-mando').addEventListener('input', function () {
      mando.nombre = limpiarNombre($('nombre-mando').value);
      guardarMando();
      if (mando.color !== null) publicarMando();
    });
    $('nombre-mando').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('nombre-mando').blur(); });
    $('mando-campo').addEventListener('input', function () {
      const nombre = limpiarNombre($('mando-campo').value);
      if (!nombre) return;   // con el campo vacío se conserva el nombre anterior
      mando.nombre = nombre;
      $('nombre-mando').value = mando.nombre;
      guardarMando();
      if (mando.color !== null) publicarMando();
    });
    $('mando-campo').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('mando-campo').blur(); });
    $('mando-campo').addEventListener('blur', function () { $('mando-campo').value = mando.nombre; });
    $('mando-boton').addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      pulsarMando();
    });
    $('mando-boton').addEventListener('click', function (e) { if (e.detail === 0) pulsarMando(); });
    $('mando-boton').addEventListener('contextmenu', function (e) { e.preventDefault(); });
    alTocar('btn-ayuda-cerrar', function () { cerrarCapa('capa-ayuda'); });

    // ajustes
    alTocar('btn-ajustes-atras', irAPortada);
    alTocar('btn-mas-jugador', function () {
      if (ajustes.jugadores.length >= MAX_JUGADORES) return;
      const usados = ajustes.jugadores.map(function (j) { return j.color; });
      for (let c = 0; c < COLORES.length; c++) {
        if (usados.indexOf(c) < 0) { ajustes.jugadores.push({ color: c, nombre: '', eq: equipoCorto(ajustes.jugadores) }); break; }
      }
      guardarAjustes();
      pintarJugadores();
    });
    document.querySelectorAll('#grupo-equipos button').forEach(function (b) {
      b.addEventListener('click', function () {
        ajustes.equipos = b.dataset.equipos === '1';
        guardarAjustes();
        pintarSegmentos();
        pintarJugadores();
      });
    });
    alTocar('btn-mezclar', function () {
      if (!ajustes.equipos) return;
      // Reparto al azar y parejo; con más de dos jugadores, siempre distinto del que había.
      const antes = ajustes.jugadores.map(function (j) { return j.eq; }).join('');
      for (let v = 0; v < 12; v++) {
        const turno = Math.random() < 0.5 ? 0 : 1;
        barajar(ajustes.jugadores.slice()).forEach(function (j, k) { j.eq = (k + turno) % 2; });
        if (ajustes.jugadores.map(function (j) { return j.eq; }).join('') !== antes) break;
      }
      guardarAjustes();
      pintarJugadores();
    });
    document.querySelectorAll('#grupo-total button').forEach(function (b) {
      b.addEventListener('click', function () {
        ajustes.total = Number(b.dataset.total);
        guardarAjustes();
        pintarSegmentos();
        pintarAvisoAjustes();
      });
    });
    document.querySelectorAll('#grupo-esperar button').forEach(function (b) {
      b.addEventListener('click', function () {
        ajustes.esperar = b.dataset.esperar === '1';
        guardarAjustes();
        pintarSegmentos();
        difundir();
      });
    });
    document.querySelectorAll('#grupo-difuminar button').forEach(function (b) {
      b.addEventListener('click', function () {
        ajustes.difuminar = b.dataset.difuminar === '1';
        guardarAjustes();
        pintarSegmentos();
      });
    });
    document.querySelectorAll('#grupo-nivel button').forEach(function (b) {
      b.addEventListener('click', function () {
        ajustes.nivel = Number(b.dataset.nivel);
        guardarAjustes();
        pintarSegmentos();
        pintarCategorias();   // (y con ellas, el aviso de cuántas preguntas hay)
      });
    });
    alTocar('btn-cat-todas', function () {
      ajustes.categorias = CATEGORIAS.map(function (c) { return c.id; });
      guardarAjustes();
      pintarCategorias();
    });
    alTocar('btn-cat-ninguna', function () {
      ajustes.categorias = [];
      guardarAjustes();
      pintarCategorias();
    });
    alTocar('btn-empezar', function () { empezarPartida(true); });

    // partida
    alTocar('btn-pausa', pausar);
    alTocar('btn-saltar', function () { if (fase === 'entrada') empezarRonda(); });
    alTocar('btn-nadie', function () { nadie(true); });
    alTocar('btn-releer', repetirPregunta);
    alTocar('btn-cerrar-voto', function () { if (!T.enPausa()) cerrarVotacion(); });
    alTocar('btn-repetir', repetirMelodia);
    alTocar('btn-ver', verRespuesta);
    alTocar('btn-acierto', function () { juzgar(true); });
    alTocar('btn-fallo', function () { juzgar(false); });
    alTocar('btn-deshacer', deshacer);
    alTocar('btn-siguiente', siguiente);

    // pausa
    alTocar('btn-reanudar', reanudar);
    alTocar('int-voz', function () {
      ajustes.voz = !ajustes.voz;
      guardarAjustes();
      aplicarSonido();
      pintarInterruptores();
      if (enJuego() && fase !== 'votando') pintarReleer();
    });
    alTocar('int-efectos', function () {
      ajustes.efectos = !ajustes.efectos;
      guardarAjustes();
      aplicarSonido();
      pintarInterruptores();
    });
    alTocar('btn-terminar', function () {
      confirmar('¿Terminar la partida ahora? Se verá el podio con los puntos actuales.', 'Terminar').then(function (si) {
        if (si) salirDePausa(irAlFinal);
      });
    });
    alTocar('btn-salir', function () {
      confirmar('¿Salir a la portada? La partida queda guardada para continuarla después.', 'Salir').then(function (si) {
        if (si) salirDePausa(salirAPortada);
      });
    });

    // diálogo
    $('dialogo-si').addEventListener('click', function () { if (cierreDialogo) cierreDialogo(true); });
    $('dialogo-no').addEventListener('click', function () { if (cierreDialogo) cierreDialogo(false); });
    $('capa-dialogo').addEventListener('click', function (e) {
      if (e.target === e.currentTarget && cierreDialogo) cierreDialogo(false);
    });
    $('ayuda-canciones').hidden = !C || !PREGUNTAS.some(function (q) { return q.ap; });
    $('ayuda-fotos').hidden = $('nota-fotos').hidden = $('bloque-fotos').hidden = !F || !PREGUNTAS.some(function (q) { return q.f; });
    $('ayuda-nombres').hidden = !(window.TS_FRASES || {}).pulsa_n_dani;
    $('capa-ayuda').addEventListener('click', function (e) {
      if (e.target === e.currentTarget) cerrarCapa('capa-ayuda');
    });

    // final
    alTocar('btn-revancha', function () { pararConfeti(); empezarPartida(false); });
    alTocar('btn-final-ajustes', function () { pararConfeti(); limpiarRonda(); pintarAjustes(); mostrar('p-ajustes'); });
    alTocar('btn-final-inicio', function () { pararConfeti(); limpiarRonda(); irAPortada(); });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (cierreDialogo) { cierreDialogo(false); return; }
        if (!$('capa-ayuda').hidden) { cerrarCapa('capa-ayuda'); return; }
        if (T.enPausa()) { reanudar(); return; }
        pausar();
        return;
      }
      // Con teclado, las teclas 1 a 8 son los pulsadores.
      if (enJuego() && !T.enPausa() && /^[1-8]$/.test(e.key) && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const j = Number(e.key) - 1;
        if (partida && j < partida.jugadores.length) pulsar(j);
      }
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { guardarPartidaEnCurso(); pausar(); }
    });
    window.addEventListener('pagehide', guardarPartidaEnCurso);
    window.addEventListener('resize', recolocarMarcos);
    // Al llegar las tipografías cambia el alto de los textos.
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(recolocarMarcos, function () { /* sin tipografías */ });

    S.alFallarCarga(function () {
      avisar('No se ha podido cargar la voz del presentador. La partida sigue con las preguntas en pantalla.');
    });
  }

  function guardarPartidaEnCurso() {
    if (enJuego()) guardarPartida();
  }

  function instantanea() {
    return {
      pantalla: pantalla === 'p-ajustes' ? 'p-ajustes' : 'p-portada',
      ajustes: ajustes,
      partida: enJuego() ? partida : guardada,
    };
  }

  function arrancar(datos) {
    datos = datos && typeof datos === 'object' ? datos : {};
    ajustes = sanearAjustes(datos.ajustes || Memoria.leer(K_AJUSTES));
    const vistas = Memoria.leer(K_USADAS);
    usadas = new Set(Array.isArray(vistas) ? vistas.filter(function (id) { return porId.has(id); }) : []);
    guardada = sanearPartida(datos.partida) || sanearPartida(Memoria.leer(K_PARTIDA));
    if (guardada) Memoria.guardar(K_PARTIDA, guardada);
    aplicarSonido();

    // La sala de este móvil conserva su código durante unas horas, para que
    // el enlace de invitación siga valiendo si se recarga la página.
    const salaGuardada = Memoria.leer(K_SALA);
    if (salaGuardada && typeof salaGuardada.id === 'string' && /^[a-z0-9]{4,12}$/.test(salaGuardada.id) &&
        Number.isFinite(salaGuardada.t) && Date.now() - salaGuardada.t < SALA_CADUCA_MS) {
      salaId = salaGuardada.id;
    } else {
      salaId = nuevaClave();
    }
    Memoria.guardar(K_SALA, { id: salaId, t: Date.now() });

    marcos.rotulo = crearMarco($('rotulo'));
    marcos.panel = crearMarco($('panel'));
    marcos.rotulo.modo('baile');

    conectar();
    pintarSala();
    pintarAjustes();
    pintarPortada();
    S.precargar(['f:bienvenida']);

    if (!PREGUNTAS.length || !CATEGORIAS.length) {
      $('btn-jugar').disabled = true;
      $('btn-continuar').hidden = true;
      avisar('No se han podido cargar las preguntas. Recarga la página.');
    }
    // «#crear» lleva derecho a «Nueva partida»: es adonde manda el botón de la
    // versión de Claude. Con una partida a medias se queda en la portada.
    const directo = window.location.hash === '#crear' && !!window.TSRed && !window.TSRed.enClaude() && !guardada;
    if (window.location.hash === '#crear') {
      try { window.history.replaceState(null, '', window.location.pathname + window.location.search); } catch (e) { /* da igual */ }
    }
    mostrar((datos.pantalla === 'p-ajustes' || directo) && PREGUNTAS.length ? 'p-ajustes' : 'p-portada');

    const web = !!window.TSRed && !window.TSRed.enClaude();
    const delEnlace = web ? (/^#sala-([a-z0-9]{4,12})$/i.exec(window.location.hash) || [])[1] : null;
    const previo = Memoria.leer(K_MANDO);
    let volver = null;
    if (previo && typeof previo === 'object') {
      mando.nombre = limpiarNombre(previo.nombre);
      const reciente = Number.isFinite(previo.t) && Date.now() - previo.t < MANDO_CADUCA_MS;
      if (reciente && Number.isInteger(previo.color) && COLORES[previo.color] && typeof previo.sala === 'string' && previo.sala) volver = previo;
    }
    $('nombre-mando').value = mando.nombre;

    if (!window.TSRed) {
      redEstado = 'no';
      pintarSala();
    } else if (delEnlace && !(volver && volver.sala === limpiarCodigo(delEnlace))) {
      // Ha llegado por un enlace de invitación.
      entrarConCodigo(delEnlace);
    } else if (volver) {
      // Este móvil era un pulsador hace poco (recarga o corte): vuelve a entrar solo.
      rol = 'jugador';
      mando.color = volver.color;
      mando.sala = volver.sala;
      mando.dentro = true;
      abrirSala(web ? volver.sala : '');
      publicarMando();
      pintarMando();
    } else if (!web) {
      abrirSala('');
    }
    if (rol !== 'jugador' && alojando()) abrirSala(salaId);

    const caliente = window.claude && window.claude.hot;
    if (caliente && caliente.snapshot) caliente.snapshot(instantanea);
  }

  // Para las pruebas automáticas y para depurar desde la consola.
  window.TSJuego = {
    estado: function () {
      return { pantalla: pantalla, fase: fase, armado: armado && !!tArmado, anunciado: armado, quien: quien, partida: partida, guardada: guardada, ajustes: ajustes, enPausa: T.enPausa(),
        rol: rol, redEstado: redEstado, sala: salaId, llave: llave, remotos: Array.from(remotos.entries()), mando: mando, vista: vista,
        voto: voto ? { op: voto.op.slice(), locales: voto.locales.slice(), remotos: Array.from(voto.remotos.entries()), elegida: voto.elegida, suerte: voto.suerte } : null,
        enlace: enlaceDeSala(), tipoDeSala: canal ? canal.tipo : null,
        // (para las pruebas: «armado» es que ya se puede pulsar en esta pantalla y «anunciado» que ya lo saben los
        // móviles; el retraso medido con cada móvil, y si se está decidiendo quién ha pulsado antes)
        retardos: Array.from(sincro.entries()).map(function (x) { const m = medidaDe(x[0]); return [x[0], m ? m.iv : null, m ? Math.round(m.desfase) : null, x[1].muestras.length]; }),
        armadoAqui: armado && !!tArmado, pulsando: !!pulsos && pulsos.serie === serie };
    },
    planificar: function (a) { return planificar(a || ajustes); },
    premios: function () { return premios(); },
    banco: function (a) { return banco(a || ajustes); },
  };

  const caliente = window.claude && window.claude.hot;
  if (caliente && caliente.ready) caliente.ready(arrancar);
  else arrancar(caliente && caliente.data ? caliente.data : {});
})();
