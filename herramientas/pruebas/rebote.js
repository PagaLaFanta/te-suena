// A velocidad real y con toques de verdad: el dedo que pulsa no debe activar el botón que aparece debajo.
const { navegador, abrir, est, espera, clic, prepara, comprueba } = require('./comun');
(async () => {
  const b = await navegador(); const { p, errores } = await abrir(b, { vel: 1, ancho: 390, alto: 780 });
  await prepara(p, 4, 10, 'familiar'); await clic(p, 'btn-empezar'); await clic(p, 'btn-saltar');
  // 1) toque en «Siguiente» y, enseguida, otro en el mismo sitio (sobre un pulsador): no cuenta por el armado
  await espera(p, () => TSJuego.estado().armado, null, 20000);
  const centro = async sel => { const c = await p.locator(sel).boundingBox(); return [c.x + c.width / 2, c.y + c.height * 0.8]; };
  // 2) pulsar un pulsador de la fila de abajo: debajo aparecerá «Ver la respuesta»
  const [x, y] = await centro('#pulsador-2');
  await p.touchscreen.tap(x, y);
  let e = await est(p); comprueba(e.fase === 'respondiendo' && e.quien === 2, 'el toque en el pulsador: ' + e.fase);
  const ver = await p.locator('#btn-ver').boundingBox();
  await p.touchscreen.tap(ver.x + ver.width / 2, ver.y + ver.height / 2);   // toque de rebote inmediato
  e = await est(p); comprueba(e.fase === 'respondiendo', 'el rebote reveló la respuesta');
  await p.waitForTimeout(600); await p.touchscreen.tap(ver.x + ver.width / 2, ver.y + ver.height / 2);
  e = await est(p); comprueba(e.fase === 'juzgando', 'tras la guarda sí debe revelar: ' + e.fase);
  // 3) doble toque impaciente en «Acertó»: el segundo cae sobre «Siguiente» y no debe saltar el resultado
  await p.waitForTimeout(600);
  const ac = await p.locator('#btn-acierto').boundingBox();
  await p.touchscreen.tap(ac.x + ac.width / 2, ac.y + ac.height / 2); await p.touchscreen.tap(ac.x + ac.width / 2, ac.y + ac.height / 2);
  e = await est(p); comprueba(e.fase === 'resultado' && e.partida.i === 0 && e.partida.jugadores[2].puntos === 100, 'doble toque en acertó: ' + e.fase + ' ' + e.partida.i);
  // 4) doble toque en «Siguiente»: el segundo cae sobre un pulsador sin armar
  await p.waitForTimeout(600);
  const sg = await p.locator('#btn-siguiente').boundingBox();
  await p.touchscreen.tap(sg.x + sg.width / 2, sg.y + sg.height / 2); await p.waitForTimeout(120); await p.touchscreen.tap(sg.x + sg.width / 2, sg.y + sg.height / 2);
  e = await est(p); comprueba(e.fase === 'leyendo' && e.quien === null && e.partida.i === 1, 'doble toque en siguiente: ' + e.fase + ' ' + e.quien + ' ' + e.partida.i);
  // 5) con ratón también funciona todo
  await espera(p, () => TSJuego.estado().armado, null, 20000);
  const ro = (await est(p)).partida.rondas[1]; const j = ro.tipo === 'reto' ? ro.j : ro.tipo === 'duelo' ? ro.a : 1;
  await p.locator('#pulsador-' + j).click(); e = await est(p); comprueba(e.fase === 'respondiendo' && e.quien === j, 'pulsador con ratón');
  await p.waitForTimeout(600); await p.locator('#btn-ver').click(); await p.waitForTimeout(600); await p.locator('#btn-fallo').click();
  e = await est(p); comprueba(e.fase === 'resultado' && e.partida.jugadores[j].puntos === -100, 'juicio con ratón');
  // 6) dos dedos a la vez en dos pulsadores: gana uno solo
  await p.waitForTimeout(600); await p.locator('#btn-siguiente').click(); await espera(p, () => TSJuego.estado().armado, null, 25000);
  const r2 = (await est(p)).partida.rondas[2]; comprueba(r2.tipo === 'normal', 'ronda 3 normal');
  const cdp = await p.context().newCDPSession(p); const [x0, y0] = await centro('#pulsador-0'); const [x1, y1] = await centro('#pulsador-3');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0, id: 1 }, { x: x1, y: y1, id: 2 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  e = await est(p); comprueba(e.fase === 'respondiendo' && (e.quien === 0 || e.quien === 3), 'dos dedos a la vez: ' + e.fase + ' ' + e.quien);
  comprueba(errores.length === 0, 'errores: ' + errores.join(' | '));
  console.log('OK rebote; con dos dedos ganó el jugador', e.quien);
  await b.close();
})().catch(e => { console.error('FALLO rebote', e.message.split('\n').slice(0, 2).join(' ')); process.exit(1); });
