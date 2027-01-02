// Pregunta de desempate: al acabar con empate en cabeza, una más solo para los empatados.
//   node desempate.js <solo|tope|equipos|sala>
const { navegador, abrir, est, espera, pulsa, clic, prepara, comprueba } = require('./comun');
const cual = process.argv[2];
const espiar = p => p.evaluate(() => {
  window.__dicho = []; const o = TSSonido.decir;
  TSSonido.decir = function (c, f) { window.__dicho.push(c.join(' ')); return o.call(TSSonido, c, f); };
});
const dicho = p => p.evaluate(() => window.__dicho.splice(0).join(' / '));
const texto = (p, id) => p.evaluate(id => document.getElementById(id).textContent, id);
// Deja la partida en «n» preguntas leídas, para todos.
const acortar = (p, n) => p.evaluate(n => {
  const pa = TSJuego.estado().partida; const ya = new Set();
  pa.rondas = pa.rondas.slice(0, n).map(() => { const q = TS_PREGUNTAS.find(q => !q.m && !q.ap && !ya.has(q.id)); ya.add(q.id); return { tipo: 'normal', q: q.id }; });
  return pa.rondas.map(r => r.q);
}, n);
const empezar = async (p, n) => {
  await clic(p, 'btn-empezar'); await espera(p, () => TSJuego.estado().fase === 'entrada');
  const plan = await acortar(p, n); await clic(p, 'btn-saltar'); return plan;
};
// (con móviles en la sala, en la pantalla que lleva la partida se puede pulsar un instante después de avisarles,
// y quién ha pulsado se decide un instante después de pulsar)
const armado = p => espera(p, () => TSJuego.estado().armadoAqui, null, 30000);
const juega = async (p, j, acierto) => { await armado(p); await pulsa(p, j); await espera(p, () => TSJuego.estado().fase === 'respondiendo'); comprueba((await est(p)).quien === j, 'no pulsó ' + j); await clic(p, 'btn-ver'); await clic(p, acierto ? 'btn-acierto' : 'btn-fallo'); };
const nadie = async p => { await espera(p, () => ['leyendo', 'abierta'].includes(TSJuego.estado().fase)); await clic(p, 'btn-nadie'); await espera(p, () => TSJuego.estado().fase === 'resultado'); };
const foto = p => p.evaluate(() => {
  const e = TSJuego.estado(), pa = e.partida, r = pa.rondas[pa.i], t = id => document.getElementById(id).textContent;
  return { i: pa.i, n: pa.rondas.length, tipo: r.tipo, js: r.js || null, q: r.q, fase: e.fase, hud: t('hud-numero'), barra: document.getElementById('hud-barra').style.width,
    cartel: document.getElementById('cartel').hidden ? null : t('cartel'), sig: t('btn-siguiente'), puntos: pa.jugadores.map(j => j.puntos),
    fuera: pa.jugadores.map((_, j) => document.getElementById('pulsador-' + j).disabled), nadie: !document.getElementById('btn-nadie').hidden };
});
const final = p => p.evaluate(() => ({ pantalla: TSJuego.estado().pantalla, titulo: document.getElementById('final-titulo').textContent }));

const pruebas = {
  // Tres jugadores, dos empatan arriba: desempate entre los dos; nadie pulsa, otra; uno falla y pierde.
  async solo(b) {
    const { p, errores } = await abrir(b, { vel: 6 });
    await espiar(p);
    await prepara(p, 3, 10, 'mixto');
    const plan = await empezar(p, 3);
    await juega(p, 0, true);
    let f = await foto(p); comprueba(f.sig === 'Siguiente' && f.hud === '1/3', 'primera: ' + JSON.stringify(f));
    await clic(p, 'btn-siguiente'); await juega(p, 1, true); await dicho(p); await clic(p, 'btn-siguiente');
    await nadie(p);
    let d = await dicho(p); comprueba(/f:ultima/.test(d) && !/desempate/.test(d), 'anuncio de la última: ' + d);
    f = await foto(p);
    comprueba(f.i === 2 && f.n === 3 && f.sig === 'Desempate' && f.puntos.join() === '100,100,0' && f.hud === '3/3', 'última con empate: ' + JSON.stringify(f));
    await clic(p, 'btn-siguiente');
    await espera(p, () => TSJuego.estado().fase === 'leyendo');
    f = await foto(p);
    comprueba(f.i === 3 && f.n === 4 && f.tipo === 'desempate' && f.js.join() === '0,1' && !plan.includes(f.q) && f.hud === 'Desempate' && parseFloat(f.barra) === 100 && f.nadie && f.fuera.join() === 'false,false,true', 'desempate: ' + JSON.stringify(f));
    comprueba(/^Desempate/.test(f.cartel) && /contra/.test(f.cartel), 'cartel: ' + f.cartel);
    comprueba(await p.evaluate(id => { const q = TS_PREGUNTAS.find(q => q.id === id); return !q.m && !q.ap; }, f.q), 'la de desempate no es de leer');
    await armado(p);
    d = await dicho(p); comprueba(/f:desempate(?!_)/.test(d) && !/f:ultima/.test(d), 'anuncios: ' + d);
    // el tercero no está empatado: no puede pulsar
    await pulsa(p, 2); comprueba((await est(p)).fase !== 'respondiendo', 'pulsó quien no estaba empatado');
    // a media pregunta se recarga: la partida guardada sigue en el desempate
    await p.reload(); await espera(p, () => window.TSJuego && document.querySelector('.pantalla.activa'));
    comprueba((await texto(p, 'continuar-detalle')) === 'Pregunta de desempate', 'portada: ' + await texto(p, 'continuar-detalle'));
    await espiar(p); await clic(p, 'btn-continuar'); await espera(p, () => TSJuego.estado().fase === 'leyendo');
    f = await foto(p); comprueba(f.i === 3 && f.tipo === 'desempate' && f.hud === 'Desempate', 'tras recargar: ' + JSON.stringify(f));
    // nadie pulsa: sigue el empate y hay otra
    await nadie(p);
    f = await foto(p); comprueba(f.sig === 'Desempate' && f.n === 4, 'tras la primera de desempate: ' + JSON.stringify(f));
    await dicho(p);
    await clic(p, 'btn-siguiente'); await espera(p, () => TSJuego.estado().fase === 'leyendo');
    f = await foto(p); comprueba(f.i === 4 && f.n === 5 && f.tipo === 'desempate' && f.js.join() === '0,1', 'segunda de desempate: ' + JSON.stringify(f));
    await juega(p, 0, false);
    d = await dicho(p); comprueba(/f:desempate_otra/.test(d) && !/f:desempate(?!_)/.test(d), 'anuncio de la segunda: ' + d);
    f = await foto(p); comprueba(f.puntos.join() === '0,100,0' && f.sig === 'Ver el podio', 'tras fallar: ' + JSON.stringify(f));
    // si el juez se equivocó, se deshace y vuelve a contar
    await clic(p, 'btn-deshacer'); await clic(p, 'btn-acierto');
    f = await foto(p); comprueba(f.puntos.join() === '200,100,0' && f.sig === 'Ver el podio', 'tras corregir: ' + JSON.stringify(f));
    await clic(p, 'btn-siguiente'); await espera(p, () => TSJuego.estado().pantalla === 'p-final');
    const fin = await final(p); comprueba(/^¡Gana /.test(fin.titulo), 'final: ' + JSON.stringify(fin));
    comprueba(errores.length === 0, 'errores: ' + errores.join(' | '));
  },

  // Tres desempates sin que nadie pulse: se acaba en empate. Y sin empate no hay desempate.
  async tope(b) {
    const { p, errores } = await abrir(b, { vel: 6 });
    await espiar(p);
    await prepara(p, 2, 10, 'mixto');
    await empezar(p, 1);
    await nadie(p);
    let f = await foto(p); comprueba(f.sig === 'Desempate' && f.puntos.join() === '0,0', 'empate a cero: ' + JSON.stringify(f));
    for (let k = 1; k <= 3; k++) {
      await clic(p, 'btn-siguiente'); await espera(p, () => TSJuego.estado().fase === 'leyendo');
      await nadie(p);
      f = await foto(p); comprueba(f.tipo === 'desempate' && f.n === 1 + k && f.sig === (k < 3 ? 'Desempate' : 'Ver el podio'), 'desempate ' + k + ': ' + JSON.stringify(f));
    }
    comprueba(new Set(await p.evaluate(() => TSJuego.estado().partida.rondas.map(r => r.q))).size === 4, 'preguntas repetidas');
    await clic(p, 'btn-siguiente'); await espera(p, () => TSJuego.estado().pantalla === 'p-final');
    let fin = await final(p); comprueba(fin.titulo === '¡Empate!', 'final: ' + JSON.stringify(fin));
    await espera(p, () => window.__dicho.some(t => /f:empate/.test(t)), null, 30000);
    // otra partida, sin empate: directa al podio
    await p.reload(); await espera(p, () => window.TSJuego && document.querySelector('.pantalla.activa'));
    await prepara(p, 2, 10, 'mixto'); await empezar(p, 1);
    await juega(p, 1, true);
    f = await foto(p); comprueba(f.sig === 'Ver el podio', 'sin empate: ' + JSON.stringify(f));
    await clic(p, 'btn-siguiente'); await espera(p, () => TSJuego.estado().pantalla === 'p-final');
    comprueba((await est(p)).partida.rondas.length === 1, 'se añadió un desempate sin empate');
    await p.reload(); await espera(p, () => window.TSJuego && document.querySelector('.pantalla.activa'));
    await prepara(p, 2, 10, 'mixto'); await empezar(p, 1); await nadie(p);
    // una partida guardada con el desempate mal puesto no se carga
    const mal = await p.evaluate(() => {
      const pa = JSON.parse(localStorage.getItem('tesuena.partida.v1'));
      pa.rondas.unshift({ tipo: 'desempate', js: [0, 0], q: pa.rondas[0].q });
      localStorage.setItem('tesuena.partida.v1', JSON.stringify(pa));
      Storage.prototype.setItem = () => {};   // (al salir, la página volvería a guardar la buena)
      return true;
    });
    await p.reload(); await espera(p, () => window.TSJuego && document.querySelector('.pantalla.activa'));
    comprueba(mal && await p.evaluate(() => document.getElementById('btn-continuar').hidden), 'se cargó una partida con un desempate imposible');
    const bien = await p.evaluate(() => {
      const pa = JSON.parse(localStorage.getItem('tesuena.partida.v1'));
      pa.rondas.push(Object.assign(pa.rondas.shift(), { js: [0, 1], q: TS_PREGUNTAS.find(q => !q.m && !q.ap && q.id !== pa.rondas[0].q).id }));
      pa.i = 1; pa.resuelta = false;
      localStorage.setItem('tesuena.partida.v1', JSON.stringify(pa));
      Storage.prototype.setItem = () => {};
      return pa.rondas.map(r => r.tipo).join();
    });
    await p.reload(); await espera(p, () => window.TSJuego && document.querySelector('.pantalla.activa'));
    comprueba(bien === 'normal,desempate' && !(await p.evaluate(() => document.getElementById('btn-continuar').hidden)) && (await texto(p, 'continuar-detalle')) === 'Pregunta de desempate', 'no se cargó la partida con el desempate al final: ' + bien + ' ' + await texto(p, 'continuar-detalle'));
    comprueba(errores.length === 0, 'errores: ' + errores.join(' | '));
  },

  // Por equipos: con los dos equipos igualados, el desempate es para todos.
  async equipos(b) {
    const { p, errores } = await abrir(b, { vel: 6 });
    await espiar(p);
    await prepara(p, 4, 10, 'mixto'); await clic(p, 'equipos-si');
    await empezar(p, 2);
    await juega(p, 0, true); await clic(p, 'btn-siguiente');      // Sol +100
    await juega(p, 1, true);                                       // Luna +100
    let f = await foto(p); comprueba(f.sig === 'Desempate', 'equipos igualados: ' + JSON.stringify(f));
    await clic(p, 'btn-siguiente'); await espera(p, () => TSJuego.estado().fase === 'leyendo');
    f = await foto(p);
    comprueba(f.tipo === 'desempate' && f.js.join() === '0,1,2,3' && /equipo que acierte/.test(f.cartel) && f.fuera.every(x => !x), 'desempate por equipos: ' + JSON.stringify(f));
    await juega(p, 3, true);                                       // Luna +100 (el rojo, que no había puntuado)
    f = await foto(p); comprueba(f.sig === 'Ver el podio', 'tras el desempate: ' + JSON.stringify(f));
    await clic(p, 'btn-siguiente'); await espera(p, () => TSJuego.estado().pantalla === 'p-final');
    const fin = await final(p); comprueba(fin.titulo === '¡Gana el equipo Luna!', 'final: ' + JSON.stringify(fin));
    comprueba(errores.length === 0, 'errores: ' + errores.join(' | '));
  },

  // Con varios móviles: el empatado ve que es su desempate; el que no, que no es para él.
  async sala(b) {
    const SRV = ['ws://127.0.0.1:18883', 'ws://127.0.0.1:18884']; let enlace = '';
    const movil = () => abrir(b, { vel: 3, antes: s => { window.TS_PRUEBA.servidores = s; }, antesArg: SRV, hash: enlace ? enlace.slice(enlace.indexOf('#')) : '', ignorar: /WebSocket/ });
    const hasta = (p, fn, arg, ms = 15000) => p.waitForFunction(fn, arg, { timeout: ms, polling: 20 });
    const tocar = p => p.evaluate(() => document.getElementById('mando-boton').dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', button: 0, bubbles: true, cancelable: true })));
    const mando = p => p.evaluate(() => { const t = id => document.getElementById(id).textContent; return { ronda: t('mando-ronda'), aviso: t('mando-aviso'), estado: document.getElementById('mando-boton').dataset.estado, tema: document.getElementById('mando-pregunta').hidden ? null : t('mando-tema') }; });
    const H = await movil();
    await clic(H.p, 'btn-jugar'); await hasta(H.p, () => TSJuego.estado().redEstado === 'lista');
    enlace = (await est(H.p)).enlace;
    const M = [];
    for (const [nombre, color] of [['Ana', 'verde'], ['Luis', 'rojo']]) {
      const m = await movil(); M.push(m);
      await hasta(m.p, () => TSJuego.estado().vista && !document.getElementById('unirse-eleccion').hidden);
      await m.p.fill('#nombre-mando', nombre); await m.p.click('#color-' + color);
      await hasta(m.p, () => TSJuego.estado().pantalla === 'p-mando');
    }
    await hasta(H.p, () => TSJuego.estado().remotos.length === 2);
    await clic(H.p, 'nivel-2'); await clic(H.p, 'total-10');
    await empezar(H.p, 2);
    const js = (await est(H.p)).partida.jugadores.map(j => j.nombre);
    const ana = js.indexOf('Ana'), luis = js.indexOf('Luis'), otro = js.findIndex(n => n !== 'Ana' && n !== 'Luis');
    comprueba(ana >= 0 && luis >= 0 && otro >= 0, 'jugadores: ' + js);
    // Ana y uno del móvil principal aciertan una cada uno; Luis, nada
    await hasta(M[0].p, () => document.getElementById('mando-boton').dataset.estado === 'listo', null, 30000);
    let m = await mando(M[0].p); comprueba(m.ronda === '1/2', 'ronda en el móvil: ' + JSON.stringify(m));
    await tocar(M[0].p); await hasta(H.p, () => TSJuego.estado().fase === 'respondiendo');
    await clic(H.p, 'btn-ver'); await clic(H.p, 'btn-acierto'); await clic(H.p, 'btn-siguiente');
    await juega(H.p, otro, true);
    comprueba((await texto(H.p, 'btn-siguiente')) === 'Desempate', 'botón: ' + await texto(H.p, 'btn-siguiente'));
    await clic(H.p, 'btn-siguiente');
    await hasta(M[0].p, () => document.getElementById('mando-ronda').textContent === 'Desempate');
    await hasta(M[1].p, () => /^Desempate: esta pregunta no es para ti/.test(document.getElementById('mando-aviso').textContent));
    m = await mando(M[1].p); comprueba(m.estado === 'fuera' && m.ronda === 'Desempate' && /^Desempate · /.test(m.tema || ''), 'el que no está empatado: ' + JSON.stringify(m));
    m = await mando(M[0].p); comprueba(/Desempate/.test(m.aviso) && m.estado !== 'fuera' && /^Desempate · /.test(m.tema || ''), 'la empatada: ' + JSON.stringify(m));
    await hasta(M[0].p, () => document.getElementById('mando-boton').dataset.estado === 'listo', null, 30000);
    m = await mando(M[0].p); comprueba(m.aviso === 'Desempate: pulsa si te la sabes', 'aviso al poder pulsar: ' + JSON.stringify(m));
    // Luis lo intenta: no cuenta
    await tocar(M[1].p); await H.p.waitForTimeout(400); comprueba((await est(H.p)).fase !== 'respondiendo', 'pulsó Luis, que no estaba empatado');
    await tocar(M[0].p); await hasta(H.p, () => TSJuego.estado().fase === 'respondiendo');
    comprueba((await est(H.p)).quien === ana, 'no pulsó Ana');
    await clic(H.p, 'btn-ver'); await clic(H.p, 'btn-acierto');
    comprueba((await texto(H.p, 'btn-siguiente')) === 'Ver el podio', 'botón tras el desempate: ' + await texto(H.p, 'btn-siguiente'));
    await clic(H.p, 'btn-siguiente'); await hasta(H.p, () => TSJuego.estado().pantalla === 'p-final');
    comprueba((await texto(H.p, 'final-titulo')) === '¡Gana Ana!', 'final: ' + await texto(H.p, 'final-titulo'));
    await hasta(M[0].p, () => /^Fin de la partida\. Has quedado en el puesto 1 /.test(document.getElementById('mando-aviso').textContent), null, 20000);
    for (const [n, y] of [['H', H], ['Ana', M[0]], ['Luis', M[1]]]) comprueba(y.errores.length === 0, 'errores en ' + n + ': ' + y.errores.join(' | '));
  },
};
(async () => {
  const b = await navegador();
  await pruebas[cual](b);
  console.log('OK desempate', cual);
  await b.close();
})().catch(e => { console.error('FALLO desempate', cual, e.message.split('\n').slice(0, 3).join(' '), (e.stack.match(/desempate\.js:\d+/g) || []).join(' ')); process.exit(1); });
