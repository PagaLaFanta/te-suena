// Capturas de cada pantalla para revisar el aspecto.
const { chromium } = require('playwright');
(async () => {
  const [ancho, alto, n] = [Number(process.argv[2] || 390), Number(process.argv[3] || 780), Number(process.argv[4] || 4)];
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  const errores = [];
  p.on('pageerror', e => errores.push('pageerror ' + e.message));
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errores.push(m.type() + ' ' + m.text()); });
  p.on('requestfailed', r => errores.push('fallo ' + r.url()));
  await p.addInitScript(v => { window.TS_PRUEBA = { velocidad: v }; }, Number(process.env.VEL || 6));
  await p.goto('http://127.0.0.1:4173/index.html');
  await p.waitForTimeout(700);
  const cap = async nombre => { await p.screenshot({ path: `cap/${ancho}-${nombre}.png` }); };
  const est = () => p.evaluate(() => { const e = TSJuego.estado(); return { pantalla: e.pantalla, fase: e.fase, armado: e.armado, i: e.partida && e.partida.i }; });
  await cap('1-portada');
  await p.click('#btn-jugar'); await p.waitForTimeout(600);
  while ((await p.locator('#lista-jugadores li').count()) < n) await p.click('#btn-mas-jugador');
  while ((await p.locator('#lista-jugadores li').count()) > n) await p.locator('.boton-quitar').last().click();
  await p.fill('#nombre-amarillo', 'Maricarmen'); await p.fill('#nombre-verde', 'Dani');
  await cap('2-ajustes');
  await p.click('#modo-mixto');
  await p.click('#btn-empezar'); await p.waitForTimeout(400);
  await cap('3-entrada');
  await p.click('#btn-saltar', { delay: 20 }).catch(() => {});
  await p.waitForFunction(() => TSJuego.estado().fase === 'leyendo' && TSJuego.estado().armado, null, { timeout: 15000 });
  await cap('4-pregunta');
  await p.waitForFunction(() => TSJuego.estado().fase === 'abierta', null, { timeout: 30000 });
  await p.waitForTimeout(900);
  await cap('5-cuenta');
  await p.locator('#pulsador-0').dispatchEvent('pointerdown', { pointerType: 'touch', button: 0 });
  await p.waitForTimeout(500);
  await cap('6-juez');
  await p.waitForTimeout(600); await p.click('#btn-ver'); await p.waitForTimeout(600);
  await cap('7-respuesta');
  await p.click('#btn-acierto'); await p.waitForTimeout(700);
  await cap('8-resultado');
  console.log(JSON.stringify(await est()));
  // avanza hasta un duelo
  for (let k = 0; k < 3; k++) { await p.waitForTimeout(600); await p.click('#btn-siguiente'); await p.waitForFunction(() => TSJuego.estado().armado, null, { timeout: 20000 }); if (k < 2) { await p.click('#btn-nadie'); } }
  await cap('9-duelo');
  await p.click('#btn-pausa'); await p.waitForTimeout(500); await cap('10-pausa');
  await p.click('#btn-terminar'); await p.waitForTimeout(600); await cap('11-dialogo');
  await p.click('#dialogo-si'); await p.waitForTimeout(1200); await cap('12-final');
  console.log(JSON.stringify(await est()));
  console.log('ERRORES', errores.length, errores.slice(0, 12));
  await b.close();
})().catch(e => { console.error('FALLO', e.message.split('\n')[0]); process.exit(1); });
