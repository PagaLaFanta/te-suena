// Partidas completas con acciones al azar, comparadas con un modelo independiente de la puntuación.
const { navegador, abrir, est, espera, enFase, pulsa, clic, prepara, comprueba, azar } = require('./comun');
const SEMILLA = Number(process.argv[2] || 1), PARTIDAS = Number(process.argv[3] || 4);
const txt = n => n < 0 ? '\u2212' + Math.abs(n) : String(n);
(async () => {
  const b = await navegador(); const r = azar(SEMILLA); const elige = v => v[Math.floor(r() * v.length)];
  const cuenta = {};
  for (let g = 0; g < PARTIDAS; g++) {
    const n = 2 + (g + SEMILLA) % 4, total = elige([10, 16, 24]), modo = elige(['familiar', 'adultos', 'mixto']);
    const { p, ctx, errores } = await abrir(b, { vel: 40 });
    await prepara(p, n, total, modo);
    await clic(p, 'btn-empezar');
    await espera(p, () => TSJuego.estado().pantalla === 'p-juego');
    let e = await est(p);
    comprueba(e.partida.jugadores.length === n, 'jugadores');
    comprueba(e.partida.rondas.length === total, 'rondas ' + e.partida.rondas.length + ' vs ' + total);
    // estructura de la partida
    const ids = e.partida.rondas.map(x => x.q); comprueba(new Set(ids).size === ids.length, 'preguntas repetidas en la partida');
    const ultimaEspecial = total - Math.max(3, Math.ceil(total * 0.25));   // después, ni duelos ni retos
    e.partida.rondas.forEach((x, k) => {
      const esDuelo = (k + 1) % 4 === 0 && k < ultimaEspecial; comprueba((x.tipo === 'duelo') === esDuelo, 'duelo en ronda ' + (k + 1));
      if (k >= ultimaEspecial) comprueba(x.tipo === 'normal', 'ronda especial en el tramo final: ' + (k + 1) + ' de ' + total + ' es ' + x.tipo);
      if (x.tipo === 'duelo') comprueba(x.a !== x.b && x.a < n && x.b < n, 'pareja de duelo');
      if (x.tipo === 'reto') comprueba(x.j < n, 'retado');
    });
    comprueba(e.partida.rondas.filter(x => x.tipo === 'reto').length >= Math.floor(ultimaEspecial / 5) - 1 && e.partida.rondas.some(x => x.tipo === 'reto'), 'retos');
    const modelo = Array.from({ length: n }, () => ({ puntos: 0, racha: 0, aciertos: 0, fallos: 0 }));
    if (r() < 0.5) await clic(p, 'btn-saltar');
    let rondasJugadas = 0;
    for (;;) {
      await enFase(p, ['leyendo', 'abierta']);
      e = await est(p);
      const i = e.partida.i, ronda = e.partida.rondas[i];
      const puede = j => ronda.tipo === 'duelo' ? (j === ronda.a || j === ronda.b) : ronda.tipo === 'reto' ? j === ronda.j : true;
      const dom = await p.evaluate(() => ({ dis: [...document.querySelectorAll('.pulsador')].map(x => x.disabled), nadie: document.getElementById('btn-nadie').hidden, num: document.getElementById('hud-numero').textContent, zonas: ['pulsadores', 'juez', 'resultado', 'entrada'].filter(z => !document.getElementById('zona-' + z).hidden) }));
      comprueba(dom.zonas.join() === 'pulsadores', 'zona visible ' + dom.zonas);
      comprueba(dom.num === (i + 1) + '/' + total, 'número de pregunta ' + dom.num);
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
                e.partida.jugadores.forEach((jg, j) => comprueba(jg.puntos === modelo[j].puntos && jg.racha === modelo[j].racha && jg.aciertos === modelo[j].aciertos && jg.fallos === modelo[j].fallos, 'deshacer no restauró al jugador ' + j));
                ac = !ac; await clic(p, ac ? 'btn-acierto' : 'btn-fallo');
              }
              resultado = { j: quien, acierto: ac };
            }
          }
        }
      }
      await enFase(p, ['resultado']);
      if (resultado) { const m = modelo[resultado.j]; if (resultado.acierto) { m.racha++; m.aciertos++; m.puntos += 100 + (m.racha >= 3 ? 50 : 0); } else { m.racha = 0; m.fallos++; m.puntos -= 100; } }
      e = await est(p);
      comprueba(e.fase === 'resultado' && e.partida.resuelta === true, 'fase resultado');
      e.partida.jugadores.forEach((jg, j) => comprueba(jg.puntos === modelo[j].puntos && jg.racha === modelo[j].racha && jg.aciertos === modelo[j].aciertos && jg.fallos === modelo[j].fallos, `ronda ${i + 1} jugador ${j}: ${JSON.stringify(jg)} vs ${JSON.stringify(modelo[j])} (${accion})`));
      const marc = await p.evaluate(() => [...document.querySelectorAll('.marca-puntos')].map(x => x.textContent));
      marc.forEach((t, j) => comprueba(t === txt(modelo[j].puntos), 'marcador ' + j + ': ' + t));
      const guardada = await p.evaluate(() => JSON.parse(localStorage.getItem('tesuena.partida.v1')));
      comprueba(guardada && guardada.i === i && guardada.resuelta === true && guardada.jugadores.every((jg, j) => jg.puntos === e.partida.jugadores[j].puntos), 'partida guardada');
      rondasJugadas++;
      const ultima = i === total - 1;
      comprueba((await p.evaluate(() => document.getElementById('btn-siguiente').textContent)) === (ultima ? 'Ver el podio' : 'Siguiente'), 'texto de siguiente');
      // doble toque en «Siguiente»: no debe saltarse una pregunta
      const tras = await p.evaluate(() => { const b = document.getElementById('btn-siguiente'); b.click(); b.click(); const e = TSJuego.estado(); return [e.partida.i, e.pantalla]; });
      if (ultima) { comprueba(tras[1] === 'p-final', 'no llegó al final'); break; }
      comprueba(tras[0] === i + 1, 'doble siguiente saltó pregunta: ' + tras);
    }
    await espera(p, () => TSJuego.estado().pantalla === 'p-final');
    comprueba(rondasJugadas === total, 'rondas jugadas');
    const fin = await p.evaluate(() => ({ titulo: document.getElementById('final-titulo').textContent, filas: [...document.querySelectorAll('.clasificado')].map(li => [li.querySelector('.clasificado-puesto').textContent, li.querySelector('.clasificado-nombre').textContent, li.querySelector('.clasificado-puntos').textContent]), podio: document.querySelectorAll('.podio-plaza').length, guardada: localStorage.getItem('tesuena.partida.v1') }));
    comprueba(fin.guardada === null, 'la partida terminada sigue guardada');
    comprueba(fin.filas.length === n && fin.podio === Math.min(3, n), 'filas del final');
    const pts = modelo.map(m => m.puntos), max = Math.max(...pts), ganadores = pts.filter(x => x === max).length;
    comprueba(ganadores > 1 ? fin.titulo === '¡Empate!' : fin.titulo.startsWith('¡Gana '), 'título final: ' + fin.titulo);
    for (let k = 1; k < fin.filas.length; k++) comprueba(Number(fin.filas[k][0]) >= Number(fin.filas[k - 1][0]), 'orden del final');
    comprueba(fin.filas.map(f => f[2]).join() === [...pts].sort((x, y) => y - x).map(txt).join(), 'puntos del final');
    // revancha: mismos jugadores, puntos a cero, preguntas distintas
    await clic(p, 'btn-revancha'); await enFase(p, ['leyendo']);
    e = await est(p); comprueba(e.partida.jugadores.every(j => j.puntos === 0) && e.partida.i === 0, 'revancha');
    const repetidas = e.partida.rondas.filter(x => ids.includes(x.q)).length;
    comprueba(errores.length === 0, 'errores de consola: ' + errores.slice(0, 5).join(' | '));
    console.log(`partida ${g + 1}: ${n} jugadores, ${total} preguntas, ${modo}; puntos ${pts.join('/')}; repetidas en la revancha ${repetidas}`);
    await ctx.close();
  }
  console.log('OK partidas', JSON.stringify(cuenta));
  await b.close();
})().catch(e => { console.error('FALLO', e.message.split('\n').slice(0, 3).join(' ')); process.exit(1); });
