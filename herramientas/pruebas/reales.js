// Comprueba los servidores MQTT públicos de verdad: conectar, estado retenido, latencia y aviso de desconexión.
const mqtt = require('mqtt'); const { HttpsProxyAgent } = require('https-proxy-agent');
const agente = process.env.HTTPS_PROXY ? new HttpsProxyAgent(process.env.HTTPS_PROXY) : undefined;
const URLS = ['wss://broker.emqx.io:8084/mqtt', 'wss://mqtt.eclipseprojects.io/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const sala = 'tesuena/1/prueba' + Math.random().toString(36).slice(2, 10) + '/';
const cliente = (url, id, will) => mqtt.connect(url, { clientId: id, clean: true, keepalive: 15, reconnectPeriod: 0, connectTimeout: 12000, wsOptions: agente ? { agent: agente } : {}, will });
const espera = (ms) => new Promise(r => setTimeout(r, ms));
async function probar(url) {
  const r = { url };
  const t0 = Date.now();
  const A = cliente(url, 'tsA' + Math.random().toString(36).slice(2, 10));
  const visto = [];
  try {
    await new Promise((ok, mal) => { A.once('connect', ok); A.once('error', mal); setTimeout(() => mal(new Error('sin conexión en 12 s')), 12500); });
    r.conecta = Date.now() - t0;
    A.on('message', (t, p, pk) => visto.push({ t: t.slice(sala.length), texto: p.toString(), ret: pk.retain, en: Date.now() }));
    // B publica su estado retenido antes de que A se suscriba: A debe recibirlo al suscribirse
    const B = cliente(url, 'tsB' + Math.random().toString(36).slice(2, 10), { topic: sala + 'bbb', payload: '', qos: 1, retain: true });
    await new Promise((ok, mal) => { B.once('connect', ok); B.once('error', mal); setTimeout(() => mal(new Error('B sin conexión')), 12500); });
    await new Promise(ok => B.publish(sala + 'bbb', JSON.stringify({ n: 1, d: { rol: 'jugador' } }), { qos: 1, retain: true }, ok));
    await espera(300);
    await new Promise((ok, mal) => A.subscribe(sala + '+', { qos: 1 }, e => e ? mal(e) : ok()));
    await espera(1200);
    r.retenido = visto.some(v => v.t === 'bbb' && v.ret && v.texto.includes('jugador'));
    // latencia de un mensaje en directo
    const lat = [];
    for (let k = 2; k < 8; k++) { const env = Date.now(); B.publish(sala + 'bbb', JSON.stringify({ n: k, d: { k } }), { qos: 1, retain: true }); for (let i = 0; i < 300; i++) { const m = visto.find(v => v.texto.includes('"n":' + k + ',')); if (m) { lat.push(m.en - env); break; } await espera(10); } await espera(120); }
    r.directo = lat.length; r.latenciaMs = lat.length ? [Math.min(...lat), Math.round(lat.reduce((a, b) => a + b, 0) / lat.length), Math.max(...lat)] : null;
    // B desaparece sin despedirse: el servidor debe avisar con un mensaje vacío
    const antes = visto.length; const tCorte = Date.now(); B.stream.destroy();
    for (let i = 0; i < 300 && !visto.slice(antes).some(v => v.t === 'bbb' && v.texto === ''); i++) await espera(100);
    const aviso = visto.slice(antes).find(v => v.t === 'bbb' && v.texto === '');
    r.avisoDeCaidaMs = aviso ? aviso.en - tCorte : null;
    // limpieza: no dejar nada retenido
    await new Promise(ok => A.publish(sala + 'bbb', '', { qos: 1, retain: true }, ok)); A.end(true); B.end(true);
  } catch (e) { r.error = e.message; try { A.end(true); } catch (x) {} }
  return r;
}
(async () => { const res = await Promise.all(URLS.map(probar)); res.forEach(r => console.log(JSON.stringify(r))); process.exit(0); })();
