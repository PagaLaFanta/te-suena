const { navegador, abrir, est, clic } = require('./comun');
(async () => {
  const b = await navegador(); const [ancho, alto] = [Number(process.argv[2] || 390), Number(process.argv[3] || 780)];
  const H = await abrir(b, { vel: 20, ancho, alto }); await clic(H.p, 'btn-jugar');
  await H.p.waitForFunction(() => TSJuego.estado().redEstado === 'lista' && !document.getElementById('sala-qr').hidden, null, { timeout: 10000 });
  await H.p.waitForTimeout(300); await H.p.screenshot({ path: `cap/w-${ancho}-sala.png` });
  const m = await H.p.evaluate(() => { const i = document.getElementById('sala-invitar').getBoundingClientRect(); return { desborde: document.documentElement.scrollWidth > innerWidth + 1, botones: [...document.querySelectorAll('#sala-invitar .boton')].map(x => [Math.round(x.getBoundingClientRect().width), Math.round(x.getBoundingClientRect().height), x.scrollWidth > x.clientWidth + 1]), qr: document.getElementById('sala-qr').width, ancho: Math.round(i.width) }; });
  const P = await abrir(b, { vel: 20, ancho, alto }); await clic(P.p, 'btn-unirse'); await P.p.waitForTimeout(300); await P.p.screenshot({ path: `cap/w-${ancho}-codigo.png` });
  await clic(H.p, 'modo-mixto'); await clic(H.p, 'btn-empezar'); await clic(H.p, 'btn-saltar'); await H.p.waitForTimeout(300); await clic(H.p, 'btn-pausa'); await H.p.waitForTimeout(300); await H.p.screenshot({ path: `cap/w-${ancho}-pausa.png` });
  console.log(JSON.stringify(m), await H.p.textContent('#pausa-sala'), 'errores', H.errores.length + P.errores.length);
  await b.close();
})().catch(e => { console.error('FALLO', e.message.split('\n')[0]); process.exit(1); });
