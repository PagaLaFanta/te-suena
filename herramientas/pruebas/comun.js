const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
// Apple Music de mentira: las pruebas no salen a internet. Contesta a la consulta de pistas y
// sirve como «fragmento» doce segundos de un tono. Con o.apple se le hace fallar:
//   caida: no contesta · sinCors: solo contesta por guion (JSONP) · sin(id): pistas sin fragmento
//   audioCaido: da la dirección del fragmento pero el archivo no carga · lento: ms de retraso de la
//   consulta · audioLento: ms de retraso del archivo
const TONO = fs.readFileSync(path.join(__dirname, 'cancion.m4a'));
async function appleFalso(p, o = {}) {
  const pedidos = [];
  await p.route(/^https:\/\/itunes\.apple\.com\//, async ruta => {
    const u = new (require("url").URL)(ruta.request().url());
    const ids = (u.searchParams.get('id') || '').split(',').map(Number).filter(Boolean);
    const guion = u.searchParams.get('callback');
    pedidos.push({ ids, guion: !!guion, pais: u.searchParams.get('country'), ruta: u.pathname });
    if (o.lento) await new Promise(r => setTimeout(r, o.lento));
    if (o.caida || (o.sinCors && !guion)) { await ruta.abort('failed').catch(() => {}); return; }
    const results = ids.filter(id => !(o.sin && o.sin(id))).map(id => ({ wrapperType: 'track', kind: 'song', trackId: id, artistName: 'Artista ' + id, trackName: 'Canción ' + id,
      previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/prueba/' + id + '.m4a', trackViewUrl: 'https://music.apple.com/es/album/prueba/1?i=' + id }));
    const cuerpo = JSON.stringify({ resultCount: results.length, results });
    await ruta.fulfill({ status: 200, headers: { 'content-type': 'text/javascript; charset=utf-8', 'access-control-allow-origin': '*' }, body: guion ? guion + '(' + cuerpo + ');' : cuerpo }).catch(() => {});
  });
  await p.route(/^https:\/\/audio-ssl\.itunes\.apple\.com\//, async ruta => {
    if (o.audioCaido) { await ruta.abort('failed').catch(() => {}); return; }
    if (o.audioLento) await new Promise(r => setTimeout(r, o.audioLento));
    const m = /bytes=(\d+)-(\d*)/.exec(ruta.request().headers().range || '');
    const a = m ? Number(m[1]) : 0, z = m && m[2] ? Math.min(Number(m[2]), TONO.length - 1) : TONO.length - 1;
    await ruta.fulfill({ status: m ? 206 : 200, headers: Object.assign({ 'content-type': 'audio/x-m4a', 'accept-ranges': 'bytes' }, m ? { 'content-range': 'bytes ' + a + '-' + z + '/' + TONO.length } : {}), body: TONO.subarray(a, z + 1) }).catch(() => {});
  });
  return pedidos;
}
const URL = process.env.TS_URL || 'http://127.0.0.1:4173/index.html';   // TS_URL: para probar contra otra copia (la publicada)
function azar(semilla) { let a = semilla >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
async function navegador() { return chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); }
async function abrir(b, o = {}) {
  const ctx = o.ctx || await b.newContext({ viewport: { width: o.ancho || 390, height: o.alto || 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  const errores = [];
  const esperado = u => o.fallosEsperados && o.fallosEsperados.test(u);
  p.on('pageerror', e => errores.push('pageerror: ' + e.message));
  p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !(o.fallosEsperados && /Failed to load resource/.test(m.text())) && !(o.ignorar && o.ignorar.test(m.text()))) errores.push(m.type() + ': ' + m.text()); });
  // El juego corta por su cuenta la consulta a Apple que tarda (y lo intenta de otro modo): con el
  // reloj acelerado de las pruebas pasa a veces, y no es un fallo. Lo mismo con el fragmento que
  // deja de cargarse porque la ronda ha cambiado.
  // (y lo mismo el instante de silencio con que estrena el audio, si le pone otra cosa antes de que cargue)
  const cortada = r => /^(https:\/\/(itunes|audio-ssl\.itunes)\.apple\.com\/|blob:)/.test(r.url()) && /ERR_ABORTED/.test((r.failure() || {}).errorText || '');
  p.on('requestfailed', r => { if (!esperado(r.url()) && !cortada(r)) errores.push('requestfailed: ' + r.url() + ' ' + ((r.failure() || {}).errorText || '')); });
  p.on('response', r => { if (r.status() >= 400 && !esperado(r.url())) errores.push('http ' + r.status() + ' ' + r.url()); });
  // Por defecto las pruebas usan los servidores MQTT locales, nunca los públicos.
  await p.addInitScript(v => { window.TS_PRUEBA = { velocidad: v, servidores: ['ws://127.0.0.1:18883', 'ws://127.0.0.1:18884'] }; }, o.vel || 30);
  if (o.antes) await p.addInitScript(o.antes, o.antesArg);
  // Con o.appleReal no se simula nada: la página habla con Apple de verdad.
  const apple = o.appleReal ? [] : await appleFalso(p, o.apple);
  if (o.ruta) await o.ruta(p);
  await p.goto(URL + (o.hash || ''));
  await p.waitForFunction(() => window.TSJuego && document.querySelector('.pantalla.activa'));
  return { p, ctx, errores, apple };
}
const est = p => p.evaluate(() => JSON.parse(JSON.stringify(TSJuego.estado())));
const espera = (p, fn, arg, ms = 30000) => p.waitForFunction(fn, arg, { timeout: ms, polling: 15 });
const enFase = (p, fases, ms) => espera(p, f => f.includes(String(TSJuego.estado().fase)) || TSJuego.estado().pantalla === 'p-final', fases, ms);
// (con móviles en la sala, quién ha pulsado se decide un instante después: se espera a que esté decidido)
const pulsa = async (p, j) => {
  await p.evaluate(j => { const b = document.getElementById('pulsador-' + j); if (b) b.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', button: 0, bubbles: true, cancelable: true })); }, j);
  await p.waitForFunction(() => !TSJuego.estado().pulsando, null, { timeout: 10000, polling: 10 });
};
const clic = (p, id) => p.evaluate(id => document.getElementById(id).click(), id);
async function prepara(p, n, total, modo) {
  await clic(p, 'btn-jugar');
  await espera(p, () => TSJuego.estado().pantalla === 'p-ajustes');
  for (;;) { const c = await p.locator('#lista-jugadores li.fila-jugador').count(); if (c === n) break; if (c < n) await clic(p, 'btn-mas-jugador'); else await p.evaluate(() => [...document.querySelectorAll('.boton-quitar')].pop().click()); }
  // (la «dificultad» de antes —familiar, mixto, adultos— es ahora un nivel; también vale el número o 'expertos')
  const nivel = { familiar: 1, mixto: 2, adultos: 3, expertos: 4 }[modo] || modo;
  await clic(p, 'nivel-' + nivel); await clic(p, 'total-' + total);
}
function comprueba(cond, msg) { if (!cond) throw new Error('COMPROBACIÓN: ' + msg); }
module.exports = { navegador, abrir, est, espera, enFase, pulsa, clic, prepara, comprueba, azar, URL };
