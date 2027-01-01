// Capturas de la ronda de fotos, para verla: node verfoto.js <ancho>x<alto> [clave de foto]
const { navegador, abrir, est, espera, pulsa, clic, prepara, comprueba } = require('./comun');
const [an, al] = (process.argv[2] || '390x844').split('x').map(Number), clave = process.argv[3] || '';
const temas = (p, cats) => p.evaluate(cats => { TS_CATEGORIAS.forEach(c => { const b = document.getElementById('cat-' + c.id); if ((b.getAttribute('aria-pressed') === 'true') !== cats.includes(c.id)) b.click(); }); }, cats);
(async () => {
  const b = await navegador(); const x = await abrir(b, { vel: 3, ancho: an, alto: al }); const p = x.p;
  const cap = n => p.screenshot({ path: 'cap/foto_' + an + 'x' + al + '_' + n + '.png' });
  await prepara(p, 3, 10, 'mixto'); await temas(p, ['fotos']);
  await clic(p, 'btn-empezar'); await espera(p, () => TSJuego.estado().fase === 'entrada');
  await p.evaluate(clave => { const pa = TSJuego.estado().partida; pa.rondas.forEach(r => { r.tipo = 'normal'; delete r.a; delete r.b; delete r.j; delete r.op; });
    if (clave) pa.rondas[0].q = 'fotos_' + clave; }, clave);
  await clic(p, 'btn-saltar');
  const nit = v => espera(p, v => Number(document.getElementById('foto-lienzo').dataset.nitidez || -1) >= v, v, 60000);
  await nit(0); await cap('0'); await nit(0.3); await cap('1'); await nit(0.6); await cap('2'); await nit(0.85); await cap('3'); await nit(1); await cap('4');
  await pulsa(p, 0); await clic(p, 'btn-ver'); await cap('5juez'); await clic(p, 'btn-acierto'); await cap('6resultado');
  console.log(await p.evaluate(() => ({ estado: document.getElementById('panel-estado').textContent, rotulo: document.getElementById('panel-rotulo').textContent, credito: document.getElementById('foto-credito').textContent, enlace: document.getElementById('foto-credito').href, res: document.getElementById('res-respuesta').textContent })));
  console.log('errores', x.errores);
  await b.close();
})().catch(e => { console.error('FALLO', e.message.split('\n').slice(0, 3).join(' ')); process.exit(1); });
