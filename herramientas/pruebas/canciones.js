// Tema «Canciones»: suena el fragmento que se pide a Apple Music. Aquí Apple es de mentira (ver
// comun.js): se comprueba la ronda completa y lo que pasa cuando la canción no se puede poner.
//   node canciones.js <solo|artista|bandas|tambien|caida|sin|sincors|bloqueo|audiocaido|sala>
//   node canciones.js real [artista]   lo mismo que «solo», en corto, pero con Apple de verdad
const { navegador, abrir, est, espera, pulsa, clic, prepara, comprueba } = require('./comun');
const cual = process.argv[2] || 'solo';
const dormir = ms => new Promise(r => setTimeout(r, ms));
const espiar = p => p.evaluate(() => {
  window.__dicho = []; const o = TSSonido.decir;
  TSSonido.decir = function (c, f) { window.__dicho.push(c.join(' ')); return o.call(TSSonido, c, f); };
  window.__avisos = 0; const l = TSSonido.fx.listo; TSSonido.fx.listo = () => { window.__avisos++; return l(); };
});
const dicho = p => p.evaluate(() => window.__dicho.slice());
const temas = (p, cats) => p.evaluate(cats => { TS_CATEGORIAS.forEach(c => { const b = document.getElementById('cat-' + c.id); if ((b.getAttribute('aria-pressed') === 'true') !== cats.includes(c.id)) b.click(); }); }, cats);
const texto = (p, id) => p.evaluate(id => document.getElementById(id).textContent, id);
const estadoEs = (p, t, ms) => espera(p, t => document.getElementById('panel-estado').textContent === t, t, ms);
// Lo que se ve y se oye de la canción en este momento.
const foto = p => p.evaluate(() => {
  const e = TSJuego.estado(), r = e.partida.rondas[e.partida.i], q = TS_PREGUNTAS.find(x => x.id === r.q), g = id => document.getElementById(id);
  return { fase: e.fase, armado: e.armado, quien: e.quien, i: e.partida.i, q: q.id, c: q.c, ap: q.ap || null, r: q.r, tipo: r.tipo, c9: TSCanciones.estado(),
    estado: g('panel-estado').textContent, rotulo: g('panel-rotulo').textContent, panel: !g('panel-melodia').hidden, sonando: g('panel-melodia').classList.contains('sonando'),
    texto: g('panel-texto').hidden ? null : g('panel-texto').textContent, repetir: !g('btn-repetir').hidden, releer: !g('btn-releer').hidden,
    titulo: g('res-titulo').textContent, respuesta: g('res-respuesta').textContent, apple: g('res-apple').hidden ? null : g('res-apple').getAttribute('href'),
    zona: ['pulsadores', 'juez', 'resultado'].filter(z => !g('zona-' + z).hidden).join(), usadas: JSON.parse(localStorage.getItem('tesuena.usadas.v1') || '[]') };
});
// Deja todas las rondas para todos y, si se pide, cambia las preguntas de algunas. De las canciones
// se pregunta el título, salvo en las rondas «cancion-artista», en las que se pregunta quién la canta.
const allanar = (p, cambios) => p.evaluate(cambios => {
  const pa = TSJuego.estado().partida;
  pa.rondas.forEach(r => { r.tipo = 'normal'; delete r.a; delete r.b; delete r.j; delete r.op; r.art = false; });
  const ya = new Set(pa.rondas.map(r => r.q));
  Object.entries(cambios || {}).forEach(([k, que]) => {
    const q = TS_PREGUNTAS.find(q => !ya.has(q.id) && (que.startsWith('cancion') ? q.c === 'canciones' : que === 'banda' ? q.c === 'bandas' : q.c === que && !q.m));
    ya.add(q.id);
    pa.rondas[k] = que === 'cancion-reto' ? { tipo: 'reto', j: 0, q: q.id, art: false } : { tipo: 'normal', q: q.id, art: que === 'cancion-artista' };
  });
  return pa.rondas.map(r => r.q);
}, cambios || {});
const empezar = async (p, cambios) => {
  await clic(p, 'btn-empezar');
  await espera(p, () => TSJuego.estado().fase === 'entrada');
  const plan = await allanar(p, cambios);
  await clic(p, 'btn-saltar');
  return plan;
};
const nCanciones = p => p.evaluate(() => TS_PREGUNTAS.filter(q => q.c === 'canciones').length);
const sinErrores = (x, donde) => comprueba(x.errores.length === 0, 'errores' + (donde ? ' en ' + donde : '') + ': ' + x.errores.join(' | '));

const pruebas = {
  // Una partida solo de canciones, de principio a fin de la ronda.
  async solo(b) {
    const x = await abrir(b, { vel: 6, apple: { lento: 250, audioLento: 1200 } }); const p = x.p;
    await espiar(p);
    const total = await nCanciones(p); comprueba(total >= 150, 'hay pocas canciones: ' + total);
    comprueba(await p.evaluate(() => TS_CATEGORIAS[1].id === 'canciones' && TS_PREGUNTAS.filter(q => q.c === 'canciones').every(q => q.ar && !q.m && Number.isInteger(q.ap) && q.ap > 0 && q.s === 0 && /, de |, la canción de /.test(q.r))), 'fichas de las canciones');
    comprueba(await p.evaluate(() => { const v = TS_PREGUNTAS.filter(q => q.ap).map(q => q.ap); return new Set(v).size === v.length; }), 'pistas repetidas');
    await clic(p, 'btn-ayuda'); comprueba(await p.isVisible('#ayuda-canciones'), 'la ayuda no habla de las canciones'); await clic(p, 'btn-ayuda-cerrar');
    await prepara(p, 3, 10, 'mixto');
    comprueba(await p.getAttribute('#cat-canciones', 'aria-pressed') === 'true', 'el tema nuevo no viene marcado');
    await temas(p, ['canciones']);
    await clic(p, 'nivel-3');   // en «Difícil» entran las medias y las difíciles del tema
    const deNivel = await p.evaluate(() => TS_PREGUNTAS.filter(q => q.c === 'canciones' && q.n >= 2).length);
    comprueba(deNivel >= 100 && deNivel < total && (await texto(p, 'ajustes-aviso')) === deNivel + ' preguntas disponibles', 'aviso de ajustes: ' + await texto(p, 'ajustes-aviso') + ' y son ' + deNivel + ' de ' + total);
    const plan = await empezar(p);
    comprueba(plan.length === 10 && plan.every(id => id.startsWith('canciones_')), 'plan: ' + plan);

    // 1) mientras se carga no se puede pulsar; cuando suena, sí, y sin aviso encima de la música
    await estadoEs(p, 'Cargando la canción…');
    let f = await foto(p);
    comprueba(f.fase === 'leyendo' && !f.armado && f.panel && f.texto === null && !f.sonando && f.rotulo === 'Canciones · ¿Qué canción suena?' && !f.releer && f.repetir, 'mientras carga: ' + JSON.stringify(f));
    await pulsa(p, 0); f = await foto(p); comprueba(f.fase === 'leyendo' && f.quien === null, 'se pudo pulsar mientras cargaba');
    await estadoEs(p, 'Suena la canción');
    f = await foto(p);
    comprueba(f.armado && f.sonando && f.c9.pista === f.ap && f.c9.empezada && !f.c9.enPausa, 'al sonar: ' + JSON.stringify(f));
    comprueba(await p.evaluate(() => window.__avisos) === 0, 'sonó el aviso encima de la canción');
    let d = await dicho(p); comprueba(d.some(t => t === 'f:cat_canciones') && !d.some(t => /escucha_melodia|p:canciones/.test(t)), 'anuncio: ' + d.join(' / '));
    // una sola consulta a Apple, con las diez de la partida y las seis de reserva
    comprueba(x.apple.length === 1 && x.apple[0].ids.length === 16 && new Set(x.apple[0].ids).size === 16 && x.apple[0].pais === 'es' && !x.apple[0].guion && x.apple[0].ruta === '/lookup', 'consulta: ' + JSON.stringify(x.apple));
    comprueba(f.usadas.includes(f.q), 'la canción no quedó como vista');
    // al pulsar se calla
    await pulsa(p, 1); f = await foto(p);
    comprueba(f.fase === 'respondiendo' && f.quien === 1 && f.c9.pista === null && f.c9.enPausa, 'al pulsar: ' + JSON.stringify(f));
    await clic(p, 'btn-ver'); await clic(p, 'btn-acierto');
    f = await foto(p);
    comprueba(f.fase === 'resultado' && f.titulo === '¡Correcto!' && f.respuesta === f.r && f.apple === 'https://music.apple.com/es/album/prueba/1?i=' + f.ap && f.zona === 'resultado', 'resultado: ' + JSON.stringify(f));
    comprueba(await p.evaluate(() => { const a = document.getElementById('res-apple'); return a.target === '_blank' && /noopener/.test(a.rel) && a.getBoundingClientRect().width > 40; }), 'enlace de Apple');
    await espera(p, q => window.__dicho.some(t => /^f:(correcto|ok_\d) /.test(t) && t.includes('r:' + q)), f.q);
    let e = await est(p); comprueba(e.partida.jugadores[1].puntos === 100 && e.partida.jugadores[1].pulsos === 0, 'puntos o rapidez: ' + JSON.stringify(e.partida.jugadores[1]));

    // 2) si nadie pulsa, la canción acaba y empieza la cuenta; «Oír otra vez» la repite desde el principio
    await clic(p, 'btn-siguiente');
    await estadoEs(p, 'Suena la canción');
    await espera(p, () => TSJuego.estado().fase === 'abierta', null, 20000);
    f = await foto(p); comprueba(f.armado && !f.sonando && f.c9.pista === null && /^1[0-5]$/.test(f.estado), 'al acabar la canción: ' + JSON.stringify(f));
    await clic(p, 'btn-repetir');
    await estadoEs(p, 'Suena la canción');
    f = await foto(p); comprueba(f.fase === 'leyendo' && f.armado && f.c9.empezada && f.c9.segundo < 4, 'al repetir: ' + JSON.stringify(f));
    // 3) la pausa la calla y al volver sigue por donde iba
    await clic(p, 'btn-pausa');
    f = await foto(p); const s1 = f.c9.segundo;
    comprueba(f.c9.pausada && f.c9.enPausa, 'en pausa sigue sonando: ' + JSON.stringify(f.c9));
    await dormir(400); f = await foto(p); comprueba(Math.abs(f.c9.segundo - s1) < 0.05, 'la canción avanzó en pausa');
    await clic(p, 'btn-reanudar');
    await espera(p, s => { const c = TSCanciones.estado(); return !c.enPausa && c.segundo > s + 0.3; }, s1);
    f = await foto(p); comprueba(f.fase === 'leyendo' && f.estado === 'Suena la canción' && !f.c9.pausada, 'tras la pausa: ' + JSON.stringify(f));
    await espera(p, () => TSJuego.estado().fase === 'resultado', null, 30000);
    f = await foto(p); comprueba(f.titulo === 'Nadie ha pulsado' && f.respuesta === f.r && f.apple, 'nadie pulsó: ' + JSON.stringify(f));
    await espera(p, q => window.__dicho.some(t => /^f:(nadie_pulso|nadie_\d) r:/.test(t) && t.split(' ')[1] === 'r:' + q), f.q);

    // 4) fallo, y la siguiente con el teclado
    await clic(p, 'btn-siguiente'); await estadoEs(p, 'Suena la canción');
    await pulsa(p, 2); await clic(p, 'btn-ver'); await clic(p, 'btn-fallo');
    f = await foto(p); comprueba(f.titulo === 'Incorrecto' && (await est(p)).partida.jugadores[2].puntos === -100, 'fallo: ' + f.titulo);
    await clic(p, 'btn-siguiente'); await estadoEs(p, 'Suena la canción');
    await p.keyboard.press('1'); f = await foto(p); comprueba(f.fase === 'respondiendo' && f.quien === 0 && f.c9.enPausa, 'tecla 1: ' + JSON.stringify(f));
    comprueba(x.apple.length === 1, 'consultas de más a Apple: ' + x.apple.length);

    // 5) al recargar la página y continuar, la canción vuelve a sonar
    await clic(p, 'btn-ver'); await clic(p, 'btn-acierto'); await clic(p, 'btn-siguiente'); await estadoEs(p, 'Suena la canción');
    const antes = await foto(p);
    await p.reload(); await espera(p, () => window.TSJuego && document.querySelector('.pantalla.activa'));
    await clic(p, 'btn-continuar');
    await estadoEs(p, 'Suena la canción');
    f = await foto(p); comprueba(f.q === antes.q && f.i === antes.i && f.armado && f.c9.pista === f.ap, 'al continuar: ' + JSON.stringify(f));
    comprueba(x.apple.length === 2 && x.apple[1].ids.includes(f.ap), 'consulta al continuar: ' + JSON.stringify(x.apple.slice(1)));
    // salir a la portada la calla
    await clic(p, 'btn-pausa'); await clic(p, 'btn-salir'); await clic(p, 'dialogo-si').catch(() => {});
    await espera(p, () => TSJuego.estado().pantalla === 'p-portada');
    comprueba((await p.evaluate(() => TSCanciones.estado())).pista === null, 'la canción sigue al salir');
    sinErrores(x);
  },

  // A veces se pregunta quién canta la canción en vez de cómo se llama.
  async artista(b) {
    const x = await abrir(b, { vel: 6 }); const p = x.p;
    await espiar(p);
    comprueba(await p.evaluate(() => TS_PREGUNTAS.filter(q => q.c === 'canciones').every(q => q.ar && q.r.endsWith(', de ' + q.ar) && q.r.length > q.ar.length + 5)), 'canciones sin artista aparte');
    const esperada = id => p.evaluate(id => { const q = TS_PREGUNTAS.find(q => q.id === id); return q.ar + ' («' + q.r.slice(0, -(', de ' + q.ar).length) + '»)'; }, id);
    await clic(p, 'btn-ayuda'); comprueba(/quién la canta/.test(await texto(p, 'ayuda-canciones')), 'la ayuda no lo cuenta'); await clic(p, 'btn-ayuda-cerrar');
    await prepara(p, 3, 10, 'mixto'); await temas(p, ['canciones']);
    const plan = await empezar(p, { 0: 'cancion-artista' });
    await estadoEs(p, 'Suena la canción', 20000);
    let f = await foto(p);
    comprueba(f.rotulo === 'Canciones · ¿Quién la canta?' && f.armado && f.texto === null && f.q === plan[0], 'rótulo: ' + JSON.stringify(f));
    let d = await dicho(p); comprueba(d.some(t => t === 'f:cat_canciones_quien') && !d.some(t => t === 'f:cat_canciones'), 'anuncio: ' + d.join(' / '));
    await pulsa(p, 1); await clic(p, 'btn-ver');
    const r0 = await esperada(plan[0]);
    comprueba((await texto(p, 'juez-respuesta-texto')) === r0, 'para el juez: ' + await texto(p, 'juez-respuesta-texto'));
    await clic(p, 'btn-acierto');
    f = await foto(p); comprueba(f.respuesta === r0 && f.respuesta !== f.r && f.apple, 'resultado: ' + JSON.stringify(f));
    // la siguiente pregunta por el título, como siempre
    await clic(p, 'btn-siguiente'); await estadoEs(p, 'Suena la canción', 20000);
    f = await foto(p); comprueba(f.rotulo === 'Canciones · ¿Qué canción suena?', 'segunda: ' + f.rotulo);
    d = await dicho(p); comprueba(d.some(t => t === 'f:cat_canciones'), 'anuncio de la segunda: ' + d.join(' / '));
    await pulsa(p, 0); await clic(p, 'btn-ver');
    comprueba((await texto(p, 'juez-respuesta-texto')) === f.r, 'para el juez, por título: ' + await texto(p, 'juez-respuesta-texto'));
    await clic(p, 'btn-acierto');
    f = await foto(p); comprueba(f.respuesta === f.r, 'respuesta por título: ' + JSON.stringify(f));
    // si no está decidido, se sortea al empezar la ronda y queda apuntado en la partida
    await p.evaluate(() => { const pa = TSJuego.estado().partida; delete pa.rondas[2].art; pa.rondas[3].art = true; });
    await clic(p, 'btn-siguiente'); await estadoEs(p, 'Suena la canción', 20000);
    const art = await p.evaluate(() => TSJuego.estado().partida.rondas[2].art);
    f = await foto(p);
    comprueba(typeof art === 'boolean' && f.rotulo === 'Canciones · ' + (art ? '¿Quién la canta?' : '¿Qué canción suena?'), 'sorteo: ' + art + ' ' + f.rotulo);
    comprueba(JSON.parse(await p.evaluate(() => localStorage.getItem('tesuena.partida.v1'))).rondas[2].art === art, 'el sorteo no se guardó');
    // al recargar a media ronda se pregunta lo mismo
    await pulsa(p, 2); await clic(p, 'btn-ver'); await clic(p, 'btn-acierto'); await clic(p, 'btn-siguiente');
    await estadoEs(p, 'Suena la canción', 20000);
    f = await foto(p); comprueba(f.i === 3 && f.rotulo === 'Canciones · ¿Quién la canta?', 'cuarta: ' + JSON.stringify(f));
    await p.reload(); await espera(p, () => window.TSJuego && document.querySelector('.pantalla.activa'));
    await clic(p, 'btn-continuar'); await estadoEs(p, 'Suena la canción', 20000);
    f = await foto(p);
    comprueba(f.i === 3 && f.rotulo === 'Canciones · ¿Quién la canta?' && await p.evaluate(() => TSJuego.estado().partida.rondas[3].art === true), 'tras recargar: ' + JSON.stringify(f));
    sinErrores(x);
  },

  // Bandas sonoras: suena la música y se pregunta de qué película o serie es. Nunca por el artista.
  async bandas(b) {
    const x = await abrir(b, { vel: 6, apple: { lento: 250, audioLento: 1200 } }); const p = x.p;
    await espiar(p);
    const n = await p.evaluate(() => {
      const v = TS_PREGUNTAS.filter(q => q.c === 'bandas');
      return { total: v.length, bien: TS_CATEGORIAS[2].id === 'bandas' && TS_CATEGORIAS[2].nombre === 'Bandas Sonoras' && v.every(q => Number.isInteger(q.ap) && q.ap > 0 && !q.ar && !q.m && q.s === 0 && q.p === '¿De qué película o serie es?' && q.r.length > 1),
        familiar: v.filter(q => q.n === 1).length };
    });
    comprueba(n.total >= 60 && n.bien && n.familiar >= 20, 'fichas de las bandas sonoras: ' + JSON.stringify(n));
    await prepara(p, 3, 10, 'mixto');
    comprueba(await p.getAttribute('#cat-bandas', 'aria-pressed') === 'true', 'el tema nuevo no viene marcado');
    await temas(p, ['bandas']);
    await clic(p, 'nivel-3');   // en «Difícil» entran las medias y las difíciles del tema
    const deNivel = await p.evaluate(() => TS_PREGUNTAS.filter(q => q.c === 'bandas' && q.n >= 2).length);
    comprueba(deNivel >= 60 && deNivel < n.total && (await texto(p, 'ajustes-aviso')) === deNivel + ' preguntas disponibles', 'aviso de ajustes: ' + await texto(p, 'ajustes-aviso') + ' y son ' + deNivel + ' de ' + n.total);
    const plan = await empezar(p);
    comprueba(plan.length === 10 && plan.every(id => id.startsWith('bandas_')), 'plan: ' + plan);
    await estadoEs(p, 'Cargando la música…');
    await estadoEs(p, 'Suena la música', 20000);
    let f = await foto(p);
    comprueba(f.rotulo === 'Bandas Sonoras · ¿De qué película o serie es?' && f.armado && f.sonando && f.texto === null && f.c9.pista === f.ap, 'al sonar: ' + JSON.stringify(f));
    let d = await dicho(p); comprueba(d.some(t => t === 'f:cat_bandas') && !d.some(t => /quien|escucha_melodia|p:bandas/.test(t)), 'anuncio: ' + d.join(' / '));
    comprueba(await p.evaluate(() => TSJuego.estado().partida.rondas.every(r => r.art === undefined || r.art === false)), 'una banda sonora pregunta por el artista');
    // las de reserva son también bandas sonoras
    comprueba(x.apple.length === 1 && x.apple[0].ids.length === 16, 'consulta: ' + JSON.stringify(x.apple));
    comprueba(await p.evaluate(ids => ids.every(id => TS_PREGUNTAS.find(q => q.ap === id).c === 'bandas'), x.apple[0].ids), 'reservas de otro tema');
    await pulsa(p, 1); await clic(p, 'btn-ver');
    comprueba((await texto(p, 'juez-respuesta-texto')) === f.r, 'para el juez: ' + await texto(p, 'juez-respuesta-texto'));
    await clic(p, 'btn-acierto');
    f = await foto(p); comprueba(f.titulo === '¡Correcto!' && f.respuesta === f.r && f.apple, 'resultado: ' + JSON.stringify(f));
    // aunque la ronda lleve la marca de «por artista», en una banda sonora no cuenta
    await p.evaluate(() => { TSJuego.estado().partida.rondas[1].art = true; });
    await clic(p, 'btn-siguiente'); await estadoEs(p, 'Suena la música', 20000);
    f = await foto(p); comprueba(f.rotulo === 'Bandas Sonoras · ¿De qué película o serie es?', 'segunda: ' + f.rotulo);
    d = await dicho(p); comprueba(d.some(t => t === 'f:cat_bandas') && !d.some(t => /quien/.test(t)), 'anuncio de la segunda: ' + d.join(' / '));
    await pulsa(p, 0); await clic(p, 'btn-ver'); comprueba((await texto(p, 'juez-respuesta-texto')) === f.r, 'respuesta de la segunda');
    await clic(p, 'btn-fallo');
    sinErrores(x);
  },

  // Una música que suena en más de una película o serie: las otras se enseñan con la respuesta.
  async tambien(b) {
    const x = await abrir(b, { vel: 6, apple: { lento: 250, audioLento: 1200 } }); const p = x.p;
    await espiar(p);
    const n = await p.evaluate(() => {
      const v = TS_PREGUNTAS.filter(q => q.tb);
      return { n: v.length, bien: v.every(q => q.c === 'bandas' && Array.isArray(q.tb) && q.tb.length >= 1 && q.tb.length <= 3 && q.tb.every(t => typeof t === 'string' && t.length > 1 && t !== q.r)) };
    });
    comprueba(n.n >= 10 && n.bien, 'fichas con otras obras: ' + JSON.stringify(n));
    await prepara(p, 2, 10, 'mixto'); await temas(p, ['bandas']);
    await clic(p, 'btn-empezar'); await espera(p, () => TSJuego.estado().fase === 'entrada');
    await allanar(p);
    // primera, una con dos obras más; segunda, con una; tercera, sin ninguna
    const q = await p.evaluate(() => {
      const pa = TSJuego.estado().partida, B = TS_PREGUNTAS.filter(q => q.c === 'bandas');
      const elegidas = [B.find(q => q.tb && q.tb.length === 2), B.find(q => q.tb && q.tb.length === 1), B.find(q => !q.tb)];
      elegidas.forEach((q, k) => {
        const otra = pa.rondas.findIndex(r => r.q === q.id);
        if (otra >= 0) pa.rondas[otra].q = pa.rondas[k].q;
        pa.rondas[k].q = q.id;
      });
      return elegidas.map(q => ({ r: q.r, tb: q.tb || null }));
    });
    comprueba(new Set(await p.evaluate(() => TSJuego.estado().partida.rondas.map(r => r.q))).size === 10, 'rondas repetidas');
    await clic(p, 'btn-saltar');
    const cartel = id => p.evaluate(id => { const e = document.getElementById(id); return e.hidden || !e.offsetParent ? null : e.textContent; }, id);
    const esperado = ['También suena en ' + (q[0].tb || []).join(' y '), 'También suena en ' + (q[1].tb || [])[0], null];
    for (let k = 0; k < 3; k++) {
      await estadoEs(p, 'Suena la música', 20000);
      await pulsa(p, k % 2); await clic(p, 'btn-ver');
      comprueba((await texto(p, 'juez-respuesta-texto')) === q[k].r, k + ': respuesta para el juez: ' + await texto(p, 'juez-respuesta-texto'));
      comprueba((await cartel('juez-tambien')) === esperado[k], k + ': otras obras para el juez: ' + await cartel('juez-tambien'));
      await clic(p, k === 1 ? 'btn-fallo' : 'btn-acierto');
      comprueba((await texto(p, 'res-respuesta')) === q[k].r, k + ': respuesta en el resultado');
      comprueba((await cartel('res-tambien')) === esperado[k], k + ': otras obras en el resultado: ' + await cartel('res-tambien'));
      await clic(p, 'btn-siguiente');
    }
    sinErrores(x);
  },

  // Canciones y bandas sonoras juntas; si Apple no contesta, el presentador lo dice con la frase de cada tema.
  async mezcla(b) {
    const x = await abrir(b, { vel: 8, apple: { caida: true }, fallosEsperados: /itunes\.apple\.com/ }); const p = x.p;
    await espiar(p);
    await prepara(p, 3, 10, 'mixto');
    const plan = await empezar(p, { 0: 'banda', 1: 'cancion' });
    await estadoEs(p, 'Esa música no se puede poner: cambio de pregunta', 20000);
    let f = await foto(p);
    comprueba(!f.ap && f.q !== plan[0] && (f.texto || f.panel) && f.fase === 'leyendo', 'cambio de pregunta: ' + JSON.stringify(f));
    await espera(p, () => TSJuego.estado().fase === 'abierta', null, 30000);
    let d = await dicho(p); comprueba(d.some(t => t === 'f:sin_musica f:cat_' + f.c), 'lo dicho: ' + d.join(' / '));
    await pulsa(p, 1); await clic(p, 'btn-ver'); await clic(p, 'btn-acierto'); await clic(p, 'btn-siguiente');
    await estadoEs(p, 'Esa canción no se puede poner: cambio de pregunta', 20000);
    f = await foto(p);
    await espera(p, () => window.__dicho.some(t => t.startsWith('f:sin_cancion f:cat_')));
    sinErrores(x);
  },

  // Apple no contesta: la ronda sigue con una pregunta de otro tema y el presentador lo dice.
  async caida(b) {
    const x = await abrir(b, { vel: 8, apple: { caida: true }, fallosEsperados: /itunes\.apple\.com/ }); const p = x.p;
    await espiar(p);
    await prepara(p, 3, 10, 'mixto');
    const plan = await empezar(p, { 0: 'cancion', 1: 'historia', 2: 'cancion-reto' });
    await estadoEs(p, 'Esa canción no se puede poner: cambio de pregunta', 20000);
    let f = await foto(p);
    const deOir = await p.evaluate(id => !!TS_PREGUNTAS.find(q => q.id === id).m, f.q);
    comprueba(!f.ap && f.q !== plan[0] && !plan.includes(f.q) && (deOir ? f.panel : f.texto && !f.panel) && !f.armado && f.fase === 'leyendo', 'cambio de pregunta: ' + JSON.stringify(f));
    comprueba(f.usadas.includes(f.q) && !f.usadas.includes(plan[0]), 'vistas tras el cambio');
    // Cada consulta se intenta de las dos maneras y no se repite. (Si la partida sorteada ya traía
    // canciones hay dos consultas: la de esas y la de las que pone la prueba.)
    const lotes = {};
    x.apple.forEach(a => { (lotes[a.ids.join()] = lotes[a.ids.join()] || []).push(a.guion); });
    comprueba(Object.keys(lotes).length >= 1 && Object.keys(lotes).length <= 2 && Object.values(lotes).every(v => v.join() === 'false,true'), 'intentos con Apple: ' + JSON.stringify(x.apple));
    await espera(p, () => TSJuego.estado().fase === 'abierta', null, 30000);
    // (si la pregunta de repuesto es de las de oír, el presentador la anuncia en vez de leerla)
    let d = await dicho(p); comprueba(deOir ? d.some(t => t.startsWith('f:sin_cancion f:cat_' + f.c + ' f:escucha')) : d.some(t => t === 'f:sin_cancion f:cat_' + f.c) && d.some(t => t === 'p:' + f.q), 'lo dicho: ' + d.join(' / '));
    await pulsa(p, 1); await clic(p, 'btn-ver'); await clic(p, 'btn-acierto');
    f = await foto(p); comprueba(f.titulo === '¡Correcto!' && f.apple === null, 'resultado: ' + JSON.stringify(f));
    await clic(p, 'btn-siguiente'); await espera(p, () => TSJuego.estado().fase === 'abierta', null, 30000);
    await pulsa(p, 0); await clic(p, 'btn-ver'); await clic(p, 'btn-fallo'); await clic(p, 'btn-siguiente');
    // en un reto también: sigue siendo el reto del mismo jugador, con otra pregunta
    await estadoEs(p, 'Esa canción no se puede poner: cambio de pregunta', 20000);
    f = await foto(p); comprueba(f.tipo === 'reto' && !f.ap && f.q !== plan[2], 'reto cambiado: ' + JSON.stringify(f));
    await espera(p, () => TSJuego.estado().fase === 'abierta', null, 30000);
    await pulsa(p, 1); comprueba((await est(p)).fase === 'abierta', 'pulsó quien no era el retado');
    await pulsa(p, 0); comprueba((await est(p)).quien === 0, 'el retado no pudo pulsar');
    await clic(p, 'btn-ver'); await clic(p, 'btn-acierto');
    // solo canciones y sin Apple: se avisa y la ronda acaba sola
    await clic(p, 'btn-pausa'); await clic(p, 'btn-terminar'); await clic(p, 'dialogo-si'); await clic(p, 'btn-final-ajustes');
    await temas(p, ['canciones']);
    await empezar(p);
    await estadoEs(p, 'No se puede cargar la canción. Toca «Oír otra vez».', 20000);
    f = await foto(p); comprueba(f.ap && f.panel && !f.sonando, 'sin sustituta: ' + JSON.stringify(f));
    await espera(p, () => TSJuego.estado().fase === 'resultado', null, 40000);
    f = await foto(p); comprueba(f.titulo === 'Nadie ha pulsado' && f.respuesta === f.r && f.apple === null, 'sin Apple: ' + JSON.stringify(f));
    // mientras Apple no contesta no se le pregunta en cada canción, pero «Oír otra vez» sí lo intenta
    await clic(p, 'btn-siguiente');
    await estadoEs(p, 'No se puede cargar la canción. Toca «Oír otra vez».', 20000);
    const n = x.apple.length;
    await espera(p, () => TSJuego.estado().fase === 'abierta');
    await clic(p, 'btn-repetir');
    await estadoEs(p, 'No se puede cargar la canción. Toca «Oír otra vez».', 20000);
    f = await foto(p); comprueba(x.apple.length === n + 2 && x.apple[n].ids.join() === String(f.ap), 'al insistir: ' + JSON.stringify(x.apple.slice(n)));
    sinErrores(x);
  },

  // Apple contesta, pero ya no tiene el fragmento de alguna canción.
  async sin(b) {
    const malas = new Set(); let todas = false;
    const x = await abrir(b, { vel: 8, apple: { lento: 200, sin: id => todas || malas.has(id) } }); const p = x.p;
    await espiar(p);
    await prepara(p, 2, 10, 'mixto');
    await temas(p, ['canciones', 'refranes']);
    await clic(p, 'btn-empezar');
    // (la consulta tarda: da tiempo a decidir cuáles no tienen fragmento)
    const plan = await p.evaluate(() => TSJuego.estado().partida.rondas.map(r => (r.op || [r.q]).map(id => TS_PREGUNTAS.find(q => q.id === id).ap || 0)));
    plan.flat().filter(Boolean).forEach(id => malas.add(id));
    comprueba(malas.size >= 2, 'la partida no tiene canciones: ' + JSON.stringify(plan));
    const ids = await allanar(p);
    await clic(p, 'btn-saltar');
    let cambiadas = 0;
    for (let i = 0; i < 6; i++) {
      await espera(p, () => { const e = TSJuego.estado(); return (e.fase === 'leyendo' && document.getElementById('panel-estado').textContent === 'Suena la canción') || e.fase === 'abierta'; }, null, 30000);
      const f = await foto(p);
      if (ids[i].startsWith('canciones_')) {
        // otra canción en su lugar, sin anunciarlo
        comprueba(f.ap && f.q !== ids[i] && !malas.has(f.ap) && f.c9.pista === f.ap && f.armado && !ids.includes(f.q), 'canción cambiada por otra: ' + JSON.stringify(f));
        comprueba(!f.usadas.includes(ids[i]) && f.usadas.includes(f.q), 'vistas');
        cambiadas++;
      } else comprueba(f.q === ids[i] && !f.ap, 'se cambió una pregunta que no era canción');
      await pulsa(p, i % 2); await clic(p, 'btn-ver'); await clic(p, 'btn-acierto'); await clic(p, 'btn-siguiente');
    }
    comprueba(cambiadas >= 1, 'no salió ninguna canción');
    comprueba(!(await dicho(p)).some(t => t.includes('sin_cancion')), 'se anunció un cambio de canción por canción');
    const juego = await est(p); const q = new Set(juego.partida.rondas.map(r => r.q)); comprueba(q.size === juego.partida.rondas.length, 'preguntas repetidas en la partida');
    // ninguna canción tiene fragmento: va una pregunta de refranes y se anuncia
    todas = true;
    await clic(p, 'btn-pausa'); await clic(p, 'btn-terminar'); await clic(p, 'dialogo-si'); await clic(p, 'btn-final-ajustes');
    await p.reload(); await espera(p, () => window.TSJuego && document.querySelector('.pantalla.activa')); await espiar(p);
    await clic(p, 'btn-jugar'); await espera(p, () => TSJuego.estado().pantalla === 'p-ajustes');
    const plan2 = await empezar(p, { 0: 'cancion' });
    await estadoEs(p, 'Esa canción no se puede poner: cambio de pregunta', 20000);
    const f = await foto(p); comprueba(f.c === 'refranes' && f.q !== plan2[0], 'sin fragmentos: ' + JSON.stringify(f));
    await espera(p, () => window.__dicho.some(t => t === 'f:sin_cancion f:cat_refranes'));
    sinErrores(x);
  },

  // Apple no deja leer la respuesta desde otra web: se pide como guion.
  async sincors(b) {
    const x = await abrir(b, { vel: 8, apple: { sinCors: true }, fallosEsperados: /itunes\.apple\.com\/lookup/ }); const p = x.p;
    await prepara(p, 2, 10, 'familiar'); await temas(p, ['canciones']);
    await empezar(p);
    await estadoEs(p, 'Suena la canción', 20000);
    const f = await foto(p); comprueba(f.armado && f.c9.pista === f.ap, 'por guion: ' + JSON.stringify(f));
    comprueba(x.apple.length === 2 && !x.apple[0].guion && x.apple[1].guion && x.apple[1].ids.join() === x.apple[0].ids.join(), 'consultas: ' + JSON.stringify(x.apple));
    comprueba(await p.evaluate(() => Object.keys(window).filter(k => /^tsCancion/.test(k)).length === 0 && !document.querySelector('script[src*="itunes"]')), 'quedaron restos del guion');
    await pulsa(p, 0); await clic(p, 'btn-ver'); await clic(p, 'btn-acierto'); await clic(p, 'btn-siguiente');
    await estadoEs(p, 'Suena la canción', 20000);
    comprueba(x.apple.length === 2, 'consultas de más');
    sinErrores(x);
  },

  // El navegador no deja que el audio suene solo: con un toque en «Oír otra vez» basta.
  async bloqueo(b) {
    const x = await abrir(b, { vel: 8, antes: () => {
      const o = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () { return window.__permitir ? o.call(this) : Promise.reject(new DOMException('hace falta un toque', 'NotAllowedError')); };
    } }); const p = x.p;
    await prepara(p, 2, 10, 'familiar'); await temas(p, ['canciones']);
    await empezar(p);
    await estadoEs(p, 'Toca «Oír otra vez» para escuchar la canción', 20000);
    let f = await foto(p); comprueba(f.ap && f.panel && f.repetir && f.c9.pista === null, 'bloqueada: ' + JSON.stringify(f));
    await espera(p, () => TSJuego.estado().fase === 'abierta');
    const q = f.q;
    await p.evaluate(() => { window.__permitir = true; });
    await clic(p, 'btn-repetir');
    await estadoEs(p, 'Suena la canción');
    f = await foto(p); comprueba(f.q === q && f.fase === 'leyendo' && f.armado && f.c9.empezada, 'tras el toque: ' + JSON.stringify(f));
    sinErrores(x);
  },

  // Apple da la dirección del fragmento, pero el archivo no carga.
  async audiocaido(b) {
    const x = await abrir(b, { vel: 8, apple: { audioCaido: true }, fallosEsperados: /audio-ssl\.itunes\.apple\.com/ }); const p = x.p;
    await espiar(p);
    await prepara(p, 2, 10, 'mixto'); await temas(p, ['canciones', 'geografia']);
    await clic(p, 'btn-empezar'); await espera(p, () => TSJuego.estado().fase === 'entrada');
    const plan = await p.evaluate(() => { const pa = TSJuego.estado().partida; if (!pa.rondas[0].q.startsWith('canciones_')) { const k = pa.rondas.findIndex(r => r.q.startsWith('canciones_')); const t = pa.rondas[0].q; pa.rondas[0].q = pa.rondas[k].q; pa.rondas[k].q = t; } pa.rondas.forEach(r => { r.tipo = 'normal'; delete r.a; delete r.b; delete r.j; delete r.op; }); return pa.rondas.map(r => r.q); });
    await clic(p, 'btn-saltar');
    // prueba con dos canciones de reserva y, como tampoco cargan, pasa a otro tema
    await estadoEs(p, 'Esa canción no se puede poner: cambio de pregunta', 30000);
    const f = await foto(p); comprueba(f.c === 'geografia' && !plan.includes(f.q), 'tras fallar el audio: ' + JSON.stringify(f));
    await espera(p, () => TSJuego.estado().fase === 'abierta', null, 30000);
    sinErrores(x);
  },

  // Con varios móviles: la canción suena en el que lleva la partida y los demás pulsan desde el suyo.
  async sala(b) {
    const SRV = ['ws://127.0.0.1:18883', 'ws://127.0.0.1:18884']; let enlace = '';
    const movil = () => abrir(b, { vel: 3, antes: s => { window.TS_PRUEBA.servidores = s; }, antesArg: SRV, hash: enlace ? enlace.slice(enlace.indexOf('#')) : '', ignorar: /WebSocket/ });
    const hasta = (p, fn, arg, ms = 15000) => p.waitForFunction(fn, arg, { timeout: ms, polling: 20 });
    const tocar = p => p.evaluate(() => document.getElementById('mando-boton').dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', button: 0, bubbles: true, cancelable: true })));
    const H = await movil();
    await clic(H.p, 'btn-jugar'); await hasta(H.p, () => TSJuego.estado().redEstado === 'lista');
    enlace = (await est(H.p)).enlace;
    const M = [];
    for (const [nombre, color] of [['Ana', 'verde'], ['Luis', 'rojo']]) {
      const m = await movil(); M.push(m);
      await hasta(m.p, () => TSJuego.estado().vista && !document.getElementById('unirse-eleccion').hidden);
      await m.p.fill('#nombre-mando', nombre); await m.p.click('#color-' + color);
      await hasta(m.p, () => TSJuego.estado().pantalla === 'p-mando');
    }
    await hasta(H.p, () => TSJuego.estado().remotos.length === 2);
    await clic(H.p, 'nivel-2'); await clic(H.p, 'total-10');
    const plan = await empezar(H.p, { 0: 'cancion', 1: 'cancion-artista' });
    // mientras carga, en los móviles aún no se puede pulsar; cuando suena, sí
    await hasta(M[0].p, () => !document.getElementById('mando-pregunta').hidden);
    let m = await M[0].p.evaluate(() => ({ tema: document.getElementById('mando-tema').textContent, enunciado: document.getElementById('mando-enunciado').textContent, respuesta: !document.getElementById('mando-respuesta').hidden }));
    comprueba(m.tema === 'Canciones' && m.enunciado === '¿Qué canción es?' && !m.respuesta, 'en el móvil: ' + JSON.stringify(m));
    await estadoEs(H.p, 'Suena la canción', 20000);
    await hasta(M[1].p, () => document.getElementById('mando-boton').dataset.estado === 'listo');
    // los móviles de los jugadores no piden nada a Apple ni hacen sonar nada
    comprueba(M[0].apple.length === 0 && M[1].apple.length === 0 && H.apple.length >= 1, 'consultas: ' + [M[0].apple.length, M[1].apple.length, H.apple.length]);
    comprueba((await M[1].p.evaluate(() => TSCanciones.estado())).pista === null, 'suena en el móvil de un jugador');
    await tocar(M[1].p);
    await hasta(H.p, () => TSJuego.estado().fase === 'respondiendo');
    const f = await foto(H.p); comprueba(f.quien === 3 && f.c9.enPausa && f.c9.pista === null, 'pulsó Luis: ' + JSON.stringify(f));
    await clic(H.p, 'btn-ver'); await clic(H.p, 'btn-acierto');
    await hasta(M[0].p, r => !document.getElementById('mando-respuesta').hidden && document.getElementById('mando-respuesta').textContent === 'Respuesta: ' + r, f.r);
    // la segunda pregunta quién la canta: en los móviles se lee eso y, al resolver, el artista va delante
    await clic(H.p, 'btn-siguiente');
    await hasta(M[0].p, () => !document.getElementById('mando-pregunta').hidden && document.getElementById('mando-enunciado').textContent === '¿Quién la canta?');
    await estadoEs(H.p, 'Suena la canción', 20000);
    await hasta(M[0].p, () => document.getElementById('mando-boton').dataset.estado === 'listo');
    await tocar(M[0].p);
    await hasta(H.p, () => TSJuego.estado().fase === 'respondiendo');
    await clic(H.p, 'btn-ver'); await clic(H.p, 'btn-acierto');
    const r1 = await H.p.evaluate(id => { const q = TS_PREGUNTAS.find(q => q.id === id); return q.ar + ' («' + q.r.slice(0, -(', de ' + q.ar).length) + '»)'; }, plan[1]);
    comprueba((await texto(H.p, 'res-respuesta')) === r1, 'resultado por artista: ' + await texto(H.p, 'res-respuesta'));
    await hasta(M[1].p, r => !document.getElementById('mando-respuesta').hidden && document.getElementById('mando-respuesta').textContent === 'Respuesta: ' + r, r1);
    // la tercera, una banda sonora que suena en dos obras más: en los móviles, la respuesta las nombra
    const q2 = await H.p.evaluate(() => {
      const pa = TSJuego.estado().partida, q = TS_PREGUNTAS.find(q => q.c === 'bandas' && q.tb && q.tb.length === 2);
      const otra = pa.rondas.findIndex(r => r.q === q.id); if (otra >= 0) pa.rondas[otra].q = pa.rondas[2].q;
      pa.rondas[2] = { tipo: 'normal', q: q.id, art: false };
      return { r: q.r, tb: q.tb };
    });
    await clic(H.p, 'btn-siguiente');
    await hasta(M[0].p, () => !document.getElementById('mando-pregunta').hidden && document.getElementById('mando-tema').textContent === 'Bandas Sonoras');
    await estadoEs(H.p, 'Suena la música', 20000);
    await hasta(M[1].p, () => document.getElementById('mando-boton').dataset.estado === 'listo');
    await tocar(M[1].p);
    await hasta(H.p, () => TSJuego.estado().fase === 'respondiendo');
    await clic(H.p, 'btn-ver'); await clic(H.p, 'btn-acierto');
    await hasta(M[0].p, q => {
      const e = document.getElementById('mando-respuesta'), m = e.querySelector('.mando-tambien');
      return !e.hidden && m && m.textContent === 'También suena en ' + q.tb.join(' y ') && e.textContent === 'Respuesta: ' + q.r + m.textContent;
    }, q2);
    for (const [n, y] of [['H', H], ['Ana', M[0]], ['Luis', M[1]]]) sinErrores(y, n);
  },

  // Con Apple de verdad (hace falta conexión): una ronda de canción suena con el fragmento real.
  // No es parte de la batería: sirve para comprobar a mano que el servicio sigue como se espera.
  async real(b) {
    const x = await abrir(b, { vel: 1, appleReal: true }); const p = x.p;
    const pedidos = []; p.on('response', r => { if (/apple\.com/.test(r.url())) pedidos.push(r.status() + ' ' + r.url().split('?')[0].slice(0, 90)); });
    // «node canciones.js real artista»: preguntando quién la canta; «real bandas»: una banda sonora
    const ART = process.argv[3] === 'artista', BAN = process.argv[3] === 'bandas';
    await prepara(p, 2, 10, 'mixto'); await temas(p, [BAN ? 'bandas' : 'canciones']);
    await clic(p, 'btn-empezar'); await espera(p, () => TSJuego.estado().fase === 'entrada'); await allanar(p);
    if (ART) await p.evaluate(() => { TSJuego.estado().partida.rondas[0].art = true; });
    await clic(p, 'btn-saltar');
    await estadoEs(p, BAN ? 'Suena la música' : 'Suena la canción', 30000);
    let f = await foto(p); comprueba(f.ap && f.armado && f.c9.pista === f.ap && f.c9.empezada, 'no suena: ' + JSON.stringify(f));
    comprueba(f.rotulo === (BAN ? 'Bandas Sonoras · ¿De qué película o serie es?' : 'Canciones · ' + (ART ? '¿Quién la canta?' : '¿Qué canción suena?')), 'rótulo: ' + f.rotulo);
    await dormir(4000);
    const oido = await p.evaluate(() => TSCanciones.estado());
    comprueba(oido.segundo > 2.5 && !oido.pausada, 'no avanza: ' + JSON.stringify(oido));
    await pulsa(p, 0); await clic(p, 'btn-ver'); await clic(p, 'btn-acierto');
    f = await foto(p); comprueba((ART ? f.respuesta !== f.r && f.respuesta.endsWith('»)') : f.respuesta === f.r) && /^https:\/\/music\.apple\.com\//.test(f.apple || ''), 'enlace: ' + JSON.stringify(f));
    console.log('canción', f.q, '·', f.rotulo, '·', f.respuesta, '·', f.apple, '· segundo', oido.segundo.toFixed(1)); console.log(pedidos.join('\n'));
    sinErrores(x);
  },
};

(async () => {
  if (!pruebas[cual]) { console.error('Prueba desconocida: ' + cual); process.exit(2); }
  const b = await navegador();
  await pruebas[cual](b);
  console.log('OK canciones ' + cual);
  await b.close();
})().catch(e => { console.error('FALLO canciones', cual, e.message.split('\n').slice(0, 3).join(' '), (e.stack.match(/canciones\.js:\d+/g) || []).join(' ')); process.exit(1); });
