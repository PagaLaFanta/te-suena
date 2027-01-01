// Nivel 1-2-3 de las fotos y de la música: node niveles.js
const { navegador, abrir, est, espera, clic, prepara, comprueba } = require('./comun');
const temas = (p, cats) => p.evaluate(cats => { TS_CATEGORIAS.forEach(c => { const b = document.getElementById('cat-' + c.id); if ((b.getAttribute('aria-pressed') === 'true') !== cats.includes(c.id)) b.click(); }); }, cats);
(async () => {
  const b = await navegador(); const x = await abrir(b, { vel: 30 }); const p = x.p;
  // ---- los datos: todas las fotos, canciones, bandas sonoras y música clásica llevan nivel, y nada más lo lleva ----
  const d = await p.evaluate(() => {
    const T = ['fotos', 'musica', 'canciones', 'bandas'];   // los temas que van por nivel
    const con = TS_PREGUNTAS.filter(q => T.includes(q.c)), mal = TS_PREGUNTAS.filter(q => T.includes(q.c) ? ![1, 2, 3].includes(q.n) : q.n !== undefined).map(q => q.id);
    const por = {}; con.forEach(q => { por[q.c] = por[q.c] || [0, 0, 0]; por[q.c][q.n - 1]++; });
    return { con: con.length, mal, por, temas: TS_CATEGORIAS.map(c => c.id).filter(c => por[c]) };
  });
  comprueba(d.con >= 250 && d.mal.length === 0, 'niveles de las fichas: ' + JSON.stringify(d.mal.slice(0, 8)));
  // de cada tema, bastantes de nivel 1 y de nivel 2 (el 3 puede ser corto)
  Object.entries(d.por).forEach(([c, v]) => { const t = v[0] + v[1] + v[2]; comprueba(v[0] >= Math.min(6, t * 0.2) && v[0] + v[1] >= t * 0.55 && v[2] >= 1, 'reparto de ' + c + ': ' + v); });
  console.log('reparto', JSON.stringify(d.por));

  // ---- el ajuste ----
  await prepara(p, 3, 10, 'mixto');
  const ajuste = () => p.evaluate(() => ({ visible: document.getElementById('bloque-nivel').getClientRects().length > 0,
    marcado: [...document.querySelectorAll('#grupo-nivel button')].filter(b => b.getAttribute('aria-checked') === 'true').map(b => b.id).join(),
    texto: document.getElementById('nivel-detalle').textContent, aviso: document.getElementById('ajustes-aviso').textContent,
    banco: TSJuego.banco().length, max: Math.max(0, ...TSJuego.banco().map(q => q.n || 0)), nivel: TSJuego.estado().ajustes.nivel }));
  let a = await ajuste(); const n2 = a.banco;
  comprueba(a.visible && a.marcado === 'nivel-2' && a.nivel === 2 && a.max === 2 && /difíciles no salen/.test(a.texto) && a.aviso === n2 + ' preguntas disponibles', 'de entrada: ' + JSON.stringify(a));
  await clic(p, 'nivel-1'); a = await ajuste(); const n1 = a.banco;
  comprueba(a.marcado === 'nivel-1' && a.nivel === 1 && a.max === 1 && n1 < n2 && /casi todo el mundo/.test(a.texto) && a.aviso === n1 + ' preguntas disponibles', 'nivel 1: ' + JSON.stringify(a));
  await clic(p, 'nivel-3'); a = await ajuste(); const n3 = a.banco;
  comprueba(a.marcado === 'nivel-3' && a.nivel === 3 && a.max === 3 && n3 > n2 && /también las difíciles/.test(a.texto) && a.aviso === n3 + ' preguntas disponibles', 'nivel 3: ' + JSON.stringify(a));
  const suma = Object.values(d.por).reduce((t, v) => [t[0] + v[0], t[1] + v[1], t[2] + v[2]], [0, 0, 0]);
  // (en el banco solo entran las canciones si hay con qué ponerlas; por eso se compara con lo que hay de verdad)
  const cuenta = await p.evaluate(() => { const c = [0, 0, 0]; TSJuego.banco().forEach(q => { if (q.n) c[q.n - 1]++; }); return c; });
  comprueba(n3 - n2 === cuenta[2] && n2 - n1 === cuenta[1] && cuenta[2] <= suma[2], 'las cuentas: ' + [n1, n2, n3] + ' · ' + cuenta + ' · ' + suma);

  // ---- el nivel no depende de la dificultad, ni al revés ----
  const cruce = await p.evaluate(() => {
    const e = TSJuego.estado().ajustes, cats = TS_CATEGORIAS.map(c => c.id), r = {};
    for (const modo of ['familiar', 'adultos', 'mixto']) for (const nivel of [1, 2, 3]) {
      const v = TSJuego.banco(Object.assign({}, e, { modo, nivel, categorias: cats }));
      r[modo + nivel] = { mal: v.filter(q => q.n ? q.n > nivel : (modo !== 'mixto' && q.d !== modo)).length, con: v.filter(q => q.n).length, sin: v.filter(q => !q.n).length };
    }
    return r;
  });
  comprueba(Object.values(cruce).every(v => v.mal === 0) && cruce.familiar1.con === cruce.adultos1.con && cruce.familiar3.con === cruce.mixto3.con && cruce.familiar1.sin === cruce.familiar3.sin && cruce.mixto2.sin > cruce.adultos2.sin, 'cruce: ' + JSON.stringify(cruce));

  // ---- las partidas: nunca sale nada por encima del nivel (ni entre los temas a elegir de un reto) ----
  const plan = await p.evaluate(temasNivel => {
    const porId = new Map(TS_PREGUNTAS.map(q => [q.id, q])), e = TSJuego.estado().ajustes, fallos = []; const visto = { 1: new Set(), 2: new Set(), 3: new Set() };
    for (const nivel of [1, 2, 3]) for (const cats of [temasNivel, TS_CATEGORIAS.map(c => c.id), temasNivel.slice(0, 1)]) for (const total of [10, 24]) for (let k = 0; k < 40; k++) {
      const a = Object.assign({}, e, { nivel, total, categorias: cats, modo: ['familiar', 'adultos', 'mixto'][k % 3] });
      const rs = TSJuego.planificar(a);
      if (rs.length !== Math.min(total, TSJuego.banco(a).length)) fallos.push('longitud ' + rs.length + ' con nivel ' + nivel);
      rs.forEach(r => (r.op || [r.q]).concat([r.q]).forEach(id => { const q = porId.get(id); if (q.n) { visto[nivel].add(q.n); if (q.n > nivel) fallos.push(id + ' con nivel ' + nivel); } }));
    }
    return { fallos: fallos.slice(0, 6), visto: [1, 2, 3].map(n => [...visto[n]].sort().join('')) };
  }, d.temas);
  comprueba(plan.fallos.length === 0 && plan.visto.join() === '1,12,123', 'partidas: ' + JSON.stringify(plan));

  // ---- se recuerda, y una partida de verdad lo respeta ----
  await clic(p, 'nivel-1');
  await p.reload(); await p.waitForFunction(() => window.TSJuego && document.querySelector('.pantalla.activa'));
  await prepara(p, 3, 10, 'mixto'); a = await ajuste();
  comprueba(a.marcado === 'nivel-1' && a.nivel === 1, 'no se recuerda: ' + JSON.stringify(a));
  await temas(p, d.temas);
  await clic(p, 'btn-empezar');
  await espera(p, () => TSJuego.estado().fase === 'entrada');
  const partida = await p.evaluate(() => { const porId = new Map(TS_PREGUNTAS.map(q => [q.id, q])); return TSJuego.estado().partida.rondas.map(r => (r.op || [r.q]).map(id => porId.get(id).n)); });
  comprueba(partida.length === 10 && partida.every(v => v.every(n => n === 1)), 'la partida: ' + JSON.stringify(partida));
  comprueba(await p.evaluate(() => { document.getElementById('btn-ayuda'); const li = document.getElementById('ayuda-nivel'); return !li.hidden && /Nivel 3/.test(li.textContent); }), 'la ayuda no lo cuenta');
  comprueba(x.errores.length === 0, 'errores: ' + x.errores.join(' | '));
  console.log('OK niveles', [n1, n2, n3].join(' / '));
  await b.close();
})().catch(e => { console.error('FALLO niveles', e.message.split('\n').slice(0, 3).join(' '), (e.stack.match(/niveles\.js:\d+/g) || []).join(' ')); process.exit(1); });
