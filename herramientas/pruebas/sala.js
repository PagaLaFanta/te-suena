// Varios móviles en la misma sala: uno lleva la partida y los demás son pulsadores.
const { navegador, abrir, est, espera, enFase, pulsa, clic, comprueba } = require('./comun');
const { crearSala } = require('./salafalsa');
const dormir = ms => new Promise(r => setTimeout(r, ms));
let depura = async () => '';
(async () => {
  const WEB = process.argv[2] === 'web';   // web: servidores MQTT locales; si no, la sala de Claude simulada
  const SRV = ['ws://127.0.0.1:18883', 'ws://127.0.0.1:18884'];
  const b = await navegador(); const sala = crearSala(); let enlace = '';
  const movil = (vel = 30, conEnlace = true) => WEB
    ? abrir(b, { vel, antes: s => { window.TS_PRUEBA.servidores = s; }, antesArg: SRV, hash: conEnlace && enlace ? enlace.slice(enlace.indexOf('#')) : '', ignorar: /WebSocket/ })
    : abrir(b, { vel, ruta: p => sala.unir(p) });
  const forzar = (p, datos) => p.evaluate(x => !window.__sala ? TSRed.actual().publicar(x) : window.__sala.forzar(x), datos);
  const mando = p => p.evaluate(() => { const bt = document.getElementById('mando-boton'); const e = TSJuego.estado(); return { pantalla: e.pantalla, rol: e.rol, estado: bt.dataset.estado, off: bt.disabled, aviso: document.getElementById('mando-aviso').textContent, texto: document.getElementById('mando-texto').textContent, puntos: document.getElementById('mando-puntos').textContent, ronda: document.getElementById('mando-ronda').textContent, nombre: document.getElementById('mando-nombre').textContent }; });
  const tocar = p => p.evaluate(() => document.getElementById('mando-boton').dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', button: 0, bubbles: true, cancelable: true })));
  const hasta = (p, fn, arg, ms = 8000) => p.waitForFunction(fn, arg, { timeout: ms, polling: 20 });
  const entrar = async p => { if (!WEB) await clic(p, 'btn-unirse'); };   // en la web se entra directamente por el enlace
  const unir = async (p, nombre, color) => {
    await entrar(p);
    await hasta(p, () => TSJuego.estado().vista && !document.getElementById('unirse-eleccion').hidden);
    if (nombre !== null) await p.fill('#nombre-mando', nombre);
    await p.click('#color-' + color);
    await hasta(p, () => TSJuego.estado().pantalla === 'p-mando');
  };
  const H = await movil();
  const vivos = [['H', H]];
  depura = async () => { const v = []; for (const [n, x] of vivos) { if (x.p.isClosed()) continue; v.push(n + ' ' + JSON.stringify(await x.p.evaluate(() => { const e = TSJuego.estado(); const bt = document.getElementById('mando-boton'); return { pan: e.pantalla, fase: e.fase, arm: e.armado, quien: e.quien, rol: e.rol, red: e.redEstado, rem: e.remotos, i: e.partida && e.partida.i, mando: e.mando && [e.mando.sala, e.mando.color, e.mando.dentro], vista: e.vista && [e.vista.etapa, e.vista.fase, e.vista.armado, e.vista.ronda, e.vista.quien], bt: bt.dataset.estado, aviso: document.getElementById('mando-aviso').textContent, pausa: e.enPausa }; }).catch(() => 'x'))); } return v.join('\n'); };
  // --- sala de espera ---
  await clic(H.p, 'btn-jugar');
  await hasta(H.p, () => TSJuego.estado().redEstado === 'lista');
  comprueba((await H.p.textContent('#sala-texto')).startsWith('Sala abierta.'), 'texto de sala: ' + await H.p.textContent('#sala-texto'));
  enlace = (await est(H.p)).enlace;
  if (WEB) {
    const codigo = (await est(H.p)).sala;
    comprueba(/^[a-hjkmnp-z2-9]{6}$/.test(codigo) && enlace.endsWith('#sala-' + codigo), 'código o enlace: ' + codigo + ' ' + enlace);
    comprueba((await H.p.textContent('#sala-codigo')) === codigo.toUpperCase() && decodeURIComponent(await H.p.getAttribute('#btn-whatsapp', 'href')).endsWith(enlace), 'bloque de invitación');
    await hasta(H.p, () => !document.getElementById('sala-qr').hidden && document.getElementById('sala-qr').width > 100);
    comprueba(await H.p.locator('#sala-web').isHidden() && (await H.p.textContent('#sala-titulo')) === 'Invita a los jugadores', 'en la web no se ofrece el paso a la web');
  } else {
    comprueba(await H.p.locator('#sala-invitar').isHidden(), 'invitación visible dentro de Claude');
    // dentro de Claude se ofrece el paso a la versión web, que es donde se invita
    comprueba(!(await H.p.locator('#sala-web').isHidden()) && !(await H.p.locator('#sala-titulo').isHidden()) && (await H.p.textContent('#sala-titulo')) === 'Jugar con amigos', 'falta el paso a la versión web');
    const a = await H.p.evaluate(() => { const e = document.getElementById('btn-version-web'); const r = e.getBoundingClientRect(); return { href: e.getAttribute('href'), alto: Math.round(r.height), dentro: r.left >= 0 && r.right <= innerWidth, tag: e.tagName }; });
    comprueba(a.tag === 'A' && a.href === 'https://pagalafanta.github.io/te-suena/#crear' && a.alto >= 44 && a.dentro, 'botón de la versión web: ' + JSON.stringify(a));
  }
  const P1 = await movil(), P2 = await movil(), P3 = await movil(); vivos.push(['P1', P1], ['P2', P2], ['P3', P3]);
  await unir(P1.p, 'Ana', 'azul');
  let e = await est(H.p);
  comprueba(e.remotos.length === 1 && e.remotos[0][0] === 2 && e.ajustes.jugadores.find(j => j.color === 2).nombre === 'Ana', 'Ana no figura: ' + JSON.stringify([e.remotos, e.ajustes.jugadores]));
  comprueba(await H.p.isDisabled('#nombre-azul') && await H.p.isDisabled('#quitar-azul') && (await H.p.locator('.fila-movil').count()) === 1, 'fila de Ana sin marcar');
  // el anfitrión escribe un nombre mientras entra otro móvil: no pierde el cursor
  await H.p.focus('#nombre-amarillo'); await H.p.keyboard.type('Dan');
  await unir(P2.p, 'Beto', 'morado');   // el morado no estaba en la lista: se añade
  await H.p.keyboard.type('i');
  e = await est(H.p);
  comprueba(e.ajustes.jugadores.length === 5 && e.ajustes.jugadores.find(j => j.color === 4).nombre === 'Beto', 'Beto no se añadió');
  comprueba(e.ajustes.jugadores[0].nombre === 'Dani' && (await H.p.evaluate(() => document.activeElement.id)) === 'nombre-amarillo', 'se perdió el cursor: ' + e.ajustes.jugadores[0].nombre);
  // el tercero ve ocupados el azul y el morado
  await entrar(P3.p); await hasta(P3.p, () => TSJuego.estado().vista && document.getElementById('color-azul'));
  await hasta(P3.p, () => document.getElementById('color-azul').disabled && document.getElementById('color-morado').disabled && !document.getElementById('color-verde').disabled);
  await hasta(P3.p, () => document.getElementById('color-amarillo').textContent === 'DaniLibre');
  comprueba((await P3.p.textContent('#color-azul')) === 'AnaOcupado' && (await P3.p.textContent('#color-amarillo')) === 'DaniLibre', 'rótulos de colores: ' + await P3.p.textContent('#color-azul') + ' / ' + await P3.p.textContent('#color-amarillo'));
  await P3.p.click('#color-verde'); await hasta(P3.p, () => TSJuego.estado().pantalla === 'p-mando');
  let m = await mando(P3.p); comprueba(m.estado === 'espera' && m.off && m.aviso.startsWith('Estás dentro') && m.nombre === 'Verde', 'mando en la sala: ' + JSON.stringify(m));
  await hasta(H.p, () => (document.getElementById('sala-texto').textContent || '').includes('3 móviles'));
  // el nombre se puede cambiar desde el móvil mientras se espera en la sala
  comprueba(!(await P1.p.locator('#mando-nombre-caja').isHidden()) && (await P1.p.inputValue('#mando-campo')) === 'Ana', 'campo de nombre en la sala: ' + await P1.p.inputValue('#mando-campo'));
  await P1.p.fill('#mando-campo', ' Anita ');
  await hasta(H.p, () => TSJuego.estado().ajustes.jugadores.find(j => j.color === 2).nombre === 'Anita');
  await hasta(P1.p, () => document.getElementById('mando-nombre').textContent === 'Anita');
  await hasta(P3.p, () => TSJuego.estado().vista.jugadores.find(j => j.c === 2).n === 'Anita');
  await P1.p.fill('#mando-campo', '');   // vaciarlo no borra el nombre
  await dormir(250); comprueba((await est(H.p)).ajustes.jugadores.find(j => j.color === 2).nombre === 'Anita', 'vaciar el campo borró el nombre');
  await P1.p.fill('#mando-campo', 'Ana');
  await hasta(H.p, () => TSJuego.estado().ajustes.jugadores.find(j => j.color === 2).nombre === 'Ana');
  await P1.p.evaluate(() => { window.__avisos = 0; const o = TSSonido.fx.listo; TSSonido.fx.listo = () => { window.__avisos++; o(); }; });
  // quitar al jugador rojo (nadie lo lleva)
  await H.p.click('#quitar-rojo');
  e = await est(H.p); comprueba(e.ajustes.jugadores.map(j => j.color).join() === '0,1,2,4', 'jugadores tras quitar: ' + e.ajustes.jugadores.map(j => j.color));
  await hasta(P1.p, () => TSJuego.estado().vista.jugadores.length === 4);
  // --- empieza la partida ---
  await clic(H.p, 'modo-mixto'); await clic(H.p, 'total-10'); await clic(H.p, 'btn-empezar');
  await hasta(P1.p, () => TSJuego.estado().vista.etapa === 'jugando');
  m = await mando(P1.p); comprueba(m.off && m.aviso === 'Empieza la partida', 'mando en la entrada: ' + JSON.stringify(m));
  await clic(H.p, 'btn-saltar');
  // ronda 1: Ana pulsa desde su móvil
  await hasta(P1.p, () => document.getElementById('mando-boton').dataset.estado === 'listo');
  m = await mando(P1.p); comprueba(!m.off && m.texto === 'Pulsa' && m.ronda === '1/10', 'mando listo: ' + JSON.stringify(m));
  comprueba(await P1.p.locator('#mando-nombre-caja').isHidden(), 'el nombre se puede cambiar con la partida empezada');
  comprueba((await P1.p.evaluate(() => window.__avisos)) === 1, 'el mando no avisó al activarse: ' + await P1.p.evaluate(() => window.__avisos));
  await tocar(P1.p);
  await hasta(H.p, () => TSJuego.estado().fase === 'respondiendo');
  e = await est(H.p); const jAna = e.partida.jugadores.findIndex(j => j.color === 2);
  comprueba(e.quien === jAna, 'pulsó otro: ' + e.quien);
  await hasta(P1.p, () => document.getElementById('mando-boton').dataset.estado === 'mio');
  await hasta(P2.p, () => document.getElementById('mando-boton').dataset.estado === 'otro');
  m = await mando(P2.p); comprueba(m.aviso === 'Ha pulsado Ana' && m.off, 'aviso al otro: ' + JSON.stringify(m));
  await tocar(P2.p); await dormir(150); comprueba((await est(H.p)).quien === jAna, 'un segundo toque cambió quién pulsó');
  await clic(H.p, 'btn-ver'); await clic(H.p, 'btn-acierto');
  await hasta(P1.p, () => document.getElementById('mando-boton').dataset.estado === 'acierto');
  m = await mando(P1.p); comprueba(m.texto === '+100' && m.aviso === '¡Correcto!' && m.puntos === '100 puntos', 'acierto en el mando: ' + JSON.stringify(m));
  await hasta(P3.p, () => document.getElementById('mando-aviso').textContent === 'Acierta Ana').catch(() => {});   // a cada mando le llega a su tiempo
  m = await mando(P3.p); comprueba(m.aviso === 'Acierta Ana' && m.estado === 'otro', 'resultado en otro mando: ' + JSON.stringify(m));
  // ronda 2: dos pulsan a la vez; gana uno y el toque viejo de Ana no cuenta
  await clic(H.p, 'btn-siguiente');
  await hasta(P2.p, () => document.getElementById('mando-boton').dataset.estado === 'listo');
  e = await est(H.p); comprueba(e.quien === null && e.fase !== 'respondiendo', 'un toque atrasado pulsó solo');
  await Promise.all([tocar(P2.p), tocar(P3.p)]);
  await hasta(H.p, () => TSJuego.estado().fase === 'respondiendo');
  e = await est(H.p); const jBeto = e.partida.jugadores.findIndex(j => j.color === 4), jVerde = e.partida.jugadores.findIndex(j => j.color === 1);
  comprueba(e.quien === jBeto || e.quien === jVerde, 'toque simultáneo: ' + e.quien);
  const [gana, pierde] = e.quien === jBeto ? [P2, P3] : [P3, P2];
  await hasta(gana.p, () => document.getElementById('mando-boton').dataset.estado === 'mio');
  await hasta(pierde.p, () => document.getElementById('mando-boton').dataset.estado === 'otro');
  await clic(H.p, 'btn-ver'); await clic(H.p, 'btn-fallo');
  await hasta(gana.p, () => document.getElementById('mando-boton').dataset.estado === 'fallo');
  m = await mando(gana.p); comprueba(m.texto === '\u2212100' && m.aviso === 'Incorrecto' && m.puntos === '\u2212100 puntos', 'fallo en el mando: ' + JSON.stringify(m));
  // ronda 3: pausa; un toque forzado durante la pausa no cuenta
  await clic(H.p, 'btn-siguiente');
  await hasta(P1.p, () => document.getElementById('mando-boton').dataset.estado === 'listo');
  await clic(H.p, 'btn-pausa');
  await hasta(P1.p, () => document.getElementById('mando-aviso').textContent === 'Partida en pausa');
  comprueba((await mando(P1.p)).off, 'pulsador activo en pausa');
  const llave = (await est(H.p)).llave, salaId = (await est(H.p)).sala;
  await forzar(P1.p, { rol: 'jugador', v: 1, sala: salaId, c: 2, n: 'Ana', toque: { id: 'trampa1', llave: llave } });
  await dormir(200); e = await est(H.p); comprueba(e.quien === null && e.enPausa, 'un toque en pausa contó');
  await clic(H.p, 'btn-reanudar');
  await hasta(P1.p, () => ['listo', 'enviado'].includes(document.getElementById('mando-boton').dataset.estado));
  // el pulsador sigue vivo tras un toque ignorado: se puede volver a pulsar
  await tocar(P1.p); await hasta(H.p, () => TSJuego.estado().fase === 'respondiendo');
  comprueba((await est(H.p)).quien === jAna, 'tras la pausa no se pudo pulsar');
  await clic(H.p, 'btn-ver'); await clic(H.p, 'btn-acierto'); await clic(H.p, 'btn-siguiente');
  // ronda 4: duelo. Quien no participa no puede pulsar, ni haciendo trampa
  await hasta(H.p, () => TSJuego.estado().armado);
  e = await est(H.p); const r4 = e.partida.rondas[3]; comprueba(r4.tipo === 'duelo', 'la cuarta no es duelo');
  const moviles = [[jAna, P1, 2], [jBeto, P2, 4], [jVerde, P3, 1]];
  for (const [j, P, color] of moviles) {
    const dentro = j === r4.a || j === r4.b;
    await hasta(P.p, d => document.getElementById('mando-boton').dataset.estado === (d ? 'listo' : 'fuera'), dentro);
    if (!dentro) {
      comprueba((await mando(P.p)).off, 'pulsador activo fuera del duelo');
      await forzar(P.p, { rol: 'jugador', v: 1, sala: e.sala, c: color, n: 'x', toque: { id: 'trampa2', llave: e.llave } });
      await dormir(200); comprueba((await est(H.p)).quien === null, 'pulsó alguien de fuera del duelo');
      await P.p.evaluate(() => TSJuego.estado());   // el mando vuelve a publicar lo suyo con el siguiente cambio
    }
  }
  // trampas varias: color que no existe, sala ajena, datos basura
  for (const basura of [{ rol: 'jugador', sala: e.sala, c: 9, toque: { id: 'z', llave: e.llave } }, { rol: 'jugador', sala: 'otra', c: 0, toque: { id: 'z', llave: e.llave } }, { rol: 'jugador', sala: e.sala, c: '2' }, 'hola', 7, { rol: 'anfitrion', sala: e.sala, e: { etapa: 'final', jugadores: 'no' } }, { rol: 'jugador', sala: e.sala, c: 0, n: { a: 1 }, toque: 'ya' }]) {
    await forzar(P3.p, basura); await dormir(60);
  }
  e = await est(H.p); comprueba(e.fase !== 'respondiendo' || e.quien !== null, 'estado raro tras la basura');
  comprueba(H.errores.length === 0 && P1.errores.length === 0 && P3.errores.length === 0, 'errores tras la basura: ' + H.errores.concat(P1.errores, P3.errores).join(' | '));
  // P3 hizo trampas con su presencia: vuelve a entrar con normalidad
  await P3.p.reload(); await P3.p.waitForFunction(() => window.TSJuego && document.querySelector('.pantalla.activa'));
  await hasta(P3.p, () => TSJuego.estado().pantalla === 'p-mando' && TSJuego.estado().vista && document.getElementById('mando-ronda').textContent === '4/10', null, 10000);
  await hasta(H.p, () => TSJuego.estado().remotos.length === 3);
  // quien lleva la partida resuelve el duelo en su pantalla
  e = await est(H.p); if (e.fase !== 'resultado') { if (e.quien === null) await pulsa(H.p, r4.a); await clic(H.p, 'btn-ver'); await clic(H.p, 'btn-acierto'); }
  await clic(H.p, 'btn-siguiente');
  // ronda 5: un móvil se desconecta; su jugador sigue pudiendo pulsar en la pantalla principal
  await hasta(H.p, () => TSJuego.estado().armado);
  await P3.p.close();
  await hasta(H.p, () => TSJuego.estado().remotos.length === 2 && document.querySelector('.marca.caido'));
  comprueba((await H.p.textContent('#aviso')).includes('Se ha desconectado el móvil de'), 'sin aviso de desconexión');
  e = await est(H.p); const r5 = e.partida.rondas[4];
  if (e.fase !== 'resultado') { if (e.quien === null) await pulsa(H.p, r5.tipo === 'reto' ? r5.j : jVerde); await clic(H.p, 'btn-ver'); await clic(H.p, 'btn-fallo'); }
  // el móvil que lleva la partida se recarga: los mandos esperan y siguen después
  const puntosAntes = (await est(H.p)).partida.jugadores.map(j => j.puntos);
  await H.p.reload(); await H.p.waitForFunction(() => window.TSJuego && document.querySelector('.pantalla.activa'));
  await hasta(P1.p, () => document.getElementById('mando-aviso').textContent.startsWith('Esperando a quien lleva'));
  comprueba((await mando(P1.p)).pantalla === 'p-mando', 'el mando se salió al perder al anfitrión');
  await clic(H.p, 'btn-continuar');
  await hasta(H.p, () => TSJuego.estado().remotos.length === 2, null, 10000);
  e = await est(H.p); comprueba(e.partida.i === 5 && e.partida.jugadores.map(j => j.puntos).join() === puntosAntes.join(), 'la partida no se recuperó igual');
  await hasta(P1.p, () => document.getElementById('mando-ronda').textContent === '6/10' && ['listo', 'espera', 'fuera'].includes(document.getElementById('mando-boton').dataset.estado));
  // un mando se recarga a mitad de partida y vuelve a entrar solo
  await P2.p.reload(); await P2.p.waitForFunction(() => window.TSJuego && document.querySelector('.pantalla.activa'));
  await hasta(P2.p, () => TSJuego.estado().pantalla === 'p-mando' && document.getElementById('mando-ronda').textContent === '6/10', null, 10000);
  // un móvil nuevo llega con la partida empezada: puede coger un pulsador libre, no uno ocupado ni uno que no juega
  const P4 = await movil(); vivos.push(['P4', P4]);
  await entrar(P4.p); await hasta(P4.p, () => document.getElementById('color-verde') && TSJuego.estado().vista && TSJuego.estado().vista.etapa === 'jugando');
  comprueba((await P4.p.textContent('#unirse-estado')).startsWith('La partida ya ha empezado'), 'texto al llegar tarde');
  comprueba(await P4.p.isDisabled('#color-azul') && await P4.p.isDisabled('#color-rojo') && !(await P4.p.isDisabled('#color-verde')), 'colores al llegar tarde');
  comprueba((await P4.p.textContent('#color-rojo')).endsWith('No juega'), 'rojo no juega');
  await P4.p.click('#color-verde'); await hasta(P4.p, () => TSJuego.estado().pantalla === 'p-mando');
  await hasta(H.p, () => TSJuego.estado().remotos.length === 3 && !document.querySelector('.marca.caido'));
  // --- se juega hasta el final, pulsando desde los móviles ---
  const P = { [jAna]: P1, [jBeto]: P2, [jVerde]: P4 };
  for (let k = 0; k < 60; k++) {
    e = await est(H.p); if (e.pantalla === 'p-final') break;
    if (e.fase === 'resultado') { await clic(H.p, 'btn-siguiente'); continue; }
    if (e.fase === 'respondiendo') { await clic(H.p, 'btn-ver'); continue; }
    if (e.fase === 'juzgando') { await clic(H.p, k % 2 ? 'btn-acierto' : 'btn-fallo'); continue; }
    const ro = e.partida.rondas[e.partida.i]; const quien = [jAna, jBeto, jVerde].find(j => ro.tipo === 'duelo' ? (j === ro.a || j === ro.b) : ro.tipo === 'reto' ? j === ro.j : true);
    if (quien === undefined) { await espera(H.p, () => TSJuego.estado().armado || TSJuego.estado().fase === 'resultado'); await pulsa(H.p, ro.tipo === 'reto' ? ro.j : ro.a); continue; }
    await P[quien].p.waitForFunction(() => ['listo', 'enviado'].includes(document.getElementById('mando-boton').dataset.estado) || TSJuego.estado().vista.fase === 'resultado', null, { timeout: 15000, polling: 20 });
    await tocar(P[quien].p);
    await H.p.waitForFunction(() => ['respondiendo', 'resultado'].includes(TSJuego.estado().fase), null, { timeout: 8000, polling: 20 });
  }
  e = await est(H.p); comprueba(e.pantalla === 'p-final', 'la partida no terminó');
  const orden = [...e.partida.jugadores].sort((x, y) => y.puntos - x.puntos);
  await hasta(P1.p, () => document.getElementById('mando-boton').dataset.estado === 'final');
  m = await mando(P1.p); const puestoAna = e.partida.jugadores.filter(j => j.puntos > e.partida.jugadores[jAna].puntos).length + 1;
  comprueba(m.aviso.includes('puesto ' + puestoAna + ' con'), 'puesto en el mando: ' + m.aviso + ' / ' + JSON.stringify(orden.map(j => [j.nombre, j.puntos])));
  // revancha: los mandos siguen dentro
  await clic(H.p, 'btn-revancha');
  await hasta(P1.p, () => document.getElementById('mando-ronda').textContent === '1/10' && document.getElementById('mando-puntos').textContent === '0 puntos');
  // --- un jugador sale por su cuenta ---
  await P1.p.click('#btn-mando-salir'); await P1.p.click('#dialogo-si');
  await hasta(P1.p, () => TSJuego.estado().pantalla === 'p-portada' && TSJuego.estado().rol === null);
  await hasta(H.p, () => TSJuego.estado().remotos.length === 2);
  await P1.p.reload(); await P1.p.waitForFunction(() => window.TSJuego && document.querySelector('.pantalla.activa'));
  comprueba((await est(P1.p)).pantalla === 'p-portada', 'tras salir, la recarga volvió a entrar');
  comprueba((await P1.p.inputValue('#nombre-mando')) === 'Ana', 'no recordó el nombre');
  if (!WEB) {
  // --- dos partidas a la vez en la misma sala: el móvil nuevo elige ---
  await clic(P1.p, 'btn-jugar'); await hasta(P1.p, () => TSJuego.estado().redEstado === 'lista' && TSJuego.estado().pantalla === 'p-ajustes');
  const P5 = await movil();
  await clic(P5.p, 'btn-unirse');
  await hasta(P5.p, () => document.querySelectorAll('#unirse-salas button').length === 2);
  await P5.p.locator('#unirse-salas button').nth(1).click();
  await hasta(P5.p, () => document.querySelector('#unirse-salas button:nth-child(2)').getAttribute('aria-pressed') === 'true');
  const elegida = (await est(P5.p)).mando.sala;
  await P5.p.click('#color-' + ((await P5.p.isDisabled('#color-rojo')) ? 'amarillo' : 'rojo')); await hasta(P5.p, () => TSJuego.estado().pantalla === 'p-mando');
  const enH = (await est(H.p)).sala === elegida;
  await hasta(enH ? H.p : P1.p, n => TSJuego.estado().remotos.length === n, enH ? 3 : 1);
  e = await est(enH ? H.p : P1.p); comprueba(e.remotos.length === (enH ? 3 : 1), 'el móvil no entró en la partida elegida');
  e = await est(enH ? P1.p : H.p); comprueba(e.remotos.length === (enH ? 0 : 2), 'el móvil entró también en la otra partida');
  // al volver a la portada, la sala deja de anunciarse
  await clic(P1.p, 'btn-ajustes-atras');
  await hasta(P5.p, () => document.querySelectorAll('#unirse-salas button').length === 0 || TSJuego.estado().pantalla === 'p-mando');
  // tamaño de lo publicado: cabe de sobra en el límite de la sala
  const bytes = await H.p.evaluate(() => window.__salaBytesMax);
  comprueba(bytes > 100 && bytes < 2000, 'tamaño del estado publicado: ' + bytes);
  for (const x of [H, P1, P2, P4, P5]) comprueba(x.errores.length === 0, 'errores: ' + x.errores.join(' | '));
  // --- dentro de Claude pero sin acceso a la sala (sin invitación) ---
  const S = await abrir(b, { vel: 30, antes: () => { window.claude = { use: () => new Promise(r => setTimeout(() => r(null), 50)) }; } });
  await clic(S.p, 'btn-unirse');
  await hasta(S.p, () => document.getElementById('unirse-estado').textContent.startsWith('Aquí no se puede conectar'));
  comprueba(await S.p.locator('#unirse-eleccion').isHidden(), 'ofrece colores sin sala');
  await clic(S.p, 'btn-unirse-atras'); e = await est(S.p); comprueba(e.pantalla === 'p-portada' && e.rol === null, 'volver sin sala');
  await clic(S.p, 'btn-jugar'); comprueba((await S.p.textContent('#sala-texto')).startsWith('Ahora se juega solo en este móvil'), 'texto sin sala');
  comprueba(S.errores.length === 0, 'errores sin sala: ' + S.errores.join(' | '));
  console.log('OK sala; estado publicado máx.', bytes, 'bytes');
  } else {
  // --- web: entrar escribiendo el código, y un código equivocado ---
  const P5 = await movil(30, false); vivos.push(['P5', P5]);
  await clic(P5.p, 'btn-unirse');
  comprueba(!(await P5.p.locator('#unirse-codigo').isHidden()) && await P5.p.locator('#unirse-eleccion').isHidden(), 'no pide el código');
  await P5.p.fill('#codigo-sala', 'zz'); await P5.p.click('#btn-codigo');
  comprueba((await P5.p.textContent('#aviso')).includes('código completo'), 'aceptó un código corto');
  await P5.p.fill('#codigo-sala', 'ZZZZ99'); await P5.p.click('#btn-codigo');
  await hasta(P5.p, () => document.getElementById('unirse-estado').textContent.startsWith('Buscando la partida ZZZZ99'));
  await hasta(P5.p, () => document.getElementById('unirse-estado').textContent.startsWith('No encuentro ninguna partida con el código ZZZZ99'), null, 12000);
  const codigoBueno = (await est(H.p)).sala;
  await P5.p.fill('#codigo-sala', ' ' + codigoBueno.toUpperCase().slice(0, 3) + '-' + codigoBueno.toUpperCase().slice(3) + ' '); await P5.p.keyboard.press('Enter');
  await hasta(P5.p, () => TSJuego.estado().vista && document.getElementById('color-azul') && !document.getElementById('unirse-eleccion').hidden, null, 12000);
  await P5.p.click('#' + await P5.p.evaluate(() => [...document.querySelectorAll('.color-opcion')].find(x => !x.disabled).id));
  await hasta(P5.p, () => TSJuego.estado().pantalla === 'p-mando');
  await hasta(H.p, () => TSJuego.estado().remotos.length === 3);
  // --- web: se cae uno de los dos servidores a mitad de partida y todo sigue ---
  require('child_process').execSync("pkill -f '[s]ervidor.js 18883'");
  await dormir(600);
  const porColor = { [(await est(P2.p)).mando.color]: P2, [(await est(P4.p)).mando.color]: P4, [(await est(P5.p)).mando.color]: P5 };
  let elegido = null, esperado = null;
  for (let intento = 0; intento < 8 && !elegido; intento++) {   // a esta velocidad una ronda dura medio segundo: se reintenta
    e = await est(H.p);
    if (e.fase === 'resultado') await clic(H.p, 'btn-siguiente');
    else if (e.fase === 'respondiendo') { await clic(H.p, 'btn-ver'); await clic(H.p, 'btn-fallo'); continue; }
    else if (e.fase === 'juzgando') { await clic(H.p, 'btn-fallo'); continue; }
    await hasta(H.p, () => ['leyendo', 'abierta', 'resultado'].includes(TSJuego.estado().fase) && TSJuego.estado().armado, null, 15000);
    e = await est(H.p); const r0 = e.partida.rondas[e.partida.i];
    const quienes = e.remotos.map(x => [e.partida.jugadores.findIndex(j => j.color === x[0]), x[0]]).filter(x => r0.tipo === 'duelo' ? (x[0] === r0.a || x[0] === r0.b) : r0.tipo === 'reto' ? x[0] === r0.j : true);
    if (!quienes.length) { await hasta(H.p, () => TSJuego.estado().fase === 'resultado', null, 15000); continue; }
    const candidato = porColor[quienes[0][1]];
    await candidato.p.waitForFunction(() => document.getElementById('mando-boton').dataset.estado === 'listo' || (TSJuego.estado().vista && TSJuego.estado().vista.fase === 'resultado'), null, { timeout: 15000, polling: 15 });
    await tocar(candidato.p);
    await hasta(H.p, () => ['respondiendo', 'resultado'].includes(TSJuego.estado().fase), null, 10000);
    e = await est(H.p);
    if (e.fase === 'respondiendo') { elegido = candidato; esperado = quienes[0][0]; comprueba(e.quien === esperado, 'con un servidor caído pulsó otro: ' + e.quien); }
  }
  comprueba(elegido, 'con un servidor caído no llegó ningún toque');
  // (a esta velocidad el turno de respuesta dura un tercio de segundo: basta con que el toque haya llegado)
  await hasta(elegido.p, () => ['mio', 'fallo', 'acierto', 'otro', 'espera', 'listo', 'fuera'].includes(document.getElementById('mando-boton').dataset.estado) && TSJuego.estado().vista.ronda >= 0, null, 10000);
  comprueba((await est(H.p)).redEstado === 'lista', 'la sala se dio por cortada con un servidor en pie');
  require('child_process').spawn('node', ['servidor.js', '18883'], { detached: true, stdio: 'ignore' }).unref();
  await dormir(4000);   // el servidor vuelve: los móviles se reconectan solos
  comprueba((await est(H.p)).remotos.length === 3, 'se perdieron móviles al volver el servidor: ' + (await est(H.p)).remotos.length);
  // y los cambios siguen llegando a los mandos: se termina la partida y todos ven el final
  await clic(H.p, 'btn-pausa').catch(() => {}); await clic(H.p, 'btn-terminar'); await clic(H.p, 'dialogo-si');
  for (const x of [P2, P4, P5]) await hasta(x.p, () => document.getElementById('mando-boton').dataset.estado === 'final', null, 10000);
  for (const x of [H, P1, P2, P4, P5]) comprueba(x.errores.length === 0, 'errores: ' + x.errores.join(' | '));
  // --- web: sin ningún servidor al alcance se sigue jugando en un solo móvil ---
  const S = await abrir(b, { vel: 30, antes: () => { window.TS_PRUEBA.servidores = ['ws://127.0.0.1:9', 'ws://127.0.0.1:10']; }, ignorar: /WebSocket/ });
  await clic(S.p, 'btn-jugar');
  comprueba((await S.p.textContent('#sala-texto')).startsWith('Abriendo la sala'), 'texto sin servidores: ' + await S.p.textContent('#sala-texto'));
  await clic(S.p, 'modo-mixto'); await clic(S.p, 'btn-empezar'); await clic(S.p, 'btn-saltar');
  await hasta(S.p, () => TSJuego.estado().armado, null, 15000); await pulsa(S.p, (() => 0)());
  e = await est(S.p); comprueba(e.fase === 'respondiendo' || e.partida.rondas[0].tipo !== 'normal', 'sin servidores no se puede jugar en local');
  comprueba(S.errores.length === 0, 'errores sin servidores: ' + S.errores.join(' | '));
  const bytes = 0;
  console.log('OK sala web');
  }
  await b.close();
})().catch(async e => { console.error('FALLO sala', (e.stack || e.message).split('\n').slice(0, 6).join(' | ').slice(0, 1500)); console.error(await depura()); process.exit(1); });
