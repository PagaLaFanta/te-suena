// Caos con varios móviles: toques al azar en el móvil que lleva la partida y en los mandos,
// con recargas, salidas y entradas. Al final la partida tiene que poder terminarse.
const { navegador, abrir, est, espera, enFase, pulsa, clic, comprueba, azar } = require('./comun');
const { crearSala } = require('./salafalsa');
const SEMILLA = Number(process.argv[2] || 1), PASOS = Number(process.argv[3] || 300);
const FASES = [null, 'entrada', 'votando', 'leyendo', 'abierta', 'respondiendo', 'juzgando', 'resultado'];
const COL = ['amarillo', 'verde', 'azul', 'rojo', 'morado'];
(async () => {
  const b = await navegador(); const sala = crearSala(); const r = azar(SEMILLA); const elige = v => v[Math.floor(r() * v.length)];
  const WEB = process.argv[4] === 'web'; const SRV = ['ws://127.0.0.1:18883', 'ws://127.0.0.1:18884'];
  const movil = () => WEB ? abrir(b, { vel: 20, antes: s => { window.TS_PRUEBA.servidores = s; }, antesArg: SRV, ignorar: /WebSocket/ }) : abrir(b, { vel: 20, ruta: p => sala.unir(p) });
  let codigoH = null;
  const listo = p => p.waitForFunction(() => window.TSJuego && document.querySelector('.pantalla.activa'));
  const H = await movil(); const M = [await movil(), await movil(), await movil()]; const hechos = {};
  const tocaVisible = async (p, soloIds) => {
    const cajas = await p.evaluate(ids => [...document.querySelectorAll('button, input')].filter(e => { const c = e.getBoundingClientRect(); return c.width > 0 && c.height > 0 && (!ids || ids.includes(e.id)); }).map(e => { const c = e.getBoundingClientRect(); return { id: e.id || e.className, x: c.x + c.width / 2, y: c.y + c.height / 2 }; }), soloIds || null);
    if (!cajas.length) return null; const c = elige(cajas); await p.touchscreen.tap(c.x, c.y); return String(c.id).split(' ')[0];
  };
  for (let k = 0; k < PASOS; k++) {
    const t = r(); let accion;
    if (t < 0.34) { const id = await tocaVisible(H.p); accion = 'anfitrión:' + (id || 'nada').replace(/-\w+$/, ''); }
    else if (t < 0.72) { const m = elige(M); const id = await tocaVisible(m.p); accion = 'mando:' + (id || 'nada').replace(/-\w+$/, ''); }
    else if (t < 0.80) { const m = elige(M); accion = 'mando:pulsar'; await m.p.evaluate(() => { const bt = document.getElementById('mando-boton'); bt.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', button: 0, bubbles: true, cancelable: true })); }); }
    else if (t < 0.85) { const m = elige(M); accion = 'mando:recarga'; await m.p.reload(); await listo(m.p); }
    else if (t < 0.88) { accion = 'anfitrión:recarga'; await H.p.reload(); await listo(H.p); }
    else if (t < 0.92) { const m = elige(M); accion = 'mando:basura'; await m.p.evaluate(x => { if (window.__sala) window.__sala.forzar(x); else if (TSRed.actual()) TSRed.actual().publicar(x); }, elige([{ rol: 'jugador', sala: 'x', c: 1 }, { rol: 'anfitrion', sala: 'zz', e: { etapa: 'jugando', jugadores: [{ c: 0, n: 'F', p: 1e9, par: 'nadie' }], fase: 'abierta', armado: true, quien: 7, puede: 'x', res: { j: -3 } } }, null, 3, { rol: 'jugador' }])); }
    else if (WEB && t < 0.96) { const m = elige(M); accion = 'mando:código'; codigoH = (await est(H.p)).sala; await m.p.evaluate(c => { const f = document.getElementById('unirse-codigo'); if (f && !f.hidden) { document.getElementById('codigo-sala').value = c; document.getElementById('btn-codigo').click(); } }, codigoH); }
    else { accion = 'esperar'; await H.p.waitForTimeout(40 + r() * 300); }
    hechos[accion] = (hechos[accion] || 0) + 1;
    const v = await H.p.evaluate(() => { const e = TSJuego.estado(); const vis = id => !document.getElementById(id).hidden; return { pantalla: e.pantalla, act: [...document.querySelectorAll('.pantalla.activa')].map(x => x.id), fase: e.fase, rol: e.rol, pausa: e.enPausa, capaPausa: vis('capa-pausa'), capaDialogo: vis('capa-dialogo'), zonas: ['pulsadores', 'juez', 'resultado', 'entrada', 'voto'].filter(z => vis('zona-' + z)), remotos: e.remotos, jug: e.partida ? e.partida.jugadores.map(j => [j.puntos, j.racha, j.aciertos, j.fallos, j.color]) : null, nJ: e.ajustes.jugadores.length, cols: e.ajustes.jugadores.map(j => j.color), quien: e.quien }; });
    const ctx = ` [paso ${k}, ${accion}] ${JSON.stringify(v)}`;
    comprueba(v.act.length === 1 && v.act[0] === v.pantalla && FASES.includes(v.fase), 'pantalla o fase' + ctx);
    comprueba(v.pantalla === 'p-juego' ? v.fase !== null : v.fase === null, 'fase fuera de la partida' + ctx);
    if (v.pantalla === 'p-juego') comprueba(v.zonas.join() === { entrada: 'entrada', votando: 'voto', leyendo: 'pulsadores', abierta: 'pulsadores', respondiendo: 'juez', juzgando: 'juez', resultado: 'resultado' }[v.fase], 'zona' + ctx);
    comprueba(v.pausa === v.capaPausa || (v.pausa && v.capaDialogo), 'pausa' + ctx);
    comprueba(v.nJ >= 2 && v.nJ <= 8 && new Set(v.cols).size === v.nJ, 'jugadores en ajustes' + ctx);
    comprueba(new Set(v.remotos.map(x => x[0])).size === v.remotos.length && new Set(v.remotos.map(x => x[1])).size === v.remotos.length, 'un móvil con dos colores o un color con dos móviles' + ctx);
    if (v.rol === 'jugador') comprueba(v.remotos.length === 0, 'un mando con móviles a su cargo' + ctx);
    if (v.jug) v.jug.forEach(j => comprueba(j[0] % 50 === 0 && j[0] <= j[2] * 150 - j[3] * 100 && j[0] >= j[2] * 100 - j[3] * 100, 'puntuación imposible' + ctx));
    for (const x of [H, ...M]) comprueba(x.errores.length === 0, 'errores: ' + x.errores.slice(0, 3).join(' | ') + ctx);
    const vm = await Promise.all(M.map(m => m.p.evaluate(() => { const e = TSJuego.estado(); return { pantalla: e.pantalla, act: [...document.querySelectorAll('.pantalla.activa')].map(x => x.id), rol: e.rol, fase: e.fase }; })));
    vm.forEach((x, i) => comprueba(x.act.length === 1 && x.act[0] === x.pantalla && (['p-unirse', 'p-mando'].includes(x.pantalla) ? x.rol === 'jugador' : x.rol === null), 'mando ' + i + ' incoherente ' + JSON.stringify(x) + ctx));
  }
  // tras el caos: el primer móvil lleva una partida y los otros dos entran y la juegan hasta el final
  const cierra = async p => { for (const [capa, boton] of [['capa-dialogo', 'dialogo-no'], ['capa-pausa', 'btn-reanudar'], ['capa-ayuda', 'btn-ayuda-cerrar']]) if (!(await p.locator('#' + capa).isHidden())) await clic(p, boton); };
  const aPortada = async p => { await cierra(p); await cierra(p); let e = await est(p); if (e.rol === 'jugador') { await clic(p, e.pantalla === 'p-mando' ? 'btn-mando-salir' : 'btn-unirse-atras'); if (e.pantalla === 'p-mando') await clic(p, 'dialogo-si'); } else if (e.pantalla === 'p-juego') { await clic(p, 'btn-pausa'); await clic(p, 'btn-salir'); await clic(p, 'dialogo-si'); } else if (e.pantalla === 'p-final') await clic(p, 'btn-final-inicio'); else if (e.pantalla === 'p-ajustes') await clic(p, 'btn-ajustes-atras'); e = await est(p); comprueba(e.pantalla === 'p-portada' && e.rol === null && !e.enPausa, 'no volvió a la portada: ' + JSON.stringify([e.pantalla, e.rol])); };
  for (const x of [H, ...M]) await aPortada(x.p);
  await clic(H.p, 'btn-jugar'); if (!(await H.p.locator('#capa-dialogo').isHidden())) await clic(H.p, 'dialogo-si');
  await H.p.waitForFunction(() => TSJuego.estado().pantalla === 'p-ajustes' && TSJuego.estado().redEstado === 'lista');
  const enCasa = await H.p.evaluate(() => ({ filas: document.querySelectorAll('#lista-jugadores li.fila-jugador').length, remotos: TSJuego.estado().remotos.length })); console.log('sala tras el caos:', JSON.stringify(enCasa));
  for (const [i, m] of [M[0], M[1]].entries()) {
    await clic(m.p, 'btn-unirse');
    if (WEB) { await m.p.fill('#codigo-sala', (await est(H.p)).sala); await m.p.click('#btn-codigo'); }
    else {
      // El caos pudo dejar anunciada una sala de mentira («Partida de F»): entonces el móvil ve dos
      // y hay que elegir la buena, como haría una persona.
      const sala = (await est(H.p)).sala;
      await m.p.waitForFunction(x => TSJuego.estado().vista && (TSJuego.estado().vista.sala === x || document.querySelectorAll('#unirse-salas .ficha-sala').length > 1), sala, { timeout: 12000 });
      if ((await est(m.p)).vista.sala !== sala) {
        await m.p.evaluate(() => [...document.querySelectorAll('#unirse-salas .ficha-sala')].find(b => b.textContent !== 'Partida de F').click());
        await m.p.waitForFunction(x => TSJuego.estado().vista && TSJuego.estado().vista.sala === x, sala, { timeout: 12000 });
        console.log('había una sala de mentira: elegida la buena');
      }
    }
    await m.p.waitForFunction(() => TSJuego.estado().vista && document.getElementById('color-rojo') && [...document.querySelectorAll('.color-opcion')].some(x => !x.disabled), null, { timeout: 12000 }).catch(async e => { throw new Error('sin color libre: ' + JSON.stringify(await m.p.evaluate(() => ({ e: (e => ({ pantalla: e.pantalla, rol: e.rol, mando: e.mando, red: e.redEstado, vista: e.vista && { etapa: e.vista.etapa, js: e.vista.jugadores, sala: e.vista.sala } }))(TSJuego.estado()), texto: document.getElementById('unirse-estado').textContent, c: [...document.querySelectorAll('.color-opcion')].map(x => x.querySelector('small').textContent + (x.disabled ? '*' : '')).join() }))) + ' anfitrión: ' + JSON.stringify(await H.p.evaluate(() => ({ pantalla: TSJuego.estado().pantalla, sala: TSJuego.estado().sala, red: TSJuego.estado().redEstado, n: TSJuego.estado().ajustes.jugadores.length, re: TSJuego.estado().remotos })))); });
    const libre = await m.p.evaluate(() => [...document.querySelectorAll('.color-opcion')].find(x => !x.disabled).id); await m.p.click('#' + libre);
    await m.p.waitForFunction(() => TSJuego.estado().pantalla === 'p-mando', null, { timeout: 10000 });
  }
  await H.p.waitForFunction(() => TSJuego.estado().remotos.length === 2);
  await clic(H.p, 'btn-cat-todas'); await clic(H.p, 'modo-mixto'); await clic(H.p, 'total-10'); if ((await est(H.p)).ajustes.equipos) await clic(H.p, 'btn-mezclar'); await clic(H.p, 'btn-empezar');
  let pulsaronLosMandos = 0;
  for (let k = 0; k < 120; k++) {
    await enFase(H.p, FASES.slice(1), 20000); const e = await est(H.p); if (e.pantalla === 'p-final') break;
    if (e.fase === 'entrada') await clic(H.p, 'btn-saltar');
    else if (e.fase === 'resultado') await clic(H.p, 'btn-siguiente');
    else if (e.fase === 'respondiendo') await clic(H.p, 'btn-ver');
    else if (e.fase === 'juzgando') await clic(H.p, 'btn-acierto');
    else {
      await espera(H.p, () => TSJuego.estado().armado || TSJuego.estado().fase === 'resultado');
      const ro = e.partida.rondas[e.partida.i]; const puede = j => ro.tipo === 'duelo' ? (j === ro.a || j === ro.b) : ro.tipo === 'reto' ? j === ro.j : true;
      const conMovil = e.remotos.map(x => [e.partida.jugadores.findIndex(j => j.color === x[0]), x[1]]).filter(x => puede(x[0]));
      if (conMovil.length) { const ids = await Promise.all(M.map(m => m.p.evaluate(() => window.__sala ? window.__sala.yo : (TSRed.actual() ? TSRed.actual().yo() : null)))); const m = M[ids.indexOf(conMovil[0][1])];
        await m.p.waitForFunction(() => ['listo', 'enviado'].includes(document.getElementById('mando-boton').dataset.estado) || ['resultado', 'respondiendo'].includes(TSJuego.estado().vista && TSJuego.estado().vista.fase), null, { timeout: 15000, polling: 20 });
        await m.p.evaluate(() => document.getElementById('mando-boton').dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', button: 0, bubbles: true, cancelable: true })));
        await H.p.waitForFunction(() => ['respondiendo', 'resultado'].includes(TSJuego.estado().fase), null, { timeout: 8000, polling: 20 }); pulsaronLosMandos++;
      } else await pulsa(H.p, ro.tipo === 'reto' ? ro.j : ro.tipo === 'duelo' ? ro.a : 0);
    }
  }
  comprueba((await est(H.p)).pantalla === 'p-final', 'la partida no terminó tras el caos');
  comprueba(pulsaronLosMandos >= 5, 'los mandos apenas pulsaron: ' + pulsaronLosMandos);
  for (const m of [M[0], M[1]]) await m.p.waitForFunction(() => document.getElementById('mando-boton').dataset.estado === 'final', null, { timeout: 8000 });
  for (const x of [H, ...M]) comprueba(x.errores.length === 0, 'errores: ' + x.errores.join(' | '));
  console.log('OK salamono', SEMILLA, 'toques de mando en la partida final', pulsaronLosMandos, JSON.stringify(Object.fromEntries(Object.entries(hechos).sort((a, b) => b[1] - a[1]).slice(0, 12))));
  await b.close();
})().catch(e => { console.error('FALLO salamono', SEMILLA, e.message.split('\n').slice(0, 2).join(' ').slice(0, 1600)); process.exit(1); });
