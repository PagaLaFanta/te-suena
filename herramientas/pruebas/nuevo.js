// Reto con votación del tema, premios del final y botón de repetir la pregunta (un solo móvil).
const { navegador, abrir, est, espera, enFase, pulsa, clic, prepara, comprueba } = require('./comun');
const cual = process.argv[2];
const dormir = ms => new Promise(r => setTimeout(r, ms));
const espiar = p => p.evaluate(() => {
  window.__dicho = []; const o = TSSonido.decir;
  TSSonido.decir = function (c, f) { window.__dicho.push(c.join(' ')); return o.call(TSSonido, c, f); };
  window.__avisos = 0; const l = TSSonido.fx.listo; TSSonido.fx.listo = () => { window.__avisos++; return l(); };
});
const dicho = p => p.evaluate(() => window.__dicho.slice());
// Pone un reto con temas a elegir en la ronda k. Devuelve los ids de las preguntas.
const ponReto = (p, k, j, cats) => p.evaluate(([k, j, cats]) => {
  const pa = TSJuego.estado().partida;
  const ya = new Set(pa.rondas.flatMap(r => (r.op || []).concat([r.q])));
  const op = cats.map(c => { const q = TS_PREGUNTAS.find(q => q.c === c && !ya.has(q.id) && (c === 'musica' ? !!q.m : !q.m)); ya.add(q.id); return q.id; });
  pa.rondas[k] = { tipo: 'reto', j, q: op[1], op: op.slice() };
  return op;
}, [k, j, cats || ['cultura', 'ciencia', 'geografia']]);
const ponNormal = (p, k, tipo) => p.evaluate(([k, tipo]) => {
  const pa = TSJuego.estado().partida;
  const ya = new Set(pa.rondas.flatMap(r => (r.op || []).concat([r.q])));
  const q = TS_PREGUNTAS.find(q => !ya.has(q.id) && (tipo === 'melodia' ? !!q.m && q.c === 'musica' : !q.m && q.p.length > 60));
  pa.rondas[k] = { tipo: 'normal', q: q.id };
  return q.id;
}, [k, tipo || 'texto']);
const votacion = p => p.evaluate(() => {
  const t = id => document.getElementById(id).textContent; const e = TSJuego.estado();
  return { fase: e.fase, voto: e.voto, zonas: ['pulsadores', 'juez', 'resultado', 'entrada', 'voto'].filter(z => !document.getElementById('zona-' + z).hidden),
    nombres: [...document.querySelectorAll('#voto-opciones .voto-nombre')].map(x => x.textContent), n: [...document.querySelectorAll('#voto-opciones .voto-n')].map(x => x.textContent),
    off: [...document.querySelectorAll('#voto-opciones .voto-opcion')].map(x => x.disabled), clases: [...document.querySelectorAll('#voto-opciones .voto-opcion')].map(x => x.className.replace('voto-opcion', '').trim()),
    cartel: t('cartel'), rotulo: t('panel-rotulo'), texto: t('panel-texto'), guia: t('voto-guia'), cuenta: t('voto-cuenta'), cerrar: !document.getElementById('btn-cerrar-voto').hidden, estado: t('panel-estado') };
});
const nombreCat = (p, ids) => p.evaluate(ids => ids.map(id => TS_CATEGORIAS.find(c => c.id === TS_PREGUNTAS.find(q => q.id === id).c).nombre), ids);
const votar = async (p, k) => { await p.waitForTimeout(140); await p.tap('#voto-' + k); };
const elegida = p => espera(p, () => { const e = TSJuego.estado(); return e.voto && e.voto.elegida !== null; }, null, 20000);

const pruebas = {
  async reto(b) {
    const { p, errores } = await abrir(b, { vel: 5 });
    await espiar(p);
    await prepara(p, 4, 16, 'mixto');
    // --- el plan de la partida ---
    const planes = await p.evaluate(() => {
      const cat = Object.fromEntries(TS_PREGUNTAS.map(q => [q.id, q.c])); const dif = Object.fromEntries(TS_PREGUNTAS.map(q => [q.id, q.d]));
      const a = TSJuego.estado().ajustes; const malos = []; let retos = 0, dificiles = 0, extras = 0;
      for (let v = 0; v < 40; v++) {
        const plan = TSJuego.planificar(Object.assign({}, a, { total: [10, 16, 24][v % 3] }));
        const ids = plan.map(r => r.q); const vistos = new Set(ids);
        plan.forEach(r => {
          if (r.tipo !== 'reto') { if (r.op) malos.push('op fuera de un reto'); return; }
          retos++;
          if (!Array.isArray(r.op) || r.op.length !== 3 || !r.op.includes(r.q) || new Set(r.op.map(id => cat[id])).size !== 3) { malos.push('op: ' + JSON.stringify(r)); return; }
          r.op.filter(id => id !== r.q).forEach(id => { if (vistos.has(id)) malos.push('repetida ' + id); vistos.add(id); extras++; if (dif[id] === 'adultos') dificiles++; });
        });
      }
      // con dos temas solo se puede elegir entre dos; con uno no hay votación
      const dos = TSJuego.planificar(Object.assign({}, a, { categorias: ['cultura', 'ciencia'] })).filter(r => r.tipo === 'reto');
      const uno = TSJuego.planificar(Object.assign({}, a, { categorias: ['cultura'] })).filter(r => r.tipo === 'reto');
      return { malos, retos, dificiles, extras, dos: dos.map(r => r.op ? r.op.length : 0), uno: uno.map(r => r.op ? r.op.length : 0) };
    });
    comprueba(planes.malos.length === 0 && planes.retos >= 40, 'planes: ' + JSON.stringify(planes).slice(0, 600));
    comprueba(planes.dificiles === planes.extras, 'los temas a elegir no son de los difíciles: ' + planes.dificiles + ' de ' + planes.extras);
    comprueba(planes.dos.length >= 1 && planes.dos.every(x => x === 2) && planes.uno.length >= 1 && planes.uno.every(x => x === 0), 'con pocos temas: ' + JSON.stringify([planes.dos, planes.uno]));

    await clic(p, 'btn-empezar');
    await espera(p, () => TSJuego.estado().fase === 'entrada');
    // --- 1) votan los tres: gana el más votado ---
    let op = await ponReto(p, 0, 1); let cats = await nombreCat(p, op);
    await clic(p, 'btn-saltar');
    await espera(p, () => TSJuego.estado().fase === 'votando');
    let v = await votacion(p);
    comprueba(v.zonas.join() === 'voto' && v.nombres.join() === cats.join() && v.n.join() === '0,0,0' && v.off.every(x => !x), 'pantalla de votación: ' + JSON.stringify(v));
    comprueba(v.cartel === 'RetoVerdetiene que responder' && v.rotulo === 'Reto para Verde' && v.texto === 'Los demás eligen el tema', 'rótulos: ' + JSON.stringify([v.cartel, v.rotulo, v.texto]));
    comprueba(v.guia === 'Votad el tema: un toque cada uno' && v.cuenta === 'Votos: 0 de 3' && v.cerrar, 'guía: ' + JSON.stringify([v.guia, v.cuenta, v.cerrar]));
    comprueba((await dicho(p)).slice(-1)[0] === 'f:reto_verde f:reto_tema', 'no anunció la votación: ' + (await dicho(p)).slice(-2));
    // ni los pulsadores ni el teclado hacen nada mientras se vota
    for (const j of [0, 1, 2, 3]) { await pulsa(p, j); await p.keyboard.press(String(j + 1)); }
    let e = await est(p); comprueba(e.fase === 'votando' && e.quien === null && !e.armado, 'se pulsó durante la votación');
    await votar(p, 0);
    v = await votacion(p); comprueba(v.n.join() === '1,0,0' && v.cuenta === 'Votos: 1 de 3' && v.voto.locales.join() === '0', 'primer voto: ' + JSON.stringify(v));
    await votar(p, 2); await votar(p, 0);
    await elegida(p);
    v = await votacion(p);
    comprueba(v.voto.elegida === 0 && v.voto.suerte === false && v.voto.locales.join() === '0,2,0', 'recuento: ' + JSON.stringify(v.voto));
    comprueba(v.rotulo === 'Tema elegido' && v.texto === cats[0] && v.guia === 'Pregunta de ' + cats[0] && v.cuenta === '' && !v.cerrar, 'resultado de la votación: ' + JSON.stringify(v));
    comprueba(v.n.join() === '2,0,1' && v.off.every(x => x) && v.clases.join() === 'elegida,descartada,descartada', 'botones tras votar: ' + JSON.stringify(v));
    e = await est(p); comprueba(e.partida.rondas[0].q === op[0] && e.partida.rondas[0].op === undefined, 'la ronda no cambió de pregunta: ' + JSON.stringify(e.partida.rondas[0]));
    let guardada = await p.evaluate(() => JSON.parse(localStorage.getItem('tesuena.partida.v1')));
    comprueba(guardada.rondas[0].q === op[0] && guardada.rondas[0].op === undefined && guardada.i === 0 && guardada.resuelta === false, 'no se guardó el tema elegido');
    let antes = (await dicho(p)).length;
    await espera(p, () => TSJuego.estado().fase === 'leyendo');
    e = await est(p); comprueba(e.voto === null, 'la votación no se cerró');
    let dom = await p.evaluate(() => ({ zona: !document.getElementById('zona-pulsadores').hidden && document.getElementById('zona-voto').hidden, texto: document.getElementById('panel-texto').textContent, cartel: document.getElementById('cartel').textContent, dis: [...document.querySelectorAll('.pulsador')].map(x => x.disabled), nadie: document.getElementById('btn-nadie').hidden, releer: document.getElementById('btn-releer').hidden }));
    const textoDe = id => p.evaluate(id => TS_PREGUNTAS.find(q => q.id === id).p, id);
    comprueba(dom.zona && dom.texto === await textoDe(op[0]) && dom.cartel.startsWith('Reto') && dom.dis.join() === 'true,false,true,true' && dom.nadie && !dom.releer, 'pregunta del reto: ' + JSON.stringify(dom));
    await espera(p, () => TSJuego.estado().armado);
    let tras = (await dicho(p)).slice(antes);
    comprueba(tras.length === 2 && tras[0].startsWith('f:cat_') && tras[1] === 'p:' + op[0], 'lo que dijo tras la votación: ' + tras);
    await pulsa(p, 1); await clic(p, 'btn-ver'); await clic(p, 'btn-acierto');
    e = await est(p); comprueba(e.fase === 'resultado' && e.partida.jugadores[1].puntos === 100 && e.partida.jugadores[1].pulsos === 0, 'resultado del reto: ' + JSON.stringify(e.partida.jugadores[1]));

    // --- 2) empate: a suertes entre los empatados (con cuenta atrás, falta un voto) ---
    op = await ponReto(p, 1, 0); cats = await nombreCat(p, op);
    await clic(p, 'btn-siguiente');
    await espera(p, () => TSJuego.estado().fase === 'votando');
    v = await votacion(p); comprueba(v.rotulo === 'Reto para Amarillo' && v.n.join() === '0,0,0' && v.clases.join() === ',,', 'segunda votación: ' + JSON.stringify(v));
    await votar(p, 0); await votar(p, 2);
    await p.evaluate(() => { window.__azar = Math.random; Math.random = () => 0.999; });
    await espera(p, () => /^\d+$/.test(document.getElementById('panel-estado').textContent) && document.getElementById('panel-estado').classList.contains('cuenta'), null, 8000);
    v = await votacion(p); comprueba(v.fase === 'votando' && v.voto.elegida === null && Number(v.estado) <= 15 && v.cuenta === 'Votos: 2 de 3', 'cuenta atrás de la votación: ' + JSON.stringify(v));
    await elegida(p);
    await p.evaluate(() => { Math.random = window.__azar; });
    v = await votacion(p);
    comprueba(v.voto.elegida === 2 && v.voto.suerte === true && v.rotulo === 'Empate: se elige a suertes' && v.texto === cats[2] && v.clases.join() === 'descartada,descartada,elegida', 'empate: ' + JSON.stringify(v));
    await espera(p, () => TSJuego.estado().fase === 'leyendo');
    e = await est(p); comprueba(e.partida.rondas[1].q === op[2], 'pregunta tras el empate');
    // el retado deja pasar el tiempo: falla
    await espera(p, () => TSJuego.estado().fase === 'resultado', null, 30000);
    e = await est(p); comprueba(e.partida.jugadores[0].puntos === -100 && e.partida.jugadores[0].fallos === 1, 'reto agotado: ' + JSON.stringify(e.partida.jugadores[0]));

    // --- 3) se cierra sin votos (mientras el presentador aún habla): a suertes entre todos ---
    op = await ponReto(p, 2, 3, ['cultura', 'musica', 'historia']); cats = await nombreCat(p, op);
    await p.evaluate(() => { window.__azar = Math.random; Math.random = () => 0.4; });
    await clic(p, 'btn-siguiente');
    await espera(p, () => TSJuego.estado().fase === 'votando');
    await p.waitForTimeout(140); await p.tap('#btn-cerrar-voto');
    v = await votacion(p);
    await p.evaluate(() => { Math.random = window.__azar; });
    comprueba(v.voto.elegida === 1 && v.voto.suerte === true && v.n.join() === '0,0,0' && v.rotulo === 'Empate: se elige a suertes', 'cierre sin votos: ' + JSON.stringify(v));
    // ha salido la melodía: se escucha, y no hay nada que releer
    antes = (await dicho(p)).length;
    await espera(p, () => TSJuego.estado().fase === 'leyendo' && TSJuego.estado().armado, null, 20000);
    dom = await p.evaluate(() => ({ melodia: !document.getElementById('panel-melodia').hidden, releer: document.getElementById('btn-releer').hidden, cartel: document.getElementById('cartel').textContent }));
    tras = (await dicho(p)).slice(antes);
    comprueba(dom.melodia && dom.releer && dom.cartel.startsWith('Reto') && tras.join('|') === 'f:cat_musica f:escucha_melodia', 'melodía elegida: ' + JSON.stringify(dom) + ' ' + tras);
    await pulsa(p, 3); await clic(p, 'btn-ver'); await clic(p, 'btn-fallo');

    // --- 4) en pausa no se vota ni corre el tiempo ---
    op = await ponReto(p, 3, 2);
    await clic(p, 'btn-siguiente');
    await espera(p, () => TSJuego.estado().fase === 'votando');
    await votar(p, 1);
    await clic(p, 'btn-pausa');
    await p.evaluate(() => { document.getElementById('voto-0').click(); document.getElementById('btn-cerrar-voto').click(); });
    await dormir(900);   // 4,5 s de juego
    e = await est(p); comprueba(e.enPausa && e.fase === 'votando' && e.voto.locales.join() === '1' && e.voto.elegida === null, 'votación en pausa: ' + JSON.stringify(e.voto));
    await clic(p, 'btn-reanudar');
    await votar(p, 1); await votar(p, 0);
    await elegida(p);
    v = await votacion(p); comprueba(v.voto.elegida === 1 && !v.voto.suerte && v.n.join() === '1,2,0', 'votación tras la pausa: ' + JSON.stringify(v));
    await espera(p, () => TSJuego.estado().armado, null, 20000);
    await pulsa(p, 2); await clic(p, 'btn-ver'); await clic(p, 'btn-acierto');

    // --- 5) recarga a mitad de votación: se vuelve a votar desde cero ---
    op = await ponReto(p, 4, 1);
    await clic(p, 'btn-siguiente');
    await espera(p, () => TSJuego.estado().fase === 'votando');
    await votar(p, 2);
    await p.reload(); await p.waitForFunction(() => window.TSJuego && document.querySelector('.pantalla.activa'));
    await espiar(p);
    e = await est(p); comprueba(e.pantalla === 'p-portada' && e.guardada && e.guardada.i === 4 && JSON.stringify(e.guardada.rondas[4].op) === JSON.stringify(op), 'partida guardada durante la votación: ' + JSON.stringify(e.guardada && e.guardada.rondas[4]));
    await clic(p, 'btn-continuar');
    await espera(p, () => TSJuego.estado().fase === 'votando');
    v = await votacion(p); comprueba(v.voto.locales.length === 0 && v.n.join() === '0,0,0' && v.cuenta === 'Votos: 0 de 3' && JSON.stringify(v.voto.op) === JSON.stringify(op), 'votación tras recargar: ' + JSON.stringify(v));
    await votar(p, 2); await votar(p, 2); await votar(p, 2);
    await elegida(p);
    // un cuarto toque ya no cuenta
    await p.evaluate(() => document.getElementById('voto-0').click());
    v = await votacion(p); comprueba(v.voto.elegida === 2 && v.n.join() === '0,0,3', 'votación unánime: ' + JSON.stringify(v));
    await espera(p, () => TSJuego.estado().armado, null, 20000);
    await pulsa(p, 1); await clic(p, 'btn-ver'); await clic(p, 'btn-acierto');
    e = await est(p); comprueba(e.fase === 'resultado' && e.partida.i === 4, 'antes de la partida trucada');

    // --- 6) partida guardada con temas mal formados: esos retos se juegan sin votación ---
    await p.evaluate(() => {
      const g = TSJuego.estado().partida;   // (la partida viva: al recargar se guarda tal cual)
      const ya = new Set(g.rondas.flatMap(r => (r.op || []).concat([r.q])));
      const libres = TS_PREGUNTAS.filter(q => !q.m && !ya.has(q.id)); let n = 0; const otra = () => libres[n++].id;
      const malas = [op => op.slice(0, 1), op => [op[1], op[2]], op => [op[0], op[0], op[1]], op => [op[0], 'no_existe', op[1]], () => 'x', op => op.concat([otra()]), op => [op[0], 7]];
      malas.forEach((fn, k) => { const base = [otra(), otra(), otra()]; g.rondas[5 + k] = { tipo: 'reto', j: 0, q: base[0], op: fn(base) }; });
      const buena = [otra(), otra()]; g.rondas[12] = { tipo: 'reto', j: 0, q: buena[1], op: buena };
      localStorage.setItem('tesuena.partida.v1', JSON.stringify(g));
    });
    await p.reload(); await p.waitForFunction(() => window.TSJuego && document.querySelector('.pantalla.activa'));
    e = await est(p);
    comprueba(e.guardada && [5, 6, 7, 8, 9, 10, 11].every(k => e.guardada.rondas[k].tipo === 'reto' && e.guardada.rondas[k].op === undefined), 'temas mal formados aceptados: ' + JSON.stringify(e.guardada && e.guardada.rondas.slice(5, 12)));
    comprueba(e.guardada.rondas[12].op.length === 2, 'se perdió una votación válida de dos temas');
    await clic(p, 'btn-continuar');
    await espera(p, () => ['leyendo', 'votando'].includes(TSJuego.estado().fase));
    e = await est(p); comprueba(e.fase === 'leyendo' && e.partida.i === 5 && e.voto === null, 'reto sin temas: ' + e.fase);
    comprueba(errores.length === 0, 'errores: ' + errores.join(' | '));
    await p.context().close();

    // --- 7) dos jugadores: elige el rival, de un toque ---
    const dos = await abrir(b, { vel: 5 });
    await prepara(dos.p, 2, 10, 'mixto'); await clic(dos.p, 'btn-empezar');
    await espera(dos.p, () => TSJuego.estado().fase === 'entrada');
    op = await ponReto(dos.p, 0, 0);
    await clic(dos.p, 'btn-saltar');
    await espera(dos.p, () => TSJuego.estado().fase === 'votando');
    v = await votacion(dos.p); comprueba(v.guia === 'Elige el tema' && v.cuenta === 'Votos: 0 de 1', 'votación de dos: ' + JSON.stringify(v));
    await votar(dos.p, 1);
    v = await votacion(dos.p); comprueba(v.off.every(x => x) && v.voto.locales.join() === '1', 'tras el único voto: ' + JSON.stringify(v));
    await elegida(dos.p);
    v = await votacion(dos.p); comprueba(v.voto.elegida === 1 && !v.voto.suerte, 'elección de dos: ' + JSON.stringify(v.voto));
    await espera(dos.p, () => TSJuego.estado().fase === 'leyendo');
    comprueba((await est(dos.p)).partida.rondas[0].q === op[1], 'pregunta de dos');
    comprueba(dos.errores.length === 0, 'errores: ' + dos.errores.join(' | '));
  },

  async premios(b) {
    const { p, errores } = await abrir(b, { vel: 5 });
    await espiar(p);
    await prepara(p, 3, 10, 'mixto'); await clic(p, 'btn-empezar');
    await espera(p, () => TSJuego.estado().fase === 'entrada');
    for (let k = 0; k < 6; k++) await ponNormal(p, k);
    await ponNormal(p, 6, 'melodia');
    await p.evaluate(() => { const pa = TSJuego.estado().partida; const q = pa.rondas[8].q; pa.rondas[7] = { tipo: 'reto', j: 2, q: pa.rondas[7].q }; });
    await clic(p, 'btn-saltar');
    const jug = async j => (await est(p)).partida.jugadores[j];
    const juega = async (j, acierto, lento) => {
      await espera(p, () => TSJuego.estado().armado, null, 30000);
      if (lento) await dormir(lento);
      await pulsa(p, j); comprueba((await est(p)).quien === j, 'no pulsó ' + j);
      await clic(p, 'btn-ver'); await clic(p, acierto ? 'btn-acierto' : 'btn-fallo');
    };
    // 0) el amarillo pulsa enseguida y acierta
    await juega(0, true); let a = await jug(0);
    comprueba(a.pulsos === 1 && a.msPulso >= 0 && a.msPulso < 1500 && a.mejor === 1, 'primera pulsación: ' + JSON.stringify(a));
    await clic(p, 'btn-siguiente');
    // 1) una pausa con los pulsadores activos no cuenta como tardanza
    await espera(p, () => TSJuego.estado().armado, null, 30000);
    await clic(p, 'btn-pausa'); await dormir(800); await clic(p, 'btn-reanudar');
    await juega(0, true); let b2 = await jug(0);
    comprueba(b2.pulsos === 2 && b2.msPulso - a.msPulso < 2000 && b2.mejor === 2, 'pulsación tras la pausa: ' + JSON.stringify([a, b2]));
    await clic(p, 'btn-siguiente');
    // 2 y 3) el verde tarda y falla
    await juega(1, false, 600); await clic(p, 'btn-siguiente');
    await juega(1, false, 600); let v = await jug(1);
    comprueba(v.pulsos === 2 && v.msPulso >= 5000 && v.fallos === 2 && v.mejor === 0, 'el lento: ' + JSON.stringify(v));
    await clic(p, 'btn-siguiente');
    // 4) tercer acierto del amarillo… que el juez deshace
    await juega(0, true); a = await jug(0); comprueba(a.mejor === 3 && a.racha === 3 && a.puntos === 350, 'racha de tres: ' + JSON.stringify(a));
    await clic(p, 'btn-deshacer'); a = await jug(0); comprueba(a.mejor === 2 && a.racha === 2 && a.puntos === 200 && a.pulsos === 3, 'deshacer la racha: ' + JSON.stringify(a));
    await clic(p, 'btn-fallo'); a = await jug(0); comprueba(a.mejor === 2 && a.racha === 0 && a.fallos === 1 && a.puntos === 100, 'tras corregir: ' + JSON.stringify(a));
    await clic(p, 'btn-siguiente');
    // 5) el azul falla una
    await juega(2, false); await clic(p, 'btn-siguiente');
    // 6) melodía y 7) reto: no cuentan para la rapidez
    await juega(2, true); let z = await jug(2); comprueba(z.pulsos === 1 && z.mejor === 1, 'la melodía contó como pulsación: ' + JSON.stringify(z));
    await clic(p, 'btn-siguiente');
    await juega(2, false); z = await jug(2); comprueba(z.pulsos === 1 && z.fallos === 2 && z.puntos === -100, 'el reto contó como pulsación: ' + JSON.stringify(z));
    // se termina aquí
    const antes = (await dicho(p)).length;
    await clic(p, 'btn-pausa'); await clic(p, 'btn-terminar'); await clic(p, 'dialogo-si');
    await espera(p, () => TSJuego.estado().pantalla === 'p-final');
    let filas = await p.evaluate(() => ({ oculto: document.getElementById('premios').hidden, vistos: document.querySelectorAll('#premios > li:not([hidden])').length, total: document.querySelectorAll('#premios > li').length }));
    comprueba(!filas.oculto && filas.total === 3 && filas.vistos === 0, 'los premios salen antes de anunciarlos: ' + JSON.stringify(filas));
    const premios = await p.evaluate(() => TSJuego.premios());
    comprueba(premios.map(x => x.id + ':' + x.js.join('+')).join() === 'rapido:0,racha:0,fallon:1+2', 'premios: ' + JSON.stringify(premios));
    comprueba(/^0,\d s de media al pulsar$/.test(premios[0].detalle) && premios[1].detalle === '2 aciertos seguidos' && premios[2].detalle === '2 fallos', 'detalles: ' + premios.map(x => x.detalle));
    // van saliendo de uno en uno, al ritmo del presentador
    const orden = [];
    for (let k = 1; k <= 3; k++) { await espera(p, k => document.querySelectorAll('#premios > li:not([hidden])').length >= k, k, 20000); orden.push(await p.evaluate(() => [...document.querySelectorAll('#premios > li:not([hidden])')].map(li => li.id).join())); }
    comprueba(orden[2] === 'premio-rapido,premio-racha,premio-fallon' && orden[0].startsWith('premio-rapido'), 'orden de aparición: ' + orden);
    await espera(p, n => window.__dicho.length >= n + 5, antes, 20000);
    const dichos = (await dicho(p)).slice(antes);
    comprueba(dichos.join('|') === 'f:gana_amarillo f:enhorabuena|f:premios|f:premio_rapido f:color_amarillo|f:premio_racha f:color_amarillo|f:premio_fallon f:color_verde f:color_azul', 'lo que dijo en el final: ' + dichos.join('|'));
    const textos = await p.evaluate(() => [...document.querySelectorAll('#premios > li')].map(li => [li.querySelector('.premio-titulo').textContent, li.querySelector('.premio-nombres').textContent, li.querySelector('.premio-detalle').textContent, li.getAttribute('aria-label')].join(' / ')));
    comprueba(textos[0].startsWith('El más rápido / Amarillo / 0,') && textos[1] === 'La mejor racha / Amarillo / 2 aciertos seguidos / La mejor racha: Amarillo, 2 aciertos seguidos' && textos[2].startsWith('El más fallón / Verde y Azul / 2 fallos'), 'textos de los premios: ' + JSON.stringify(textos));
    const caja = await p.evaluate(() => { const r = document.getElementById('premios').getBoundingClientRect(); return { izq: r.left, der: r.right, ancho: innerWidth, desborde: document.documentElement.scrollWidth > innerWidth + 1, filas: [...document.querySelectorAll('#premios > li')].map(li => { const c = li.getBoundingClientRect(); return [Math.round(c.left), Math.round(c.right), Math.round(c.height)]; }) }; });
    comprueba(!caja.desborde && caja.filas.every(f => f[0] >= 0 && f[1] <= caja.ancho && f[2] >= 40 && f[2] < 110), 'caja de premios: ' + JSON.stringify(caja));

    // --- reglas de los premios, con marcadores puestos a mano ---
    const con = datos => p.evaluate(datos => { const js = TSJuego.estado().partida.jugadores; js.forEach((j, k) => Object.assign(j, { mejor: 0, fallos: 0, pulsos: 0, msPulso: 0 }, datos[k])); return TSJuego.premios().map(x => x.id + ':' + x.js.join('+')).join(); }, datos);
    comprueba(await con([{}, {}, {}]) === '', 'premios sin haber jugado');
    comprueba(await con([{ fallos: 1 }, { fallos: 1 }, { fallos: 1 }]) === '', 'premio que comparten todos');
    comprueba(await con([{ mejor: 1 }, { mejor: 1 }, {}]) === '', 'racha de un solo acierto');
    comprueba(await con([{ mejor: 4 }, { mejor: 4 }, { mejor: 2 }]) === 'racha:0+1', 'racha compartida');
    comprueba(await con([{ pulsos: 1, msPulso: 100 }, { pulsos: 2, msPulso: 4000 }, { pulsos: 3, msPulso: 9000 }]) === 'rapido:1', 'una sola pulsación no basta si otros tienen dos');
    comprueba(await con([{ pulsos: 1, msPulso: 900 }, { pulsos: 1, msPulso: 300 }, {}]) === 'rapido:1', 'rapidez con una pulsación cada uno');
    comprueba(await con([{ pulsos: 2, msPulso: 1010 }, { pulsos: 2, msPulso: 1040 }, { pulsos: 2, msPulso: 3000 }]) === 'rapido:0+1', 'empate en rapidez por décimas');
    comprueba(await con([{ pulsos: 2, msPulso: 1000 }, {}, {}]) === 'rapido:0', 'solo uno ha pulsado');

    // --- revancha a mitad del anuncio: no se arrastra nada ---
    await clic(p, 'btn-revancha');
    await espera(p, () => TSJuego.estado().pantalla === 'p-juego');
    let e = await est(p); comprueba(e.partida.jugadores.every(j => j.mejor === 0 && j.pulsos === 0 && j.msPulso === 0 && j.fallos === 0 && j.puntos === 0), 'la revancha arrastra estadísticas');
    const n0 = (await dicho(p)).length;
    await clic(p, 'btn-saltar'); await espera(p, () => ['leyendo', 'votando'].includes(TSJuego.estado().fase));
    await clic(p, 'btn-pausa'); await clic(p, 'btn-terminar'); await clic(p, 'dialogo-si');
    await espera(p, () => TSJuego.estado().pantalla === 'p-final');
    await dormir(1500);
    filas = await p.evaluate(() => ({ oculto: document.getElementById('premios').hidden, total: document.querySelectorAll('#premios > li').length }));
    comprueba(filas.oculto && filas.total === 0, 'premios en una partida sin jugar: ' + JSON.stringify(filas));
    comprueba(!(await dicho(p)).slice(n0).some(x => x.includes('premio')), 'anunció premios que no hay: ' + (await dicho(p)).slice(n0));
    comprueba(errores.length === 0, 'errores: ' + errores.join(' | '));
  },

  async repetir(b) {
    const { p, errores } = await abrir(b, { vel: 4 });
    await espiar(p);
    await prepara(p, 3, 10, 'mixto'); await clic(p, 'btn-empezar');
    await espera(p, () => TSJuego.estado().fase === 'entrada');
    const q0 = await ponNormal(p, 0); await ponNormal(p, 1, 'melodia'); await ponNormal(p, 2); await ponNormal(p, 3);
    await p.evaluate(() => { const pa = TSJuego.estado().partida; pa.rondas[2] = { tipo: 'reto', j: 1, q: pa.rondas[2].q }; });
    await clic(p, 'btn-saltar');
    const boton = () => p.evaluate(() => { const b = document.getElementById('btn-releer'), n = document.getElementById('btn-nadie'); const r = b.getBoundingClientRect(), s = n.getBoundingClientRect(), z = document.getElementById('zona-pulsadores').getBoundingClientRect(), u = document.getElementById('pulsadores').getBoundingClientRect(); const e = TSJuego.estado();
      return { oculto: b.hidden, off: b.disabled, texto: b.textContent, fase: e.fase, armado: e.armado, estado: document.getElementById('panel-estado').textContent, nadie: n.hidden, caja: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], mismaFila: Math.abs(r.top - s.top) < 2, dentro: r.left >= z.left - 1 && s.right <= z.right + 1 && r.bottom <= z.bottom + 1, bajo: r.top >= u.bottom - 1, sinPisar: r.right <= s.left + 1 }; });
    // 1) mientras lee no se puede repetir
    await espera(p, () => TSJuego.estado().fase === 'leyendo');
    let m = await boton(); comprueba(!m.oculto && m.off && m.texto === 'Repetir pregunta' && !m.nadie, 'botón durante la lectura: ' + JSON.stringify(m));
    await espera(p, q => window.__dicho.includes('p:' + q), q0, 20000);
    await clic(p, 'btn-releer'); comprueba((await est(p)).fase === 'leyendo' && (await dicho(p)).filter(x => x === 'p:' + q0).length === 1, 'se repitió durante la lectura: ' + (await est(p)).fase + ' ' + (await dicho(p)).join('|'));
    // 2) al terminar de leer, sí
    await espera(p, () => TSJuego.estado().fase === 'abierta', null, 40000);
    m = await boton(); comprueba(!m.off && m.mismaFila && m.dentro && m.bajo && m.sinPisar && m.caja[3] >= 34 && m.caja[2] >= 100, 'botón con la cuenta abierta: ' + JSON.stringify(m));
    await espera(p, () => Number(document.getElementById('panel-estado').textContent) <= 11, null, 20000);
    await p.tap('#btn-releer');
    m = await boton(); comprueba(m.fase === 'leyendo' && m.armado && m.off && m.estado === 'El presentador repite la pregunta', 'al repetir: ' + JSON.stringify(m));
    comprueba((await dicho(p)).slice(-1)[0] === 'p:' + q0, 'no volvió a leer la pregunta: ' + (await dicho(p)).slice(-2));
    // la cuenta vuelve a empezar, sin otro aviso de «ya se puede pulsar»
    await espera(p, () => TSJuego.estado().fase === 'abierta', null, 40000);
    m = await boton(); comprueba(/^1[45]$/.test(m.estado) && !m.off && m.armado, 'cuenta tras repetir: ' + JSON.stringify(m));
    comprueba((await p.evaluate(() => window.__avisos)) === 1, 'avisos de pulsadores: ' + await p.evaluate(() => window.__avisos));
    // se puede pulsar mientras la repite
    await p.waitForTimeout(150); await p.tap('#btn-releer');
    comprueba((await est(p)).fase === 'leyendo', 'segunda repetición');
    await pulsa(p, 2); let e = await est(p); comprueba(e.fase === 'respondiendo' && e.quien === 2, 'no se pudo pulsar durante la repetición: ' + e.fase);
    const voces = (await dicho(p)).length; await dormir(700);
    comprueba((await est(p)).fase === 'respondiendo', 'la repetición siguió tras pulsar');
    await clic(p, 'btn-ver'); await clic(p, 'btn-acierto'); await clic(p, 'btn-siguiente');
    // 3) con una melodía no hay nada que releer (ya está «Oír otra vez»)
    await espera(p, () => TSJuego.estado().fase === 'leyendo' && TSJuego.estado().armado, null, 30000);
    m = await boton(); comprueba(m.oculto && !m.nadie && !(await p.locator('#btn-repetir').isHidden()), 'botón con melodía: ' + JSON.stringify(m));
    await p.evaluate(() => document.getElementById('btn-releer').click());
    await clic(p, 'btn-nadie'); await clic(p, 'btn-siguiente');
    // 4) en un reto también, y el tiempo vuelve a contar entero
    await espera(p, () => TSJuego.estado().fase === 'abierta', null, 40000);
    m = await boton(); comprueba(!m.oculto && !m.off && m.nadie && m.dentro, 'botón en un reto: ' + JSON.stringify(m));
    await espera(p, () => Number(document.getElementById('panel-estado').textContent) <= 9, null, 20000);
    await clic(p, 'btn-releer');
    await espera(p, () => TSJuego.estado().fase === 'abierta', null, 40000);
    comprueba(/^1[45]$/.test((await boton()).estado), 'cuenta del reto tras repetir');
    // en pausa no se repite
    await clic(p, 'btn-pausa'); await p.evaluate(() => document.getElementById('btn-releer').click());
    e = await est(p); comprueba(e.fase === 'abierta' && e.enPausa, 'se repitió en pausa');
    await clic(p, 'btn-reanudar');
    await pulsa(p, 1); await clic(p, 'btn-ver'); await clic(p, 'btn-fallo'); await clic(p, 'btn-siguiente');
    // 5) si se apaga la voz, el botón desaparece
    await espera(p, () => TSJuego.estado().fase === 'abierta', null, 40000);
    await clic(p, 'btn-pausa'); await clic(p, 'int-voz'); await clic(p, 'btn-reanudar');
    m = await boton(); comprueba(m.oculto, 'botón con la voz apagada: ' + JSON.stringify(m));
    await p.evaluate(() => document.getElementById('btn-releer').click());
    comprueba((await est(p)).fase === 'abierta', 'se repitió sin voz');
    await pulsa(p, 0); await clic(p, 'btn-ver'); await clic(p, 'btn-acierto'); await clic(p, 'btn-siguiente');
    await espera(p, () => ['leyendo', 'abierta'].includes(TSJuego.estado().fase));
    comprueba((await boton()).oculto, 'botón sin voz en la ronda siguiente');
    comprueba(errores.length === 0, 'errores: ' + errores.join(' | '));
    await p.context().close();
    // 6) pulsando «desde el principio»: tampoco se repite hasta que termina de leer
    const d = await abrir(b, { vel: 4 });
    await prepara(d.p, 2, 10, 'mixto'); await clic(d.p, 'pulsar-inicio'); await clic(d.p, 'btn-empezar');
    await espera(d.p, () => TSJuego.estado().fase === 'entrada');
    await ponNormal(d.p, 0); await clic(d.p, 'btn-saltar');
    await espera(d.p, () => TSJuego.estado().fase === 'leyendo' && TSJuego.estado().armado);
    comprueba(await d.p.evaluate(() => { const b = document.getElementById('btn-releer'); return !b.hidden && b.disabled; }), 'botón al pulsar desde el principio');
    await espera(d.p, () => TSJuego.estado().fase === 'abierta', null, 40000);
    await d.p.waitForTimeout(150); await d.p.tap('#btn-releer');
    e = await est(d.p); comprueba(e.fase === 'leyendo' && e.armado, 'repetir pulsando desde el principio: ' + e.fase);
    comprueba(d.errores.length === 0, 'errores: ' + d.errores.join(' | '));
  },
};
(async () => {
  const b = await navegador();
  await pruebas[cual](b);
  console.log('OK', cual);
  await b.close();
})().catch(e => { console.error('FALLO', cual, e.message.split('\n').slice(0, 3).join(' ')); process.exit(1); });
