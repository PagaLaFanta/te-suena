// Niveles generales de la partida (Fácil, Normal, Difícil, Expertos): node niveles.js
// (TS_SIN_DATOS=1: mientras las preguntas de texto no tengan aún su nivel, no mira el reparto)
const { navegador, abrir, est, espera, clic, prepara, comprueba } = require('./comun');
const SIN_DATOS = !!process.env.TS_SIN_DATOS;
const temas = (p, cats) => p.evaluate(cats => { TS_CATEGORIAS.forEach(c => { const b = document.getElementById('cat-' + c.id); if (!b.disabled && (b.getAttribute('aria-pressed') === 'true') !== cats.includes(c.id)) b.click(); }); }, cats);
const ENTRAN = { 1: [1], 2: [1, 2], 3: [2, 3], 4: [2, 3] };   // qué niveles de pregunta salen en cada nivel de partida
(async () => {
  const b = await navegador(); const x = await abrir(b, { vel: 30 }); const p = x.p;
  // ---- los datos: todas las preguntas llevan nivel, y cada tema tiene de los tres ----
  const d = await p.evaluate(() => {
    const mal = TS_PREGUNTAS.filter(q => ![1, 2, 3].includes(q.n)).map(q => q.id);
    const por = {}; TS_PREGUNTAS.forEach(q => { por[q.c] = por[q.c] || [0, 0, 0]; por[q.c][q.n - 1]++; });
    return { total: TS_PREGUNTAS.length, mal, por, temas: TS_CATEGORIAS.map(c => c.id) };
  });
  comprueba(d.total >= 1500 && d.mal.length === 0, 'preguntas sin nivel: ' + JSON.stringify(d.mal.slice(0, 8)));
  console.log('reparto', JSON.stringify(d.por));
  if (!SIN_DATOS) {
    // de cada tema, bastantes fáciles, medias y difíciles (Primaria es de colegio: no tiene difíciles; los temas de oír son cortos)
    Object.entries(d.por).forEach(([c, v]) => {
      const corto = ['musica', 'instrumentos'].includes(c);
      comprueba(v[0] >= (corto ? 5 : 10), 'pocas fáciles de ' + c + ': ' + v);
      if (c !== 'primaria') comprueba(v[1] >= (corto ? 5 : 15) && v[2] >= (corto ? 1 : 15), 'pocas medias o difíciles de ' + c + ': ' + v);
    });
    const suma = Object.values(d.por).reduce((t, v) => [t[0] + v[0], t[1] + v[1], t[2] + v[2]], [0, 0, 0]);
    comprueba(suma[2] >= 600 && suma[1] >= 600 && suma[0] >= 500, 'reparto general: ' + suma);
  }

  // ---- el ajuste: cuatro niveles, y el de antes («dificultad») ya no está ----
  await prepara(p, 3, 10, 2);
  const ajuste = () => p.evaluate(() => ({ visible: document.getElementById('bloque-nivel').getClientRects().length > 0,
    botones: [...document.querySelectorAll('#grupo-nivel button')].map(b => b.textContent).join(),
    marcado: [...document.querySelectorAll('#grupo-nivel button')].filter(b => b.getAttribute('aria-checked') === 'true').map(b => b.id).join(),
    texto: document.getElementById('nivel-detalle').textContent, aviso: document.getElementById('ajustes-aviso').textContent,
    banco: TSJuego.banco().length, ns: [...new Set(TSJuego.banco().map(q => q.n))].sort().join(''), nivel: TSJuego.estado().ajustes.nivel,
    viejo: !!document.getElementById('grupo-modo') || 'modo' in TSJuego.estado().ajustes,
    ancho: document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('#grupo-nivel button')].every(b => b.scrollWidth <= b.clientWidth + 1) }));
  await p.reload(); await p.waitForFunction(() => window.TSJuego && document.querySelector('.pantalla.activa'));
  await clic(p, 'btn-jugar'); await espera(p, () => TSJuego.estado().pantalla === 'p-ajustes');
  let a = await ajuste(); const cuantas = { 2: a.banco };
  comprueba(a.visible && !a.viejo && a.ancho && a.botones === 'Fácil,Normal,Difícil,Expertos', 'el selector: ' + JSON.stringify(a));
  const textos = { 1: /niños o en familia/, 2: /difíciles no salen/, 3: /fáciles no salen/, 4: /gente que sabe mucho/ };
  for (const n of [2, 1, 3, 4]) {
    await clic(p, 'nivel-' + n); a = await ajuste(); cuantas[n] = a.banco;
    comprueba(a.marcado === 'nivel-' + n && a.nivel === n && a.ns === ENTRAN[n].join('') && textos[n].test(a.texto) && a.aviso === a.banco + ' preguntas disponibles', 'nivel ' + n + ': ' + JSON.stringify(a));
    // los temas sin preguntas de ese nivel salen apagados (y solo esos)
    const fichas = await p.evaluate(() => {
      const todos = TS_CATEGORIAS.map(c => c.id), con = new Set(TSJuego.banco(Object.assign({}, TSJuego.estado().ajustes, { categorias: todos })).map(q => q.c));
      return { mal: todos.filter(c => document.getElementById('cat-' + c).disabled !== !con.has(c)), apagados: todos.filter(c => !con.has(c)) };
    });
    comprueba(fichas.mal.length === 0, 'fichas apagadas en el nivel ' + n + ': ' + JSON.stringify(fichas));
    if (!SIN_DATOS) comprueba(fichas.apagados.join() === (n >= 3 && d.por.primaria[1] + d.por.primaria[2] === 0 ? 'primaria' : ''), 'temas sin preguntas en el nivel ' + n + ': ' + fichas.apagados);
  }
  comprueba(cuantas[3] === cuantas[4] && cuantas[1] < cuantas[2], 'las cuentas: ' + JSON.stringify(cuantas));

  // ---- las partidas: solo sale lo del nivel (también entre los temas a elegir de un reto) ----
  const plan = await p.evaluate(ENTRAN => {
    const porId = new Map(TS_PREGUNTAS.map(q => [q.id, q])), e = TSJuego.estado().ajustes, fallos = [], todos = TS_CATEGORIAS.map(c => c.id);
    const visto = {}, duras = {}, retos = {};
    for (const nivel of [1, 2, 3, 4]) {
      visto[nivel] = new Set(); duras[nivel] = [0, 0]; retos[nivel] = [0, 0];
      // con todos los temas, con unos pocos y con uno solo
      for (const cats of [todos, ['historia', 'ciencia', 'fotos', 'peliculas'], ['geografia']]) for (const total of [10, 24]) for (let k = 0; k < 30; k++) {
        const a = Object.assign({}, e, { nivel, total, categorias: cats });
        const rs = TSJuego.planificar(a), banco = TSJuego.banco(a);
        if (rs.length !== Math.min(total, banco.length)) fallos.push('longitud ' + rs.length + ' con nivel ' + nivel);
        if (new Set(rs.map(r => r.q)).size !== rs.length) fallos.push('repetidas con nivel ' + nivel);
        const hayDuras = banco.filter(q => q.n === 3).length >= total;
        rs.forEach(r => {
          (r.op || [r.q]).concat([r.q]).forEach(id => { const q = porId.get(id); visto[nivel].add(q.n); if (!ENTRAN[nivel].includes(q.n)) fallos.push(id + ' con nivel ' + nivel); });
          if (hayDuras) { duras[nivel][0] += porId.get(r.q).n === 3 ? 1 : 0; duras[nivel][1]++; if (r.tipo === 'reto') { retos[nivel][0] += porId.get(r.q).n === 3 ? 1 : 0; retos[nivel][1]++; } }
        });
      }
    }
    const parte = v => v[1] ? Math.round(100 * v[0] / v[1]) : -1;
    return { fallos: fallos.slice(0, 6), visto: [1, 2, 3, 4].map(n => [...visto[n]].sort().join('')), duras: [3, 4].map(n => parte(duras[n])), retos: [3, 4].map(n => parte(retos[n])), n: duras[4][1] };
  }, ENTRAN);
  comprueba(plan.fallos.length === 0 && plan.visto.slice(0, 2).join() === '1,12', 'partidas: ' + JSON.stringify(plan));
  if (!SIN_DATOS) {
    // Expertos: unas tres de cada cuatro son difíciles (más que en Difícil), y los retos, siempre
    comprueba(plan.visto.join() === '1,12,23,23' && plan.n > 1000 && plan.duras[1] >= 68 && plan.duras[1] <= 84 && plan.duras[0] < plan.duras[1] - 10 && plan.duras[0] >= 20 && plan.retos[1] >= 97 && plan.retos[0] >= 90, 'la mezcla de Expertos: ' + JSON.stringify(plan));
  }
  console.log('difíciles en Difícil y en Expertos (%)', plan.duras.join(' / '), '· retos', plan.retos.join(' / '));

  // ---- se recuerda; y los ajustes de antes («dificultad») pasan a su nivel ----
  await clic(p, 'nivel-4');
  await p.reload(); await p.waitForFunction(() => window.TSJuego && document.querySelector('.pantalla.activa'));
  await clic(p, 'btn-jugar'); await espera(p, () => TSJuego.estado().pantalla === 'p-ajustes');
  a = await ajuste(); comprueba(a.marcado === 'nivel-4' && a.nivel === 4, 'no se recuerda: ' + JSON.stringify(a));
  const clave = await p.evaluate(() => Object.keys(localStorage).find(k => { try { const v = JSON.parse(localStorage.getItem(k)); return v && Array.isArray(v.jugadores) && 'nivel' in v && !('rondas' in v); } catch (e) { return false; } }));
  comprueba(!!clave, 'no encuentro los ajustes guardados');
  for (const [modo, nivelViejo, esperado] of [['familiar', 3, 1], ['mixto', 1, 2], ['adultos', 2, 3]]) {
    await p.evaluate(([clave, modo, nivel]) => { const v = JSON.parse(localStorage.getItem(clave)); v.modo = modo; v.nivel = nivel; localStorage.setItem(clave, JSON.stringify(v)); }, [clave, modo, nivelViejo]);
    await p.reload(); await p.waitForFunction(() => window.TSJuego && document.querySelector('.pantalla.activa'));
    const e = await est(p); comprueba(e.ajustes.nivel === esperado && !('modo' in e.ajustes), 'ajustes de antes con dificultad ' + modo + ': ' + JSON.stringify([e.ajustes.nivel, e.ajustes.modo]));
  }

  // ---- cine y series: si es una pregunta normal («¿Qué director…?») no se anuncia «¿Qué película es?» ----
  if (!SIN_DATOS) {
    const trio = await p.evaluate(() => {
      const de = (c, conPregunta) => TS_PREGUNTAS.find(q => q.c === c && (q.p.charAt(0) === '¿') === conPregunta).id;
      return [de('peliculas', true), de('peliculas', false), de('tv', true), de('tv', false)];
    });
    comprueba(await p.evaluate(() => !!TS_FRASES.cat_peliculas_solo && !!TS_FRASES.cat_tv_solo), 'faltan las frases del anuncio sin pregunta');
    await prepara(p, 2, 10, 'expertos'); await temas(p, ['peliculas', 'tv']);
    await clic(p, 'btn-empezar');
    await espera(p, () => TSJuego.estado().fase === 'entrada');
    await p.evaluate(ids => {
      const pa = TSJuego.estado().partida;
      pa.rondas.forEach((r, k) => { r.tipo = 'normal'; delete r.a; delete r.b; delete r.j; delete r.op; if (ids[k]) r.q = ids[k]; });
      window.__dicho = []; const o = TSSonido.decir; TSSonido.decir = function (c, f) { window.__dicho.push(c.join(' ')); return o.call(TSSonido, c, f); };
    }, trio);
    await clic(p, 'btn-saltar');
    const esperado = [['f:cat_peliculas_solo', 'Cine'], ['f:cat_peliculas', 'Cine · ¿Qué película es?'], ['f:cat_tv_solo', 'Series y TV'], ['f:cat_tv', 'Series y TV · ¿Qué serie es?']];
    for (let k = 0; k < 4; k++) {
      await espera(p, k => TSJuego.estado().partida.i === k && TSJuego.estado().armado === true, k, 60000);
      const v = await p.evaluate(() => ({ dicho: window.__dicho.splice(0).join(' | '), rotulo: document.getElementById('panel-rotulo').textContent, texto: document.getElementById('panel-texto').textContent }));
      comprueba(v.dicho.split(/[ |]+/).includes(esperado[k][0]) && v.dicho.includes('p:' + trio[k]) && v.rotulo === esperado[k][1] && v.texto.length > 20, 'anuncio de la ronda ' + k + ': ' + JSON.stringify(v));
      await espera(p, () => TSJuego.estado().fase === 'resultado', null, 90000);
      await clic(p, 'btn-siguiente');
    }
    await p.reload(); await p.waitForFunction(() => window.TSJuego && document.querySelector('.pantalla.activa'));
    if ((await est(p)).guardada) { await clic(p, 'btn-jugar'); await clic(p, 'dialogo-si'); await clic(p, 'btn-ajustes-atras'); }
  }

  // ---- una partida de verdad en Expertos ----
  await prepara(p, 3, 10, 'expertos');
  await temas(p, d.temas);
  await clic(p, 'btn-empezar');
  await espera(p, () => TSJuego.estado().fase === 'entrada' || TSJuego.estado().fase === 'votando');
  const partida = await p.evaluate(() => { const porId = new Map(TS_PREGUNTAS.map(q => [q.id, q])); return TSJuego.estado().partida.rondas.map(r => (r.op || [r.q]).map(id => porId.get(id).n)); });
  comprueba(partida.length === 10 && partida.every(v => v.every(n => n >= 2)), 'la partida: ' + JSON.stringify(partida));
  // (la proporción ya se ha medido arriba con muchas partidas; en una sola de diez rondas baila: de cada
  // doscientas, una sale con solo tres difíciles)
  if (!SIN_DATOS) comprueba(partida.flat().filter(n => n === 3).length >= partida.flat().length * 0.25, 'pocas difíciles en la partida: ' + JSON.stringify(partida));
  comprueba(await p.evaluate(() => { const li = document.getElementById('ayuda-nivel'); return !li.hidden && /Expertos/.test(li.textContent) && /Fácil/.test(li.textContent); }), 'la ayuda no lo cuenta');
  comprueba(x.errores.length === 0, 'errores: ' + x.errores.join(' | '));
  console.log('OK niveles', [1, 2, 3, 4].map(n => cuantas[n]).join(' / '));
  await b.close();
})().catch(e => { console.error('FALLO niveles', e.message.split('\n').slice(0, 3).join(' '), (e.stack.match(/niveles\.js:\d+/g) || []).join(' ')); process.exit(1); });
