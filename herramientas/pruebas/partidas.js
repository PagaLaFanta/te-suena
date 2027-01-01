// Partidas completas con acciones al azar, comparadas con un modelo independiente de la puntuación.
const { navegador, abrir, est, espera, enFase, pulsa, clic, prepara, comprueba, azar } = require('./comun');
const SEMILLA = Number(process.argv[2] || 1), PARTIDAS = Number(process.argv[3] || 4);
const txt = n => n < 0 ? '\u2212' + Math.abs(n) : String(n);
(async () => {
  const b = await navegador(); const r = azar(SEMILLA); const elige = v => v[Math.floor(r() * v.length)];
  const cuenta = {};
  for (let g = 0; g < PARTIDAS; g++) {
    const n = 2 + (g * 3 + SEMILLA) % 7,   // de 2 a 8 jugadores
       total = elige([10, 16, 24]), modo = elige(['familiar', 'adultos', 'mixto']);
    const { p, ctx, errores } = await abrir(b, { vel: 40 });
    await prepara(p, n, total, modo);
    // la mitad de las partidas, por equipos
    const porEquipos = (g + SEMILLA) % 2 === 1;
    if (porEquipos) { await clic(p, 'equipos-si'); if (r() < 0.6) await clic(p, 'btn-mezclar'); cuenta.equipos = (cuenta.equipos || 0) + 1; }
    await clic(p, 'btn-empezar');
    await espera(p, () => TSJuego.estado().pantalla === 'p-juego');
    let e = await est(p);
    comprueba(e.partida.jugadores.length === n, 'jugadores');
    const eq = e.partida.jugadores.map(j => j.eq);
    comprueba(e.partida.equipos === porEquipos && (!porEquipos || (eq.includes(0) && eq.includes(1))), 'equipos de la partida: ' + e.partida.equipos + ' ' + eq);
    const rivales = j => porEquipos ? eq.filter(x => x !== eq[j]).length : n - 1;
    const total2 = (js, k) => js.reduce((t, j, i) => t + (eq[i] === k ? j.puntos : 0), 0);
    comprueba(e.partida.rondas.length === total, 'rondas ' + e.partida.rondas.length + ' vs ' + total);
    // estructura de la partida
    const ids = e.partida.rondas.map(x => x.q); comprueba(new Set(ids).size === ids.length, 'preguntas repetidas en la partida');
    const ultimaEspecial = total - Math.max(3, Math.ceil(total * 0.25));   // después, ni duelos ni retos
    e.partida.rondas.forEach((x, k) => {
      const esDuelo = (k + 1) % 4 === 0 && k < ultimaEspecial; comprueba((x.tipo === 'duelo') === esDuelo, 'duelo en ronda ' + (k + 1));
      if (k >= ultimaEspecial) comprueba(x.tipo === 'normal', 'ronda especial en el tramo final: ' + (k + 1) + ' de ' + total + ' es ' + x.tipo);
      if (x.tipo === 'duelo') comprueba(x.a !== x.b && x.a < n && x.b < n && (!porEquipos || eq[x.a] !== eq[x.b]), 'pareja de duelo: ' + x.a + ' y ' + x.b + ' ' + eq);
      if (x.tipo === 'reto') comprueba(x.j < n, 'retado');
      comprueba(x.tipo === 'reto' ? Array.isArray(x.op) : x.op === undefined, 'temas a elegir en la ronda ' + (k + 1));
    });
    // temas a elegir en los retos: tres preguntas de temas distintos, con la suya entre ellas, y ninguna repetida en la partida
    const cat = await p.evaluate(() => Object.fromEntries(TS_PREGUNTAS.map(q => [q.id, q.c])));
    const extras = [];
    e.partida.rondas.filter(x => x.op).forEach(x => {
      comprueba(x.op.length === 3 && x.op.includes(x.q) && new Set(x.op.map(id => cat[id])).size === 3, 'temas del reto: ' + JSON.stringify(x.op));
      x.op.filter(id => id !== x.q).forEach(id => extras.push(id));
    });
    comprueba(new Set(extras).size === extras.length && !extras.some(id => ids.includes(id)), 'preguntas de reto repetidas en la partida');
    comprueba(e.partida.rondas.filter(x => x.tipo === 'reto').length >= Math.floor(ultimaEspecial / 5) - 1 && e.partida.rondas.some(x => x.tipo === 'reto'), 'retos');
    const modelo = Array.from({ length: n }, () => ({ puntos: 0, racha: 0, aciertos: 0, fallos: 0, mejor: 0 }));
    let votaciones = 0;
    if (r() < 0.5) await clic(p, 'btn-saltar');
    let rondasJugadas = 0, desempatesJugados = 0;
    for (;;) {
      await enFase(p, ['votando', 'leyendo', 'abierta']);
      e = await est(p);
      if (e.fase === 'votando') {
        // reto: los demás votan el tema (o no), y sale el más votado
        votaciones++;
        const r0 = e.partida.rondas[e.partida.i], op = r0.op.slice();
        const d0 = await p.evaluate(() => ({ zonas: ['pulsadores', 'juez', 'resultado', 'entrada', 'voto'].filter(z => !document.getElementById('zona-' + z).hidden), nombres: [...document.querySelectorAll('#voto-opciones .voto-nombre')].map(x => x.textContent), cartel: document.getElementById('cartel').textContent, cuenta: document.getElementById('voto-cuenta').textContent }));
        comprueba(d0.zonas.join() === 'voto' && d0.nombres.length === op.length && new Set(d0.nombres).size === op.length && d0.cartel.startsWith('Reto'), 'pantalla de votación: ' + JSON.stringify(d0));
        const votantes = rivales(r0.j);
        comprueba(d0.cuenta === 'Votos: 0 de ' + votantes, 'recuento inicial: ' + d0.cuenta + ' esperaba ' + votantes);
        const pre = await p.evaluate(j => { const a = TSJuego.estado().fase; document.getElementById('pulsador-' + j).dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', button: 0, bubbles: true, cancelable: true })); ['btn-acierto', 'btn-fallo', 'btn-siguiente', 'btn-ver', 'btn-deshacer', 'btn-nadie', 'btn-releer', 'btn-repetir'].forEach(id => document.getElementById(id).click()); return [a, TSJuego.estado().fase, TSJuego.estado().quien]; }, r0.j);
        comprueba(pre[0] !== 'votando' || (pre[1] === 'votando' && pre[2] === null), 'se pudo pulsar durante la votación: ' + pre);
        const modoVoto = elige(['todos', 'todos', 'algunos', 'nadie', 'cerrar']);
        cuenta['voto-' + modoVoto] = (cuenta['voto-' + modoVoto] || 0) + 1;
        const votos = op.map(() => 0);
        const cuantos = modoVoto === 'todos' ? votantes + 2 : modoVoto === 'algunos' ? Math.floor(r() * votantes) : modoVoto === 'cerrar' ? Math.floor(r() * 2) : 0;   // (con «todos» sobran dos toques: no deben contar)
        for (let v = 0; v < cuantos; v++) {
          const k = Math.floor(r() * op.length);
          const contado = await p.evaluate(k => { const a = TSJuego.estado(); if (a.fase !== 'votando' || a.voto.elegida !== null) return null; const antes = a.voto.locales.length; document.getElementById('voto-' + k).click(); return TSJuego.estado().voto ? TSJuego.estado().voto.locales.length - antes : null; }, k);
          if (contado === null) break;
          comprueba(contado === (v < votantes ? 1 : 0), 'voto ' + (v + 1) + ' de ' + votantes + ' contó ' + contado);
          if (contado) votos[k]++;
        }
        if (modoVoto === 'cerrar') await p.evaluate(() => { if (TSJuego.estado().fase === 'votando') document.getElementById('btn-cerrar-voto').click(); });
        await espera(p, i0 => { const a = TSJuego.estado(); return a.fase !== 'votando' || (a.voto && a.voto.elegida !== null) || a.partida.i !== i0; }, e.partida.i);
        e = await est(p);
        const r1 = e.partida.rondas[e.partida.i];
        comprueba(r1.op === undefined && op.includes(r1.q), 'tras votar: ' + JSON.stringify(r1));
        const max = Math.max(...votos);
        comprueba(votos[op.indexOf(r1.q)] === max, 'no salió el tema más votado: ' + votos + ' → ' + op.indexOf(r1.q));
        if (e.voto) comprueba(e.voto.suerte === (votos.filter(x => x === max).length > 1), 'empate mal señalado: ' + votos + ' ' + e.voto.suerte);
        const idsAhora = e.partida.rondas.map(x => x.q); comprueba(new Set(idsAhora).size === idsAhora.length, 'pregunta repetida tras la votación');
        await enFase(p, ['leyendo', 'abierta']);
        e = await est(p);
        comprueba(e.voto === null, 'la votación sigue abierta en la pregunta');
      }
      const i = e.partida.i, ronda = e.partida.rondas[i];
      const puede = j => ronda.tipo === 'duelo' ? (j === ronda.a || j === ronda.b) : ronda.tipo === 'reto' ? j === ronda.j : ronda.tipo === 'desempate' ? ronda.js.includes(j) : true;
      comprueba((ronda.tipo === 'desempate') === (i >= total), 'desempate fuera de sitio: ' + i + ' ' + ronda.tipo);
      const dom = await p.evaluate(() => ({ dis: [...document.querySelectorAll('.pulsador')].map(x => x.disabled), nadie: document.getElementById('btn-nadie').hidden, num: document.getElementById('hud-numero').textContent, zonas: ['pulsadores', 'juez', 'resultado', 'entrada', 'voto'].filter(z => !document.getElementById('zona-' + z).hidden) }));
      comprueba(dom.zonas.join() === 'pulsadores', 'zona visible ' + dom.zonas);
      comprueba(dom.num === (i < total ? (i + 1) + '/' + total : 'Desempate'), 'número de pregunta ' + dom.num);
      dom.dis.forEach((d, j) => comprueba(d === !puede(j), 'pulsador ' + j + ' habilitado mal'));
      comprueba(dom.nadie === (ronda.tipo === 'reto'), 'botón nadie');
      // toques que no deben hacer nada
      const sinArmar = await p.evaluate(j => { const a = TSJuego.estado(); if (a.armado) return null; document.getElementById('pulsador-' + j).dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', button: 0, bubbles: true, cancelable: true })); const d = TSJuego.estado(); return [a.fase, d.fase, d.quien]; }, [...Array(n).keys()].find(puede));
      if (sinArmar) comprueba(sinArmar[0] === sinArmar[1] && sinArmar[2] === null, 'pulsó sin armar: ' + sinArmar);
      const fuera = [...Array(n).keys()].filter(j => !puede(j));
      const ocultos = await p.evaluate(() => { const a = TSJuego.estado().fase; ['btn-acierto', 'btn-fallo', 'btn-siguiente', 'btn-ver', 'btn-deshacer', 'btn-saltar'].forEach(id => document.getElementById(id).click()); return [a, TSJuego.estado().fase]; });
      comprueba(ocultos[0] === ocultos[1], 'botones ocultos cambiaron la fase: ' + ocultos);
      const opciones = ['pronto', 'pronto', 'abierta', 'abierta', 'agotar']; if (ronda.tipo !== 'reto') opciones.push('saltar');
      const accion = elige(opciones);
      cuenta[accion] = (cuenta[accion] || 0) + 1;
      let quien = null, resultado = null;   // resultado: {j, acierto}
      if (accion === 'saltar') { await clic(p, 'btn-nadie'); }
      else if (accion === 'agotar') { await enFase(p, ['resultado']); if (ronda.tipo === 'reto') resultado = { j: ronda.j, acierto: false }; }
      else {
        if (accion === 'abierta') await enFase(p, ['abierta']);
        await espera(p, () => TSJuego.estado().armado);
        if (fuera.length) { const q0 = await p.evaluate(j => { document.getElementById('pulsador-' + j).dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', button: 0, bubbles: true, cancelable: true })); return TSJuego.estado().quien; }, fuera[0]); comprueba(q0 === null, 'pulsó un jugador que no participa'); }
        const candidatos = [...Array(n).keys()].filter(puede);
        quien = elige(candidatos);
        // dos jugadores pulsan casi a la vez: solo cuenta el primero
        const otro = candidatos.find(j => j !== quien);
        e = await p.evaluate(v => { const ev = () => new PointerEvent('pointerdown', { pointerType: 'touch', button: 0, bubbles: true, cancelable: true }); v.forEach(j => document.getElementById('pulsador-' + j).dispatchEvent(ev())); return JSON.parse(JSON.stringify(TSJuego.estado())); }, otro === undefined ? [quien] : [quien, otro]);
        if (e.fase === 'resultado') { /* se agotó justo antes de pulsar */ quien = null; if (ronda.tipo === 'reto') resultado = { j: ronda.j, acierto: false }; }
        else {
          comprueba(e.fase === 'respondiendo' && e.quien === quien, 'tras pulsar: ' + e.fase + ' ' + e.quien + ' esperaba ' + quien);
          const juicio = elige(['acierto', 'acierto', 'fallo', 'tiempo']);
          cuenta[juicio] = (cuenta[juicio] || 0) + 1;
          if (juicio === 'tiempo') { await enFase(p, ['resultado']); resultado = { j: quien, acierto: false }; }
          else {
            if (r() < 0.5) await p.waitForTimeout(40);
            await clic(p, 'btn-ver'); e = await est(p);
            if (e.fase === 'resultado') resultado = { j: quien, acierto: false };   // se agotó el tiempo justo antes
            else {
              comprueba(e.fase === 'juzgando', 'tras ver respuesta: ' + e.fase);
              const dur = await p.evaluate(j => { document.getElementById('pulsador-' + j).dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', button: 0, bubbles: true, cancelable: true })); document.getElementById('btn-ver').click(); document.getElementById('btn-siguiente').click(); return TSJuego.estado().fase; }, (quien + 1) % n);
              comprueba(dur === 'juzgando', 'toques durante el juicio: ' + dur);
              const visible = await p.evaluate(() => document.getElementById('juez-respuesta-texto').textContent);
              comprueba(visible.length > 0, 'respuesta vacía');
              let ac = juicio === 'acierto';
              await clic(p, ac ? 'btn-acierto' : 'btn-fallo');
              if (r() < 0.35) {   // el juez se equivoca y deshace
                cuenta.deshacer = (cuenta.deshacer || 0) + 1;
                await clic(p, 'btn-deshacer'); e = await est(p);
                comprueba(e.fase === 'juzgando', 'tras deshacer: ' + e.fase);
                e.partida.jugadores.forEach((jg, j) => comprueba(jg.puntos === modelo[j].puntos && jg.racha === modelo[j].racha && jg.aciertos === modelo[j].aciertos && jg.fallos === modelo[j].fallos && jg.mejor === modelo[j].mejor, 'deshacer no restauró al jugador ' + j));
                ac = !ac; await clic(p, ac ? 'btn-acierto' : 'btn-fallo');
              }
              resultado = { j: quien, acierto: ac };
            }
          }
        }
      }
      await enFase(p, ['resultado']);
      if (resultado) { const m = modelo[resultado.j]; if (resultado.acierto) { m.racha++; m.aciertos++; m.mejor = Math.max(m.mejor, m.racha); m.puntos += 100 + (m.racha >= 3 ? 50 : 0); } else { m.racha = 0; m.fallos++; m.puntos -= 100; } }
      e = await est(p);
      comprueba(e.fase === 'resultado' && e.partida.resuelta === true, 'fase resultado');
      e.partida.jugadores.forEach((jg, j) => comprueba(jg.puntos === modelo[j].puntos && jg.racha === modelo[j].racha && jg.aciertos === modelo[j].aciertos && jg.fallos === modelo[j].fallos && jg.mejor === modelo[j].mejor && jg.pulsos >= 0 && jg.pulsos <= rondasJugadas + 1 && jg.msPulso >= 0, `ronda ${i + 1} jugador ${j}: ${JSON.stringify(jg)} vs ${JSON.stringify(modelo[j])} (${accion})`));
      const marc = await p.evaluate(n => Array.from({ length: n }, (_, j) => document.querySelector('#marca-' + j + ' .marca-puntos').textContent), n);
      if (porEquipos) { const tot = await p.evaluate(() => [0, 1].map(k => document.getElementById('equipo-puntos-' + k).textContent + (document.getElementById('equipo-' + k).classList.contains('lider') ? '*' : ''))); const t = [total2(modelo, 0), total2(modelo, 1)]; comprueba(tot.join() === t.map((x, k) => txt(x) + (x > t[1 - k] ? '*' : '')).join(), 'totales de equipo: ' + tot + ' esperaba ' + t); }
      else comprueba(await p.evaluate(() => !document.querySelector('#marcador .equipo')), 'cajas de equipo en una partida individual');
      marc.forEach((t, j) => comprueba(t === txt(modelo[j].puntos), 'marcador ' + j + ': ' + t));
      const guardada = await p.evaluate(() => JSON.parse(localStorage.getItem('tesuena.partida.v1')));
      comprueba(guardada && guardada.i === i && guardada.resuelta === true && guardada.jugadores.every((jg, j) => jg.puntos === e.partida.jugadores[j].puntos), 'partida guardada');
      rondasJugadas++;
      // Acabadas las preguntas, si hay empate en cabeza toca desempate (tres como mucho).
      const ptsAhora = modelo.map(m => m.puntos), tope = Math.max(...ptsAhora);
      const empate = porEquipos ? total2(modelo, 0) === total2(modelo, 1) : ptsAhora.filter(x => x === tope).length > 1;
      const desempate = i >= total - 1 && empate && n > 1 && i - (total - 1) < 3;
      const ultima = i >= total - 1 && !desempate;
      if (desempate) { cuenta.desempate = (cuenta.desempate || 0) + 1; desempatesJugados++; }
      comprueba((await p.evaluate(() => document.getElementById('btn-siguiente').textContent)) === (ultima ? 'Ver el podio' : desempate ? 'Desempate' : 'Siguiente'), 'texto de siguiente');
      // doble toque en «Siguiente»: no debe saltarse una pregunta
      const tras = await p.evaluate(() => { const b = document.getElementById('btn-siguiente'); b.click(); b.click(); const e = TSJuego.estado(); return [e.partida.i, e.pantalla]; });
      if (ultima) { comprueba(tras[1] === 'p-final', 'no llegó al final'); break; }
      comprueba(tras[0] === i + 1, 'doble siguiente saltó pregunta: ' + tras);
    }
    await espera(p, () => TSJuego.estado().pantalla === 'p-final');
    comprueba(rondasJugadas === total + desempatesJugados, 'rondas jugadas');
    const fin = await p.evaluate(() => ({ titulo: document.getElementById('final-titulo').textContent, filas: [...document.querySelectorAll('.clasificado')].map(li => [li.querySelector('.clasificado-puesto').textContent, li.querySelector('.clasificado-nombre').textContent, li.querySelector('.clasificado-puntos').textContent]), podio: document.querySelectorAll('.podio-plaza').length, guardada: localStorage.getItem('tesuena.partida.v1') }));
    comprueba(fin.guardada === null, 'la partida terminada sigue guardada');
    comprueba(fin.filas.length === n && fin.podio === (porEquipos ? 2 : Math.min(3, n)), 'filas del final');
    const pts = modelo.map(m => m.puntos), max = Math.max(...pts), ganadores = pts.filter(x => x === max).length;
    if (porEquipos) { const t = [total2(modelo, 0), total2(modelo, 1)]; comprueba(fin.titulo === (t[0] === t[1] ? '¡Empate!' : '¡Gana el equipo ' + (t[0] > t[1] ? 'Sol' : 'Luna') + '!'), 'título final por equipos: ' + fin.titulo + ' ' + t); }
    else comprueba(ganadores > 1 ? fin.titulo === '¡Empate!' : fin.titulo.startsWith('¡Gana ') && !fin.titulo.includes('equipo'), 'título final: ' + fin.titulo);
    for (let k = 1; k < fin.filas.length; k++) comprueba(Number(fin.filas[k][0]) >= Number(fin.filas[k - 1][0]), 'orden del final');
    comprueba(fin.filas.map(f => f[2]).join() === [...pts].sort((x, y) => y - x).map(txt).join(), 'puntos del final');
    e = await est(p);
    comprueba(votaciones === e.partida.rondas.filter(x => x.tipo === 'reto').length, 'retos sin votación: ' + votaciones);
    // premios: contra el modelo, y se van descubriendo en la pantalla
    const premios = await p.evaluate(() => TSJuego.premios());
    const esperado = (id, valores, minimo) => { const max = Math.max(...valores); const js = valores.map((x, j) => x === max ? j : -1).filter(j => j >= 0); return max >= minimo && js.length < n ? js.join() : null; };
    const dado = id => { const x = premios.find(q => q.id === id); return x ? x.js.join() : null; };
    comprueba(dado('racha') === esperado('racha', modelo.map(m => m.mejor), 2), 'premio a la racha: ' + JSON.stringify(premios) + ' ' + JSON.stringify(modelo));
    comprueba(dado('fallon') === esperado('fallon', modelo.map(m => m.fallos), 1), 'premio al fallón: ' + JSON.stringify(premios) + ' ' + JSON.stringify(modelo));
    const rap = premios.find(q => q.id === 'rapido');
    if (rap) { const minimo = e.partida.jugadores.some(j => j.pulsos >= 2) ? 2 : 1; const med = e.partida.jugadores.map(j => j.pulsos >= minimo ? Math.round(j.msPulso / j.pulsos / 100) : Infinity); comprueba(rap.js.join() === med.map((x, j) => x === Math.min(...med) ? j : -1).filter(j => j >= 0).join() && /^\d+,\d s de media al pulsar$/.test(rap.detalle), 'premio al más rápido: ' + JSON.stringify(rap) + ' ' + med); }
    comprueba(premios.map(q => q.id).join() === ['rapido', 'racha', 'experto', 'nervioso', 'prudente', 'punteria', 'fallon'].filter(id => premios.some(q => q.id === id)).join(), 'orden de los premios: ' + premios.map(q => q.id));
    await espera(p, k => document.querySelectorAll('#premios > li:not([hidden])').length === k, premios.length, 20000);
    const filas = await p.evaluate(() => ({ oculto: document.getElementById('premios').hidden, t: [...document.querySelectorAll('#premios > li')].map(li => [li.querySelector('.premio-titulo').textContent, li.querySelector('.premio-nombres').textContent, li.querySelector('.premio-detalle').textContent]) }));
    comprueba(filas.oculto === (premios.length === 0) && filas.t.length === premios.length, 'filas de premios: ' + JSON.stringify(filas));
    premios.forEach((q, k) => comprueba(filas.t[k][0] === q.titulo && filas.t[k][2] === q.detalle && q.js.every(j => filas.t[k][1].includes(e.partida.jugadores[j].nombre)), 'fila del premio ' + q.id + ': ' + filas.t[k]));
    cuenta.premios = (cuenta.premios || 0) + premios.length;
    // revancha: mismos jugadores, puntos a cero, preguntas distintas
    await clic(p, 'btn-revancha'); await enFase(p, ['leyendo']);
    e = await est(p); comprueba(e.partida.equipos === porEquipos && e.partida.jugadores.map(j => j.eq).join() === eq.join() && e.partida.jugadores.every(j => j.puntos === 0 && j.mejor === 0 && j.pulsos === 0 && j.msPulso === 0 && j.fallos === 0) && e.partida.i === 0, 'revancha');
    const repetidas = e.partida.rondas.filter(x => ids.includes(x.q)).length;
    comprueba(errores.length === 0, 'errores de consola: ' + errores.slice(0, 5).join(' | '));
    console.log(`partida ${g + 1}: ${n} jugadores, ${total} preguntas, ${modo}; puntos ${pts.join('/')}; repetidas en la revancha ${repetidas}`);
    await ctx.close();
  }
  console.log('OK partidas', JSON.stringify(cuenta));
  await b.close();
})().catch(e => { console.error('FALLO', e.message.split('\n').slice(0, 3).join(' ')); process.exit(1); });
