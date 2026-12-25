// Comprobación contra los servidores MQTT públicos de verdad (pensada para ejecutarse en GitHub Actions).
// 1) Cada servidor: conecta, guarda estado, lo entrega en directo y avisa si alguien desaparece.
// 2) En un navegador: un móvil abre la sala, otro entra con el enlace, elige color y pulsa.
const mqtt = require('mqtt');
// Los mismos servidores que usa js/red.js.
const URLS = [{ url: 'wss://broker.hivemq.com:8884/mqtt' }, { url: 'wss://broker.emqx.io:8084/mqtt' }, { url: 'wss://public.cloud.shiftr.io', usuario: 'public', clave: 'public' }];
const espera = ms => new Promise(r => setTimeout(r, ms));
const sala = 'tesuena/1/prueba' + Math.random().toString(36).slice(2, 10) + '/';
const cliente = (s, will) => mqtt.connect(s.url, { clientId: 'tsp' + Math.random().toString(36).slice(2, 12), username: s.usuario, password: s.clave, clean: true, keepalive: 15, reconnectPeriod: 0, connectTimeout: 12000, will });
const conectar = c => new Promise((ok, mal) => { c.once('connect', ok); c.once('error', mal); setTimeout(() => mal(new Error('sin conexión en 13 s')), 13000); });

async function servidor(s) {
  if (typeof s === 'string') s = { url: s };
  const url = s;
  const r = { url: s.url, ok: false };
  const A = cliente(url); const visto = [];
  try {
    const t0 = Date.now(); await conectar(A); r.conectaMs = Date.now() - t0;
    A.on('message', (t, p, pk) => visto.push({ t: t.slice(sala.length), texto: p.toString(), ret: pk.retain, en: Date.now() }));
    const B = cliente(url, { topic: sala + 'bbb', payload: '', qos: 1, retain: true }); await conectar(B);
    await new Promise(ok => B.publish(sala + 'bbb', JSON.stringify({ n: 1, d: { rol: 'jugador' } }), { qos: 1, retain: true }, ok));
    await espera(400);
    await new Promise((ok, mal) => A.subscribe(sala + '+', { qos: 1 }, e => e ? mal(e) : ok()));
    await espera(1500);
    r.guardaEstado = visto.some(v => v.t === 'bbb' && v.ret && v.texto.includes('jugador'));
    const lat = [];
    for (let k = 2; k < 8; k++) { const env = Date.now(); B.publish(sala + 'bbb', JSON.stringify({ n: k, d: { k } }), { qos: 1, retain: true }); for (let i = 0; i < 400; i++) { const m = visto.find(v => v.texto.includes('"n":' + k + ',')); if (m) { lat.push(m.en - env); break; } await espera(10); } await espera(150); }
    r.enDirecto = lat.length + '/6'; r.latenciaMs = lat.length ? { min: Math.min(...lat), media: Math.round(lat.reduce((a, b) => a + b, 0) / lat.length), max: Math.max(...lat) } : null;
    const antes = visto.length, corte = Date.now(); B.stream.destroy();
    for (let i = 0; i < 350 && !visto.slice(antes).some(v => v.t === 'bbb' && v.texto === ''); i++) await espera(100);
    const aviso = visto.slice(antes).find(v => v.t === 'bbb' && v.texto === '');
    r.avisaCaidaMs = aviso ? aviso.en - corte : null;
    await new Promise(ok => A.publish(sala + 'bbb', '', { qos: 1, retain: true }, ok));
    r.ok = lat.length >= 5 && r.avisaCaidaMs !== null;   // guardar el estado es un extra: el juego lo repite cada pocos segundos
    A.end(true); B.end(true);
  } catch (e) { r.error = e.message; try { A.end(true); } catch (x) { /* ya cerrado */ } }
  return r;
}

async function navegador() {
  const { chromium } = require('playwright');
  const http = require('http'), fs = require('fs'), path = require('path');
  const raiz = path.resolve(__dirname, '..');
  const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.png': 'image/png' };
  const srv = http.createServer((req, res) => { const f = path.join(raiz, decodeURIComponent(req.url.split('?')[0].split('#')[0]).replace(/^\/$/, '/index.html')); if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': tipos[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
  await new Promise(ok => srv.listen(4173, '127.0.0.1', ok));
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const r = { ok: false };
  try {
    const abrir = async hash => { const ctx = await b.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }); const p = await ctx.newPage(); p.on('pageerror', e => console.log('  error en la página:', e.message)); await p.addInitScript(() => { window.TS_PRUEBA = { velocidad: 2 }; }); await p.goto('http://127.0.0.1:4173/index.html' + (hash || '')); await p.waitForFunction(() => window.TSJuego && document.querySelector('.pantalla.activa')); return p; };
    const clic = (p, id) => p.evaluate(id => document.getElementById(id).click(), id);
    const H = await abrir(); let t = Date.now();
    await clic(H, 'btn-jugar');
    await H.waitForFunction(() => TSJuego.estado().redEstado === 'lista', null, { timeout: 30000 });
    r.salaAbiertaMs = Date.now() - t;
    await H.waitForTimeout(6000);   // se da tiempo a que respondan todos los servidores
    r.servidoresEnElNavegador = await H.evaluate(() => TSRed.actual().detalle());
    const enlace = await H.evaluate(() => TSJuego.estado().enlace);
    t = Date.now(); const P = await abrir(enlace.slice(enlace.indexOf('#')));
    await P.waitForFunction(() => TSJuego.estado().vista && document.getElementById('color-azul') && !document.getElementById('unirse-eleccion').hidden, null, { timeout: 30000 });
    r.jugadorVeLaPartidaMs = Date.now() - t;
    await P.fill('#nombre-mando', 'Prueba'); t = Date.now(); await P.click('#color-azul');
    await P.waitForFunction(() => TSJuego.estado().pantalla === 'p-mando', null, { timeout: 20000 });
    r.entraMs = Date.now() - t;
    await H.waitForFunction(() => TSJuego.estado().remotos.length === 1 && TSJuego.estado().ajustes.jugadores.some(j => j.nombre === 'Prueba'), null, { timeout: 20000 });
    await clic(H, 'modo-mixto'); await clic(H, 'btn-empezar'); await clic(H, 'btn-saltar');
    // se juegan rondas hasta que al jugador azul le toque poder pulsar
    for (let k = 0; k < 6 && !r.toqueMs; k++) {
      await P.waitForFunction(() => ['listo', 'fuera'].includes(document.getElementById('mando-boton').dataset.estado), null, { timeout: 60000 });
      if (await P.evaluate(() => document.getElementById('mando-boton').dataset.estado) === 'fuera') { await H.waitForFunction(() => TSJuego.estado().fase === 'resultado', null, { timeout: 60000 }); await clic(H, 'btn-siguiente'); continue; }
      t = Date.now();
      await P.evaluate(() => document.getElementById('mando-boton').dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', button: 0, bubbles: true, cancelable: true })));
      await H.waitForFunction(() => TSJuego.estado().fase === 'respondiendo', null, { timeout: 20000 });
      r.toqueMs = Date.now() - t;
      await P.waitForFunction(() => document.getElementById('mando-boton').dataset.estado === 'mio', null, { timeout: 20000 });
      r.confirmacionMs = Date.now() - t;
    }
    await clic(H, 'btn-ver'); await clic(H, 'btn-acierto');
    await P.waitForFunction(() => document.getElementById('mando-boton').dataset.estado === 'acierto', null, { timeout: 20000 });
    r.ok = !!r.toqueMs;
  } catch (e) { r.error = e.message.split('\n')[0]; }
  await b.close(); srv.close();
  return r;
}

const CANDIDATOS = ['wss://test.mosquitto.org:8081', 'wss://mqtt.eclipseprojects.io', 'wss://broker-cn.emqx.io:8084/mqtt', 'wss://public.mqtthq.com:8084/mqtt', 'wss://broker.mqttdashboard.com:8884/mqtt', 'wss://public.cloud.shiftr.io:443'];

(async () => {
  if (process.argv[2] === 'candidatos') {
    console.log('== Candidatos');
    (await Promise.all(CANDIDATOS.map(servidor))).forEach(r => console.log(JSON.stringify(r)));
    // el estado guardado en EMQX: ¿llega si se espera más?
    const url = { url: 'wss://broker.emqx.io:8084/mqtt' }; const B = cliente(url); await conectar(B);
    await new Promise(ok => B.publish(sala + 'ret', JSON.stringify({ n: 1 }), { qos: 1, retain: true }, ok)); await espera(4000);
    const A = cliente(url); await conectar(A); let visto = null; A.on('message', (t, p, pk) => { visto = { ret: pk.retain, texto: p.toString() }; });
    await new Promise(ok => A.subscribe(sala + 'ret', { qos: 1 }, ok)); await espera(3000);
    console.log('EMQX estado guardado tras 4 s:', JSON.stringify(visto));
    await new Promise(ok => B.publish(sala + 'ret', '', { qos: 1, retain: true }, ok)); A.end(true); B.end(true);
    process.exit(0);
  }
  console.log('== Servidores');
  const res = await Promise.all(URLS.map(servidor));
  res.forEach(r => console.log(JSON.stringify(r)));
  const vivos = res.filter(r => r.ok).length;
  console.log('Servidores que funcionan: ' + vivos + ' de ' + URLS.length);
  let nav = { ok: true, omitido: true };
  if (process.argv[2] !== 'solo-servidores') { console.log('== Navegador'); nav = await navegador(); console.log(JSON.stringify(nav)); }
  const bien = vivos >= 2 && nav.ok;
  console.log(bien ? 'RESULTADO: BIEN' : 'RESULTADO: MAL');
  process.exit(bien ? 0 : 1);
})();
