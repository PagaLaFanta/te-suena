// Tema «Fotos»: sale una foto borrosa que se va aclarando y hay que decir qué es.
//   node fotos.js <solo|nitida|caida|sinotra|lenta|pausa|recarga|sala|salanitida>
const { navegador, abrir, est, espera, pulsa, clic, prepara, comprueba } = require('./comun');
const cual = process.argv[2] || 'solo';
const MIN = Number(process.env.TS_MIN_FOTOS || 100);
const dormir = ms => new Promise(r => setTimeout(r, ms));
// (el aviso de Chrome por leer el lienzo a menudo es cosa de estas pruebas, no del juego)
const LECTURA = /willReadFrequently/;
const espiar = p => p.evaluate(() => {
  window.__dicho = []; const o = TSSonido.decir;
  TSSonido.decir = function (c, f) { window.__dicho.push(c.join(' ')); return o.call(TSSonido, c, f); };
  window.__avisos = 0; const l = TSSonido.fx.listo; TSSonido.fx.listo = () => { window.__avisos++; return l(); };
});
const dicho = p => p.evaluate(() => window.__dicho.slice());
const temas = (p, cats) => p.evaluate(cats => { TS_CATEGORIAS.forEach(c => { const b = document.getElementById('cat-' + c.id); if ((b.getAttribute('aria-pressed') === 'true') !== cats.includes(c.id)) b.click(); }); }, cats);
const estadoEs = (p, t, ms) => espera(p, t => document.getElementById('panel-estado').textContent === t, t, ms);
const PIDE = { lugar: '¿Qué lugar es?', monumento: '¿Qué monumento es?', persona: '¿Quién es?', cuadro: '¿Qué cuadro es?', obra: '¿Qué obra de arte es?', cosa: '¿Qué es?' };
// Lo que se ve de la foto en este momento. «detalle» mide cuánto cambia la imagen de un punto al
// de al lado: una foto borrosa tiene poco.
const mira = (p, lienzo = 'foto-lienzo') => p.evaluate(lienzo => {
  const e = TSJuego.estado(), g = id => document.getElementById(id), c = g(lienzo);
  const r = e.partida ? e.partida.rondas[e.partida.i] : null, q = r ? TS_PREGUNTAS.find(x => x.id === r.q) : null;
  let detalle = 0, pintado = 0;
  if (c.width > 4 && c.height > 4) {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0;
    for (let y = 2; y < c.height; y += 3) for (let x = 1; x < c.width; x += 2) {
      const i = (y * c.width + x) * 4; if (d[i + 3] < 250 || d[i - 1] < 250) continue;
      detalle += Math.abs(d[i] - d[i - 4]) + Math.abs(d[i + 1] - d[i - 3]) + Math.abs(d[i + 2] - d[i - 2]); n++;
    }
    pintado = n; detalle = n ? detalle / n : 0;
  }
  const cred = g(lienzo === 'foto-lienzo' ? 'foto-credito' : 'mando-credito'), caja = g(lienzo === 'foto-lienzo' ? 'panel-foto' : 'mando-foto');
  return { fase: e.fase, armado: e.armado, quien: e.quien, i: e.partida ? e.partida.i : null, q: q && q.id, c: q && q.c, f: q && q.f, ft: q && q.ft, fc: q && q.fc, r: q && q.r,
    nitidez: c.dataset.nitidez === undefined ? null : Number(c.dataset.nitidez), foto: c.dataset.foto || null, detalle, pintado,
    caja: !caja.hidden && caja.getBoundingClientRect().height > 40, vista: caja.classList.contains('vista'),
    credito: cred.hidden ? null : cred.textContent, enlace: cred.hidden ? null : cred.getAttribute('href'),
    estado: g('panel-estado').textContent, rotulo: g('panel-rotulo').textContent, texto: g('panel-texto').hidden ? null : g('panel-texto').textContent,
    repetir: g('btn-repetir').getClientRects().length > 0, releer: g('btn-releer').getClientRects().length > 0, respuesta: g('res-respuesta').textContent,
    zona: ['pulsadores', 'juez', 'resultado'].filter(z => !g('zona-' + z).hidden).join() };
}, lienzo);
const nitidezDe = (p, v, lienzo = 'foto-lienzo', ms = 60000) => espera(p, a => Number(document.getElementById(a[1]).dataset.nitidez || -1) >= a[0], [v, lienzo], ms);
// Deja todas las rondas para todos y, si se pide, pone en algunas una pregunta de otro tema.
const allanar = (p, cambios) => p.evaluate(cambios => {
  const pa = TSJuego.estado().partida;
  pa.rondas.forEach(r => { r.tipo = 'normal'; delete r.a; delete r.b; delete r.j; delete r.op; r.art = false; });
  const ya = new Set(pa.rondas.map(r => r.q));
  Object.entries(cambios || {}).forEach(([k, que]) => {
    const q = TS_PREGUNTAS.find(q => !ya.has(q.id) && (que === 'foto' ? !!q.f : que.startsWith('foto:') ? q.f && q.ft === que.slice(5) : q.c === que && !q.m && !q.ap && !q.f));
    ya.add(q.id); pa.rondas[k] = { tipo: 'normal', q: q.id };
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
const sinErrores = (x, donde) => comprueba(x.errores.length === 0, 'errores' + (donde ? ' en ' + donde : '') + ': ' + x.errores.join(' | '));
const creditoBien = (f, donde) => {
  comprueba(f.credito === (f.ft === 'obra' || f.ft === 'cuadro' ? 'Imagen: ' : 'Foto: ') + f.fc[0] + ' · ' + f.fc[1] && f.enlace === f.fc[2], donde + ': crédito ' + JSON.stringify([f.credito, f.enlace, f.fc]));
};

const pruebas = {
  // Una partida solo de fotos: la ronda entera, pulsando antes y después de que se aclare.
  async solo(b) {
    const x = await abrir(b, { ignorar: LECTURA, vel: 6 }); const p = x.p;
    await espiar(p);
    const fichas = await p.evaluate(() => TS_PREGUNTAS.filter(q => q.c === 'fotos'));
    comprueba(fichas.length >= MIN, 'hay pocas fotos: ' + fichas.length);
    // (va detrás de los temas de música; la versión agrupada no lleva los de canciones)
    comprueba(await p.evaluate(() => { const i = TS_CATEGORIAS.findIndex(c => c.id === 'fotos'); return i > 0 && i <= 3 && TS_CATEGORIAS[i].nombre === 'Fotos' && TS_CATEGORIAS.slice(0, i).every(c => ['musica', 'canciones', 'bandas'].includes(c.id)); }), 'el tema no está en su sitio');
    const empaquetada = fichas.some(q => q.fk);
    fichas.forEach(q => {
      comprueba(/^[0-9a-f]{10}$/.test(q.f) && PIDE[q.ft] === q.p && !q.m && !q.ap && q.r && !/\d/.test(q.f.slice(0, 0)), 'ficha ' + q.id);
      comprueba(Array.isArray(q.fc) && q.fc.length === 3 && q.fc.every(t => typeof t === 'string' && t.trim()) && q.fc[2].startsWith('https://commons.wikimedia.org/wiki/File:'), 'crédito de ' + q.id + ': ' + JSON.stringify(q.fc));
      comprueba(/^(dominio público|CC0|CC BY(-SA)? \d\.\d( [a-z]+)?|uso libre citando al autor)$/i.test(q.fc[1]), 'licencia de ' + q.id + ': ' + q.fc[1]);
      comprueba(empaquetada === !!q.fk, 'unas fotos van en paquete y otras no: ' + q.id);
      comprueba(!q.fk || (q.fk.length === 5 && q.fk.every(n => Number.isInteger(n) && n >= 0) && q.fk[3] > 0 && q.fk[4] > 0), 'sitio de la foto en su lámina: ' + q.id);
    });
    comprueba(new Set(fichas.map(q => q.f)).size === fichas.length, 'fotos repetidas');
    ['lugar', 'monumento', 'persona', 'cuadro', 'obra', 'cosa'].forEach(t => comprueba(MIN < 100 || fichas.filter(q => q.ft === t).length >= 8, 'pocas fotos de ' + t));
    await clic(p, 'btn-ayuda'); comprueba(await p.isVisible('#ayuda-fotos') && await p.isVisible('#nota-fotos'), 'la ayuda no habla de las fotos'); await clic(p, 'btn-ayuda-cerrar');
    await prepara(p, 3, 10, 'mixto');
    comprueba(await p.getAttribute('#cat-fotos', 'aria-pressed') === 'true', 'el tema nuevo no viene marcado');
    await temas(p, ['fotos']);
    const plan = await empezar(p);
    comprueba(plan.every(id => id.startsWith('fotos_')), 'plan: ' + plan.join());

    // 1) se pulsa con la foto a medias: se queda como estaba
    await nitidezDe(p, 0);
    let f = await mira(p);
    comprueba(f.armado && f.fase === 'leyendo' && f.estado === 'La foto se va aclarando' && f.caja && f.vista && f.texto === null && !f.repetir && !f.releer, 'al aparecer: ' + JSON.stringify(f));
    comprueba(f.rotulo === 'Fotos · ' + PIDE[f.ft] && f.credito === null && f.foto === f.f, 'rótulo o crédito antes de tiempo: ' + JSON.stringify(f));
    let d = await dicho(p);
    comprueba(d.some(t => t.split(' ').includes('f:cat_fotos') && t.endsWith('f:foto_' + f.ft)) && !d.some(t => /(^| )p:/.test(t)), 'lo dicho: ' + d.join(' | '));
    comprueba(await p.evaluate(() => window.__avisos) === 1, 'aviso de pulsadores');
    const borrosa = f.detalle;
    comprueba(f.pintado > 500, 'la foto no está pintada: ' + f.pintado);
    await nitidezDe(p, 0.4); f = await mira(p);
    comprueba(f.nitidez < 0.75 && f.detalle > borrosa, 'no se aclara: ' + borrosa + ' → ' + f.detalle);
    await pulsa(p, 1);
    f = await mira(p); const parada = f.nitidez;
    comprueba(f.fase === 'respondiendo' && f.quien === 1 && parada >= 0.4 && parada < 1, 'al pulsar: ' + JSON.stringify(f));
    await dormir(700); f = await mira(p);
    comprueba(f.nitidez === parada && f.credito === null, 'la foto siguió aclarándose tras pulsar: ' + parada + ' → ' + f.nitidez);
    await clic(p, 'btn-ver'); f = await mira(p);
    comprueba(f.zona === 'juez' && f.nitidez === parada && f.caja, 'ante el juez: ' + JSON.stringify(f));
    await clic(p, 'btn-fallo'); f = await mira(p);
    comprueba(f.fase === 'resultado' && f.nitidez === 1 && f.respuesta === f.r && f.caja && f.vista, 'resultado: ' + JSON.stringify(f));
    creditoBien(f, 'resultado');
    comprueba(await p.evaluate(() => { const a = document.getElementById('foto-credito'); return a.target === '_blank' && /noopener/.test(a.rel) && a.getBoundingClientRect().width > 30; }), 'el crédito no es un enlace que se vea');
    const nitida = f.detalle;
    comprueba(nitida > borrosa * 2.5, 'la foto borrosa no lo es: ' + borrosa.toFixed(2) + ' frente a ' + nitida.toFixed(2));
    let e = await est(p);
    comprueba(e.partida.jugadores[1].puntos === -100 && e.partida.jugadores.every(j => !j.msPulso && !j.nPulso), 'puntos o premio al más rápido: ' + JSON.stringify(e.partida.jugadores));

    // 2) nadie pulsa: cuando está nítida empieza la cuenta, y al acabar se ve la respuesta
    await clic(p, 'btn-siguiente');
    await espera(p, () => TSJuego.estado().partida.i === 1);
    f = await mira(p);
    comprueba(f.credito === null && !f.vista && f.nitidez === null && !f.armado, 'la foto anterior sigue a la vista: ' + JSON.stringify(f));
    await nitidezDe(p, 0); f = await mira(p);
    comprueba(f.nitidez < 0.3 && f.detalle < nitida && f.foto === f.f && f.i === 1, 'la segunda no empieza borrosa: ' + JSON.stringify(f));
    d = await dicho(p);
    comprueba(d[d.length - 1] === 'f:foto_' + f.ft || d[d.length - 1].endsWith(' f:foto_' + f.ft), 'anuncio de la segunda: ' + d.slice(-2).join(' | '));
    await espera(p, () => TSJuego.estado().fase === 'abierta', null, 60000); f = await mira(p);
    comprueba(f.nitidez === 1 && f.armado && !f.repetir && !f.releer && f.credito === null, 'con la cuenta: ' + JSON.stringify(f));
    await espera(p, () => TSJuego.estado().fase === 'resultado', null, 60000); f = await mira(p);
    comprueba(f.respuesta === f.r && f.nitidez === 1, 'nadie pulsó: ' + JSON.stringify(f)); creditoBien(f, 'sin pulsar');

    // 3) se pulsa ya nítida y se acierta
    await clic(p, 'btn-siguiente');
    await espera(p, () => TSJuego.estado().fase === 'abierta', null, 60000);
    await pulsa(p, 0); await clic(p, 'btn-ver'); f = await mira(p);
    comprueba(f.nitidez === 1 && f.zona === 'juez', 'juez con la foto nítida: ' + JSON.stringify(f));
    await clic(p, 'btn-acierto'); f = await mira(p); creditoBien(f, 'acierto');
    e = await est(p); comprueba(e.partida.jugadores[0].puntos === 100, 'puntos: ' + e.partida.jugadores[0].puntos);

    // 4) «Nadie lo sabe» a media foto
    await clic(p, 'btn-siguiente'); await nitidezDe(p, 0.2);
    await clic(p, 'btn-nadie'); f = await mira(p);
    comprueba(f.fase === 'resultado' && f.nitidez === 1 && f.respuesta === f.r, 'nadie lo sabe: ' + JSON.stringify(f)); creditoBien(f, 'nadie lo sabe');
    // el resto de la partida, hasta el final
    for (let k = 4; k < plan.length; k++) {
      await clic(p, 'btn-siguiente'); await nitidezDe(p, 0.1); await pulsa(p, k % 3); await clic(p, 'btn-ver'); await clic(p, 'btn-acierto');
    }
    await clic(p, 'btn-siguiente');
    await espera(p, () => TSJuego.estado().pantalla === 'p-final', null, 60000);
    const guardadas = (await p.evaluate(() => TSFotos.estado())).listas.length; comprueba(guardadas >= 1 && guardadas <= 6, 'fotos guardadas: ' + guardadas);
    sinErrores(x);
  },

  // La foto de la primera ronda no carga: se cambia por una pregunta de otro tema.
  // Con las fotos «Nítidas» en los ajustes de la partida: la foto sale bien desde el principio y
  // empieza ya la cuenta atrás.
  async nitida(b) {
    const x = await abrir(b, { ignorar: LECTURA, vel: 6 }); const p = x.p;
    await espiar(p);
    await p.evaluate(() => { window.__nit = []; const o = TSFotos.pintar; TSFotos.pintar = function (l, q, n) { if (l.id === 'foto-lienzo') window.__nit.push(n); return o.apply(TSFotos, arguments); }; });
    await prepara(p, 3, 10, 'mixto');
    const opcion = () => p.evaluate(() => ({ visible: document.getElementById('bloque-fotos').getClientRects().length > 0,
      dif: document.getElementById('fotos-difuminadas').getAttribute('aria-checked'), nit: document.getElementById('fotos-nitidas').getAttribute('aria-checked'),
      texto: document.getElementById('difuminar-detalle').textContent }));
    let o = await opcion();
    comprueba(o.visible && o.dif === 'true' && o.nit === 'false' && /borrosa/.test(o.texto), 'la opción, de entrada: ' + JSON.stringify(o));
    await clic(p, 'fotos-nitidas'); o = await opcion();
    comprueba(o.dif === 'false' && o.nit === 'true' && /desde el primer momento/.test(o.texto), 'la opción, al cambiarla: ' + JSON.stringify(o));
    await temas(p, ['fotos']);
    const plan = await empezar(p);
    comprueba(plan.every(id => id.startsWith('fotos_')), 'plan: ' + plan.join());
    // 1) sale nítida, con los pulsadores listos y la cuenta en marcha
    await nitidezDe(p, 0); let f = await mira(p);
    comprueba(f.nitidez === 1 && f.fase === 'abierta' && f.armado && f.caja && f.vista && f.pintado > 500 && f.credito === null && /^\d+$/.test(f.estado) && f.foto === f.f, 'al aparecer: ' + JSON.stringify(f));
    comprueba(await p.evaluate(() => window.__avisos) === 1, 'aviso de pulsadores');
    let d = await dicho(p);
    comprueba(d.some(t => t.endsWith('f:foto_' + f.ft)) && !d.some(t => /(^| )p:/.test(t)), 'lo dicho: ' + d.join(' | '));
    const nitida = f.detalle;
    await pulsa(p, 0); f = await mira(p);
    comprueba(f.fase === 'respondiendo' && f.quien === 0 && f.nitidez === 1, 'al pulsar: ' + JSON.stringify(f));
    await clic(p, 'btn-ver'); await clic(p, 'btn-acierto'); f = await mira(p);
    comprueba(f.fase === 'resultado' && f.nitidez === 1 && f.respuesta === f.r && Math.abs(f.detalle - nitida) < nitida * 0.1, 'resultado: ' + JSON.stringify(f) + ' · ' + nitida);
    creditoBien(f, 'resultado');
    comprueba((await est(p)).partida.jugadores[0].puntos === 100, 'puntos');
    // 2) nadie pulsa: se acaba la cuenta y se ve la respuesta
    await clic(p, 'btn-siguiente');
    await espera(p, () => TSJuego.estado().partida.i === 1);
    await nitidezDe(p, 0); f = await mira(p);
    comprueba(f.nitidez === 1 && f.fase === 'abierta' && f.i === 1 && f.foto === f.f && f.credito === null, 'la segunda: ' + JSON.stringify(f));
    await espera(p, () => TSJuego.estado().fase === 'resultado', null, 60000); f = await mira(p);
    comprueba(f.nitidez === 1 && f.respuesta === f.r, 'sin pulsar: ' + JSON.stringify(f));
    const pintadas = await p.evaluate(() => window.__nit);
    comprueba(pintadas.length >= 2 && pintadas.every(n => n === 1), 'alguna vez se pintó borrosa: ' + pintadas.join());
    // 3) la opción se recuerda, y al volver a «Difuminadas» la foto vuelve a salir borrosa
    await p.reload(); await p.waitForFunction(() => window.TSJuego && TSJuego.estado);
    comprueba(await p.evaluate(() => document.getElementById('fotos-nitidas').getAttribute('aria-checked') === 'true'), 'la opción no se recuerda');
    sinErrores(x);
  },

  async caida(b) {
    let malas = 0;
    const x = await abrir(b, { ignorar: LECTURA, vel: 6, fallosEsperados: /img\/(f|k)\//, ruta: p => p.route(/img\/(f|k)\//, r => { if (malas > 0) { r.abort('failed').catch(() => {}); } else r.continue().catch(() => {}); }) }); const p = x.p;
    await espiar(p);
    await prepara(p, 2, 10, 'mixto'); await temas(p, ['fotos', 'cultura']);
    malas = 1;
    const plan = await empezar(p, { 0: 'foto', 1: 'cultura', 2: 'foto' });
    await espera(p, () => (window.__dicho || []).some(t => t.startsWith('f:sin_foto')), null, 60000);
    malas = 0;
    await espera(p, () => window.__dicho[window.__dicho.length - 1].startsWith('p:'), null, 60000);
    let f = await mira(p);
    comprueba(f.i === 0 && f.q !== plan[0] && !f.f && f.c === 'cultura', 'no se cambió la pregunta: ' + JSON.stringify(f));
    comprueba(!f.caja && f.texto !== null, 'la pregunta nueva no se ve: ' + JSON.stringify(f));
    const d = await dicho(p);
    comprueba(d.some(t => t === 'f:sin_foto f:cat_cultura') && d[d.length - 1] === 'p:' + f.q, 'lo dicho: ' + d.join(' | '));
    const e = await est(p);
    comprueba(new Set(e.partida.rondas.map(r => r.q)).size === e.partida.rondas.length, 'pregunta repetida en el plan');
    await espera(p, () => TSJuego.estado().armado, null, 60000); await pulsa(p, 0); await clic(p, 'btn-ver'); await clic(p, 'btn-acierto');
    f = await mira(p); comprueba(f.credito === null && !f.caja, 'crédito de foto en una pregunta que no lo es');
    await clic(p, 'btn-siguiente'); await espera(p, () => TSJuego.estado().armado, null, 60000); await pulsa(p, 1); await clic(p, 'btn-ver'); await clic(p, 'btn-fallo');
    // la tercera vuelve a ser una foto, y esta vez carga
    await clic(p, 'btn-siguiente'); await nitidezDe(p, 0.3); f = await mira(p);
    comprueba(f.q === plan[2] && f.vista && f.pintado > 500, 'la foto siguiente no sale: ' + JSON.stringify(f));
    sinErrores(x);
  },

  // Solo se juega con fotos y no carga ninguna: la ronda sigue y no se rompe nada.
  async sinotra(b) {
    const x = await abrir(b, { ignorar: LECTURA, vel: 6, fallosEsperados: /img\/(f|k)\//, ruta: p => p.route(/img\/(f|k)\//, r => r.abort('failed').catch(() => {})) }); const p = x.p;
    await espiar(p);
    await prepara(p, 2, 10, 'mixto'); await temas(p, ['fotos']);
    const plan = await empezar(p);
    await estadoEs(p, 'La foto no se puede ver', 60000);
    let f = await mira(p);
    comprueba(f.q === plan[0] && !f.vista && f.credito === null, 'sin foto: ' + JSON.stringify(f));
    await espera(p, () => TSJuego.estado().fase === 'abierta', null, 60000);
    await clic(p, 'btn-nadie'); f = await mira(p);
    comprueba(f.fase === 'resultado' && f.respuesta === f.r, 'respuesta sin foto: ' + JSON.stringify(f)); creditoBien(f, 'sin foto');
    await clic(p, 'btn-siguiente'); await estadoEs(p, 'La foto no se puede ver', 60000);
    await espera(p, () => TSJuego.estado().armado, null, 60000); await pulsa(p, 0); await clic(p, 'btn-ver'); await clic(p, 'btn-acierto');
    sinErrores(x);
  },

  // La foto tarda un poco: se espera a tenerla y luego se destapa desde el principio.
  async lenta(b) {
    // Las fotos no llegan hasta que la prueba las suelta: así no depende de lo que tarde el presentador.
    let soltar; const puerta = new Promise(r => { soltar = r; });
    const x = await abrir(b, { ignorar: LECTURA, vel: 2, ruta: p => p.route(/img\/(f|k)\//, async r => { await puerta; r.continue().catch(() => {}); }) }); const p = x.p;
    await prepara(p, 2, 10, 'mixto'); await temas(p, ['fotos']);
    await empezar(p);
    await estadoEs(p, 'Cargando la foto…', 60000);
    let f = await mira(p); comprueba(!f.armado && !f.vista && f.nitidez === null, 'armado sin foto: ' + JSON.stringify(f));
    await dormir(700); f = await mira(p); comprueba(!f.armado && f.estado === 'Cargando la foto…', 'no espera a la foto: ' + JSON.stringify(f));
    soltar();
    await nitidezDe(p, 0); f = await mira(p);
    comprueba(f.armado && f.nitidez < 0.2 && f.vista, 'no empieza desde borrosa: ' + JSON.stringify(f));
    sinErrores(x);
  },

  // En pausa la foto no se aclara; al seguir, continúa por donde iba.
  async pausa(b) {
    const x = await abrir(b, { ignorar: LECTURA, vel: 3 }); const p = x.p;
    await prepara(p, 2, 10, 'mixto'); await temas(p, ['fotos']);
    await empezar(p);
    await nitidezDe(p, 0.2);
    await clic(p, 'btn-pausa');
    let f = await mira(p); const parada = f.nitidez;
    comprueba((await est(p)).enPausa && parada < 0.6, 'pausa: ' + JSON.stringify(f));
    await dormir(1500); f = await mira(p);
    comprueba(f.nitidez === parada, 'la foto se aclaró en pausa: ' + parada + ' → ' + f.nitidez);
    await pulsa(p, 0); comprueba((await est(p)).quien === null, 'se pudo pulsar en pausa');
    await clic(p, 'btn-reanudar');
    await nitidezDe(p, Math.min(1, parada + 0.2)); f = await mira(p);
    comprueba(f.fase === 'leyendo' || f.fase === 'abierta', 'tras la pausa: ' + f.fase);
    await espera(p, () => TSJuego.estado().fase === 'abierta', null, 60000);
    sinErrores(x);
  },

  // Se recarga la página a media foto: la ronda se repite con la misma foto.
  async recarga(b) {
    const x = await abrir(b, { ignorar: LECTURA, vel: 6 }); const p = x.p;
    await prepara(p, 2, 10, 'mixto'); await temas(p, ['fotos', 'cultura']);
    const plan = await empezar(p, { 0: 'cultura', 1: 'foto' });
    await espera(p, () => TSJuego.estado().armado, null, 60000); await pulsa(p, 0); await clic(p, 'btn-ver'); await clic(p, 'btn-acierto');
    await clic(p, 'btn-siguiente'); await nitidezDe(p, 0.3);
    await p.reload(); await p.waitForFunction(() => window.TSJuego && document.querySelector('.pantalla.activa'));
    await clic(p, 'btn-continuar').catch(() => {});
    await nitidezDe(p, 0, 'foto-lienzo', 60000);
    let f = await mira(p);
    comprueba(f.i === 1 && f.q === plan[1] && f.vista && f.nitidez < 0.5, 'tras recargar: ' + JSON.stringify(f));
    await pulsa(p, 1); await clic(p, 'btn-ver'); await clic(p, 'btn-acierto'); f = await mira(p); creditoBien(f, 'tras recargar');
    sinErrores(x);
  },

  // Cada uno con su móvil: la foto se ve también en los móviles, se aclara a la vez y se queda
  // igual que en la pantalla principal cuando alguien pulsa.
  async salanitida(b) { return this.sala(b, true); },

  async sala(b, nitida) {
    const SRV = ['ws://127.0.0.1:18883', 'ws://127.0.0.1:18884']; let enlace = '';
    // TS_TAM=360x640 TS_CAP=1: con otro tamaño de móvil y guardando capturas de lo que ve un jugador
    const [AN, AL] = (process.env.TS_TAM || '390x780').split('x').map(Number);
    const cap = (x, n) => process.env.TS_CAP ? x.p.screenshot({ path: 'cap/mfoto_' + AN + 'x' + AL + '_' + n + '.png' }) : null;
    const movil = () => abrir(b, { vel: 3, ancho: AN, alto: AL, antes: s => { window.TS_PRUEBA.servidores = s; }, antesArg: SRV, hash: enlace ? enlace.slice(enlace.indexOf('#')) : '', ignorar: /WebSocket|willReadFrequently/ });
    const hasta = (p, fn, arg, ms = 20000) => p.waitForFunction(fn, arg, { timeout: ms, polling: 20 });
    const tocar = p => p.evaluate(() => document.getElementById('mando-boton').dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', button: 0, bubbles: true, cancelable: true })));
    // lo que se ve en un móvil
    const enMovil = p => p.evaluate(() => {
      const g = id => document.getElementById(id), c = g('mando-lienzo'), caja = g('mando-foto'), cr = g('mando-credito'); let n = 0, detalle = 0;
      if (c.width > 4 && c.height > 4) {
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        for (let y = 2; y < c.height; y += 3) for (let x = 1; x < c.width; x += 2) { const i = (y * c.width + x) * 4; if (d[i + 3] < 250 || d[i - 1] < 250) continue; detalle += Math.abs(d[i] - d[i - 4]) + Math.abs(d[i + 1] - d[i - 3]) + Math.abs(d[i + 2] - d[i - 2]); n++; }
      }
      return { pregunta: !g('mando-pregunta').hidden, tema: g('mando-tema').textContent, enunciado: g('mando-enunciado').textContent, boton: g('mando-boton').dataset.estado,
        caja: !caja.hidden && caja.getBoundingClientRect().height > 40, vista: caja.classList.contains('vista'), nitidez: c.dataset.nitidez === undefined ? null : Number(c.dataset.nitidez),
        pintado: n, detalle: n ? detalle / n : 0, credito: cr.hidden ? null : cr.textContent, enlace: cr.hidden ? null : cr.getAttribute('href'),
        respuesta: g('mando-respuesta').hidden ? null : g('mando-respuesta').textContent, alto: caja.getBoundingClientRect().height,
        cabe: g('mando-boton').getBoundingClientRect().height, fueraDePantalla: document.documentElement.scrollHeight > innerHeight + 1 };
    });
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
    if (nitida) {
      // Con las fotos «Nítidas»: en los móviles la foto aparece ya bien, con la cuenta en marcha.
      await clic(H.p, 'fotos-nitidas');
      await empezar(H.p, { 0: 'foto', 1: 'foto' });
      await hasta(H.p, () => TSJuego.estado().fase === 'abierta', null, 60000);
      for (const x of M) await hasta(x.p, () => document.getElementById('mando-boton').dataset.estado === 'listo' && document.getElementById('mando-foto').classList.contains('vista'));
      await hasta(H.p, () => TSJuego.estado().armadoAqui);   // (donde se lleva la partida sale a la vez que en los móviles, no antes)
      let h = await mira(H.p);
      for (const x of M) { const m = await enMovil(x.p); comprueba(m.nitidez === 1 && h.nitidez === 1 && m.caja && m.pintado > 300 && m.credito === null && !m.fueraDePantalla, 'la foto nítida en el móvil: ' + JSON.stringify(m)); }
      await cap(M[0], 'n1nitida');
      await tocar(M[0].p);
      await hasta(H.p, () => TSJuego.estado().fase === 'respondiendo');
      await clic(H.p, 'btn-ver'); await clic(H.p, 'btn-fallo'); h = await mira(H.p);
      for (const x of M) {
        await hasta(x.p, () => !document.getElementById('mando-credito').hidden);
        const m = await enMovil(x.p); comprueba(m.nitidez === 1 && m.credito === h.credito && m.respuesta === 'Respuesta: ' + h.r, 'resultado en el móvil: ' + JSON.stringify(m));
      }
      for (const x of [H, ...M]) sinErrores(x);
      return;
    }
    const plan = await empezar(H.p, { 0: 'foto', 1: 'foto', 2: 'cultura', 3: 'foto' });
    // antes de que se pueda pulsar, en los móviles se lee qué se pide pero la foto no se ve
    await hasta(M[0].p, () => !document.getElementById('mando-pregunta').hidden);
    let h = await mira(H.p), m = await enMovil(M[0].p);
    comprueba(m.tema === 'Fotos' && m.enunciado === PIDE[h.ft] && m.respuesta === null && m.credito === null, 'en el móvil: ' + JSON.stringify(m));
    comprueba(m.boton === 'listo' || !m.vista, 'la foto se ve antes de tiempo: ' + JSON.stringify(m));
    // al armarse, la foto aparece borrosa y se aclara también allí
    await nitidezDe(H.p, 0);
    for (const x of M) await hasta(x.p, () => document.getElementById('mando-boton').dataset.estado === 'listo' && document.getElementById('mando-foto').classList.contains('vista'));
    m = await enMovil(M[0].p); const borrosa = m.detalle;
    comprueba(m.caja && m.vista && m.pintado > 300 && m.nitidez < 0.5 && m.boton === 'listo' && !m.fueraDePantalla && m.cabe > 80, 'la foto en el móvil: ' + JSON.stringify(m));
    await cap(M[0], '1borrosa');
    await nitidezDe(H.p, 0.45);
    m = await enMovil(M[1].p); h = await mira(H.p);
    await cap(M[0], '2media');
    comprueba(Math.abs(m.nitidez - h.nitidez) < 0.12 && m.nitidez > 0.3, 'el móvil no va a la par: ' + m.nitidez + ' frente a ' + h.nitidez);
    await tocar(M[1].p);
    await hasta(H.p, () => TSJuego.estado().fase === 'respondiendo');
    h = await mira(H.p); comprueba(h.quien === 3 && h.nitidez < 1, 'pulsó Luis: ' + JSON.stringify(h));
    for (const x of M) await hasta(x.p, v => Number(document.getElementById('mando-lienzo').dataset.nitidez) === v, h.nitidez);
    await dormir(600);
    for (const x of M) { m = await enMovil(x.p); comprueba(m.nitidez === h.nitidez && m.credito === null && m.vista, 'la foto no se quedó como en la pantalla principal: ' + JSON.stringify(m)); }
    await cap(M[0], '3pulsado_otro'); await cap(M[1], '3pulsado_yo');
    await clic(H.p, 'btn-ver'); await dormir(300); m = await enMovil(M[0].p); comprueba(m.nitidez === h.nitidez, 'ante el juez cambió: ' + m.nitidez);
    await clic(H.p, 'btn-acierto'); h = await mira(H.p);
    for (const x of M) {
      await hasta(x.p, () => !document.getElementById('mando-credito').hidden && Number(document.getElementById('mando-lienzo').dataset.nitidez) === 1);
      m = await enMovil(x.p);
      comprueba(m.credito === h.credito && m.enlace === h.enlace && m.respuesta === 'Respuesta: ' + h.r && m.detalle > borrosa * 2 && !m.fueraDePantalla, 'resultado en el móvil: ' + JSON.stringify(m) + ' · ' + borrosa);
    }
    await cap(M[0], '4resultado'); await cap(M[1], '4resultado_acertante');
    creditoBien(h, 'pantalla principal');
    // segunda foto: nadie pulsa; se aclara del todo, cuenta atrás y respuesta
    await clic(H.p, 'btn-siguiente');
    await hasta(M[0].p, () => document.getElementById('mando-credito').hidden && !document.getElementById('mando-foto').classList.contains('vista'));
    await nitidezDe(H.p, 0.1);
    await hasta(M[0].p, () => document.getElementById('mando-foto').classList.contains('vista'));
    m = await enMovil(M[0].p); comprueba(m.nitidez < 0.6 && m.credito === null && m.respuesta === null, 'la segunda en el móvil: ' + JSON.stringify(m));
    // un móvil se recarga a media foto: al volver la ve como va en la pantalla principal
    await M[1].p.reload(); await M[1].p.waitForFunction(() => window.TSJuego && document.querySelector('.pantalla.activa'));
    await hasta(M[1].p, () => TSJuego.estado().pantalla === 'p-mando' && document.getElementById('mando-foto').classList.contains('vista'), null, 30000);
    m = await enMovil(M[1].p); h = await mira(H.p);
    comprueba(h.fase !== 'leyendo' || Math.abs(m.nitidez - h.nitidez) < 0.2, 'tras recargar el móvil: ' + m.nitidez + ' frente a ' + h.nitidez);
    await espera(H.p, () => TSJuego.estado().fase === 'abierta', null, 60000);
    for (const x of M) await hasta(x.p, () => Number(document.getElementById('mando-lienzo').dataset.nitidez) === 1);
    await espera(H.p, () => TSJuego.estado().fase === 'resultado', null, 60000);
    await hasta(M[0].p, () => !document.getElementById('mando-credito').hidden);
    // la tercera no es una foto: en los móviles no queda ni rastro
    await clic(H.p, 'btn-siguiente');
    await hasta(M[0].p, () => document.getElementById('mando-tema').textContent !== 'Fotos' && !document.getElementById('mando-pregunta').hidden);
    m = await enMovil(M[0].p); comprueba(!m.caja && m.credito === null, 'queda la foto en una pregunta normal: ' + JSON.stringify(m));
    await espera(H.p, () => TSJuego.estado().armado, null, 60000); await tocar(M[0].p); await hasta(H.p, () => TSJuego.estado().fase === 'respondiendo');
    await clic(H.p, 'btn-ver'); await clic(H.p, 'btn-fallo'); await clic(H.p, 'btn-siguiente');
    // la cuarta: pausa a media foto; en los móviles se esconde y al seguir continúa por donde iba
    await nitidezDe(H.p, 0.3);
    await clic(H.p, 'btn-pausa'); h = await mira(H.p);
    await hasta(M[0].p, () => document.getElementById('mando-pregunta').hidden || !document.getElementById('mando-foto').classList.contains('vista') || document.getElementById('mando-foto').hidden);
    await dormir(800);
    await clic(H.p, 'btn-reanudar');
    await hasta(M[0].p, () => !document.getElementById('mando-foto').hidden && document.getElementById('mando-foto').classList.contains('vista'));
    m = await enMovil(M[0].p); const h2 = await mira(H.p);
    comprueba(m.nitidez >= h.nitidez - 0.05 && Math.abs(m.nitidez - h2.nitidez) < 0.15, 'tras la pausa: móvil ' + m.nitidez + ', pantalla ' + h.nitidez + ' → ' + h2.nitidez);
    [H].concat(M).forEach((x, k) => sinErrores(x, k ? 'móvil ' + k : 'anfitrión'));
  },
};

(async () => {
  if (!pruebas[cual]) { console.error('Prueba desconocida: ' + cual); process.exit(2); }
  const b = await navegador();
  await pruebas[cual](b);
  console.log('OK fotos ' + cual);
  await b.close();
})().catch(e => { console.error('FALLO fotos', cual, e.message.split('\n').slice(0, 3).join(' '), (e.stack.match(/fotos\.js:\d+/g) || []).join(' ')); process.exit(1); });
