const { chromium } = require('playwright');
const URL = 'http://127.0.0.1:4173/index.html';
function azar(semilla) { let a = semilla >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
async function navegador() { return chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); }
async function abrir(b, o = {}) {
  const ctx = o.ctx || await b.newContext({ viewport: { width: o.ancho || 390, height: o.alto || 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  const errores = [];
  const esperado = u => o.fallosEsperados && o.fallosEsperados.test(u);
  p.on('pageerror', e => errores.push('pageerror: ' + e.message));
  p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !(o.fallosEsperados && /Failed to load resource/.test(m.text())) && !(o.ignorar && o.ignorar.test(m.text()))) errores.push(m.type() + ': ' + m.text()); });
  p.on('requestfailed', r => { if (!esperado(r.url())) errores.push('requestfailed: ' + r.url()); });
  p.on('response', r => { if (r.status() >= 400 && !esperado(r.url())) errores.push('http ' + r.status() + ' ' + r.url()); });
  // Por defecto las pruebas usan los servidores MQTT locales, nunca los públicos.
  await p.addInitScript(v => { window.TS_PRUEBA = { velocidad: v, servidores: ['ws://127.0.0.1:18883', 'ws://127.0.0.1:18884'] }; }, o.vel || 30);
  if (o.antes) await p.addInitScript(o.antes, o.antesArg);
  if (o.ruta) await o.ruta(p);
  await p.goto(URL + (o.hash || ''));
  await p.waitForFunction(() => window.TSJuego && document.querySelector('.pantalla.activa'));
  return { p, ctx, errores };
}
const est = p => p.evaluate(() => JSON.parse(JSON.stringify(TSJuego.estado())));
const espera = (p, fn, arg, ms = 30000) => p.waitForFunction(fn, arg, { timeout: ms, polling: 15 });
const enFase = (p, fases, ms) => espera(p, f => f.includes(String(TSJuego.estado().fase)) || TSJuego.estado().pantalla === 'p-final', fases, ms);
const pulsa = (p, j) => p.evaluate(j => { const b = document.getElementById('pulsador-' + j); if (b) b.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', button: 0, bubbles: true, cancelable: true })); }, j);
const clic = (p, id) => p.evaluate(id => document.getElementById(id).click(), id);
async function prepara(p, n, total, modo) {
  await clic(p, 'btn-jugar');
  await espera(p, () => TSJuego.estado().pantalla === 'p-ajustes');
  for (;;) { const c = await p.locator('#lista-jugadores li.fila-jugador').count(); if (c === n) break; if (c < n) await clic(p, 'btn-mas-jugador'); else await p.evaluate(() => [...document.querySelectorAll('.boton-quitar')].pop().click()); }
  await clic(p, 'modo-' + modo); await clic(p, 'total-' + total);
}
function comprueba(cond, msg) { if (!cond) throw new Error('COMPROBACIÓN: ' + msg); }
module.exports = { navegador, abrir, est, espera, enFase, pulsa, clic, prepara, comprueba, azar, URL };
