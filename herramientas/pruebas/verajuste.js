// Captura del panel de la partida con la opción de las fotos: node verajuste.js <ancho>x<alto>
const { navegador, abrir, clic, prepara } = require('./comun');
const [an, al] = (process.argv[2] || '390x844').split('x').map(Number);
(async () => {
  const b = await navegador(); const x = await abrir(b, { vel: 3, ancho: an, alto: al }); const p = x.p;
  await prepara(p, 3, 10, 'mixto');
  await p.evaluate(() => document.getElementById('bloque-fotos').scrollIntoView({ block: 'center' }));
  await p.screenshot({ path: 'cap/ajuste_' + an + 'x' + al + '_a.png' });
  await clic(p, 'fotos-nitidas');
  await p.screenshot({ path: 'cap/ajuste_' + an + 'x' + al + '_b.png' });
  const m = await p.evaluate(() => { const r = document.getElementById('bloque-fotos').getBoundingClientRect(); const bs = [...document.querySelectorAll('#grupo-difuminar button')].map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), b.scrollWidth > b.clientWidth]; }); return { ancho: Math.round(r.width), bs, desborda: document.documentElement.scrollWidth > innerWidth }; });
  console.log(JSON.stringify(m), 'errores', x.errores);
  await clic(p, 'fotos-difuminadas');
  await b.close();
})();
