// Que nadie pulse con ventaja: gana quien pulsa antes de verdad, no la pulsación que llega antes.
// Un móvil va por una red lenta (un intermediario que retrasa cada mensaje, en los dos sentidos),
// otro por una rápida, y un jugador pulsa en la pantalla que lleva la partida.
//   node justo.js [retraso en ms de cada sentido = 250]
const net = require('net');
const { navegador, abrir, est, espera, clic, comprueba } = require('./comun');
const dormir = ms => new Promise(r => setTimeout(r, ms));
const RETRASO = Number(process.argv[2] || 250);
const PUERTO = 18990 + Math.floor(Math.random() * 400);

// Intermediario: lo que llega por un lado sale por el otro RETRASO ms después, en el mismo orden.
function lento(puerto, destino, ms) {
  const abiertas = new Set();
  const srv = net.createServer(a => {
    const b = net.connect(destino, '127.0.0.1');
    abiertas.add(a); abiertas.add(b);
    const pasar = (de, a2) => {
      let cola = Promise.resolve();
      de.on('data', trozo => { const hasta = Date.now() + ms; cola = cola.then(() => dormir(Math.max(0, hasta - Date.now()))).then(() => { if (!a2.destroyed) a2.write(trozo); }); });
      de.on('close', () => { cola.then(() => a2.destroy()); abiertas.delete(de); });
      de.on('error', () => {});
    };
    pasar(a, b); pasar(b, a);
  });
  return new Promise(r => srv.listen(puerto, '127.0.0.1', () => r(() => { abiertas.forEach(s => s.destroy()); srv.close(); })));
}

let depura = async () => '';
(async () => {
  const cerrar = await lento(PUERTO, 18883, RETRASO);
  const b = await navegador();
  const VEL = 2;
  let enlace = '';
  const movil = srv => abrir(b, { vel: VEL, antes: s => { window.TS_PRUEBA.servidores = s; }, antesArg: srv, hash: enlace ? enlace.slice(enlace.indexOf('#')) : '', ignorar: /WebSocket|willReadFrequently/ });
  const hasta = (p, fn, arg, ms = 30000) => p.waitForFunction(fn, arg, { timeout: ms, polling: 10 });
  const RAPIDO = ['ws://127.0.0.1:18883'], LENTO = ['ws://127.0.0.1:' + PUERTO];
  // (todas las páginas están en esta máquina: comparten reloj, y así se programa cada toque a su hora)
  const tocarA = (p, t) => p.evaluate(t => { setTimeout(() => document.getElementById('mando-boton').dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', button: 0, bubbles: true, cancelable: true })), Math.max(0, t - Date.now())); }, t);
  const pulsarA = (p, j, t) => p.evaluate(a => { setTimeout(() => document.getElementById('pulsador-' + a[0]).dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', button: 0, bubbles: true, cancelable: true })), Math.max(0, a[1] - Date.now())); }, [j, t]);

  const H = await movil(RAPIDO);
  await clic(H.p, 'btn-jugar'); await hasta(H.p, () => TSJuego.estado().redEstado === 'lista');
  enlace = (await est(H.p)).enlace;
  const A = await movil(LENTO), B = await movil(RAPIDO);
  depura = async () => { const v = []; for (const [n, x] of [['H', H], ['A', A], ['B', B]]) v.push(n + ' ' + JSON.stringify(await x.p.evaluate(() => { const e = TSJuego.estado(), bt = document.getElementById('mando-boton'); return { f: e.fase, arm: e.armado, aqui: e.armadoAqui, quien: e.quien, ret: e.retardos, mando: bt.dataset.estado, vf: e.vista && e.vista.fase }; }))); return v.join('\n'); };
  for (const [x, nombre, color] of [[A, 'Lenta', 'azul'], [B, 'Rapido', 'verde']]) {
    await hasta(x.p, () => TSJuego.estado().vista && !document.getElementById('unirse-eleccion').hidden);
    await x.p.fill('#nombre-mando', nombre); await x.p.click('#color-' + color);
    await hasta(x.p, () => TSJuego.estado().pantalla === 'p-mando');
  }
  await hasta(H.p, () => TSJuego.estado().remotos.length === 2);
  await clic(H.p, 'nivel-2'); await clic(H.p, 'total-10');
  await clic(H.p, 'btn-empezar');
  await espera(H.p, () => TSJuego.estado().fase === 'entrada');
  // todas las rondas para todos: cuatro preguntas de texto y luego fotos
  await H.p.evaluate(() => {
    const pa = TSJuego.estado().partida;
    const ya = new Set();
    pa.rondas.forEach((r, k) => {
      const foto = k >= 4;
      const q = TS_PREGUNTAS.find(q => !ya.has(q.id) && (foto ? !!q.f : q.c === 'historia' && !q.m && !q.ap && !q.f));
      ya.add(q.id); pa.rondas[k] = { tipo: 'normal', q: q.id };
    });
  });
  await clic(H.p, 'btn-saltar');
  let e = await est(H.p);
  const color = j => e.partida.jugadores[j].color;
  const idDe = x => x.p.evaluate(() => TSRed.actual().yo());
  const idA = await idDe(A), idB = await idDe(B);
  const jA = e.partida.jugadores.findIndex((_, j) => (e.remotos.find(r => r[0] === color(j)) || [])[1] === idA);
  const jB = e.partida.jugadores.findIndex((_, j) => (e.remotos.find(r => r[0] === color(j)) || [])[1] === idB);
  const jL = e.partida.jugadores.findIndex((_, j) => !e.remotos.some(r => r[0] === color(j)));
  comprueba(jA >= 0 && jB >= 0 && jL >= 0 && new Set([jA, jB, jL]).size === 3, 'jugadores: ' + JSON.stringify([jA, jB, jL, e.remotos]));

  // Una ronda de texto: cuando todos pueden pulsar, cada uno lo hace a su hora; se mira a quién se le da.
  const ronda = async (horas, esperado, nombre) => {
    await hasta(H.p, () => TSJuego.estado().fase === 'leyendo' || TSJuego.estado().fase === 'abierta');
    await hasta(H.p, () => TSJuego.estado().armadoAqui, null, 60000);
    for (const x of [A, B]) await hasta(x.p, () => document.getElementById('mando-boton').dataset.estado === 'listo');
    const r = (await est(H.p)).retardos;
    const t0 = Date.now() + 400;
    if (horas.A !== undefined) await tocarA(A.p, t0 + horas.A);
    if (horas.B !== undefined) await tocarA(B.p, t0 + horas.B);
    if (horas.L !== undefined) await pulsarA(H.p, jL, t0 + horas.L);
    await hasta(H.p, () => TSJuego.estado().fase === 'respondiendo');
    const tardo = Date.now() - t0;
    e = await est(H.p);
    console.log(nombre, '→ responde', e.quien === jA ? 'A (lenta)' : e.quien === jB ? 'B (rápida)' : e.quien === jL ? 'L (en la pantalla)' : e.quien, '· decidido a los', tardo, 'ms · retardos', JSON.stringify(r.map(x => x.slice(1))));
    comprueba(e.quien === esperado, nombre + ': responde ' + e.quien + ' y se esperaba ' + esperado);
    // quien ha pulsado lo ve en su móvil, y los demás ven quién ha sido
    if (esperado === jA) await hasta(A.p, () => document.getElementById('mando-boton').dataset.estado === 'mio');
    if (esperado !== jB) await hasta(B.p, () => document.getElementById('mando-boton').dataset.estado === 'otro');
    await clic(H.p, 'btn-ver'); await clic(H.p, 'btn-fallo');
    await hasta(H.p, () => TSJuego.estado().fase === 'resultado');
    await clic(H.p, 'btn-siguiente');
  };

  // El retraso de cada móvil se mide solo, con la primera pregunta.
  await hasta(H.p, () => TSJuego.estado().retardos.length === 2 && TSJuego.estado().retardos.every(r => r[1] !== null));
  e = await est(H.p);
  const ret = id => e.retardos.find(r => r[0] === id);
  console.log('retraso medido (ida y vuelta, desfase): lenta', ret(idA).slice(1).join(' / '), '· rápida', ret(idB).slice(1).join(' / '));
  comprueba(ret(idA)[1] >= 2 * RETRASO - 20 && ret(idA)[1] < 2 * RETRASO + 400, 'retraso de la lenta: ' + ret(idA)[1]);
  comprueba(ret(idB)[1] < 300, 'retraso de la rápida: ' + ret(idB)[1]);
  comprueba(Math.abs(ret(idA)[2]) < 150 && Math.abs(ret(idB)[2]) < 150, 'desfase de los relojes (es el mismo reloj): ' + ret(idA)[2] + ' ' + ret(idB)[2]);

  // 1. La lenta pulsa 200 ms antes que el de la pantalla: su toque llega después, pero pulsó antes.
  await ronda({ A: 0, L: 200 }, jA, '1 lenta antes que la pantalla');
  // 2. El de la pantalla pulsa 200 ms antes que la lenta.
  await ronda({ L: 0, A: 200 }, jL, '2 pantalla antes que la lenta');
  // 3. La lenta pulsa 150 ms antes que el rápido: el toque del rápido llega antes.
  await ronda({ A: 0, B: 150 }, jA, '3 lenta antes que el rápido');
  // 4. El rápido 150 ms antes que la lenta y que el de la pantalla.
  await ronda({ B: 0, A: 150, L: 150 }, jB, '4 rápido antes que los demás');

  // 5. Foto: sale a la vez en la pantalla que lleva la partida y en un móvil con buena conexión
  // (antes, donde se lleva la partida salía primero).
  for (const x of [H, A, B]) await x.p.evaluate(() => {
    window.__vista = 0;
    const caja = document.getElementById(TSJuego.estado().rol === 'jugador' ? 'mando-foto' : 'panel-foto');
    const mirar = () => { if (!window.__vista && caja.classList.contains('vista')) window.__vista = Date.now(); };
    new MutationObserver(mirar).observe(caja, { attributes: true }); mirar();
  });
  await hasta(H.p, () => TSJuego.estado().armadoAqui && TSJuego.estado().fase === 'leyendo' && !!window.__vista, null, 60000);
  for (const x of [A, B]) await hasta(x.p, () => !!window.__vista && document.getElementById('mando-boton').dataset.estado === 'listo');
  const v = { H: await H.p.evaluate(() => window.__vista), A: await A.p.evaluate(() => window.__vista), B: await B.p.evaluate(() => window.__vista) };
  console.log('5 la foto sale: pantalla 0 ms · lenta', v.A - v.H, 'ms · rápida', v.B - v.H, 'ms');
  // (la pantalla va a la par del móvil rápido; a la lenta le llega con su retraso, que luego no le cuenta)
  comprueba(Math.abs(v.B - v.H) <= 130 && v.A - v.H >= -60 && v.A - v.H <= RETRASO + 200, 'la foto no sale a la vez: ' + JSON.stringify(v));
  // con la foto cuenta lo que tarda cada uno desde que la ve: la lenta pulsa a los 500 ms de verla y
  // el de la pantalla a los 800 ms
  await tocarA(A.p, v.A + 500 + 600); await pulsarA(H.p, jL, v.H + 800 + 600);
  await hasta(H.p, () => TSJuego.estado().fase === 'respondiendo');
  e = await est(H.p);
  console.log('5 foto → responde', e.quien === jA ? 'A (lenta)' : e.quien === jL ? 'L (en la pantalla)' : e.quien);
  comprueba(e.quien === jA, 'foto: responde ' + e.quien + ' y se esperaba la lenta');
  for (const x of [H, A, B]) comprueba(x.errores.length === 0, 'errores: ' + x.errores.join(' | '));
  console.log('OK justo (retraso de ' + RETRASO + ' ms por sentido)');
  await b.close(); cerrar();
})().catch(async e => { console.log('FALLO justo', e.message.split('\n')[0]); console.log(await depura().catch(() => '')); process.exit(1); });
