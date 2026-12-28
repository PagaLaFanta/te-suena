const { navegador, abrir, clic } = require('./comun'); const { crearSala } = require('./salafalsa');
(async () => {
  const b = await navegador(); const sala = crearSala(); const movil = () => abrir(b, { vel: 4, ancho: 390, alto: 780, ruta: p => sala.unir(p) });
  const H = await movil(); await clic(H.p, 'btn-jugar'); await H.p.waitForFunction(() => TSJuego.estado().redEstado === 'lista');
  await H.p.evaluate(() => document.getElementById('grupo-esperar').scrollIntoView({ block: 'center' })); await H.p.waitForTimeout(300); await H.p.screenshot({ path: 'cap/o-1-opcion.png' });
  const P = await movil(); await clic(P.p, 'btn-unirse'); await P.p.waitForFunction(() => TSJuego.estado().vista && document.getElementById('color-azul'));
  await P.p.fill('#nombre-mando', 'Marta'); await P.p.click('#color-verde'); await P.p.waitForFunction(() => TSJuego.estado().pantalla === 'p-mando'); await P.p.waitForTimeout(400); await P.p.screenshot({ path: 'cap/o-2-mando-sala.png' });
  await b.close();
})().catch(e => { console.error('FALLO', e.message.split('\n')[0]); process.exit(1); });
