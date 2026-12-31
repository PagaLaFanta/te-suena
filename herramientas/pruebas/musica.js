// Las melodías y sintonías grabadas: suenan enteras, se paran al pulsar, y si no cargan hay reserva.
const { navegador, abrir, est, espera, pulsa, clic, prepara, comprueba } = require('./comun.js');
const espia = () => {
  window.__f = []; window.__paradas = 0; window.__osc = 0;
  const s = AudioBufferSourceNode.prototype.start, t = AudioBufferSourceNode.prototype.stop, o = OscillatorNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function () { window.__f.push({ d: this.buffer.duration, c: this.buffer.numberOfChannels, v: this.playbackRate.value, t: performance.now() }); return s.apply(this, arguments); };
  AudioBufferSourceNode.prototype.stop = function () { window.__paradas++; return t.apply(this, arguments); };
  OscillatorNode.prototype.start = function () { window.__osc++; return o.apply(this, arguments); };
};
const rondas = (p, ids) => p.evaluate(ids => { const pa = TSJuego.estado().partida; ids.forEach((q, k) => { pa.rondas[k] = { tipo: 'normal', q }; }); }, ids);
const sonando = p => espera(p, () => TSJuego.estado().fase === 'leyendo' && document.getElementById('panel-estado').textContent === 'Suena la melodía');
(async () => {
  const b = await navegador(); const VEL = 2;
  try {
    // A) camino normal: sintonía de entrada, melodía entera, repetición y parada al pulsar
    const { p, errores } = await abrir(b, { vel: VEL, antes: espia });
    await prepara(p, 3, 10, 'mixto'); await clic(p, 'btn-empezar');
    await espera(p, () => TSJuego.estado().fase === 'entrada');
    await rondas(p, ['musica_toccata_fuga', 'musica_romance_anonimo', 'musica_nana_brahms']);
    await p.waitForTimeout(400);
    let f = await p.evaluate(() => window.__f);
    comprueba(f.some(x => Math.abs(x.d - 2.9) < 0.4 && x.v === 1), 'no sonó la sintonía de entrada: ' + JSON.stringify(f));
    await clic(p, 'btn-saltar'); await sonando(p);
    const d = await p.evaluate(() => TS_MELODIAS.toccata_fuga.d);
    await espera(p, d => window.__f.some(x => Math.abs(x.d - d) < 0.3), d, 6000);
    f = await p.evaluate(d => window.__f.filter(x => Math.abs(x.d - d) < 0.3), d);
    comprueba(f.length === 1 && f[0].c === 2 && f[0].v === VEL, 'la grabación no sonó como debía: ' + JSON.stringify(f));
    comprueba((await est(p)).armado, 'pulsadores sin activar durante la melodía');
    const t0 = f[0].t;
    await espera(p, () => TSJuego.estado().fase === 'abierta', null, (d / VEL + 6) * 1000);
    const tardo = (await p.evaluate(() => performance.now())) - t0;
    comprueba(tardo > (d / VEL - 0.6) * 1000 && tardo < (d / VEL + 2.2) * 1000, 'la cuenta no se abrió al acabar la melodía: ' + Math.round(tardo) + ' ms para ' + d + ' s');
    // «Oír otra vez» la vuelve a poner
    await clic(p, 'btn-repetir'); await sonando(p);
    await espera(p, d => window.__f.filter(x => Math.abs(x.d - d) < 0.3).length === 2, d, 4000);
    // al pulsar se corta
    const antes = await p.evaluate(() => window.__paradas);
    await pulsa(p, 1); let e = await est(p);
    comprueba(e.fase === 'respondiendo' && e.quien === 1, 'no se pudo pulsar durante la melodía');
    comprueba(await p.evaluate(() => window.__paradas) > antes, 'la melodía no se cortó al pulsar');
    await clic(p, 'btn-ver'); await clic(p, 'btn-acierto');
    await p.waitForTimeout(300);
    f = await p.evaluate(() => window.__f);
    comprueba(f.some(x => Math.abs(x.d - 2.0) < 0.4 && x.c === 2 && x.v === 1), 'no sonó la sintonía de acierto: ' + JSON.stringify(f.slice(-3)));
    await clic(p, 'btn-siguiente');
    // pausa en mitad de la melodía: al reanudar termina y abre la cuenta
    await sonando(p); await p.waitForTimeout(600);
    await clic(p, 'btn-pausa'); await p.waitForTimeout(1200);
    comprueba((await est(p)).fase === 'leyendo', 'la ronda avanzó estando en pausa');
    await clic(p, 'btn-reanudar');
    await espera(p, () => TSJuego.estado().fase === 'abierta', null, 20000);
    comprueba(await p.evaluate(() => window.__osc) < 40, 'se usó el sintetizador habiendo grabaciones');
    // tema «Instrumentos»: se anuncia con su pregunta, sin «Escucha la melodía», y suena la grabación
    await p.evaluate(() => { const pa = TSJuego.estado().partida; pa.rondas[2] = { tipo: 'normal', q: 'instrumentos_trompeta' }; });
    await pulsa(p, 0); await clic(p, 'btn-ver'); await clic(p, 'btn-acierto');
    await p.evaluate(() => { window.__dicho = []; const o = TSSonido.decir; TSSonido.decir = function (c, fn) { window.__dicho.push(c.slice()); return o.apply(this, arguments); }; });
    await clic(p, 'btn-siguiente');
    await espera(p, () => TSJuego.estado().fase === 'leyendo' && document.getElementById('panel-estado').textContent === '¿Qué instrumento suena?', null, 15000);
    const dicho = [].concat.apply([], await p.evaluate(() => window.__dicho));
    comprueba(dicho.includes('f:cat_instrumentos') && !dicho.includes('f:escucha_melodia'), 'anuncio del instrumento: ' + JSON.stringify(dicho));
    comprueba(await p.evaluate(() => !document.getElementById('panel-melodia').hidden && document.getElementById('panel-rotulo').textContent.includes('Instrumentos')), 'no se ve el tema de instrumentos');
    const di = await p.evaluate(() => TS_MELODIAS.inst_trompeta.d);
    await espera(p, d => window.__f.some(x => Math.abs(x.d - d) < 0.05 && x.c === 2), di, 6000);
    comprueba(await p.evaluate(() => !TS_MELODIAS.inst_trompeta.notas), 'el instrumento no debe tener versión de sintetizador');
    await espera(p, () => TSJuego.estado().fase === 'abierta', null, 20000);
    await pulsa(p, 2); await clic(p, 'btn-ver');
    comprueba((await p.textContent('#p-juego')).includes('La trompeta'), 'no se ve la respuesta del instrumento');
    await clic(p, 'btn-acierto');
    comprueba(errores.length === 0, 'errores: ' + errores.join(' | '));
    // B) las grabaciones no cargan: suena la versión de reserva y la partida sigue
    const r = await abrir(b, { vel: 20, antes: espia, fallosEsperados: /\/audio\/(m|x)\//, ruta: q => q.route(/\/audio\/(m|x)\//, x => x.abort()) });
    await prepara(r.p, 2, 10, 'mixto'); await clic(r.p, 'btn-empezar');
    await espera(r.p, () => TSJuego.estado().fase === 'entrada');
    await rondas(r.p, ['musica_fur_elise']);
    await clic(r.p, 'btn-saltar'); await sonando(r.p);
    await espera(r.p, () => window.__osc > 20, null, 8000);
    await espera(r.p, () => TSJuego.estado().fase === 'abierta', null, 20000);
    await pulsa(r.p, 0); await clic(r.p, 'btn-ver'); await clic(r.p, 'btn-fallo');
    comprueba(r.errores.length === 0, 'errores sin grabaciones: ' + r.errores.join(' | '));
    console.log('OK musica');
  } catch (e) { console.log('FALLO', e.message); process.exitCode = 1; } finally { await b.close(); }
})();
