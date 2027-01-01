// Hasta ocho jugadores: los tres colores nuevos (naranja, rosa, turquesa) con su voz, en un móvil y con varios.
// Uso: node ocho.js solo | node ocho.js sala [web]
const { navegador, abrir, est, espera, pulsa, clic, prepara, comprueba } = require('./comun');
const { crearSala } = require('./salafalsa');
const COLS = ['amarillo', 'verde', 'azul', 'rojo', 'morado', 'naranja', 'rosa', 'turquesa'];
const dormir = ms => new Promise(r => setTimeout(r, ms));
const espiar = p => p.evaluate(() => { window.__dicho = []; const o = TSSonido.decir; TSSonido.decir = function (c, f) { window.__dicho.push(c.join(' ')); return o.call(TSSonido, c, f); }; });
const dicho = p => p.evaluate(() => window.__dicho.slice());
const cual = process.argv[2] || 'solo';
let depura = async () => '';

async function solo(b) {
  const { p, errores } = await abrir(b, { vel: 5 });
  await espiar(p);
  // toda la voz de los ocho colores existe
  const faltan = await p.evaluate(cols => { const f = window.TS_FRASES, out = []; cols.forEach((c, i) => { ['pulsa_', 'gana_', 'reto_', 'color_'].forEach(t => { if (!f[t + c]) out.push(t + c); }); for (let k = i + 1; k < cols.length; k++) if (!f['duelo_' + c + '_' + cols[k]]) out.push('duelo_' + c + '_' + cols[k]); }); return out; }, COLS);
  comprueba(faltan.length === 0, 'frases que faltan: ' + faltan.join(' '));
  await prepara(p, 8, 10, 'mixto');
  let e = await est(p);
  comprueba(e.ajustes.jugadores.map(j => j.color).join('') === '01234567', 'colores en ajustes: ' + e.ajustes.jugadores.map(j => j.color));
  comprueba((await p.textContent('#btn-mas-jugador')) === 'Máximo de 8 jugadores' && await p.isDisabled('#btn-mas-jugador'), 'tope de jugadores');
  comprueba((await p.getAttribute('#nombre-turquesa', 'placeholder')) === 'Turquesa' && (await p.getAttribute('#nombre-naranja', 'placeholder')) === 'Naranja' && (await p.getAttribute('#nombre-rosa', 'placeholder')) === 'Rosa', 'nombres por defecto de los colores nuevos');
  await p.fill('#nombre-rosa', 'Bartolomé');
  // el plan reparte duelos y retos entre los ocho
  const plan = await p.evaluate(() => { const a = TSJuego.estado().ajustes; const enDuelo = new Set(), enReto = new Set(); let mal = 0; for (let v = 0; v < 60; v++) TSJuego.planificar(Object.assign({}, a, { total: 24 })).forEach(r => { if (r.tipo === 'duelo') { enDuelo.add(r.a); enDuelo.add(r.b); if (!(r.a >= 0 && r.b < 8 && r.a !== r.b)) mal++; } if (r.tipo === 'reto') { enReto.add(r.j); if (!(r.j >= 0 && r.j < 8)) mal++; } }); return { duelo: enDuelo.size, reto: enReto.size, mal }; });
  comprueba(plan.duelo === 8 && plan.reto === 8 && plan.mal === 0, 'reparto de duelos y retos: ' + JSON.stringify(plan));
  await clic(p, 'btn-empezar'); await espera(p, () => TSJuego.estado().fase === 'entrada');
  e = await est(p); comprueba(e.partida.jugadores.length === 8 && e.partida.jugadores[6].nombre === 'Bartolomé' && e.partida.jugadores[7].nombre === 'Turquesa', 'partida de ocho');
  const dom = await p.evaluate(() => ({ pulsadores: document.querySelectorAll('#pulsadores .pulsador').length, clase: document.getElementById('pulsadores').className, marcador: document.getElementById('marcador').className, fichas: document.querySelectorAll('#marcador > li.marca').length,
    etiquetas: [...document.querySelectorAll('#pulsadores .pulsador')].map(b => b.getAttribute('aria-label')).join(), colores: new Set([...document.querySelectorAll('#pulsadores .pulsador')].map(b => getComputedStyle(b).backgroundColor)).size }));
  comprueba(dom.pulsadores === 8 && dom.clase.includes('muchos') && dom.marcador === 'marcador muchos' && dom.fichas === 8 && dom.colores === 8 && dom.etiquetas === 'Amarillo,Verde,Azul,Rojo,Morado,Naranja,Bartolomé,Turquesa', 'pantalla de ocho: ' + JSON.stringify(dom));
  await p.evaluate(() => {
    const pa = TSJuego.estado().partida; const ya = new Set(); const de = c => { const q = TS_PREGUNTAS.find(q => q.c === c && !q.m && !ya.has(q.id)); ya.add(q.id); return q.id; };
    pa.rondas[0] = { tipo: 'normal', q: de('historia') }; pa.rondas[1] = { tipo: 'duelo', a: 5, b: 7, q: de('ciencia') }; pa.rondas[2] = { tipo: 'reto', j: 6, q: de('geografia') }; pa.rondas[3] = { tipo: 'duelo', a: 0, b: 6, q: de('cultura') }; pa.rondas[4] = { tipo: 'normal', q: de('deportes') };
  });
  await clic(p, 'btn-saltar');
  // 1) con el teclado: la tecla 8 es el octavo pulsador
  await espera(p, () => TSJuego.estado().armado, null, 40000);
  await p.keyboard.press('9'); comprueba((await est(p)).quien === null, 'la tecla 9 pulsó');
  let antes = (await dicho(p)).length;
  await p.keyboard.press('8'); e = await est(p); comprueba(e.fase === 'respondiendo' && e.quien === 7, 'tecla 8: ' + e.quien);
  await espera(p, n => window.__dicho.length > n, antes); comprueba((await dicho(p))[antes] === 'f:pulsa_turquesa', 'voz al pulsar: ' + (await dicho(p)).slice(antes));
  await clic(p, 'btn-ver'); await clic(p, 'btn-acierto');
  comprueba((await p.textContent('#res-puntos')) === '+100 para Turquesa' && (await p.textContent('#marca-7 .marca-puntos')) === '100', 'puntos de Turquesa');
  // 2) duelo entre dos colores nuevos
  antes = (await dicho(p)).length;
  await clic(p, 'btn-siguiente'); await espera(p, () => TSJuego.estado().armado, null, 40000);
  comprueba((await dicho(p)).slice(antes).some(x => x.split(' ')[0] === 'f:duelo_naranja_turquesa'), 'voz del duelo: ' + (await dicho(p)).slice(antes));
  comprueba(/Naranja\s*contra\s*Turquesa/.test(await p.textContent('#cartel')), 'cartel del duelo: ' + await p.textContent('#cartel'));
  await pulsa(p, 6); await p.keyboard.press('7'); comprueba((await est(p)).quien === null, 'pulsó quien no estaba en el duelo');
  antes = (await dicho(p)).length;
  await pulsa(p, 5); e = await est(p); comprueba(e.quien === 5, 'pulsa Naranja');
  await espera(p, n => window.__dicho.length > n, antes); comprueba((await dicho(p))[antes] === 'f:pulsa_naranja', 'voz de Naranja: ' + (await dicho(p)).slice(antes));
  await clic(p, 'btn-ver'); await clic(p, 'btn-acierto');
  // 3) reto para Rosa
  antes = (await dicho(p)).length;
  await clic(p, 'btn-siguiente'); await espera(p, () => TSJuego.estado().armado, null, 40000);
  comprueba((await dicho(p)).slice(antes).some(x => x.split(' ')[0] === 'f:reto_rosa'), 'voz del reto: ' + (await dicho(p)).slice(antes));
  antes = (await dicho(p)).length;
  await p.keyboard.press('7'); e = await est(p); comprueba(e.quien === 6, 'tecla 7: ' + e.quien);
  await espera(p, n => window.__dicho.length > n, antes); comprueba((await dicho(p))[antes] === 'f:pulsa_rosa', 'voz de Rosa: ' + (await dicho(p)).slice(antes));
  await clic(p, 'btn-ver'); await clic(p, 'btn-fallo');
  // 4) duelo entre un color de siempre y uno nuevo
  antes = (await dicho(p)).length;
  await clic(p, 'btn-siguiente'); await espera(p, () => TSJuego.estado().armado, null, 40000);
  comprueba((await dicho(p)).slice(antes).some(x => x.split(' ')[0] === 'f:duelo_amarillo_rosa'), 'voz del duelo mixto: ' + (await dicho(p)).slice(antes));
  await p.keyboard.press('6'); comprueba((await est(p)).quien === null, 'tecla 6 fuera del duelo');
  await p.keyboard.press('1'); comprueba((await est(p)).quien === 0, 'tecla 1 en el duelo');
  await clic(p, 'btn-ver'); await clic(p, 'btn-acierto');
  // la partida de ocho se recupera al recargar
  await p.reload(); await p.waitForFunction(() => window.TSJuego && document.querySelector('.pantalla.activa')); await espiar(p);
  e = await est(p); comprueba(e.guardada && e.guardada.jugadores.length === 8 && e.guardada.jugadores.map(j => j.puntos).join() === '100,0,0,0,0,100,-100,100', 'partida guardada: ' + JSON.stringify(e.guardada && e.guardada.jugadores.map(j => j.puntos)));
  await clic(p, 'btn-continuar'); await espera(p, () => TSJuego.estado().pantalla === 'p-juego');
  comprueba(await p.evaluate(() => document.querySelectorAll('#pulsadores .pulsador').length === 8 && document.querySelectorAll('#marcador > li.marca').length === 8), 'pantalla tras recargar');
  // 5) final: gana un color nuevo y los premios nombran a los nuevos
  await espera(p, () => ['leyendo', 'abierta'].includes(TSJuego.estado().fase), null, 40000);
  await p.evaluate(() => { const js = TSJuego.estado().partida.jugadores; js[7].puntos = 900; js[5].mejor = 4; js[5].pulsos = 3; js[5].msPulso = 900; js[6].fallos = 7; js.forEach((j, k) => { if (k !== 5) { j.pulsos = 2; j.msPulso = 8000; } }); });
  antes = (await dicho(p)).length;
  await clic(p, 'btn-pausa'); await clic(p, 'btn-terminar'); await clic(p, 'dialogo-si');
  await espera(p, () => TSJuego.estado().pantalla === 'p-final');
  comprueba((await p.textContent('#final-titulo')) === '¡Gana Turquesa!', 'título: ' + await p.textContent('#final-titulo'));
  comprueba(await p.evaluate(() => document.querySelectorAll('.clasificado').length === 8 && document.querySelectorAll('#podio > li').length === 3), 'clasificación de ocho');
  // (con ocho jugadores, «quien menos se arriesga» no se da si lo comparten más de dos)
  const dados = await p.evaluate(() => TSJuego.premios().map(x => x.id + ':' + x.js.join('+')).join());
  comprueba(dados === 'rapido:5,racha:5,nervioso:6,fallon:6', 'premios de ocho: ' + dados);
  await espera(p, () => document.querySelectorAll('#premios > li:not([hidden])').length === 4 && window.__dicho.some(x => x.startsWith('f:premio_fallon')), null, 60000);
  const voz = (await dicho(p)).slice(antes);
  comprueba(voz.includes('f:gana_turquesa f:enhorabuena') && voz.includes('f:premio_rapido f:color_naranja') && voz.includes('f:premio_racha f:color_naranja') && voz.includes('f:premio_nervioso f:color_rosa') && voz.includes('f:premio_fallon f:color_rosa'), 'voz del final: ' + voz.join(' | '));
  comprueba(errores.length === 0, 'errores: ' + errores.join(' | '));
  await p.context().close();
  // seis y siete: reparto de los pulsadores
  for (const n of [6, 7]) {
    const x = await abrir(b, { vel: 5 }); await prepara(x.p, n, 10, 'mixto'); await clic(x.p, 'btn-empezar'); await espera(x.p, () => TSJuego.estado().fase === 'entrada'); await clic(x.p, 'btn-saltar');
    await espera(x.p, () => TSJuego.estado().armado || TSJuego.estado().fase === 'votando', null, 40000);
    const filas = await x.p.evaluate(() => { const ys = [...document.querySelectorAll('#pulsadores .pulsador')].map(b => Math.round(b.getBoundingClientRect().top)); const f = {}; ys.forEach(y => { f[y] = (f[y] || 0) + 1; }); return Object.values(f).join('+'); });
    comprueba(filas === (n === 6 ? '3+3' : '4+3'), 'filas de pulsadores con ' + n + ': ' + filas);
    comprueba(x.errores.length === 0, 'errores con ' + n + ': ' + x.errores.join(' | '));
    await x.p.context().close();
  }
}

async function sala(b) {
  const WEB = process.argv[3] === 'web'; const SRV = ['ws://127.0.0.1:18883', 'ws://127.0.0.1:18884'];
  const cuarto = crearSala(); let enlace = '';
  const movil = () => WEB ? abrir(b, { vel: 3, antes: s => { window.TS_PRUEBA.servidores = s; }, antesArg: SRV, hash: enlace ? enlace.slice(enlace.indexOf('#')) : '', ignorar: /WebSocket/ }) : abrir(b, { vel: 3, ruta: p => cuarto.unir(p) });
  const hasta = (p, fn, arg, ms = 15000) => p.waitForFunction(fn, arg, { timeout: ms, polling: 20 });
  const tocar = p => p.evaluate(() => document.getElementById('mando-boton').dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', button: 0, bubbles: true, cancelable: true })));
  const abrirUnirse = async p => { if (!WEB) await clic(p, 'btn-unirse'); await hasta(p, () => TSJuego.estado().vista && !document.getElementById('unirse-eleccion').hidden); };
  const H = await movil(); const vivos = [['H', H]];
  depura = async () => { const v = []; for (const [n, x] of vivos) { if (x.p.isClosed()) continue; v.push(n + ' ' + JSON.stringify(await x.p.evaluate(() => { const e = TSJuego.estado(); return { pan: e.pantalla, fase: e.fase, aviso: document.getElementById('mando-aviso').textContent, js: e.vista && e.vista.jugadores.length, mando: e.mando, aj: e.ajustes.jugadores.length }; })).slice(0, 500) + ' ERR ' + x.errores.join(' | ')); } return v.join('\n'); };
  await clic(H.p, 'btn-jugar'); await hasta(H.p, () => TSJuego.estado().redEstado === 'lista');
  enlace = (await est(H.p)).enlace;
  await clic(H.p, 'btn-mas-jugador');   // cinco en la pantalla principal
  // tres móviles cogen los colores nuevos: ocho en total
  const M = [];
  for (const [nombre, color] of [['Nora', 'naranja'], ['Rosi', 'rosa'], ['Tino', 'turquesa']]) {
    const x = await movil(); vivos.push([nombre, x]); M.push(x);
    await abrirUnirse(x.p);
    comprueba(await x.p.evaluate(() => document.querySelectorAll('#unirse-colores .color-opcion').length) === 8, 'colores a elegir');
    await x.p.fill('#nombre-mando', nombre); await x.p.click('#color-' + color);
    await hasta(x.p, () => TSJuego.estado().pantalla === 'p-mando');
  }
  await hasta(H.p, () => TSJuego.estado().remotos.length === 3 && TSJuego.estado().ajustes.jugadores.length === 8);
  let e = await est(H.p);
  comprueba(e.ajustes.jugadores.map(j => j.color).join('') === '01234567' && e.ajustes.jugadores.slice(5).map(j => j.nombre).join() === 'Nora,Rosi,Tino', 'los ocho en ajustes: ' + JSON.stringify(e.ajustes.jugadores));
  comprueba(await H.p.isDisabled('#btn-mas-jugador'), 'se podía añadir un noveno');
  // un noveno móvil no tiene sitio
  const N9 = await movil(); vivos.push(['N9', N9]);
  await abrirUnirse(N9.p);
  await hasta(N9.p, () => document.querySelectorAll('#unirse-colores .color-opcion').length === 8 && [...document.querySelectorAll('#unirse-colores .color-opcion')].filter(b => b.disabled).length >= 3);
  const libres = await N9.p.evaluate(() => [...document.querySelectorAll('#unirse-colores .color-opcion')].map(b => b.id.replace('color-', '') + ':' + b.querySelector('small').textContent + (b.disabled ? '' : '*')).join(' '));
  comprueba(libres === 'amarillo:Libre* verde:Libre* azul:Libre* rojo:Libre* morado:Libre* naranja:Ocupado rosa:Ocupado turquesa:Ocupado', 'colores para el noveno: ' + libres);
  await N9.p.close();
  await clic(H.p, 'modo-mixto'); await clic(H.p, 'total-10'); await clic(H.p, 'btn-empezar');
  await hasta(H.p, () => TSJuego.estado().fase === 'entrada');
  await H.p.evaluate(() => { const pa = TSJuego.estado().partida; const de = c => TS_PREGUNTAS.find(q => q.c === c && !q.m).id; pa.rondas[0] = { tipo: 'normal', q: de('historia') }; pa.rondas[1] = { tipo: 'duelo', a: 6, b: 7, q: de('ciencia') }; });
  // marcador de ocho en cada móvil, sin desbordes
  await hasta(M[2].p, () => !document.getElementById('mando-marcador').hidden);
  let m = await M[2].p.evaluate(() => { const ul = document.getElementById('mando-marcador'), pm = document.getElementById('p-mando'); return { clase: ul.className, fichas: [...ul.querySelectorAll('li.marca')].map(li => li.querySelector('.marca-nombre').textContent + (li.classList.contains('yo') ? '*' : '')).join(), desborde: document.documentElement.scrollWidth > innerWidth + 1 || pm.scrollHeight > pm.clientHeight + 1 }; });
  comprueba(m.clase.includes('muchos') && m.fichas === 'Amarillo,Verde,Azul,Rojo,Morado,Nora,Rosi,Tino*' && !m.desborde, 'marcador en el móvil: ' + JSON.stringify(m));
  await clic(H.p, 'btn-saltar');
  await hasta(M[2].p, () => document.getElementById('mando-boton').dataset.estado === 'listo', null, 30000);
  await tocar(M[2].p);
  await hasta(H.p, () => TSJuego.estado().fase === 'respondiendo');
  e = await est(H.p); comprueba(e.quien === 7, 'pulsó Tino: ' + e.quien);
  await clic(H.p, 'btn-ver'); await clic(H.p, 'btn-acierto');
  await hasta(M[0].p, () => document.querySelector('#mando-marcador li.marca:nth-child(8) .marca-puntos').textContent === '100');
  // duelo entre dos móviles con colores nuevos: el tercero queda fuera
  await clic(H.p, 'btn-siguiente');
  await hasta(M[1].p, () => document.getElementById('mando-boton').dataset.estado === 'listo', null, 30000);
  await hasta(M[0].p, () => document.getElementById('mando-boton').dataset.estado === 'fuera');
  await tocar(M[0].p); await dormir(250); comprueba((await est(H.p)).quien === null, 'pulsó quien no estaba en el duelo');
  await tocar(M[1].p); await hasta(H.p, () => TSJuego.estado().fase === 'respondiendo');
  comprueba((await est(H.p)).quien === 6, 'pulsó Rosi');
  const bytes = await H.p.evaluate(() => window.__salaBytesMax || 0);
  comprueba(WEB || (bytes > 100 && bytes < 2000), 'tamaño del estado con ocho: ' + bytes);
  for (const [n, x] of vivos) if (!x.p.isClosed()) comprueba(x.errores.length === 0, 'errores en ' + n + ': ' + x.errores.join(' | '));
  console.log('estado publicado máx.', bytes, 'bytes');
}

(async () => {
  const b = await navegador();
  await (cual === 'sala' ? sala(b) : solo(b));
  console.log('OK ocho ' + process.argv.slice(2).join(' '));
  await b.close();
})().catch(async e => { console.error('FALLO ocho', cual, e.message.split('\n').slice(0, 3).join(' '), (e.stack.match(/ocho\.js:\d+/g) || []).join(' ')); try { console.error(await depura()); } catch (x) { /* nada */ } process.exit(1); });
