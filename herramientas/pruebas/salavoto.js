// Varios móviles: la pregunta y el marcador en cada móvil, la votación del tema de un reto y los premios.
const { navegador, abrir, est, espera, pulsa, clic, comprueba } = require('./comun');
const { crearSala } = require('./salafalsa');
const dormir = ms => new Promise(r => setTimeout(r, ms));
let depura = async () => '';
(async () => {
  const WEB = process.argv[2] === 'web';
  const SRV = ['ws://127.0.0.1:18883', 'ws://127.0.0.1:18884'];
  const VEL = 3;
  const b = await navegador(); const sala = crearSala(); let enlace = '';
  const movil = () => WEB
    ? abrir(b, { vel: VEL, antes: s => { window.TS_PRUEBA.servidores = s; }, antesArg: SRV, hash: enlace ? enlace.slice(enlace.indexOf('#')) : '', ignorar: /WebSocket/ })
    : abrir(b, { vel: VEL, ruta: p => sala.unir(p) });
  const forzar = (p, datos) => p.evaluate(x => !window.__sala ? TSRed.actual().publicar(x) : window.__sala.forzar(x), datos);
  const tocar = p => p.evaluate(() => document.getElementById('mando-boton').dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', button: 0, bubbles: true, cancelable: true })));
  const hasta = (p, fn, arg, ms = 12000) => p.waitForFunction(fn, arg, { timeout: ms, polling: 20 });
  const unir = async (p, nombre, color) => {
    if (!WEB) await clic(p, 'btn-unirse');
    await hasta(p, () => TSJuego.estado().vista && !document.getElementById('unirse-eleccion').hidden);
    await p.fill('#nombre-mando', nombre);
    await p.click('#color-' + color);
    await hasta(p, () => TSJuego.estado().pantalla === 'p-mando');
  };
  const ver = p => p.evaluate(() => {
    const g = id => document.getElementById(id); const e = TSJuego.estado(); const pm = g('p-mando');
    return { pantalla: e.pantalla, aviso: g('mando-aviso').textContent, estado: g('mando-boton').dataset.estado, botonOculto: g('mando-boton').hidden, altoBoton: Math.round(g('mando-boton').getBoundingClientRect().height),
      voto: g('mando-voto').hidden ? null : [...g('mando-voto').children].map(x => ({ t: x.querySelector('.voto-nombre').textContent, n: x.querySelector('.voto-n').textContent, off: x.disabled, cls: x.className.replace('voto-opcion', '').trim(), alto: Math.round(x.getBoundingClientRect().height) })),
      marcador: g('mando-marcador').hidden ? null : [...g('mando-marcador').children].map(li => [li.querySelector('.marca-nombre').textContent, li.querySelector('.marca-puntos').textContent, li.className.replace('marca', '').trim()].join(':')),
      pregunta: g('mando-pregunta').hidden ? null : { tema: g('mando-tema').textContent, texto: g('mando-enunciado').textContent, resp: g('mando-respuesta').hidden ? null : g('mando-respuesta').textContent },
      desborde: document.documentElement.scrollWidth > innerWidth + 1 || pm.scrollHeight > pm.clientHeight + 1 };
  });
  const anfitrion = p => p.evaluate(() => { const t = id => document.getElementById(id).textContent; const e = TSJuego.estado();
    return { fase: e.fase, voto: e.voto, guia: t('voto-guia'), cuenta: t('voto-cuenta'), n: [...document.querySelectorAll('#voto-opciones .voto-n')].map(x => x.textContent), off: [...document.querySelectorAll('#voto-opciones .voto-opcion')].map(x => x.disabled) }; });
  const datos = (p, id) => p.evaluate(id => { const q = TS_PREGUNTAS.find(q => q.id === id); return { p: q.p, r: q.r, cat: TS_CATEGORIAS.find(c => c.id === q.c).nombre }; }, id);

  const H = await movil(); const vivos = [['H', H]];
  depura = async () => { const v = []; for (const [n, x] of vivos) { if (x.p.isClosed()) continue; v.push(n + ' ' + JSON.stringify(await x.p.evaluate(() => { const e = TSJuego.estado(); return { pan: e.pantalla, fase: e.fase, voto: e.voto, aviso: document.getElementById('mando-aviso').textContent, vista: e.vista && { fase: e.vista.fase, voto: e.vista.voto, q: e.vista.q, premios: e.vista.premios }, mando: e.mando }; })).slice(0, 700) + ' ERR ' + x.errores.join(' | ')); } return v.join('\n'); };
  await clic(H.p, 'btn-jugar');
  await hasta(H.p, () => TSJuego.estado().redEstado === 'lista');
  enlace = (await est(H.p)).enlace;
  const P1 = await movil(), P2 = await movil(), P3 = await movil(); vivos.push(['P1', P1], ['P2', P2], ['P3', P3]);
  await unir(P1.p, 'Ana', 'azul'); await unir(P2.p, 'Beto', 'verde'); await unir(P3.p, 'Caro', 'rojo');
  await hasta(H.p, () => TSJuego.estado().remotos.length === 3);
  let e = await est(H.p); comprueba(e.ajustes.jugadores.map(j => j.color).join() === '0,1,2,3', 'jugadores: ' + e.ajustes.jugadores.map(j => j.color));
  const jDani = 0, jBeto = 1, jAna = 2, jCaro = 3;
  // en la sala de espera no hay marcador ni pregunta
  let m = await ver(P1.p); comprueba(m.marcador === null && m.pregunta === null && m.voto === null && !m.botonOculto, 'mando en la sala: ' + JSON.stringify(m));

  await clic(H.p, 'modo-mixto'); await clic(H.p, 'total-10'); await clic(H.p, 'btn-empezar');
  await hasta(H.p, () => TSJuego.estado().fase === 'entrada');
  const plan = await H.p.evaluate(([jAna, jDani]) => {
    const pa = TSJuego.estado().partida; const ya = new Set();
    const de = c => { const q = TS_PREGUNTAS.find(q => q.c === c && !q.m && !ya.has(q.id) && q.p.length > 50); ya.add(q.id); return q.id; };
    const q0 = de('historia'), q3 = de('deportes');
    const op1 = [de('cultura'), de('ciencia'), de('geografia')], op2 = [de('literatura'), de('cocina'), de('espana')];
    pa.rondas[0] = { tipo: 'normal', q: q0 };
    pa.rondas[1] = { tipo: 'reto', j: jAna, q: op1[0], op: op1.slice() };
    pa.rondas[2] = { tipo: 'reto', j: jDani, q: op2[2], op: op2.slice() };
    pa.rondas[3] = { tipo: 'normal', q: q3 };
    for (let k = 4; k < pa.rondas.length; k++) pa.rondas[k] = { tipo: 'normal', q: de('economia') };
    return { q0, q3, op1, op2 };
  }, [jAna, jDani]);
  m = await ver(P2.p); comprueba(m.pregunta === null && m.marcador && m.marcador.length === 4, 'mando en la entrada: ' + JSON.stringify(m));
  await clic(H.p, 'btn-saltar');

  // --- ronda 1: la pregunta y el marcador en cada móvil ---
  const d0 = await datos(H.p, plan.q0);
  await hasta(P1.p, () => !document.getElementById('mando-pregunta').hidden);
  m = await ver(P1.p);
  comprueba(m.pregunta.tema === d0.cat && m.pregunta.texto === d0.p && m.pregunta.resp === null, 'pregunta en el móvil: ' + JSON.stringify(m.pregunta));
  comprueba(m.marcador.join() === 'Amarillo:0:,Beto:0:,Ana:0:yo,Caro:0:' && !m.desborde && m.altoBoton >= 120, 'marcador en el móvil: ' + JSON.stringify(m));
  await hasta(P2.p, () => document.getElementById('mando-boton').dataset.estado === 'listo', null, 30000);
  e = await est(H.p);
  // Beto pulsa desde su móvil: cuenta lo que tardó allí, no lo que tardó en llegar
  await forzar(P2.p, { rol: 'jugador', v: 1, sala: e.sala, c: 1, n: 'Beto', toque: { id: 't1', llave: e.llave, ms: 5 } });
  await hasta(H.p, () => TSJuego.estado().fase === 'respondiendo');
  e = await est(H.p); comprueba(e.quien === jBeto && e.partida.jugadores[jBeto].pulsos === 1 && e.partida.jugadores[jBeto].msPulso === 5, 'pulsación de Beto: ' + JSON.stringify(e.partida.jugadores[jBeto]));
  await hasta(P1.p, () => document.getElementById('mando-aviso').textContent === 'Ha pulsado Beto');
  m = await ver(P1.p); comprueba(m.pregunta && m.pregunta.texto === d0.p && m.pregunta.resp === null, 'la respuesta se ve antes de tiempo: ' + JSON.stringify(m.pregunta));
  await clic(H.p, 'btn-ver');
  await dormir(200); m = await ver(P3.p); comprueba(m.pregunta && m.pregunta.resp === null, 'la respuesta se ve mientras se juzga: ' + JSON.stringify(m.pregunta));
  await clic(H.p, 'btn-acierto');
  await hasta(P1.p, () => !document.getElementById('mando-respuesta').hidden);
  m = await ver(P1.p);
  comprueba(m.pregunta.resp === 'Respuesta: ' + d0.r && m.marcador.join() === 'Amarillo:0:,Beto:100:lider,Ana:0:yo,Caro:0:' && !m.desborde, 'resultado en el móvil de Ana: ' + JSON.stringify(m));
  await hasta(P2.p, () => document.getElementById('mando-marcador').textContent.includes('100'));
  m = await ver(P2.p); comprueba(m.marcador.join() === 'Amarillo:0:,Beto:100:yo lider,Ana:0:,Caro:0:' && m.aviso === '¡Correcto!', 'resultado en el móvil de Beto: ' + JSON.stringify(m));

  // --- ronda 2: reto para Ana; votan Beto y Caro en su móvil y Amarillo en la pantalla principal ---
  const c1 = (await Promise.all(plan.op1.map(id => datos(H.p, id)))).map(x => x.cat);
  await clic(H.p, 'btn-siguiente');
  await hasta(H.p, () => TSJuego.estado().fase === 'votando');
  let a = await anfitrion(H.p); comprueba(a.guia === 'Elige el tema' && a.cuenta === 'Votos: 0 de 3' && a.off.every(x => !x), 'votación en el anfitrión: ' + JSON.stringify(a));
  await hasta(P1.p, () => !document.getElementById('mando-voto').hidden);
  m = await ver(P1.p);
  comprueba(m.aviso === '¡Reto para ti! Los demás eligen el tema.' && m.botonOculto && m.pregunta === null && m.voto.map(x => x.t).join() === c1.join() && m.voto.every(x => x.off && x.alto >= 56) && !m.desborde, 'móvil de la retada: ' + JSON.stringify(m));
  await hasta(P2.p, () => !document.getElementById('mando-voto').hidden);
  m = await ver(P2.p); comprueba(m.aviso === 'Elige el tema del reto de Ana' && m.voto.every(x => !x.off) && m.botonOculto && !m.desborde, 'móvil de quien vota: ' + JSON.stringify(m));
  await P2.p.tap('#mando-voto-1');
  await hasta(H.p, () => TSJuego.estado().voto && TSJuego.estado().voto.remotos.length === 1);
  e = await est(H.p); comprueba(JSON.stringify(e.voto.remotos) === JSON.stringify([[jBeto, 1]]), 'voto de Beto: ' + JSON.stringify(e.voto));
  m = await ver(P2.p); comprueba(m.aviso === 'Has votado. Esperando a los demás…' && m.voto.every(x => x.off) && m.voto[1].cls === 'mia', 'tras votar: ' + JSON.stringify(m));
  await hasta(P3.p, () => document.querySelectorAll('#mando-voto .voto-n')[1].textContent === '1');
  // un segundo voto, el de la retada, uno con la clave de otra ronda y otros imposibles: no cuentan
  await P2.p.evaluate(() => document.getElementById('mando-voto-0').click());
  await forzar(P1.p, { rol: 'jugador', v: 1, sala: e.sala, c: 2, n: 'Ana', voto: { llave: e.llave, k: 0 } });
  for (const voto of [{ llave: 'zzz', k: 0 }, { llave: e.llave, k: 7 }, { llave: e.llave, k: '1' }, { llave: e.llave, k: -1 }, { llave: e.llave }, 'x', 3]) { await forzar(P3.p, { rol: 'jugador', v: 1, sala: e.sala, c: 3, n: 'Caro', voto }); await dormir(60); }
  await forzar(P2.p, { rol: 'jugador', v: 1, sala: e.sala, c: 1, n: 'Beto', voto: { llave: e.llave, k: 0 } });
  await dormir(250);
  e = await est(H.p); comprueba(e.fase === 'votando' && JSON.stringify(e.voto.remotos) === JSON.stringify([[jBeto, 1]]) && e.voto.locales.length === 0, 'contaron votos que no valen: ' + JSON.stringify(e.voto));
  await H.p.tap('#voto-1');
  a = await anfitrion(H.p); comprueba(a.cuenta === 'Votos: 2 de 3' && a.guia === 'Faltan votos desde los móviles' && a.off.every(x => x) && a.n.join() === '0,2,0', 'tras el voto en la pantalla principal: ' + JSON.stringify(a));
  await H.p.evaluate(() => document.getElementById('voto-0').click());   // ya ha votado quien no tiene móvil
  comprueba((await est(H.p)).voto.locales.join() === '1', 'votó dos veces en la pantalla principal');
  await P3.p.tap('#mando-voto-2');
  await hasta(H.p, () => TSJuego.estado().partida.rondas[1].op === undefined, null, 20000);
  e = await est(H.p); comprueba(e.partida.rondas[1].q === plan.op1[1], 'no salió el tema más votado: ' + e.partida.rondas[1].q + ' de ' + plan.op1);
  // la pregunta elegida llega a los móviles; solo puede pulsar la retada
  const d1 = await datos(H.p, plan.op1[1]);
  await hasta(P2.p, () => !document.getElementById('mando-pregunta').hidden, null, 20000);
  m = await ver(P2.p); comprueba(m.pregunta.tema === 'Reto · ' + d1.cat && m.pregunta.texto === d1.p && m.voto === null && !m.botonOculto, 'pregunta del reto en el móvil: ' + JSON.stringify(m));
  await hasta(P1.p, () => document.getElementById('mando-boton').dataset.estado === 'listo', null, 30000);
  await hasta(P2.p, () => document.getElementById('mando-boton').dataset.estado === 'fuera');
  await tocar(P1.p);
  await hasta(H.p, () => TSJuego.estado().fase === 'respondiendo');
  e = await est(H.p); comprueba(e.quien === jAna && e.partida.jugadores[jAna].pulsos === 0, 'reto de Ana: ' + JSON.stringify(e.partida.jugadores[jAna]));
  await clic(H.p, 'btn-ver'); await clic(H.p, 'btn-fallo');
  await hasta(P1.p, () => document.getElementById('mando-boton').dataset.estado === 'fallo');
  m = await ver(P1.p); comprueba(m.pregunta.resp === 'Respuesta: ' + d1.r && m.marcador.join() === 'Amarillo:0:,Beto:100:lider,Ana:\u2212100:yo,Caro:0:', 'fallo del reto en el móvil: ' + JSON.stringify(m));

  // --- ronda 3: reto para quien no tiene móvil; un móvil se cae y su voto pasa a la pantalla principal ---
  await clic(H.p, 'btn-siguiente');
  await hasta(H.p, () => TSJuego.estado().fase === 'votando');
  a = await anfitrion(H.p); comprueba(a.guia === 'Faltan votos desde los móviles' && a.cuenta === 'Votos: 0 de 3' && a.off.every(x => x), 'votación solo de móviles: ' + JSON.stringify(a));
  await H.p.evaluate(() => document.getElementById('voto-0').click());
  comprueba((await est(H.p)).voto.locales.length === 0, 'votó la pantalla principal sin tener a quién');
  await hasta(P1.p, () => !document.getElementById('mando-voto').hidden && !document.getElementById('mando-voto-0').disabled);
  m = await ver(P1.p); comprueba(m.aviso === 'Elige el tema del reto de Amarillo', 'aviso de votación: ' + m.aviso);
  await clic(H.p, 'btn-pausa');
  await hasta(P1.p, () => document.getElementById('mando-aviso').textContent === 'Partida en pausa');
  m = await ver(P1.p); comprueba(m.voto === null && !m.botonOculto && m.pregunta === null, 'móvil en pausa durante la votación: ' + JSON.stringify(m));
  await P3.p.close();
  await hasta(H.p, () => TSJuego.estado().remotos.length === 2, null, 20000);
  await clic(H.p, 'btn-reanudar');
  a = await anfitrion(H.p); comprueba(a.fase === 'votando' && a.guia === 'Elige el tema' && a.off.every(x => !x) && a.cuenta === 'Votos: 0 de 3', 'el voto del móvil caído no pasó a la pantalla principal: ' + JSON.stringify(a));
  await hasta(P1.p, () => !document.getElementById('mando-voto').hidden);
  await P1.p.tap('#mando-voto-0');
  await hasta(H.p, () => TSJuego.estado().voto && TSJuego.estado().voto.remotos.length === 1);
  a = await anfitrion(H.p); const previo = JSON.stringify(a);
  await H.p.waitForTimeout(200);   // (tras cerrar la pausa, los toques se ignoran un instante)
  await H.p.tap('#voto-0');
  a = await anfitrion(H.p); comprueba(a.voto.locales.join() === '0' || a.voto.elegida !== null, 'no contó el voto en la pantalla principal: ' + previo + ' → ' + JSON.stringify(a) + ' remotos ' + JSON.stringify((await est(H.p)).remotos));
  await P2.p.tap('#mando-voto-2');
  await hasta(H.p, () => TSJuego.estado().partida.rondas[2].op === undefined, null, 20000);
  e = await est(H.p); comprueba(e.partida.rondas[2].q === plan.op2[0], 'tema de la tercera ronda: ' + e.partida.rondas[2].q);
  await hasta(H.p, () => TSJuego.estado().armado, null, 30000);
  await pulsa(H.p, jDani); await clic(H.p, 'btn-ver'); await clic(H.p, 'btn-acierto');

  // --- ronda 4: un tiempo imposible desde un móvil no cuenta; vale el que mide quien lleva la partida ---
  await clic(H.p, 'btn-siguiente');
  await hasta(P2.p, () => document.getElementById('mando-boton').dataset.estado === 'listo', null, 30000);
  e = await est(H.p);
  await forzar(P2.p, { rol: 'jugador', v: 1, sala: e.sala, c: 1, n: 'Beto', toque: { id: 't2', llave: e.llave, ms: -5 } });
  await hasta(H.p, () => TSJuego.estado().fase === 'respondiendo');
  e = await est(H.p); const jb = e.partida.jugadores[jBeto];
  comprueba(e.quien === jBeto && jb.pulsos === 2 && Number.isInteger(jb.msPulso) && jb.msPulso >= 5 && jb.msPulso < 60000, 'tiempo imposible: ' + JSON.stringify(jb));
  await clic(H.p, 'btn-ver'); await clic(H.p, 'btn-fallo');

  // --- final: cada móvil se entera de su premio cuando se anuncia ---
  await clic(H.p, 'btn-pausa'); await clic(H.p, 'btn-terminar'); await clic(H.p, 'dialogo-si');
  await hasta(H.p, () => TSJuego.estado().pantalla === 'p-final');
  const premios = await H.p.evaluate(() => TSJuego.premios().map(x => x.id + ':' + x.js.join('+')).join());
  comprueba(premios === 'rapido:' + jBeto + ',fallon:' + jBeto + '+' + jAna, 'premios: ' + premios);
  await hasta(P1.p, () => document.getElementById('mando-boton').dataset.estado === 'final');
  m = await ver(P1.p); comprueba(m.aviso.startsWith('Fin de la partida. Has quedado en el puesto 4 con \u2212100 puntos.') && m.pregunta === null && m.voto === null && m.marcador.join() === 'Amarillo:100:lider,Beto:0:,Ana:\u2212100:yo,Caro:0:', 'final en el móvil de Ana: ' + JSON.stringify(m));
  await hasta(P2.p, () => document.getElementById('mando-aviso').textContent.endsWith('Te llevas el premio al más rápido y al más fallón.'), null, 30000);
  await hasta(P1.p, () => document.getElementById('mando-aviso').textContent.endsWith('puntos. Te llevas el premio al más fallón.'), null, 30000);
  m = await ver(P2.p); comprueba(!m.desborde, 'el final no cabe en el móvil: ' + JSON.stringify(m));
  for (const [n, x] of [['H', H], ['P1', P1], ['P2', P2]]) comprueba(x.errores.length === 0, 'errores en ' + n + ': ' + x.errores.join(' | '));
  console.log('OK salavoto' + (WEB ? ' web' : ''));
  await b.close();
})().catch(async e => { console.error('FALLO salavoto', e.message.split('\n').slice(0, 3).join(' ')); try { console.error(await depura()); } catch (x) { /* nada */ } process.exit(1); });
