// Cómo se ve «Nueva partida» dentro de Claude (sala simulada) en varios tamaños.
const { navegador, abrir, clic } = require('./comun'); const { crearSala } = require('./salafalsa');
(async () => {
  const b = await navegador(); const fallos = [];
  for (const t of (process.argv[2] || '320x568,360x640,390x844,844x390').split(',')) {
    const [ancho, alto] = t.split('x').map(Number); const sala = crearSala();
    const { p, errores, ctx } = await abrir(b, { vel: 4, ancho, alto, ruta: q => sala.unir(q) });
    await clic(p, 'btn-jugar'); await p.waitForFunction(() => TSJuego.estado().redEstado === 'lista'); await p.waitForTimeout(350);
    const m = await p.evaluate(() => { const W = innerWidth; const caja = document.getElementById('sala-web'); const fuera = [...caja.querySelectorAll('*'), caja].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.left < -1 || r.right > W + 1); }).length; const bt = document.getElementById('btn-version-web').getBoundingClientRect(); const cuerpo = document.querySelector('#p-ajustes .ajustes-cuerpo').getBoundingClientRect(); return { oculto: caja.hidden, fuera, desbordeH: document.documentElement.scrollWidth > W + 1, botonAlto: Math.round(bt.height), botonVisible: bt.top >= cuerpo.top - 1 && bt.bottom <= cuerpo.bottom + 1, titulo: document.getElementById('sala-titulo').textContent }; });
    if (m.oculto || m.fuera || m.desbordeH || m.botonAlto < 44 || !m.botonVisible || errores.length) fallos.push(t + ' ' + JSON.stringify(m) + ' ' + errores.join('|'));
    await p.screenshot({ path: `cap/c-${t}.png` }); await ctx.close();
  }
  await b.close();
  if (fallos.length) { console.log('FALLO verclaude', fallos.join(' || ')); process.exit(1); }
  console.log('OK verclaude');
})().catch(e => { console.error('FALLO', e.message.split('\n')[0]); process.exit(1); });
