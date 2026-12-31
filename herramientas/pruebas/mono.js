// Prueba del mono: toques y teclas al azar con entrada real, comprobando que el estado nunca se rompe
// y que al final la partida todavía se puede terminar con normalidad.
const { navegador, abrir, est, espera, enFase, pulsa, clic, comprueba, azar } = require('./comun');
const SEMILLA = Number(process.argv[2] || 1), PASOS = Number(process.argv[3] || 500), VEL = Number(process.argv[4] || 20);
const FASES = [null, 'entrada', 'votando', 'leyendo', 'abierta', 'respondiendo', 'juzgando', 'resultado'];
(async () => {
  const b = await navegador(); const r = azar(SEMILLA);
  const { p, errores } = await abrir(b, { vel: VEL, ancho: 360 + Math.floor(r() * 80), alto: 620 + Math.floor(r() * 240) });
  const tam = p.viewportSize(); const hechos = {}; let finales = 0, ultimoCambio = Date.now(), huella = '';
  for (let k = 0; k < PASOS; k++) {
    const t = r();
    let accion;
    if (t < 0.62) {   // toca un control visible al azar
      const cajas = await p.evaluate(() => [...document.querySelectorAll('button, input, .capa')].filter(e => { const c = e.getBoundingClientRect(); return c.width > 0 && c.height > 0 && getComputedStyle(e).visibility !== 'hidden'; }).map(e => { const c = e.getBoundingClientRect(); return { id: e.id || e.className, x: c.x + c.width * (0.15 + Math.random() * 0.7), y: c.y + c.height * (0.15 + Math.random() * 0.7), dis: !!e.disabled }; }));
      if (cajas.length) { const c = cajas[Math.floor(r() * cajas.length)]; accion = 'toque:' + String(c.id).split(' ')[0].replace(/-\d$/, ''); if (r() < 0.5) await p.touchscreen.tap(c.x, c.y); else await p.mouse.click(c.x, c.y); }
    } else if (t < 0.74) { accion = 'toque-libre'; await p.touchscreen.tap(r() * tam.width, r() * tam.height); }
    else if (t < 0.84) { const tecla = ['1', '2', '3', '4', '5', '6', '7', '8', 'Escape', 'Enter', ' ', 'Tab'][Math.floor(r() * 12)]; accion = 'tecla'; await p.keyboard.press(tecla); }
    else if (t < 0.9) { accion = 'doble-toque'; const x = r() * tam.width, y = tam.height * (0.55 + r() * 0.45); await p.touchscreen.tap(x, y); await p.touchscreen.tap(x, y); }
    else if (t < 0.93) { accion = 'ocultar'; await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); }); }
    else if (t < 0.95) { accion = 'girar'; await p.setViewportSize({ width: 340 + Math.floor(r() * 500), height: 560 + Math.floor(r() * 340) }); }
    else if (t < 0.965) { accion = 'recargar'; await p.reload(); await p.waitForFunction(() => window.TSJuego && document.querySelector('.pantalla.activa')); }
    else { accion = 'esperar'; await p.waitForTimeout(30 + r() * 250); }
    hechos[accion] = (hechos[accion] || 0) + 1;
    const v = await p.evaluate(() => {
      const e = TSJuego.estado(); const vis = id => !document.getElementById(id).hidden;
      const act = [...document.querySelectorAll('.pantalla.activa')].map(x => x.id);
      return { pantalla: e.pantalla, act, fase: e.fase, pausa: e.enPausa, capaPausa: vis('capa-pausa'), capaDialogo: vis('capa-dialogo'), capaAyuda: vis('capa-ayuda'),
        zonas: ['pulsadores', 'juez', 'resultado', 'entrada', 'voto'].filter(z => vis('zona-' + z)), quien: e.quien, armado: e.armado,
        jug: e.partida ? e.partida.jugadores.map(j => [j.puntos, j.racha, j.aciertos, j.fallos, j.mejor, j.pulsos, j.msPulso]) : null, voto: e.voto, ops: e.partida ? e.partida.rondas.filter(x => x.op).length : 0, i: e.partida ? e.partida.i : null, n: e.partida ? e.partida.rondas.length : null,
        nJ: e.ajustes.jugadores.length, cols: e.ajustes.jugadores.map(j => j.color), eqs: e.ajustes.jugadores.map(j => j.eq), pEq: !!(e.partida && e.partida.equipos), pEqs: e.partida ? e.partida.jugadores.map(j => j.eq) : [], cajas: e.pantalla === 'p-juego' ? document.querySelectorAll('#marcador > li.equipo').length : 0, desborde: document.documentElement.scrollWidth > window.innerWidth + 1, foco: document.activeElement && document.activeElement.id };
    });
    const ctx = ` [paso ${k}, ${accion}] ${JSON.stringify(v)}`;
    comprueba(v.act.length === 1 && v.act[0] === v.pantalla, 'pantalla activa' + ctx);
    comprueba(FASES.includes(v.fase), 'fase desconocida' + ctx);
    comprueba(v.pantalla === 'p-juego' ? v.fase !== null : v.fase === null, 'fase fuera de la partida' + ctx);
    if (v.pantalla === 'p-juego') {
      const zonaEsperada = { entrada: 'entrada', votando: 'voto', leyendo: 'pulsadores', abierta: 'pulsadores', respondiendo: 'juez', juzgando: 'juez', resultado: 'resultado' }[v.fase];
      comprueba(v.zonas.join() === zonaEsperada, 'zona' + ctx);
      comprueba(v.i >= 0 && v.i < v.n, 'índice de ronda' + ctx);
      comprueba((v.fase === 'respondiendo' || v.fase === 'juzgando') ? v.quien !== null : true, 'quien' + ctx);
    }
    comprueba(v.pausa === v.capaPausa || (v.pausa && v.capaDialogo), 'pausa y capa' + ctx);
    comprueba(!v.pausa || v.pantalla === 'p-juego', 'pausa fuera de la partida' + ctx);
    if (v.jug) v.jug.forEach(j => comprueba(j[0] % 50 === 0 && j[1] >= 0 && j[2] >= 0 && j[3] >= 0 && j[0] <= j[2] * 150 - j[3] * 100 && j[0] >= j[2] * 100 - j[3] * 100, 'puntuación imposible' + ctx));
    comprueba(v.nJ >= 2 && v.nJ <= 8 && new Set(v.cols).size === v.nJ, 'jugadores en ajustes' + ctx);
    comprueba(v.eqs.every(x => x === 0 || x === 1) && (!v.pEq || (v.pEqs.includes(0) && v.pEqs.includes(1))) && v.cajas === (v.pantalla === 'p-juego' && v.pEq ? 2 : 0), 'equipos' + ctx);
    if (v.jug) v.jug.forEach(j => comprueba(j[4] >= j[1] && j[4] <= j[2] && j[5] >= 0 && j[6] >= 0 && Number.isInteger(j[5]) && Number.isInteger(j[6]), 'estadísticas imposibles' + ctx));
    comprueba(v.fase === 'votando' ? v.voto !== null && v.ops >= 1 || (v.voto !== null && v.voto.elegida !== null) : true, 'votación fuera de sitio' + ctx);
    comprueba(!v.desborde, 'desborde horizontal' + ctx);
    comprueba(errores.length === 0, 'errores: ' + errores.slice(0, 4).join(' | ') + ctx);
    if (v.pantalla === 'p-final') finales++;
  }
  // tras el caos, la partida se tiene que poder jugar hasta el final
  let e = await est(p);
  if (e.enPausa) { if (!(await p.locator('#capa-dialogo').isHidden())) await clic(p, 'dialogo-no'); await clic(p, 'btn-reanudar'); }
  if (!(await p.locator('#capa-dialogo').isHidden())) await clic(p, 'dialogo-no');
  if (!(await p.locator('#capa-ayuda').isHidden())) await clic(p, 'btn-ayuda-cerrar');
  e = await est(p);
  if (e.pantalla === 'p-final') await clic(p, 'btn-final-inicio');
  e = await est(p);
  if (e.pantalla === 'p-unirse') await clic(p, 'btn-unirse-atras');   // el caos acabó en «Unirme a una partida»
  e = await est(p);
  if (e.pantalla === 'p-portada') { if (e.guardada) await clic(p, 'btn-continuar'); else { await clic(p, 'btn-jugar'); } }
  e = await est(p);
  if (e.pantalla === 'p-ajustes') { await clic(p, 'btn-cat-todas'); await clic(p, 'modo-mixto'); if (e.ajustes.equipos) await clic(p, 'btn-mezclar'); await clic(p, 'btn-empezar'); }
  e = await est(p); comprueba(e.pantalla === 'p-juego' || e.pantalla === 'p-final', 'no se pudo volver a jugar: ' + e.pantalla);
  for (let k = 0; k < 260 && (await est(p)).pantalla !== 'p-final'; k++) {
    await enFase(p, FASES.slice(1), 20000);
    e = await est(p); if (e.pantalla === 'p-final') break;
    if (e.fase === 'entrada') await clic(p, 'btn-saltar');
    else if (e.fase === 'resultado') await clic(p, 'btn-siguiente');
    else if (e.fase === 'respondiendo') await clic(p, 'btn-ver');
    else if (e.fase === 'juzgando') await clic(p, 'btn-acierto');
    else { await espera(p, () => TSJuego.estado().armado || TSJuego.estado().fase === 'resultado'); const ro = e.partida.rondas[e.partida.i]; await pulsa(p, ro.tipo === 'duelo' ? ro.a : ro.tipo === 'reto' ? ro.j : 0); }
  }
  comprueba((await est(p)).pantalla === 'p-final', 'la partida no terminó tras el caos');
  comprueba(errores.length === 0, 'errores: ' + errores.join(' | '));
  console.log('OK mono', SEMILLA, 'finales vistos', finales, JSON.stringify(Object.fromEntries(Object.entries(hechos).sort((a, b) => b[1] - a[1]).slice(0, 14))));
  await b.close();
})().catch(e => { console.error('FALLO mono', SEMILLA, e.message.split('\n').slice(0, 2).join(' ').slice(0, 1500)); process.exit(1); });
