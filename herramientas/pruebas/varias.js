// Pausa, recuperación de partida, fallos de audio y ajustes.
const { navegador, abrir, est, espera, enFase, pulsa, clic, prepara, comprueba } = require('./comun');
const cual = process.argv[2];
const dormir = ms => new Promise(r => setTimeout(r, ms));
async function hastaElFinal(p, limite = 220) {   // juega de la forma más simple hasta el podio
  for (let k = 0; k < limite; k++) {
    await enFase(p, ['leyendo', 'abierta', 'resultado', 'juzgando', 'respondiendo', 'entrada']);
    const e = await est(p); if (e.pantalla === 'p-final') return;
    if (e.fase === 'entrada') await clic(p, 'btn-saltar');
    else if (e.fase === 'resultado') await clic(p, 'btn-siguiente');
    else if (e.fase === 'respondiendo') await clic(p, 'btn-ver');
    else if (e.fase === 'juzgando') await clic(p, 'btn-acierto');
    else { await espera(p, () => TSJuego.estado().armado || TSJuego.estado().fase === 'resultado'); const r = e.partida.rondas[e.partida.i]; await pulsa(p, r.tipo === 'duelo' ? r.a : r.tipo === 'reto' ? r.j : 0); }
  }
  throw new Error('la partida no termina');
}
const pruebas = {
  async pausa(b) {
    const { p, errores } = await abrir(b, { vel: 4 });
    await prepara(p, 3, 10, 'mixto'); await clic(p, 'btn-empezar'); await clic(p, 'btn-saltar');
    // 1) pausa durante la lectura: la voz y la ronda se detienen
    await espera(p, () => TSJuego.estado().fase === 'leyendo');
    await clic(p, 'btn-pausa');
    let e = await est(p); comprueba(e.enPausa && !(await p.locator('#capa-pausa').isHidden()), 'no se abrió la pausa');
    await dormir(2500);
    e = await est(p); comprueba(e.fase === 'leyendo' && e.enPausa, 'la lectura siguió en pausa: ' + e.fase);
    await pulsa(p, 0); comprueba((await est(p)).quien === null, 'se pudo pulsar en pausa');
    await p.keyboard.press('1'); comprueba((await est(p)).quien === null, 'se pudo pulsar con teclado en pausa');
    await clic(p, 'btn-reanudar');
    await espera(p, () => TSJuego.estado().fase === 'abierta');
    // 2) pausa durante la cuenta atrás: el número no cambia
    await dormir(600);
    await clic(p, 'btn-pausa');
    const n1 = await p.evaluate(() => [document.getElementById('panel-estado').textContent, document.querySelectorAll('#panel .apagada').length]);
    await dormir(3000);
    const n2 = await p.evaluate(() => [document.getElementById('panel-estado').textContent, document.querySelectorAll('#panel .apagada').length]);
    comprueba(n1.join() === n2.join() && (await est(p)).fase === 'abierta', 'la cuenta siguió en pausa: ' + n1 + ' -> ' + n2);
    // interruptores de sonido
    await clic(p, 'int-voz'); await clic(p, 'int-efectos');
    e = await est(p); comprueba(e.ajustes.voz === false && e.ajustes.efectos === false, 'interruptores');
    comprueba((await p.getAttribute('#int-voz', 'aria-checked')) === 'false', 'aria del interruptor');
    // cancelar «terminar» vuelve a la pausa, sin reanudar
    await clic(p, 'btn-terminar'); await clic(p, 'dialogo-no');
    e = await est(p); comprueba(e.enPausa && e.pantalla === 'p-juego' && !(await p.locator('#capa-pausa').isHidden()), 'cancelar terminar');
    await p.keyboard.press('Escape');   // Escape reanuda
    e = await est(p); comprueba(!e.enPausa && (await p.locator('#capa-pausa').isHidden()), 'Escape no reanudó');
    await enFase(p, ['resultado']);   // sin voz, la cuenta termina y nadie puntúa
    e = await est(p); comprueba(e.partida.jugadores.every(j => j.puntos === 0), 'puntos tras agotar');
    // 3) la pestaña pasa a segundo plano: pausa sola
    await clic(p, 'btn-siguiente'); await espera(p, () => TSJuego.estado().fase === 'leyendo');
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    e = await est(p); comprueba(e.enPausa, 'no pausó al ocultarse');
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    comprueba((await est(p)).enPausa, 'se reanudó sola al volver');
    // 4) salir a la portada desde la pausa: la partida queda guardada y los relojes vuelven a andar
    await clic(p, 'btn-salir'); await clic(p, 'dialogo-si');
    e = await est(p); comprueba(e.pantalla === 'p-portada' && !e.enPausa && e.guardada && e.fase === null, 'salir a portada: ' + JSON.stringify([e.pantalla, e.enPausa, !!e.guardada, e.fase]));
    comprueba(!(await p.locator('#btn-continuar').isHidden()), 'no ofrece continuar');
    await clic(p, 'btn-continuar'); await espera(p, () => TSJuego.estado().fase === 'leyendo');
    e = await est(p); comprueba(e.partida.i === 1, 'continuó en otra ronda: ' + e.partida.i);
    // 5) terminar desde la pausa lleva al podio
    await clic(p, 'btn-pausa'); await clic(p, 'btn-terminar'); await clic(p, 'dialogo-si');
    e = await est(p); comprueba(e.pantalla === 'p-final' && !e.enPausa, 'terminar desde pausa');
    await clic(p, 'btn-final-inicio'); e = await est(p); comprueba(e.pantalla === 'p-portada' && !e.guardada, 'portada tras el final');
    comprueba(await p.locator('#btn-continuar').isHidden(), 'ofrece continuar una partida terminada');
    comprueba(errores.length === 0, 'errores: ' + errores.join(' | '));
  },
  async recarga(b) {
    const { p, ctx, errores } = await abrir(b, { vel: 40 });
    await p.fill('#nombre-amarillo', '  Ana   María  de las Mercedes ').catch(() => {});
    await prepara(p, 4, 10, 'mixto');
    await p.fill('#nombre-amarillo', '  Ana   María  de las Mercedes '); await p.fill('#nombre-rojo', '<b>x</b>');
    let e = await est(p); comprueba(e.ajustes.jugadores[0].nombre === 'Ana Marí', 'nombre saneado: ' + JSON.stringify(e.ajustes.jugadores[0].nombre));
    await clic(p, 'btn-empezar'); await clic(p, 'btn-saltar');
    await espera(p, () => TSJuego.estado().armado); await pulsa(p, 3); await clic(p, 'btn-ver'); await clic(p, 'btn-acierto');
    comprueba((await p.evaluate(() => document.getElementById('res-puntos').innerHTML)).includes('&lt;b&gt;x&lt;/b&gt;'), 'el nombre se interpretó como HTML');
    await clic(p, 'btn-siguiente'); await espera(p, () => TSJuego.estado().armado); await pulsa(p, 0);
    e = await est(p); const q1 = e.partida.rondas[1].q;
    // recarga a mitad de una ronda sin resolver: se repite esa ronda
    await p.reload(); await p.waitForFunction(() => window.TSJuego && document.querySelector('.pantalla.activa'));
    e = await est(p); comprueba(e.pantalla === 'p-portada' && e.guardada && e.guardada.i === 1 && !e.guardada.resuelta, 'guardada tras recargar');
    comprueba((await p.textContent('#continuar-detalle')) === 'Pregunta 2 de 10', 'detalle: ' + await p.textContent('#continuar-detalle'));
    comprueba((await p.textContent('#btn-jugar')) === 'Partida nueva', 'texto de jugar');
    await clic(p, 'btn-continuar'); await espera(p, () => TSJuego.estado().fase === 'leyendo');
    e = await est(p); comprueba(e.partida.i === 1 && e.partida.rondas[1].q === q1 && e.partida.jugadores[3].puntos === 100 && e.partida.jugadores[3].nombre === '<b>x</b>', 'estado recuperado');
    await espera(p, () => TSJuego.estado().armado); await pulsa(p, 1); await clic(p, 'btn-ver'); await clic(p, 'btn-fallo');
    // recarga con la ronda ya resuelta: continúa en la siguiente
    await p.reload(); await p.waitForFunction(() => window.TSJuego && document.querySelector('.pantalla.activa'));
    comprueba((await p.textContent('#continuar-detalle')) === 'Pregunta 3 de 10', 'detalle 2');
    await clic(p, 'btn-continuar'); await espera(p, () => TSJuego.estado().fase === 'leyendo');
    e = await est(p); comprueba(e.partida.i === 2 && e.partida.jugadores[1].puntos === -100, 'continuar tras resuelta');
    // «Partida nueva» con una a medias pide confirmación
    await clic(p, 'btn-pausa'); await clic(p, 'btn-salir'); await clic(p, 'dialogo-si');
    await clic(p, 'btn-jugar'); comprueba(!(await p.locator('#capa-dialogo').isHidden()), 'no pidió confirmación');
    await clic(p, 'dialogo-no'); e = await est(p); comprueba(e.pantalla === 'p-portada' && e.guardada, 'cancelar partida nueva');
    await clic(p, 'btn-jugar'); await clic(p, 'dialogo-si'); e = await est(p); comprueba(e.pantalla === 'p-ajustes' && !e.guardada, 'aceptar partida nueva');
    comprueba((await p.evaluate(() => localStorage.getItem('tesuena.partida.v1'))) === null, 'no borró la guardada');
    // los ajustes se recuerdan
    await p.reload(); await p.waitForFunction(() => window.TSJuego && document.querySelector('.pantalla.activa'));
    e = await est(p); comprueba(e.ajustes.jugadores.length === 4 && e.ajustes.nivel === 2 && e.ajustes.total === 10 && e.ajustes.jugadores[3].nombre === '<b>x</b>', 'ajustes recordados');
    // datos guardados corruptos: arranca igual
    const temas = await p.evaluate(() => TS_CATEGORIAS.length);
    for (const basura of ['{', 'null', '[]', '"x"', '{"v":1,"jugadores":[1,2],"rondas":[{}],"i":0}', '{"v":1,"jugadores":[{"color":0},{"color":0}],"rondas":[{"tipo":"normal","q":"nope"}],"i":0}', '{"v":1,"jugadores":[{"color":0},{"color":9}],"rondas":[],"i":5}']) {
      await p.evaluate(x => { localStorage.setItem('tesuena.partida.v1', x); localStorage.setItem('tesuena.ajustes.v1', x); localStorage.setItem('tesuena.usadas.v1', x); }, basura);
      await p.reload(); await p.waitForFunction(() => window.TSJuego && document.querySelector('.pantalla.activa'));
      e = await est(p); comprueba(e.pantalla === 'p-portada' && !e.guardada && e.ajustes.jugadores.length === 4 && e.ajustes.categorias.length === temas, 'arranque con datos corruptos: ' + basura);
    }
    // una partida guardada a falta solo del podio
    await prepara(p, 2, 10, 'familiar'); await clic(p, 'btn-empezar'); await clic(p, 'btn-saltar');
    await p.evaluate(() => { const pa = TSJuego.estado().partida; pa.i = pa.rondas.length - 1; });
    await espera(p, () => TSJuego.estado().armado);
    e = await est(p); { const r = e.partida.rondas[e.partida.i]; await pulsa(p, r.tipo === 'reto' ? r.j : r.tipo === 'duelo' ? r.a : 0); await clic(p, 'btn-ver'); await clic(p, 'btn-acierto'); }
    e = await est(p); comprueba(e.fase === 'resultado', 'última ronda sin resolver: ' + e.fase);
    await p.reload(); await p.waitForFunction(() => window.TSJuego && document.querySelector('.pantalla.activa'));
    comprueba((await p.textContent('#continuar-detalle')) === 'Solo falta ver el podio', 'detalle podio: ' + await p.textContent('#continuar-detalle'));
    await clic(p, 'btn-continuar'); e = await est(p); comprueba(e.pantalla === 'p-final', 'continuar directo al podio');
    comprueba(errores.length === 0, 'errores: ' + errores.join(' | '));
    await ctx.close();
    // recarga en caliente (republicación): la página recibe su estado y lo conserva
    const partida = { v: 1, jugadores: [{ color: 2, nombre: 'Uno', puntos: 250, racha: 1, aciertos: 2, fallos: 0 }, { color: 4, nombre: 'Dos', puntos: -100, racha: 0, aciertos: 0, fallos: 1 }], rondas: [], i: 3, resuelta: false };
    const h = await abrir(b, { vel: 40, antes: pa => { window.__pa = pa; window.claude = { hot: { ready(fn) { const ids = TS_PREGUNTAS.slice(0, 6).map(q => q.id); const d = JSON.parse(JSON.stringify(window.__pa)); d.rondas = ids.map((q, k) => k === 3 ? { tipo: 'duelo', a: 0, b: 1, q } : { tipo: 'normal', q }); fn({ pantalla: 'p-portada', partida: d, ajustes: { jugadores: [{ color: 2, nombre: 'Uno' }, { color: 4, nombre: 'Dos' }], modo: 'adultos', total: 24, categorias: ['cultura'], vistas: TS_CATEGORIAS.map(c => c.id) } }); }, snapshot(fn) { window.__foto = fn; } } }; }, antesArg: partida });
    e = await est(h.p); comprueba(e.guardada && e.guardada.i === 3 && e.ajustes.nivel === 3 && !('modo' in e.ajustes) && e.ajustes.categorias.join() === 'cultura', 'estado en caliente');
    await clic(h.p, 'btn-continuar'); await espera(h.p, () => TSJuego.estado().fase === 'leyendo');
    e = await est(h.p); comprueba(e.partida.jugadores[0].puntos === 250 && e.partida.rondas[3].tipo === 'duelo', 'partida en caliente');
    const foto = await h.p.evaluate(() => JSON.parse(JSON.stringify(window.__foto())));
    comprueba(foto.partida && foto.partida.i === 3 && foto.pantalla === 'p-portada' && foto.ajustes.nivel === 3, 'instantánea');
    await hastaElFinal(h.p);
    comprueba(h.errores.length === 0, 'errores en caliente: ' + h.errores.join(' | '));
  },
  async sinaudio(b) {
    // a) los archivos de voz no cargan: aviso una vez y la partida sigue
    const a = await abrir(b, { vel: 40, fallosEsperados: /\/audio\//, ruta: p => p.route('**/audio/**', r => r.abort()) });
    await prepara(a.p, 3, 10, 'mixto'); await clic(a.p, 'btn-empezar');
    await hastaElFinal(a.p);
    comprueba((await a.p.textContent('#aviso')).includes('No se ha podido cargar la voz'), 'no avisó del fallo de voz');
    comprueba(a.errores.length === 0, 'errores sin archivos de voz: ' + a.errores.join(' | '));
    // b) los archivos llegan corruptos
    const c = await abrir(b, { vel: 40, ruta: p => p.route('**/audio/**', r => r.fulfill({ status: 200, contentType: 'audio/mpeg', body: Buffer.from('esto no es un mp3 '.repeat(3000)) })) });
    await prepara(c.p, 2, 10, 'familiar'); await clic(c.p, 'btn-empezar'); await hastaElFinal(c.p);
    comprueba(c.errores.length === 0, 'errores con audio corrupto: ' + c.errores.join(' | '));
    // c) el navegador no tiene audio: sin melodías y con relojes en lugar de voz
    const d = await abrir(b, { vel: 40, antes: () => { delete window.AudioContext; delete window.webkitAudioContext; window.AudioContext = undefined; window.webkitAudioContext = undefined; } });
    await prepara(d.p, 5, 24, 'mixto');
    const banco = await d.p.evaluate(() => TSJuego.banco().filter(q => q.m).length); comprueba(banco === 0, 'hay melodías sin audio');
    await clic(d.p, 'btn-empezar'); await hastaElFinal(d.p);
    comprueba(d.errores.length === 0, 'errores sin AudioContext: ' + d.errores.join(' | '));
    // d) sin almacenamiento local
    const s = await abrir(b, { vel: 40, antes: () => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('bloqueado'); } }); } });
    await prepara(s.p, 2, 10, 'adultos'); await clic(s.p, 'btn-empezar'); await hastaElFinal(s.p);
    await clic(s.p, 'btn-revancha'); await hastaElFinal(s.p);
    comprueba(s.errores.length === 0, 'errores sin localStorage: ' + s.errores.join(' | '));
    // e) red muy lenta para la voz: la ronda no se queda colgada
    const l = await abrir(b, { vel: 40, ruta: p => p.route('**/audio/q/**', async r => { await dormir(1500); r.continue().catch(() => {}); }) });
    await prepara(l.p, 2, 10, 'mixto'); await clic(l.p, 'btn-empezar'); await hastaElFinal(l.p);
    comprueba(l.errores.length === 0, 'errores con red lenta: ' + l.errores.join(' | '));
  },
  // Los pulsadores se activan cuando el presentador termina de leer la pregunta.
  async lectura(b) {
    const { p, errores } = await abrir(b, { vel: 3 });
    await p.evaluate(() => { window.__avisos = 0; const o = TSSonido.fx.listo; TSSonido.fx.listo = () => { window.__avisos++; o(); }; });
    const avisos = () => p.evaluate(() => window.__avisos);
    await prepara(p, 3, 10, 'mixto');
    comprueba((await est(p)).ajustes.esperar === true && (await p.getAttribute('#pulsar-final', 'aria-checked')) === 'true', 'la espera no es la opción por defecto');
    await clic(p, 'btn-empezar');
    await espera(p, () => TSJuego.estado().fase === 'entrada');
    await p.evaluate(() => { const pa = TSJuego.estado().partida; const larga = TS_PREGUNTAS.reduce((a, q) => q.p.length > a.p.length ? q : a); pa.rondas[0] = { tipo: 'normal', q: larga.id }; pa.rondas[1] = { tipo: 'normal', q: 'musica_fur_elise' }; pa.rondas[2] = { tipo: 'normal', q: TS_PREGUNTAS.find(q => q.c === 'cultura').id }; });
    await clic(p, 'btn-saltar');
    // 1) pregunta hablada: mientras lee no se puede pulsar, ni con el dedo ni con el teclado
    await espera(p, () => TSJuego.estado().fase === 'leyendo' && document.getElementById('panel-estado').textContent === 'Espera a que termine la pregunta');
    let e = await est(p); comprueba(!e.armado && await p.evaluate(() => document.getElementById('pulsadores').classList.contains('sin-armar')), 'pulsadores activos durante la lectura');
    for (let k = 0; k < 4; k++) { await pulsa(p, k % 3); await p.keyboard.press(String(1 + (k % 3))); await p.touchscreen.tap(100 + k * 60, 650); await p.waitForTimeout(350); e = await est(p); if (e.fase !== 'leyendo') break; comprueba(e.quien === null && !e.armado, 'se pudo pulsar durante la lectura'); }
    comprueba(e.fase === 'leyendo', 'la lectura duró demasiado poco para probarla: ' + e.fase);
    comprueba(await avisos() === 0, 'sonó el aviso antes de tiempo');
    // 2) al terminar de leer se activan y empieza la cuenta
    await espera(p, () => TSJuego.estado().fase === 'abierta');
    e = await est(p); comprueba(e.armado && !(await p.evaluate(() => document.getElementById('pulsadores').classList.contains('sin-armar'))), 'no se activaron al terminar');
    comprueba(/^1[45]$/.test(await p.textContent('#panel-estado')), 'la cuenta no empieza al terminar: ' + await p.textContent('#panel-estado'));
    comprueba(await avisos() === 1, 'no sonó el aviso al activarse: ' + await avisos());
    await pulsa(p, 1); e = await est(p); comprueba(e.fase === 'respondiendo' && e.quien === 1, 'no se pudo pulsar tras la lectura');
    await clic(p, 'btn-ver'); await clic(p, 'btn-acierto'); await clic(p, 'btn-siguiente');
    // 3) melodía: se puede pulsar mientras suena
    await espera(p, () => TSJuego.estado().fase === 'leyendo' && document.getElementById('panel-estado').textContent === 'Suena la melodía');
    e = await est(p); comprueba(e.armado, 'con melodía no se activan al empezar a sonar');
    comprueba(await avisos() === 1, 'el aviso sonó encima de la melodía');
    await pulsa(p, 2); e = await est(p); comprueba(e.fase === 'respondiendo' && e.quien === 2, 'no se pudo pulsar durante la melodía');
    await clic(p, 'btn-ver'); await clic(p, 'btn-fallo');
    // 4) con la voz apagada no hay que esperar a nadie
    await clic(p, 'btn-pausa'); await clic(p, 'int-voz'); await clic(p, 'btn-reanudar'); await clic(p, 'btn-siguiente');
    await espera(p, () => TSJuego.estado().fase === 'leyendo' && TSJuego.estado().armado && document.getElementById('panel-estado').textContent === 'Lee la pregunta');
    await pulsa(p, 0); e = await est(p); comprueba(e.fase === 'respondiendo' && e.quien === 0, 'sin voz no se pudo pulsar durante la lectura');
    comprueba(await avisos() === 2, 'sin voz no sonó el aviso al activarse: ' + await avisos());
    // 5) con la opción «Desde el principio» se puede pulsar mientras el presentador lee
    await clic(p, 'btn-pausa'); await clic(p, 'int-voz'); await clic(p, 'btn-terminar'); await clic(p, 'dialogo-si'); await clic(p, 'btn-final-ajustes');
    await clic(p, 'pulsar-inicio');
    e = await est(p); comprueba(e.ajustes.esperar === false && (await p.getAttribute('#pulsar-inicio', 'aria-checked')) === 'true' && (await p.textContent('#esperar-detalle')).startsWith('Se puede pulsar mientras'), 'opción desde el principio');
    await clic(p, 'btn-empezar'); await espera(p, () => TSJuego.estado().fase === 'entrada');
    await p.evaluate(() => { const pa = TSJuego.estado().partida; const larga = TS_PREGUNTAS.reduce((a, q) => q.p.length > a.p.length ? q : a); pa.rondas[0] = { tipo: 'normal', q: larga.id }; });
    const antes = await avisos();
    await clic(p, 'btn-saltar');
    await espera(p, () => TSJuego.estado().fase === 'leyendo' && TSJuego.estado().armado && document.getElementById('panel-estado').textContent === 'El presentador lee la pregunta');
    comprueba(await avisos() === antes + 1, 'con la opción desactivada no sonó el aviso al empezar');
    await pulsa(p, 1); e = await est(p); comprueba(e.fase === 'respondiendo' && e.quien === 1, 'no se pudo interrumpir al presentador');
    // la opción se recuerda
    await p.reload(); await p.waitForFunction(() => window.TSJuego && document.querySelector('.pantalla.activa'));
    comprueba((await est(p)).ajustes.esperar === false, 'la opción no se guardó');
    comprueba(errores.length === 0, 'errores: ' + errores.join(' | '));
  },
  // El enlace «#crear» abre derecho «Nueva partida», con la invitación a la vista.
  async directo(b) {
    let { p, errores, ctx } = await abrir(b, { vel: 20, hash: '#crear' });
    let e = await est(p); comprueba(e.pantalla === 'p-ajustes', 'no abre nueva partida: ' + e.pantalla);
    comprueba(await p.evaluate(() => location.hash) === '', 'no limpia la dirección: ' + await p.evaluate(() => location.href));
    await p.waitForFunction(() => TSJuego.estado().redEstado === 'lista');
    comprueba(!(await p.locator('#sala-invitar').isHidden()) && await p.locator('#sala-web').isHidden(), 'invitación en el acceso directo');
    comprueba(/#sala-[a-z0-9]{6}$/.test((await est(p)).enlace) && !(await est(p)).enlace.includes('crear'), 'enlace de invitación: ' + (await est(p)).enlace);
    // se puede jugar con normalidad desde ahí
    await clic(p, 'btn-empezar'); await p.waitForFunction(() => TSJuego.estado().fase === 'entrada');
    await clic(p, 'btn-saltar'); await p.waitForFunction(() => TSJuego.estado().fase === 'abierta' || TSJuego.estado().fase === 'leyendo');
    // con una partida a medias, el mismo enlace se queda en la portada y no la pisa
    await p.goto(p.url().split('#')[0] + '#crear'); await p.reload();
    await p.waitForFunction(() => window.TSJuego && document.querySelector('.pantalla.activa'));
    e = await est(p); comprueba(e.pantalla === 'p-portada' && !(await p.locator('#btn-continuar').isHidden()), 'con partida a medias: ' + e.pantalla);
    comprueba(errores.length === 0, 'errores: ' + errores.join(' | '));
  },
  async temas(b) {
    // Quien guardó ajustes antes de que hubiera temas nuevos los encuentra marcados; los que quite después, quitados.
    const NUEVOS = ['fotos', 'curiosidades', 'animales', 'mundo', 'refranes', 'videojuegos', 'cocina', 'pop', 'decadas', 'espana', 'instrumentos'];
    const viejo = JSON.stringify({ jugadores: [{ color: 0, nombre: 'Ana' }, { color: 2, nombre: '' }], modo: 'mixto', total: 10, categorias: ['economia', 'musica', 'ya_no_existe'] });
    const { p, errores } = await abrir(b, { vel: 40, antes: x => { if (!localStorage.getItem('puesto')) { localStorage.setItem('tesuena.ajustes.v1', x); localStorage.setItem('puesto', '1'); } }, antesArg: viejo });
    let e = await est(p);
    // «Canciones» y «Bandas Sonoras» solo están en la versión web: 25 temas con ellos y 23 sin ellos.
    const canciones = await p.evaluate(() => TS_CATEGORIAS.some(c => c.id === 'canciones'));
    const temas = canciones ? 25 : 23;
    // (los temas marcados se guardan en el orden de la lista de temas)
    const enOrden = async ids => p.evaluate(x => TS_CATEGORIAS.map(c => c.id).filter(id => x.includes(id)).join(), ids);
    comprueba(canciones === await p.evaluate(() => TS_CATEGORIAS.some(c => c.id === 'bandas')), 'las bandas sonoras van aparte de las canciones');
    comprueba(canciones === await p.evaluate(() => TS_PREGUNTAS.some(q => q.ap)) && canciones === await p.evaluate(() => !!window.TSCanciones), 'tema de canciones a medias');
    comprueba(e.ajustes.categorias.join() === await enOrden(['musica', 'canciones', 'bandas', 'economia'].concat(NUEVOS)), 'temas nuevos sin marcar: ' + e.ajustes.categorias);
    comprueba(e.ajustes.jugadores[0].nombre === 'Ana' && e.ajustes.nivel === 2 && e.ajustes.total === 10, 'se perdieron los ajustes viejos');
    comprueba(await p.evaluate(ids => TS_CATEGORIAS.length === ids.pop() && ids.every(id => TS_PREGUNTAS.filter(q => q.c === id && q.n === 1).length >= 5 && TS_PREGUNTAS.filter(q => q.c === id && q.n >= 2).length >= 9), NUEVOS.concat(canciones ? ['canciones', 'bandas'] : [], [temas])), 'algún tema nuevo sin preguntas fáciles o sin difíciles');
    await clic(p, 'btn-jugar');
    comprueba(await p.locator('#lista-categorias button').count() === temas, 'faltan temas en la lista');
    for (const id of NUEVOS) comprueba(await p.getAttribute('#cat-' + id, 'aria-pressed') === 'true', 'tema nuevo sin marcar: ' + id);
    comprueba(await p.getAttribute('#cat-historia', 'aria-pressed') === 'false', 'se marcó un tema que estaba quitado');
    await clic(p, 'cat-refranes'); await clic(p, 'cat-instrumentos');
    await p.reload(); await p.waitForFunction(() => window.TSJuego && document.querySelector('.pantalla.activa'));
    e = await est(p);
    comprueba(e.ajustes.categorias.join() === await enOrden(['musica', 'canciones', 'bandas', 'economia'].concat(NUEVOS.filter(id => id !== 'refranes' && id !== 'instrumentos'))), 'no se recordó lo quitado: ' + e.ajustes.categorias);
    // cada tema nuevo da para una partida él solo y anuncia su nombre
    const sueltos = await p.evaluate(ids => ids.map(id => {
      const a = Object.assign({}, TSJuego.estado().ajustes, { categorias: [id], nivel: 2, total: 10 });
      const rs = TSJuego.planificar(a); const porId = new Map(TS_PREGUNTAS.map(q => [q.id, q]));
      return [id, rs.length, rs.every(r => porId.get(r.q).c === id), !!TS_FRASES['cat_' + id], TSJuego.banco(a).length];
    }), NUEVOS);
    comprueba(sueltos.every(x => x[1] === 10 && x[2] && x[3] && x[4] >= 15), 'temas sueltos: ' + JSON.stringify(sueltos));
    comprueba(errores.length === 0, 'errores: ' + errores.join(' | '));
  },
  async ajustes(b) {
    const { p, errores } = await abrir(b, { vel: 40 });
    await clic(p, 'btn-ayuda'); comprueba(!(await p.locator('#capa-ayuda').isHidden()), 'ayuda'); await p.keyboard.press('Escape'); comprueba(await p.locator('#capa-ayuda').isHidden(), 'cerrar ayuda con Escape');
    await clic(p, 'btn-jugar');
    const filas = () => p.locator('#lista-jugadores li').count();
    comprueba(await filas() === 4, 'jugadores por defecto');
    for (let k = 0; k < 6; k++) await clic(p, 'btn-mas-jugador');
    comprueba(await filas() === 8 && await p.isDisabled('#btn-mas-jugador') && (await p.textContent('#btn-mas-jugador')) === 'Máximo de 8 jugadores', 'máximo de jugadores');
    comprueba((await est(p)).ajustes.jugadores.map(j => j.color).join() === '0,1,2,3,4,5,6,7', 'colores de los ocho');
    for (let k = 0; k < 9; k++) await p.evaluate(() => document.querySelector('.boton-quitar').click());
    comprueba(await filas() === 2 && await p.evaluate(() => [...document.querySelectorAll('.boton-quitar')].every(x => x.disabled)), 'mínimo de jugadores');
    let e = await est(p); comprueba(e.ajustes.jugadores.map(j => j.color).join() === '6,7', 'colores restantes: ' + e.ajustes.jugadores.map(j => j.color));
    await clic(p, 'btn-mas-jugador'); e = await est(p); comprueba(e.ajustes.jugadores.map(j => j.color).join() === '6,7,0', 'color libre al añadir');
    await clic(p, 'btn-cat-ninguna'); comprueba(await p.isDisabled('#btn-empezar') && (await p.textContent('#ajustes-aviso')).includes('al menos una categoría'), 'sin categorías');
    await p.evaluate(() => document.getElementById('btn-empezar').click()); comprueba((await est(p)).pantalla === 'p-ajustes', 'empezó sin categorías');
    await clic(p, 'cat-primaria'); await clic(p, 'nivel-3');
    // (en «Difícil» entran las medias y las difíciles: de Primaria casi no hay)
    const pocas = await p.evaluate(() => TS_PREGUNTAS.filter(q => q.c === 'primaria' && q.n >= 2).length);
    comprueba(pocas < 5 && await p.isDisabled('#btn-empezar') && (await p.textContent('#ajustes-aviso')).includes('solo hay ' + pocas + (pocas === 1 ? ' pregunta.' : ' preguntas.')), 'aviso de pocas preguntas: ' + await p.textContent('#ajustes-aviso'));
    await clic(p, 'nivel-1'); await clic(p, 'cat-primaria'); await clic(p, 'cat-economia'); await clic(p, 'total-24');
    const deEconomia = await p.evaluate(() => TS_PREGUNTAS.filter(q => q.c === 'economia' && q.n === 1).length);
    comprueba(deEconomia > 0 && deEconomia < 24, 'la prueba necesita menos de 24 preguntas fáciles de economía: ' + deEconomia);
    comprueba(!(await p.isDisabled('#btn-empezar')) && (await p.textContent('#ajustes-aviso')).includes('hay ' + deEconomia + ' preguntas'), 'aviso de partida corta: ' + await p.textContent('#ajustes-aviso'));
    // tres partidas seguidas con las pocas preguntas que hay: se reciclan sin colgarse
    for (let k = 0; k < 3; k++) {
      await clic(p, k ? 'btn-revancha' : 'btn-empezar'); await espera(p, () => TSJuego.estado().pantalla === 'p-juego');
      e = await est(p); comprueba(e.partida.rondas.length === deEconomia && new Set(e.partida.rondas.map(r => r.q)).size === deEconomia, 'partida corta: ' + e.partida.rondas.length);
      await hastaElFinal(p);
    }
    await clic(p, 'btn-final-ajustes'); e = await est(p); comprueba(e.pantalla === 'p-ajustes', 'cambiar ajustes');
    await clic(p, 'btn-cat-todas');
    // planificación: mil partidas de cada tamaño
    const plan = await p.evaluate(() => {
      const fallos = []; const cats = TS_CATEGORIAS.map(c => c.id); let seguidas = 0, rondas = 0;
      for (let n = 2; n <= 8; n++) for (const total of [10, 16, 24]) for (const nivel of [1, 2, 3, 4]) for (let k = 0; k < 20; k++) {
        const a = { jugadores: Array.from({ length: n }, (_, c) => ({ color: c, nombre: '' })), nivel, total, categorias: cats };
        const rs = TSJuego.planificar(a);
        if (rs.length !== total) fallos.push('longitud ' + rs.length);
        if (new Set(rs.map(r => r.q)).size !== rs.length) fallos.push('repetidas');
        const ultimaEspecial = total - Math.max(3, Math.ceil(total * 0.25));
        rs.forEach((r, i) => { if (i >= ultimaEspecial && r.tipo !== 'normal') fallos.push('ronda especial en el tramo final'); });
        if (!rs.some(r => r.tipo === 'duelo') || !rs.some(r => r.tipo === 'reto')) fallos.push('partida sin duelos o sin retos');
        const porId = new Map(TS_PREGUNTAS.map(q => [q.id, q]));
        rs.forEach((r, i) => {
          const q = porId.get(r.q); if (!q) fallos.push('pregunta inexistente');
          if (![[1], [1, 2], [2, 3], [2, 3]][nivel - 1].includes(q.n)) fallos.push('nivel');
          if ((r.tipo === 'duelo') !== ((i + 1) % 4 === 0 && i < ultimaEspecial)) fallos.push('duelo mal colocado');
          if (r.tipo === 'duelo' && !(r.a >= 0 && r.b < n && r.a < r.b)) fallos.push('pareja');
          if (r.tipo === 'reto' && !(r.j >= 0 && r.j < n)) fallos.push('retado');
          if (i && porId.get(rs[i - 1].q).c === q.c) seguidas++;
          rondas++;
        });
        const retos = rs.filter(r => r.tipo === 'reto').map(r => r.j);
        if (retos.length <= n && new Set(retos).size !== retos.length) fallos.push('reto repetido antes de que pasen todos');
      }
      return { fallos: [...new Set(fallos)], seguidas, rondas };
    });
    comprueba(plan.fallos.length === 0, 'planificación: ' + plan.fallos);
    comprueba(plan.seguidas / plan.rondas < 0.03, 'demasiadas categorías seguidas: ' + plan.seguidas + '/' + plan.rondas);
    comprueba(errores.length === 0, 'errores: ' + errores.join(' | '));
  },
};
(async () => {
  const b = await navegador();
  await pruebas[cual](b);
  console.log('OK', cual);
  await b.close();
})().catch(e => { console.error('FALLO', cual, e.message.split('\n').slice(0, 3).join(' ')); process.exit(1); });
