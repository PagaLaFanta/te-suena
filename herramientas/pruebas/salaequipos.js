// Varios móviles jugando por equipos: reparto, marcador, votación solo de los rivales y final.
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
      puntos: g('mando-puntos').textContent, texto: g('mando-texto').textContent, marcador: g('mando-marcador').hidden ? null : (g('mando-marcador').classList.contains('por-equipos') ? 'por-equipos' : 'individual') + ' ' + [...g('mando-marcador').querySelectorAll(':scope > li.equipo')].map(li => [li.querySelector('.equipo-nombre').textContent, li.querySelector('.equipo-puntos').textContent, li.classList.contains('lider') ? 'lider' : '', [...li.querySelectorAll('.marca')].map(m => m.querySelector('.marca-nombre').textContent + (m.classList.contains('yo') ? '*' : '')).join('+')].join(':')).join(' '),
      pregunta: g('mando-pregunta').hidden ? null : { tema: g('mando-tema').textContent, texto: g('mando-enunciado').textContent, resp: g('mando-respuesta').hidden ? null : g('mando-respuesta').textContent },
      desborde: document.documentElement.scrollWidth > innerWidth + 1 || pm.scrollHeight > pm.clientHeight + 1 };
  });
  const anfitrion = p => p.evaluate(() => { const t = id => document.getElementById(id).textContent; const e = TSJuego.estado();
    return { fase: e.fase, voto: e.voto, guia: t('voto-guia'), cuenta: t('voto-cuenta'), n: [...document.querySelectorAll('#voto-opciones .voto-n')].map(x => x.textContent), off: [...document.querySelectorAll('#voto-opciones .voto-opcion')].map(x => x.disabled) }; });
  const datos = (p, id) => p.evaluate(id => { const q = TS_PREGUNTAS.find(q => q.id === id); return { p: q.p, r: q.r, cat: TS_CATEGORIAS.find(c => c.id === q.c).nombre }; }, id);

  const H = await movil(); const vivos = [['H', H]];
  depura = async () => { const v = []; for (const [n, x] of vivos) { if (x.p.isClosed()) continue; v.push(n + ' ' + JSON.stringify(await x.p.evaluate(() => { const e = TSJuego.estado(); return { pan: e.pantalla, fase: e.fase, voto: e.voto, aviso: document.getElementById('mando-aviso').textContent, vista: e.vista && { fase: e.vista.fase, equipos: e.vista.equipos, voto: e.vista.voto, js: e.vista.jugadores }, mando: e.mando }; })).slice(0, 800) + ' ERR ' + x.errores.join(' | ')); } return v.join('\n'); };
  await clic(H.p, 'btn-jugar');
  await hasta(H.p, () => TSJuego.estado().redEstado === 'lista');
  enlace = (await est(H.p)).enlace;
  const P1 = await movil(), P2 = await movil(), P3 = await movil(); vivos.push(['P1', P1], ['P2', P2], ['P3', P3]);
  await unir(P1.p, 'Ana', 'azul'); await unir(P2.p, 'Beto', 'verde'); await unir(P3.p, 'Caro', 'rojo');
  await hasta(H.p, () => TSJuego.estado().remotos.length === 3);
  const jDani = 0, jBeto = 1, jAna = 2, jCaro = 3;
  let m = await ver(P1.p); comprueba(m.aviso === 'Estás dentro. La partida empieza cuando lo diga quien la lleva.', 'sala sin equipos: ' + m.aviso);
  // --- quien lleva la partida activa los equipos y reparte ---
  await clic(H.p, 'equipos-si');
  let e = await est(H.p); comprueba(e.ajustes.equipos && e.ajustes.jugadores.map(j => j.eq).join('') === '0101', 'reparto inicial: ' + JSON.stringify(e.ajustes.jugadores));
  comprueba((await H.p.locator('.fila-movil').allTextContents()).join() === 'Móvil,Móvil,Móvil' && await H.p.isDisabled('#nombre-azul') && !(await H.p.isDisabled('#equipo-azul')), 'filas de móviles por equipos');
  await hasta(P1.p, () => document.getElementById('mando-aviso').textContent.startsWith('Estás dentro, en el equipo Sol.'));
  await hasta(P2.p, () => document.getElementById('mando-aviso').textContent.startsWith('Estás dentro, en el equipo Luna.'));
  await clic(H.p, 'equipo-azul');
  await hasta(P1.p, () => document.getElementById('mando-aviso').textContent.startsWith('Estás dentro, en el equipo Luna.'));
  await clic(H.p, 'equipo-azul');
  await hasta(P1.p, () => document.getElementById('mando-aviso').textContent.startsWith('Estás dentro, en el equipo Sol.'));
  // un móvil que llega con un color nuevo entra en el equipo con menos gente
  await clic(H.p, 'equipo-rojo');   // Sol: amarillo, azul, rojo · Luna: verde
  const P4 = await movil(); vivos.push(['P4', P4]);
  await unir(P4.p, 'Eva', 'morado');
  await hasta(H.p, () => TSJuego.estado().remotos.length === 4);
  e = await est(H.p); comprueba(e.ajustes.jugadores.map(j => j.color + ':' + j.eq).join() === '0:0,1:1,2:0,3:0,4:1', 'equipo de quien llega: ' + e.ajustes.jugadores.map(j => j.color + ':' + j.eq));
  await hasta(P4.p, () => document.getElementById('mando-aviso').textContent.startsWith('Estás dentro, en el equipo Luna.'));
  await P4.p.close(); await hasta(H.p, () => TSJuego.estado().remotos.length === 3, null, 20000);
  await H.p.click('#quitar-morado'); await clic(H.p, 'equipo-rojo');
  e = await est(H.p); comprueba(e.ajustes.jugadores.map(j => j.eq).join('') === '0101', 'reparto para la partida: ' + JSON.stringify(e.ajustes.jugadores));

  await clic(H.p, 'modo-mixto'); await clic(H.p, 'total-10'); await clic(H.p, 'btn-empezar');
  await hasta(H.p, () => TSJuego.estado().fase === 'entrada');
  const plan = await H.p.evaluate(([jAna, jBeto]) => {
    const pa = TSJuego.estado().partida; const ya = new Set();
    const de = c => { const q = TS_PREGUNTAS.find(q => q.c === c && !q.m && !ya.has(q.id) && q.p.length > 50); ya.add(q.id); return q.id; };
    const q0 = de('historia'); const op1 = [de('cultura'), de('ciencia'), de('geografia')], op2 = [de('literatura'), de('cocina'), de('espana')];
    pa.rondas[0] = { tipo: 'normal', q: q0 };
    pa.rondas[1] = { tipo: 'reto', j: jAna, q: op1[0], op: op1.slice() };
    pa.rondas[2] = { tipo: 'reto', j: jBeto, q: op2[2], op: op2.slice() };
    for (let k = 3; k < pa.rondas.length; k++) pa.rondas[k] = { tipo: 'normal', q: de('economia') };
    return { q0, op1, op2 };
  }, [jAna, jBeto]);
  // --- marcador por equipos en cada móvil ---
  await hasta(P1.p, () => !document.getElementById('mando-marcador').hidden);
  m = await ver(P1.p); comprueba(m.marcador === 'por-equipos Sol:0::Amarillo+Ana* Luna:0::Beto+Caro' && m.puntos === 'Equipo Sol: 0' && !m.desborde, 'marcador de Ana: ' + JSON.stringify(m));
  await clic(H.p, 'btn-saltar');
  await hasta(P2.p, () => document.getElementById('mando-boton').dataset.estado === 'listo', null, 30000);
  await tocar(P2.p);
  await hasta(H.p, () => TSJuego.estado().fase === 'respondiendo');
  await clic(H.p, 'btn-ver'); await clic(H.p, 'btn-acierto');
  await hasta(P3.p, () => document.getElementById('mando-puntos').textContent === 'Equipo Luna: 100');
  m = await ver(P3.p); comprueba(m.marcador === 'por-equipos Sol:0::Amarillo+Ana Luna:100:lider:Beto+Caro*' && m.aviso === 'Acierta Beto', 'marcador de Caro: ' + JSON.stringify(m));
  m = await ver(P1.p); comprueba(m.marcador === 'por-equipos Sol:0::Amarillo+Ana* Luna:100:lider:Beto+Caro' && m.puntos === 'Equipo Sol: 0', 'marcador de Ana tras el acierto rival: ' + JSON.stringify(m));

  // --- reto para Ana (Sol): solo votan Beto y Caro (Luna), cada uno en su móvil ---
  await clic(H.p, 'btn-siguiente');
  await hasta(H.p, () => TSJuego.estado().fase === 'votando');
  let a = await anfitrion(H.p); comprueba(a.guia === 'Faltan votos desde los móviles' && a.cuenta === 'Votos: 0 de 2' && a.off.every(x => x), 'votación en el anfitrión: ' + JSON.stringify(a));
  comprueba((await H.p.textContent('#panel-texto')) === 'El equipo Luna elige el tema', 'rótulo de la votación: ' + await H.p.textContent('#panel-texto'));
  await H.p.evaluate(() => document.getElementById('voto-1').click());   // el compañero de la retada no vota
  await hasta(P1.p, () => !document.getElementById('mando-voto').hidden);
  m = await ver(P1.p); comprueba(m.aviso === '¡Reto para ti! El equipo Luna elige el tema.' && m.voto.every(x => x.off), 'móvil de la retada: ' + JSON.stringify(m));
  await hasta(P2.p, () => !document.getElementById('mando-voto').hidden && !document.getElementById('mando-voto-0').disabled);
  m = await ver(P2.p); comprueba(m.aviso === 'Elige el tema del reto de Ana', 'móvil rival: ' + m.aviso);
  e = await est(H.p);
  await forzar(P1.p, { rol: 'jugador', v: 1, sala: e.sala, c: 2, n: 'Ana', voto: { llave: e.llave, k: 1 } });
  await dormir(200); e = await est(H.p); comprueba(e.voto.remotos.length === 0 && e.voto.locales.length === 0, 'votó quien no debía: ' + JSON.stringify(e.voto));
  await P2.p.tap('#mando-voto-0');
  await hasta(H.p, () => TSJuego.estado().voto && TSJuego.estado().voto.remotos.length === 1);
  await P3.p.tap('#mando-voto-0');
  await hasta(H.p, () => TSJuego.estado().partida.rondas[1].op === undefined, null, 20000);
  e = await est(H.p); comprueba(e.partida.rondas[1].q === plan.op1[0], 'tema del reto de Ana: ' + e.partida.rondas[1].q);
  await hasta(P1.p, () => document.getElementById('mando-boton').dataset.estado === 'listo', null, 30000);
  await tocar(P1.p); await hasta(H.p, () => TSJuego.estado().fase === 'respondiendo');
  await clic(H.p, 'btn-ver'); await clic(H.p, 'btn-acierto');
  await hasta(P1.p, () => document.getElementById('mando-puntos').textContent === 'Equipo Sol: 100');

  // --- reto para Beto (Luna): votan Amarillo en la pantalla principal y Ana en su móvil; Caro, su compañera, no ---
  await clic(H.p, 'btn-siguiente');
  await hasta(H.p, () => TSJuego.estado().fase === 'votando');
  a = await anfitrion(H.p); comprueba(a.guia === 'Elige el tema' && a.cuenta === 'Votos: 0 de 2' && a.off.every(x => !x), 'segunda votación en el anfitrión: ' + JSON.stringify(a));
  await hasta(P3.p, () => !document.getElementById('mando-voto').hidden);
  m = await ver(P3.p); comprueba(m.aviso === 'Reto para Beto, de tu equipo. Los rivales eligen el tema.' && m.voto.every(x => x.off), 'móvil de la compañera: ' + JSON.stringify(m));
  await P3.p.evaluate(() => document.getElementById('mando-voto-1').click());
  e = await est(H.p);
  await forzar(P3.p, { rol: 'jugador', v: 1, sala: e.sala, c: 3, n: 'Caro', voto: { llave: e.llave, k: 1 } });
  await dormir(200); e = await est(H.p); comprueba(e.voto.remotos.length === 0, 'votó la compañera del retado: ' + JSON.stringify(e.voto));
  await hasta(P1.p, () => !document.getElementById('mando-voto').hidden && !document.getElementById('mando-voto-2').disabled);
  await P1.p.tap('#mando-voto-2');
  await hasta(H.p, () => TSJuego.estado().voto && TSJuego.estado().voto.remotos.length === 1);
  await H.p.tap('#voto-2');
  await hasta(H.p, () => TSJuego.estado().partida.rondas[2].op === undefined, null, 20000);
  e = await est(H.p); comprueba(e.partida.rondas[2].q === plan.op2[2], 'tema del reto de Beto: ' + e.partida.rondas[2].q);
  await hasta(P2.p, () => document.getElementById('mando-boton').dataset.estado === 'listo', null, 30000);
  await tocar(P2.p); await hasta(H.p, () => TSJuego.estado().fase === 'respondiendo');
  await clic(H.p, 'btn-ver'); await clic(H.p, 'btn-fallo');
  await hasta(P2.p, () => document.getElementById('mando-puntos').textContent === 'Equipo Luna: 0');

  // --- final: gana Sol 100 a 0 ---
  await clic(H.p, 'btn-pausa'); await clic(H.p, 'btn-terminar'); await clic(H.p, 'dialogo-si');
  await hasta(H.p, () => TSJuego.estado().pantalla === 'p-final');
  comprueba((await H.p.textContent('#final-titulo')) === '¡Gana el equipo Sol!', 'título del final: ' + await H.p.textContent('#final-titulo'));
  await hasta(P1.p, () => document.getElementById('mando-boton').dataset.estado === 'final');
  m = await ver(P1.p); comprueba(m.aviso.startsWith('Fin de la partida. ¡Gana tu equipo, Sol, con 100 puntos!') && m.texto === '¡Bien!' && m.marcador === 'por-equipos Sol:100:lider:Amarillo+Ana* Luna:0::Beto+Caro' && !m.desborde, 'final en el móvil de Ana: ' + JSON.stringify(m));
  await hasta(P2.p, () => document.getElementById('mando-boton').dataset.estado === 'final');
  m = await ver(P2.p); comprueba(m.aviso.startsWith('Fin de la partida. Gana el equipo Sol con 100 puntos; el tuyo se queda en 0.') && m.texto === '2' && !m.desborde, 'final en el móvil de Beto: ' + JSON.stringify(m));
  // revancha con los mismos equipos, y empate
  await clic(H.p, 'btn-revancha');
  await hasta(P1.p, () => document.getElementById('mando-ronda').textContent === '1/10' && document.getElementById('mando-puntos').textContent === 'Equipo Sol: 0');
  await H.p.evaluate(() => { const js = TSJuego.estado().partida.jugadores; js[0].puntos = 200; js[1].puntos = 150; js[3].puntos = 50; });
  await clic(H.p, 'btn-saltar'); await hasta(H.p, () => ['leyendo', 'votando'].includes(TSJuego.estado().fase));
  await clic(H.p, 'btn-pausa'); await clic(H.p, 'btn-terminar'); await clic(H.p, 'dialogo-si');
  await hasta(P3.p, () => document.getElementById('mando-boton').dataset.estado === 'final');
  m = await ver(P3.p); comprueba(m.aviso.startsWith('Fin de la partida. Empate a 200 puntos.') && m.texto === 'Empate' && !m.desborde, 'empate en el móvil de Caro: ' + JSON.stringify(m));
  for (const [n, x] of [['H', H], ['P1', P1], ['P2', P2], ['P3', P3]]) comprueba(x.errores.length === 0, 'errores en ' + n + ': ' + x.errores.join(' | '));
  console.log('OK salaequipos' + (WEB ? ' web' : ''));
  await b.close();
})().catch(async e => { console.error('FALLO salaequipos', e.message.split('\n').slice(0, 3).join(' ')); try { console.error(await depura()); } catch (x) { /* nada */ } process.exit(1); });
