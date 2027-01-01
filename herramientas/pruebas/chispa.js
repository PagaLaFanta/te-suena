// El presentador comenta la partida, música de tensión en la cuenta atrás, redoble antes de la
// respuesta y premios nuevos:  node chispa.js <comentarios|flojos|partida|musica|premios>
// (TS_SIN_AUDIO=1: mientras no estén las grabaciones, las pone de pega para probar la lógica)
const { navegador, abrir, est, espera, pulsa, clic, prepara, comprueba } = require('./comun');
const cual = process.argv[2] || 'comentarios';
const dormir = ms => new Promise(r => setTimeout(r, ms));
const dormirJuego = ms => dormir(ms);   // (las esperas cortas ya cuentan con el reloj acelerado)
const PEGA = !!process.env.TS_SIN_AUDIO;
const GRUPOS = { ok: 5, mal: 4, nadie: 2, reto_ok: 2, reto_mal: 2, duelo_ok: 2, racha3: 2, racha4: 2, racha5: 2, racha_mas: 2, finracha: 2, lider: 3, remontada: 2,
  empate_cabeza: 2, reflejos: 2, prisas: 2, animo: 2, callados: 2, rojos: 2, mitad: 2, apretado: 2, escapada: 2 };
const NUEVAS = Object.entries(GRUPOS).flatMap(([g, n]) => Array.from({ length: n }, (_, k) => g + '_' + (k + 1))).concat(['tiempo', 'premio_punteria', 'premio_nervioso', 'premio_prudente']);
const abre = async (b, o = {}) => {
  const x = await abrir(b, Object.assign({ vel: 8 }, o, PEGA ? { ruta: p => p.route(/audio\/x\/(tension|redoble)\.mp3/, r => r.fulfill({ path: '/home/user/te-suena/audio/x/fanfarria.mp3', contentType: 'audio/mpeg' })) } : {}));
  if (PEGA) await x.p.evaluate(ks => { ks.forEach(k => { TS_FRASES[k] = TS_FRASES[k] || TS_FRASES.correcto; }); TS_CATEGORIAS.forEach(c => { TS_FRASES['premio_experto_' + c.id] = TS_FRASES['premio_experto_' + c.id] || TS_FRASES.premios; }); }, NUEVAS);
  await x.p.evaluate(() => { window.__dicho = []; const o = TSSonido.decir; TSSonido.decir = function (c, f) { window.__dicho.push(c.join(' ')); return o.call(TSSonido, c, f); }; });
  return x;
};
const dicho = p => p.evaluate(() => window.__dicho.splice(0));
const temas = (p, cats) => p.evaluate(cats => { TS_CATEGORIAS.forEach(c => { const b = document.getElementById('cat-' + c.id); if ((b.getAttribute('aria-pressed') === 'true') !== cats.includes(c.id)) b.click(); }); }, cats);
// Empieza una partida con todas las rondas normales y el azar fijo (0,9: sin comentarios flojos; 0,1: con ellos).
// (mas: rondas de más, para las pruebas largas)
const empieza = async (p, n, total, azar, cats, mas) => {
  await prepara(p, n, total, 'mixto'); await temas(p, cats || ['cultura', 'ciencia', 'historia']);
  await clic(p, 'btn-empezar');
  await espera(p, () => TSJuego.estado().fase === 'entrada');
  await p.evaluate(([a, mas]) => {
    const pa = TSJuego.estado().partida;
    pa.rondas.forEach(r => { r.tipo = 'normal'; delete r.a; delete r.b; delete r.j; delete r.op; r.art = false; });
    const ya = new Set(pa.rondas.map(r => r.q)), temas = new Set(pa.rondas.map(r => TS_PREGUNTAS.find(q => q.id === r.q).c));
    TS_PREGUNTAS.filter(q => temas.has(q.c) && !ya.has(q.id) && !q.m && !q.ap && !q.f).slice(0, mas || 0).forEach(q => pa.rondas.push({ tipo: 'normal', q: q.id }));
    Math.random = () => a;
  }, [azar, mas]);
  await clic(p, 'btn-saltar');
};
// Pone el marcador como haga falta antes de resolver la ronda en curso.
const pon = (p, d) => p.evaluate(d => {
  const pa = TSJuego.estado().partida;
  pa.jugadores.forEach((j, k) => { ['puntos', 'racha', 'malas'].forEach(c => { if (d[c]) j[c] = d[c][k]; }); });
  if (d.limpio !== false) { delete pa.comentario; delete pa.comentada; }
  if ('marcas' in d) pa.marcas = d.marcas;
  if ('sinPulsar' in d) pa.sinPulsar = d.sinPulsar;
  if (d.tipo) Object.assign(pa.rondas[pa.i], d.tipo);
}, d);
// Juega la ronda: «quien» pulsa (o nadie, con null) y se marca. Devuelve lo dicho antes (el anuncio) y después.
const ronda = async (p, quien, acierta, espera_ms) => {
  await espera(p, () => TSJuego.estado().armado === true, null, 60000);
  const antes = await dicho(p);
  if (quien === null) await espera(p, () => TSJuego.estado().fase === 'resultado', null, 90000);
  else {
    if (espera_ms) await dormir(espera_ms);
    await pulsa(p, quien);
    await espera(p, j => TSJuego.estado().fase === 'respondiendo' && TSJuego.estado().quien === j, quien);
    await clic(p, 'btn-ver'); await clic(p, acierta ? 'btn-acierto' : 'btn-fallo');
    await espera(p, () => TSJuego.estado().fase === 'resultado');
  }
  await espera(p, () => window.__dicho.some(t => / r:/.test(' ' + t)));
  const despues = (await dicho(p)).filter(t => / r:/.test(' ' + t))[0].split(' ');
  return { antes, despues, cabeza: despues[0], cola: despues.filter(c => !/^r:|^f:(suma_1[05]0|resta_100)$/.test(c)).slice(1).join(' ') };
};
const sigue = p => clic(p, 'btn-siguiente');
const es = (clave, grupo) => new RegExp('^f:' + grupo + '_\\d$').test(clave);
const CABEZAS = { ok: /^f:(correcto|ok_[1-5])$/, mal: /^f:(incorrecto|mal_[1-4])$/, nadie: /^f:(nadie_pulso|nadie_[12])$/ };

const pruebas = {
  // Cada comentario, con el marcador puesto a mano antes de resolver la ronda.
  async comentarios(b) {
    const x = await abre(b, { vel: 12 }); const p = x.p;
    comprueba(await p.evaluate(ks => ks.every(k => !!TS_FRASES[k]) && TS_CATEGORIAS.every(c => !!TS_FRASES['premio_experto_' + c.id]), NUEVAS), 'faltan frases grabadas');
    await empieza(p, 3, 24, 0.9, null, 10);
    const casos = [
      // [nombre, marcador antes, quién, acierta, comentario esperado ('' = ninguno)]
      ['primer acierto', { puntos: [0, 0, 0] }, 0, true, ''],
      ['segundo acierto', { puntos: [100, 0, 0], racha: [1, 0, 0] }, 0, true, ''],
      ['tres seguidas', { puntos: [200, 0, 0], racha: [2, 0, 0] }, 0, true, 'racha3'],
      ['cuatro seguidas', { puntos: [350, 0, 0], racha: [3, 0, 0] }, 0, true, 'racha4'],
      ['cinco seguidas', { puntos: [500, 0, 0], racha: [4, 0, 0] }, 0, true, 'racha5'],
      ['siete seguidas', { puntos: [900, 800, 0], racha: [6, 0, 0] }, 0, true, 'racha_mas'],
      ['se acaba la racha', { puntos: [500, 0, 0], racha: [3, 0, 0] }, 0, false, 'finracha'],
      ['fallo sin racha', { puntos: [500, 0, 0], racha: [2, 0, 0] }, 0, false, ''],
      ['adelantamiento', { puntos: [200, 150, 0], racha: [0, 0, 0], marcas: [[200, 150, 0]] }, 1, true, 'lider'],
      ['el primero falla y le pasan', { puntos: [200, 150, 0], racha: [0, 0, 0], marcas: [] }, 0, false, 'lider'],
      ['se deshace el empate en cabeza', { puntos: [200, 200, 0], racha: [0, 0, 0], marcas: [] }, 1, true, 'lider'],
      ['remontada', { puntos: [400, 350, 0], racha: [0, 0, 0], marcas: [[400, 50, 0], [400, 150, 0], [400, 250, 0]] }, 1, true, 'remontada'],
      ['remontada vieja no cuenta', { puntos: [400, 350, 0], racha: [0, 0, 0], marcas: [[400, 200, 0], [400, 250, 0], [400, 300, 0], [400, 350, 0]] }, 1, true, 'lider'],
      ['empate en cabeza', { puntos: [200, 100, 0], racha: [0, 0, 0], marcas: [] }, 1, true, 'empate_cabeza'],
      ['empate a cero no es empate en cabeza', { puntos: [100, 0, 0], racha: [0, 0, 0], marcas: [] }, 0, false, ''],
      ['al principio no se comenta quién va primero', { puntos: [100, 50, 0], racha: [0, 0, 0], marcas: [] }, 1, true, ''],
      ['ni los empates del principio', { puntos: [100, 0, 0], racha: [0, 0, 0], marcas: [] }, 1, true, ''],
      ['números rojos', { puntos: [300, 0, 50], racha: [0, 0, 0], marcas: [] }, 2, false, 'rojos'],
      ['ya estaba en rojo', { puntos: [300, 0, -100], racha: [0, 0, 0], marcas: [] }, 2, false, ''],
      ['otro ya está en rojo', { puntos: [300, -100, 0], racha: [0, 0, 0], marcas: [] }, 2, false, ''],
      ['se escapa', { puntos: [450, 0, 0], racha: [0, 0, 0], marcas: [] }, 0, true, 'escapada'],
      ['ya se había escapado', { puntos: [600, 0, 0], racha: [0, 0, 0], marcas: [] }, 0, true, ''],
      ['dos bandos igual de lejos', { puntos: [450, 0, 300], racha: [0, 0, 0], marcas: [] }, 0, true, ''],
    ];
    for (const [nombre, antes, quien, acierta, esperado] of casos) {
      await espera(p, () => TSJuego.estado().armado === true, null, 60000);
      await pon(p, antes);
      const r = await ronda(p, quien, acierta, 400);   // (pulsa sin prisa: nada de «¡qué reflejos!»)
      comprueba((acierta ? CABEZAS.ok : CABEZAS.mal).test(r.cabeza), nombre + ': empieza por ' + r.cabeza);
      comprueba(esperado ? es(r.cola, esperado) : r.cola === '', nombre + ': dijo «' + r.despues.join(' ') + '» y esperaba ' + (esperado || 'nada'));
      await sigue(p);
    }
    // no repite el mismo comentario dos rondas seguidas: en vez de «nuevo líder» otra vez, la racha
    await espera(p, () => TSJuego.estado().armado === true, null, 60000);
    await pon(p, { puntos: [200, 150, 0], racha: [0, 0, 0], marcas: [] });
    let r = await ronda(p, 1, true, 400); comprueba(es(r.cola, 'lider'), 'líder (1): ' + r.cola); await sigue(p);
    await espera(p, () => TSJuego.estado().armado === true, null, 60000);
    await pon(p, { puntos: [200, 150, 0], racha: [2, 0, 0], marcas: [], limpio: false });   // el marcador vuelve atrás, pero lo comentado sigue apuntado
    await p.evaluate(() => { const pa = TSJuego.estado().partida; pa.jugadores[1].puntos = 250; pa.comentada = pa.i - 1; });
    r = await ronda(p, 0, true, 400); comprueba(es(r.cola, 'racha3'), 'tras «nuevo líder» no lo repite: ' + r.despues.join(' ')); await sigue(p);
    // tras comentar un cambio en cabeza, el empate de la ronda siguiente no se comenta; el de después, sí
    await espera(p, () => TSJuego.estado().armado === true, null, 60000);
    await pon(p, { puntos: [300, 250, 0], racha: [0, 0, 0], marcas: [] });
    r = await ronda(p, 1, true, 400); comprueba(es(r.cola, 'lider'), 'líder (2): ' + r.cola); await sigue(p);
    await espera(p, () => TSJuego.estado().armado === true, null, 60000);
    await pon(p, { puntos: [250, 350, 0], racha: [0, 0, 0], marcas: [], limpio: false });
    r = await ronda(p, 0, true, 400); comprueba(r.cola === '', 'empate justo después de un cambio de líder: ' + r.despues.join(' ')); await sigue(p);
    await espera(p, () => TSJuego.estado().armado === true, null, 60000);
    await pon(p, { puntos: [350, 350, 0], racha: [0, 0, 0], marcas: [], limpio: false });
    r = await ronda(p, 0, true, 400); comprueba(es(r.cola, 'lider'), 'líder dos rondas después: ' + r.despues.join(' ')); await sigue(p);
    // deshacer: vuelve todo a como estaba, también lo que llevaba comentado
    await espera(p, () => TSJuego.estado().armado === true, null, 60000);
    await pon(p, { puntos: [200, 0, 0], racha: [2, 0, 0], malas: [0, 2, 0], marcas: [[1, 2, 3]] });
    const foto = () => p.evaluate(() => { const pa = TSJuego.estado().partida; return JSON.stringify([pa.jugadores.map(j => [j.puntos, j.racha, j.malas, j.temas, j.aciertos, j.fallos]), pa.marcas, pa.comentario, pa.comentada, pa.sinPulsar]); });
    const f0 = await foto();
    r = await ronda(p, 0, true, 400); comprueba(es(r.cola, 'racha3'), 'racha antes de deshacer: ' + r.cola);
    comprueba(await foto() !== f0, 'no cambió nada');
    await clic(p, 'btn-deshacer');
    comprueba(await foto() === f0, 'deshacer no lo deja como estaba: ' + await foto() + ' · ' + f0);
    await dicho(p); await clic(p, 'btn-fallo');
    await espera(p, () => TSJuego.estado().fase === 'resultado' && window.__dicho.some(t => / r:/.test(' ' + t)));
    const e = await est(p); comprueba(e.partida.jugadores[0].malas === 1 && e.partida.jugadores[0].puntos === 100 && e.partida.jugadores[0].racha === 0, 'tras corregir: ' + JSON.stringify(e.partida.jugadores[0]));
    comprueba(x.errores.length === 0, 'errores: ' + x.errores.join(' | '));
  },

  // Los comentarios de poca monta (reflejos, prisas, ánimo): de vez en cuando y nunca dos rondas seguidas.
  async flojos(b) {
    const x = await abre(b, { vel: 6 }); const p = x.p;   // (más despacio: aquí importa lo que se tarda en pulsar)
    await empieza(p, 3, 24, 0.1);
    const listo = () => espera(p, () => TSJuego.estado().armado === true, null, 60000);
    await listo(); await pon(p, { puntos: [0, 0, 0] });
    let r = await ronda(p, 0, true); comprueba(es(r.cola, 'reflejos'), 'acierto rapidísimo: ' + r.despues.join(' ') + ' · ' + JSON.stringify((await est(p)).partida.jugadores[0])); await sigue(p);
    await listo();   // la ronda siguiente a un comentario, ninguno flojo
    r = await ronda(p, 0, true); comprueba(r.cola === '', 'dos rondas seguidas con comentario: ' + r.despues.join(' ')); await sigue(p);
    await listo(); await pon(p, { puntos: [300, 0, 0], racha: [0, 0, 0] });
    r = await ronda(p, 0, false); comprueba(es(r.cola, 'prisas'), 'fallo por correr: ' + r.despues.join(' ')); await sigue(p);
    await listo(); await pon(p, { puntos: [300, 0, 0], racha: [0, 0, 0] });
    r = await ronda(p, 0, false, 500); comprueba(r.cola === '', 'fallo sin prisas: ' + r.despues.join(' ')); await sigue(p);
    await listo(); await pon(p, { puntos: [300, 500, 0], racha: [0, 0, 0], malas: [0, 2, 0] });
    r = await ronda(p, 1, false, 500); comprueba(es(r.cola, 'animo'), 'tres fallos seguidos: ' + r.despues.join(' ')); await sigue(p);
    await listo(); await pon(p, { puntos: [300, 500, 0], racha: [0, 0, 0], malas: [0, 3, 0] });
    r = await ronda(p, 1, false, 500); comprueba(r.cola === '', 'cuatro fallos: ' + r.despues.join(' ')); await sigue(p);
    // con el azar en contra no salen
    await p.evaluate(() => { Math.random = () => 0.8; });
    await listo(); await pon(p, { puntos: [0, 0, 0] });
    r = await ronda(p, 0, true); comprueba(r.cola === '', 'flojo con el azar en contra: ' + r.despues.join(' ')); await sigue(p);
    await p.evaluate(() => { Math.random = () => 0.1; });
    // nadie pulsa: a la segunda seguida lo comenta; si alguien pulsa entre medias, se empieza a contar otra vez
    await listo(); await pon(p, { puntos: [0, 0, 0], sinPulsar: 0 });
    r = await ronda(p, null); comprueba(CABEZAS.nadie.test(r.cabeza) && r.cola === '', 'nadie pulsa (1): ' + r.despues.join(' ')); await sigue(p);
    await listo(); r = await ronda(p, null); comprueba(CABEZAS.nadie.test(r.cabeza) && es(r.cola, 'callados'), 'nadie pulsa (2): ' + r.despues.join(' ')); await sigue(p);
    await listo(); r = await ronda(p, null); comprueba(r.cola === '', 'nadie pulsa (3): ' + r.despues.join(' ')); await sigue(p);
    await listo(); r = await ronda(p, 2, true, 500); await sigue(p);
    await listo(); r = await ronda(p, null); comprueba(r.cola === '', 'nadie pulsa tras un acierto: ' + r.despues.join(' ')); await sigue(p);
    // duelo y reto: lo suyo
    await listo(); await pon(p, { puntos: [0, 0, 0], tipo: { tipo: 'duelo', a: 0, b: 1 } });
    r = await ronda(p, 0, true, 500); comprueba(es(r.cabeza, 'duelo_ok'), 'duelo ganado: ' + r.despues.join(' ')); await sigue(p);
    await listo(); await pon(p, { puntos: [0, 0, 0], tipo: { tipo: 'reto', j: 2 } });
    r = await ronda(p, 2, true, 500); comprueba(es(r.cabeza, 'reto_ok'), 'reto superado: ' + r.despues.join(' ')); await sigue(p);
    await listo(); await pon(p, { puntos: [0, 0, 500], tipo: { tipo: 'reto', j: 2 } });
    r = await ronda(p, 2, false, 500); comprueba(es(r.cabeza, 'reto_mal'), 'reto fallido: ' + r.despues.join(' ')); await sigue(p);
    comprueba(x.errores.length === 0, 'errores: ' + x.errores.join(' | '));
  },

  // Una partida entera de diez preguntas: mitad de la partida, final apretado y premios nuevos.
  async partida(b) {
    const x = await abre(b, { vel: 10 }); const p = x.p;
    await empieza(p, 3, 10, 0.9, ['cultura']);
    const jugadas = [[0, true], [0, true], [0, true], [1, true], [0, false], [1, true], [1, true], [0, true], [2, false], [1, true]];
    const colas = ['', '', 'racha3', '', 'finracha', '', 'remontada', 'empate_cabeza', 'rojos', 'lider'];
    for (let k = 0; k < 10; k++) {
      const r = await ronda(p, jugadas[k][0], jugadas[k][1], 400);
      comprueba(colas[k] ? es(r.cola, colas[k]) : r.cola === '', 'ronda ' + k + ': dijo «' + r.despues.join(' ') + '» y esperaba ' + (colas[k] || 'nada'));
      const mitad = r.antes.filter(t => /f:mitad_\d/.test(t)).length, ultima = r.antes.filter(t => /^f:ultima f:apretado_\d /.test(t)).length;
      comprueba(mitad === (k === 5 ? 1 : 0), 'mitad de la partida en la ronda ' + k + ': ' + r.antes.join(' | '));
      comprueba(ultima === (k === 9 ? 1 : 0), 'final apretado en la ronda ' + k + ': ' + r.antes.join(' | '));
      if (k === 5) comprueba(/^f:mitad_\d f:cat_/.test(r.antes.filter(t => /mitad/.test(t))[0]), 'la mitad se dice antes del tema: ' + r.antes.join(' | '));
      await sigue(p);
    }
    await espera(p, () => TSJuego.estado().pantalla === 'p-final', null, 60000);
    const e = await est(p);
    comprueba(e.partida.jugadores.map(j => j.puntos).join() === '350,500,-100', 'marcador: ' + e.partida.jugadores.map(j => j.puntos));
    comprueba(JSON.stringify(e.partida.jugadores.map(j => j.temas)) === '[{"cultura":4},{"cultura":4},{}]', 'aciertos por tema: ' + JSON.stringify(e.partida.jugadores.map(j => j.temas)));
    const premios = await p.evaluate(() => TSJuego.premios());
    comprueba(premios.map(x => x.id + ':' + x.js.join('+')).join().replace(/^rapido:[\d+]+,/, '') === 'racha:1,experto:0+1,nervioso:0,prudente:2,fallon:0+2', 'premios: ' + premios.map(x => x.id + ':' + x.js.join('+')).join());
    const exp = premios.find(x => x.id === 'experto'), ner = premios.find(x => x.id === 'nervioso'), pru = premios.find(x => x.id === 'prudente');
    comprueba(exp.titulo === 'Especialista en Cultura General' && exp.detalle === '4 aciertos en este tema' && exp.voz === 'premio_experto_cultura' && ner.titulo === 'Pulsador nervioso' && ner.detalle === '5 respuestas' && pru.titulo === 'Quien menos se arriesga' && pru.detalle === 'solo 1 respuesta', 'textos: ' + JSON.stringify([exp, ner, pru]));
    await espera(p, n => document.querySelectorAll('#premios > li:not([hidden])').length === n, premios.length, 90000);
    await espera(p, n => window.__dicho.filter(t => /f:premio_/.test(t)).length === n, premios.length, 30000);
    const fin = await dicho(p);
    comprueba(fin.includes('f:premio_experto_cultura f:color_amarillo f:color_verde') && fin.includes('f:premio_nervioso f:color_amarillo') && fin.includes('f:premio_prudente f:color_azul') && fin[fin.length - 1] === 'f:premio_fallon f:color_amarillo f:color_azul', 'lo que dijo en los premios: ' + fin.join(' | '));
    const caja = await p.evaluate(() => ({ desborde: document.documentElement.scrollWidth > innerWidth + 1, filas: [...document.querySelectorAll('#premios > li')].map(li => { const c = li.getBoundingClientRect(); return [li.id, Math.round(c.left), Math.round(c.right), Math.round(c.height), li.querySelector('.premio-titulo').scrollWidth > li.querySelector('.premio-titulo').clientWidth + 1]; }), ancho: innerWidth }));
    comprueba(!caja.desborde && caja.filas.every(f => f[1] >= 0 && f[2] <= caja.ancho && f[3] >= 40 && f[3] < 130 && !f[4]), 'caja de premios: ' + JSON.stringify(caja));
    if (process.env.TS_CAP) { await p.evaluate(() => document.getElementById('premios').scrollIntoView({ block: 'end' })); await p.screenshot({ path: 'cap/premios_nuevos.png' }); }
    comprueba(x.errores.length === 0, 'errores: ' + x.errores.join(' | '));
  },

  // Música de tensión en las cuentas atrás (no al votar ni con una canción sonando) y redoble antes de la respuesta.
  async musica(b) {
    const x = await abre(b, { vel: 3 }); const p = x.p;
    await p.evaluate(() => {
      window.__son = [];
      const t = TSSonido.tension, e = t.empezar, pa = t.parar, r = TSSonido.fx.redoble;
      t.empezar = function (s) { const ok = e.call(t, s); window.__son.push('tension ' + s + ' ' + ok); return ok; };
      TSSonido.fx.redoble = function () { const ms = r.call(TSSonido.fx); window.__son.push('redoble ' + ms); return ms; };
    });
    const son = () => p.evaluate(() => window.__son.splice(0).join(' | '));
    const suena = () => p.evaluate(() => TSSonido.tension.sonando());
    const velada = () => p.evaluate(() => document.getElementById('juez-respuesta').classList.contains('velada'));
    await prepara(p, 3, 10, 'mixto'); await temas(p, ['cultura', 'ciencia', 'musica']);
    await clic(p, 'btn-empezar');
    await espera(p, () => TSJuego.estado().fase === 'entrada');
    // rondas: 0 y 1 normales, 2 con melodía, 3 reto con votación
    await p.evaluate(() => {
      const pa = TSJuego.estado().partida, banco = id => TS_PREGUNTAS.filter(q => q.c === id && (id !== 'musica' || q.m))[0].id;
      pa.rondas.forEach(r => { r.tipo = 'normal'; delete r.a; delete r.b; delete r.j; delete r.op; });
      pa.rondas[0].q = banco('cultura'); pa.rondas[1].q = banco('ciencia'); pa.rondas[2].q = banco('musica');
      const otras = TS_PREGUNTAS.filter(q => q.c === 'cultura').slice(1, 4).map(q => q.id);
      pa.rondas[3] = { tipo: 'reto', j: 1, q: otras[0], op: otras };
    });
    await clic(p, 'btn-saltar');
    const armado = () => espera(p, () => TSJuego.estado().armado === true, null, 60000);

    // 0) normal: música en la cuenta de pulsar (15 s) y en la de responder (10 s)
    await armado(); await espera(p, () => window.__son.length > 0, null, 20000);
    comprueba(await son() === 'tension 15 true' && await suena(), 'cuenta de pulsar sin música');
    // la pausa la detiene (con todo el sonido) y al volver sigue
    await clic(p, 'btn-pausa'); comprueba(await p.evaluate(() => TSSonido.tension.sonando()), 'la pausa tira la música'); await clic(p, 'btn-reanudar');
    comprueba(await suena(), 'tras la pausa no sigue');
    await pulsa(p, 0);
    comprueba(!(await suena()), 'sigue sonando mientras el presentador dice quién ha pulsado');
    await espera(p, () => window.__son.length > 0, null, 20000);
    comprueba(await son() === 'tension 10 true' && await suena(), 'cuenta de responder sin música');
    await clic(p, 'btn-ver');
    comprueba(!(await suena()) && await son() === 'redoble 900', 'al ver la respuesta: música parada y redoble');
    let e = await est(p); comprueba(e.fase === 'juzgando', 'fase con el redoble: ' + e.fase);
    comprueba(await velada() && await p.evaluate(() => !document.getElementById('btn-acierto').hidden && !document.getElementById('btn-fallo').hidden && !document.getElementById('juez-respuesta').hidden), 'la respuesta no espera velada al golpe, o faltan los botones');
    await espera(p, () => !document.getElementById('juez-respuesta').classList.contains('velada'), null, 5000);
    await clic(p, 'btn-acierto'); await clic(p, 'btn-siguiente');

    // 1) el juez no espera al golpe: marca antes y el redoble se corta; al deshacer, la respuesta se ve ya
    await armado(); await pulsa(p, 1); await espera(p, () => TSJuego.estado().fase === 'respondiendo' && TSSonido.tension.sonando(), null, 20000);
    await clic(p, 'btn-ver'); comprueba(await velada(), 'velada (2)');
    await clic(p, 'btn-fallo'); e = await est(p); comprueba(e.fase === 'resultado' && e.partida.jugadores[1].puntos === -100, 'marcar antes del golpe: ' + e.fase);
    await clic(p, 'btn-deshacer');
    comprueba(!(await velada()) && await p.evaluate(() => !document.getElementById('juez-respuesta').hidden), 'al deshacer la respuesta sale velada');
    await dormirJuego(600); comprueba(!(await velada()) && (await est(p)).fase === 'juzgando', 'el golpe del redoble cortado hizo algo');
    await clic(p, 'btn-acierto'); await son(); await clic(p, 'btn-siguiente');

    // 2) melodía: mientras suena no hay música de fondo; al responder, sí
    await armado(); await dormirJuego(1500);
    comprueba(await son() === '' && !(await suena()), 'música de tensión encima de la melodía');
    await pulsa(p, 2); await espera(p, () => window.__son.length > 0, null, 20000);
    comprueba(await son() === 'tension 10 true', 'cuenta de responder tras la melodía');
    // se quitan los efectos en la pausa: la música se calla y ya no hay redoble ni espera
    await clic(p, 'btn-pausa'); await clic(p, 'int-efectos'); comprueba(!(await suena()), 'sin efectos sigue la música'); await clic(p, 'btn-reanudar');
    await clic(p, 'btn-ver');
    comprueba(await son() === 'redoble 0' && !(await velada()), 'sin efectos hay redoble o se vela la respuesta');
    await clic(p, 'btn-acierto'); await clic(p, 'btn-siguiente');
    await espera(p, () => TSJuego.estado().fase === 'votando');
    await clic(p, 'btn-pausa'); await clic(p, 'int-efectos'); await clic(p, 'btn-reanudar');

    // 3) votación del reto: su cuenta atrás va sin música; la del reto, con ella
    await espera(p, () => document.getElementById('panel-estado').classList.contains('cuenta'), null, 30000);
    comprueba(await son() === '' && !(await suena()), 'música al votar');
    await espera(p, () => TSJuego.estado().fase !== 'votando', null, 60000);
    await armado(); await espera(p, () => window.__son.length > 0, null, 20000);
    comprueba(await son() === 'tension 15 true', 'cuenta del reto sin música');
    // se acaba el tiempo: la música termina con la cuenta
    await espera(p, () => TSJuego.estado().fase === 'resultado', null, 60000);
    comprueba(!(await suena()), 'la música sigue tras agotarse el tiempo');
    comprueba(x.errores.length === 0, 'errores: ' + x.errores.join(' | '));
  },

  // Reglas de los premios nuevos, con los marcadores puestos a mano.
  async premios(b) {
    const x = await abre(b, { vel: 12 }); const p = x.p;
    await empieza(p, 4, 10, 0.9);
    await espera(p, () => TSJuego.estado().armado === true, null, 60000);
    const con = datos => p.evaluate(datos => {
      const js = TSJuego.estado().partida.jugadores;
      js.forEach((j, k) => Object.assign(j, { mejor: 0, fallos: 0, aciertos: 0, pulsos: 0, msPulso: 0, temas: {} }, datos[k]));
      return TSJuego.premios().map(x => x.id + ':' + x.js.join('+') + (x.tema ? '@' + x.tema : '')).join();
    }, datos);
    const j = (aciertos, fallos, temas, mas) => Object.assign({ aciertos, fallos, temas: temas || {} }, mas);
    comprueba(await con([{}, {}, {}, {}]) === '', 'sin haber jugado');
    // especialista
    comprueba(await con([j(2, 0, { cine: 1, ciencia: 1 }), j(1, 0, { cine: 1 }), {}, {}]) === '', 'un acierto por tema no da especialista: ' + await con([j(2, 0, { cine: 1, ciencia: 1 }), j(1, 0, { cine: 1 }), {}, {}]));
    let r = await con([j(2, 0, { ciencia: 2 }), j(1, 0, { historia: 1 }), {}, {}]); comprueba(r === 'experto:0@ciencia', 'especialista: ' + r);
    r = await con([j(3, 0, { ciencia: 3 }), j(4, 0, { historia: 4 }), {}, {}]); comprueba(r.includes('experto:1@historia'), 'gana el tema con más aciertos: ' + r);
    r = await con([j(3, 0, { ciencia: 3 }), j(3, 0, { ciencia: 3 }), j(3, 0, { historia: 3 }), {}]); comprueba(r.includes('experto:2@historia'), 'a igualdad, el tema con un solo especialista: ' + r);
    r = await con([j(2, 0, { ciencia: 2 }), j(2, 0, { ciencia: 2 }), j(2, 0, { ciencia: 2 }), j(2, 0, { ciencia: 2 })]); comprueba(!r.includes('experto'), 'especialista que comparten todos: ' + r);
    // pulsador nervioso y quien menos se arriesga
    r = await con([j(1, 1), j(1, 0), j(0, 1), {}]); comprueba(!/nervioso|prudente/.test(r), 'con dos respuestas no hay nervioso: ' + r);
    r = await con([j(2, 3), j(2, 1), j(1, 0), j(3, 0)]); comprueba(r.includes('nervioso:0') && r.includes('prudente:2'), 'nervioso y prudente: ' + r);
    r = await con([j(2, 2), j(2, 1), j(2, 1), j(2, 1)]); comprueba(r.includes('nervioso:0') && !r.includes('prudente'), 'prudente con una sola respuesta de diferencia: ' + r);
    r = await con([j(2, 2), j(2, 2), j(0, 0), j(0, 0)]); comprueba(!/nervioso|prudente/.test(r), 'compartidos por dos de cuatro: ' + r);
    r = await con([j(2, 2), j(2, 1), j(1, 1), j(0, 0)]); comprueba(r.includes('nervioso:0') && r.includes('prudente:3'), 'uno y uno: ' + r);
    const det = await p.evaluate(() => TSJuego.premios().filter(x => x.id === 'prudente' || x.id === 'nervioso').map(x => x.detalle).join());
    comprueba(det === '4 respuestas,ninguna respuesta', 'detalles: ' + det);
    // la mejor puntería: con tres respuestas como mínimo, la mitad acertadas y solo si hay pocos premios
    r = await con([j(3, 0), j(1, 1), {}, {}]); comprueba(r === 'nervioso:0,punteria:0,fallon:1', 'puntería: ' + r);
    r = await con([j(1, 2), j(2, 0), {}, {}]); comprueba(!r.includes('punteria'), 'puntería por debajo de la mitad o con dos respuestas: ' + r);
    r = await con([j(3, 1, { ciencia: 3 }, { mejor: 3, pulsos: 2, msPulso: 500 }), j(2, 3, {}, { pulsos: 2, msPulso: 4000 }), j(1, 1), j(0, 0)]);
    comprueba(r === 'rapido:0,racha:0,experto:0@ciencia,nervioso:1,prudente:3,fallon:1', 'con muchos premios no entra la puntería: ' + r);
    const d2 = await p.evaluate(() => { const js = TSJuego.estado().partida.jugadores; js.forEach((j, k) => Object.assign(j, { mejor: 0, pulsos: 0, msPulso: 0, temas: {}, aciertos: k === 0 ? 2 : 0, fallos: k === 0 ? 1 : (k === 1 ? 2 : 0) })); return TSJuego.premios().filter(x => x.id === 'punteria').map(x => x.titulo + '/' + x.detalle).join(); });
    comprueba(d2 === 'La mejor puntería/67 % de respuestas acertadas', 'detalle de la puntería: ' + d2);
    comprueba(x.errores.length === 0, 'errores: ' + x.errores.join(' | '));
  },
};

(async () => {
  if (!pruebas[cual]) { console.error('Prueba desconocida: ' + cual); process.exit(2); }
  const b = await navegador();
  await pruebas[cual](b);
  console.log('OK chispa ' + cual);
  await b.close();
})().catch(e => { console.error('FALLO chispa', cual, e.message.split('\n').slice(0, 3).join(' '), (e.stack.match(/chispa\.js:\d+/g) || []).join(' ')); process.exit(1); });
