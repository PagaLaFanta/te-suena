// El presentador llama por su nombre a quien lleva uno de los que tiene grabados: node nombres.js
const { navegador, abrir, est, espera, pulsa, clic, prepara, comprueba } = require('./comun');
const NOMBRES = ['jeny', 'dani', 'antonio', 'juan', 'chispa', 'mami', 'mariam', 'carmen', 'victor', 'papa', 'mama', 'yasmina', 'amira', 'leila', 'maria', 'soto', 'vicky'];
const COLORES = ['amarillo', 'verde', 'azul', 'rojo', 'morado', 'naranja', 'rosa', 'turquesa'];
const espiar = p => p.evaluate(() => { window.__dicho = []; const o = TSSonido.decir; TSSonido.decir = function (c, f) { window.__dicho.push(c.join(' ')); return o.call(TSSonido, c, f); }; });
const dicho = p => p.evaluate(() => window.__dicho.splice(0));   // lo dicho desde la última vez
const temas = (p, cats) => p.evaluate(cats => { TS_CATEGORIAS.forEach(c => { const b = document.getElementById('cat-' + c.id); if ((b.getAttribute('aria-pressed') === 'true') !== cats.includes(c.id)) b.click(); }); }, cats);
const nombrar = async (p, nombres) => { for (let k = 0; k < nombres.length; k++) await p.fill('#nombre-' + COLORES[k], nombres[k]); };
// Una ronda: pulsa «quien», se ve la respuesta y se marca. Devuelve lo que ha dicho el presentador.
const ronda = async (p, quien, acierta) => {
  await espera(p, () => TSJuego.estado().armado === true, null, 60000);
  const antes = await dicho(p);
  await pulsa(p, quien);
  await espera(p, j => TSJuego.estado().fase === 'respondiendo' && TSJuego.estado().quien === j, quien);
  await clic(p, 'btn-ver'); await clic(p, acierta ? 'btn-acierto' : 'btn-fallo');
  await espera(p, () => TSJuego.estado().fase === 'resultado');
  const despues = await dicho(p);
  await clic(p, 'btn-siguiente');
  return { antes, despues };
};
const tiene = (lista, trozo) => lista.some(t => (' ' + t + ' ').includes(' ' + trozo + ' '));

(async () => {
  const b = await navegador();
  // ---- 1) los clips están todos ----
  let x = await abrir(b, { vel: 8 }); let p = x.p;
  const faltan = await p.evaluate(a => { const f = []; a[0].forEach(n => ['pulsa_n_', 'gana_n_', 'reto_n_', 'color_n_', 'duelo1_n_'].forEach(c => { if (!TS_FRASES[c + n]) f.push(c + n); })); a[1].forEach(c => { if (!TS_FRASES['duelo1_' + c]) f.push('duelo1_' + c); }); return f; }, [NOMBRES, COLORES]);
  comprueba(faltan.length === 0, 'faltan clips: ' + faltan.join());
  comprueba(await p.evaluate(() => { document.getElementById('btn-ayuda') && document.getElementById('btn-ayuda').click(); const li = document.getElementById('ayuda-nombres'); return !li.hidden && /Yasmina/.test(li.textContent); }), 'la ayuda no lo cuenta');
  await p.reload(); await p.waitForFunction(() => window.TSJuego && document.querySelector('.pantalla.activa'));

  // ---- 2) una partida: Dani y María por su nombre; Azul (sin nombre) y Pepe, por su color ----
  await espiar(p);
  await prepara(p, 4, 10, 'mixto'); await temas(p, ['cultura', 'ciencia']);
  await nombrar(p, ['dani', 'MARÍA', '', 'Pepe']);
  await clic(p, 'btn-empezar');
  await espera(p, () => TSJuego.estado().fase === 'entrada');
  await p.evaluate(() => {
    const pa = TSJuego.estado().partida;
    pa.rondas.forEach(r => { r.tipo = 'normal'; delete r.a; delete r.b; delete r.j; delete r.op; r.art = false; });
    Object.assign(pa.rondas[2], { tipo: 'duelo', a: 0, b: 2 });
    Object.assign(pa.rondas[3], { tipo: 'duelo', a: 2, b: 1 });
    Object.assign(pa.rondas[4], { tipo: 'duelo', a: 2, b: 3 });
    Object.assign(pa.rondas[5], { tipo: 'reto', j: 1 });
    Object.assign(pa.rondas[6], { tipo: 'reto', j: 3 });
  });
  let e = await est(p);
  comprueba(e.partida.jugadores.map(j => j.nombre).join('|') === 'dani|MARÍA|Azul|Pepe' || e.partida.jugadores.map(j => j.nombre).join('|') === 'dani|MARÍA||Pepe', 'nombres: ' + e.partida.jugadores.map(j => j.nombre).join('|'));
  await clic(p, 'btn-saltar');
  let r = await ronda(p, 0, true);
  comprueba(tiene(r.despues, 'f:pulsa_n_dani') && !tiene(r.despues, 'f:pulsa_amarillo'), 'Dani pulsa: ' + r.despues.join(' | '));
  r = await ronda(p, 2, false);
  comprueba(tiene(r.despues, 'f:pulsa_azul'), 'Azul pulsa: ' + r.despues.join(' | '));
  r = await ronda(p, 0, true);
  comprueba(tiene(r.antes, 'f:duelo1_n_dani f:color_azul') && tiene(r.despues, 'f:pulsa_n_dani'), 'duelo Dani-Azul: ' + r.antes.join(' | '));
  r = await ronda(p, 1, true);
  comprueba(tiene(r.antes, 'f:duelo1_azul f:color_n_maria') && tiene(r.despues, 'f:pulsa_n_maria'), 'duelo Azul-María: ' + r.antes.join(' | ') + ' · ' + r.despues.join(' | '));
  r = await ronda(p, 3, false);
  comprueba(tiene(r.antes, 'f:duelo_azul_rojo') && !r.antes.some(t => /duelo1_/.test(t)) && tiene(r.despues, 'f:pulsa_rojo'), 'duelo Azul-Pepe: ' + r.antes.join(' | '));
  r = await ronda(p, 1, true);
  comprueba(tiene(r.antes, 'f:reto_n_maria') && !tiene(r.antes, 'f:reto_verde'), 'reto a María: ' + r.antes.join(' | '));
  r = await ronda(p, 3, false);
  comprueba(tiene(r.antes, 'f:reto_rojo'), 'reto a Pepe: ' + r.antes.join(' | '));
  for (let k = 7; k < 10; k++) { r = await ronda(p, 0, true); comprueba(tiene(r.despues, 'f:pulsa_n_dani'), 'ronda ' + k); }
  await espera(p, () => TSJuego.estado().pantalla === 'p-final', null, 60000);
  // (primero el ganador y después los premios, uno a uno)
  await espera(p, () => window.__dicho.some(t => /f:enhorabuena/.test(t)) && window.__dicho.filter(t => /f:premio_/.test(t)).length === TSJuego.premios().length, null, 90000);
  const fin = await dicho(p);
  comprueba(tiene(fin, 'f:gana_n_dani f:enhorabuena'), 'el ganador: ' + fin.join(' | '));
  const premios = fin.filter(t => /f:premio_/.test(t));
  comprueba(premios.length >= 1 && premios.every(t => t.split(' ').slice(1).every(c => ['f:color_n_dani', 'f:color_n_maria', 'f:color_azul', 'f:color_rojo'].includes(c))) && premios.some(t => /f:color_n_/.test(t)), 'premios: ' + premios.join(' | '));
  comprueba(await p.evaluate(() => document.getElementById('final-titulo').textContent) === '¡Gana dani!', 'título final');
  comprueba(x.errores.length === 0, 'errores: ' + x.errores.join(' | '));
  await x.ctx.close();

  // ---- 3) dos jugadores con el mismo nombre van por color; «Jenny» vale por Jeny y «Viki» por Vicky; «Papá» y «Mama», con o sin tilde ----
  x = await abrir(b, { vel: 8 }); p = x.p;
  await espiar(p);
  await prepara(p, 7, 10, 'mixto'); await temas(p, ['cultura']);
  await nombrar(p, ['Dani', ' dani ', 'Jenny', 'PAPÁ', 'mama', 'Viki', 'soto']);
  await clic(p, 'btn-empezar');
  await espera(p, () => TSJuego.estado().fase === 'entrada');
  await p.evaluate(() => TSJuego.estado().partida.rondas.forEach(r => { r.tipo = 'normal'; delete r.a; delete r.b; delete r.j; delete r.op; }));
  await clic(p, 'btn-saltar');
  const esperado = ['f:pulsa_amarillo', 'f:pulsa_verde', 'f:pulsa_n_jeny', 'f:pulsa_n_papa', 'f:pulsa_n_mama', 'f:pulsa_n_vicky', 'f:pulsa_n_soto'];
  for (let j = 0; j < 7; j++) { r = await ronda(p, j, j > 1); comprueba(tiene(r.despues, esperado[j]), 'jugador ' + j + ': ' + r.despues.join(' | ')); }
  comprueba(x.errores.length === 0, 'errores: ' + x.errores.join(' | '));
  console.log('OK nombres');
  await b.close();
})().catch(e => { console.error('FALLO nombres', e.message.split('\n').slice(0, 3).join(' '), (e.stack.match(/nombres\.js:\d+/g) || []).join(' ')); process.exit(1); });
