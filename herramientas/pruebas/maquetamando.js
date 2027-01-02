// El móvil de un jugador en varios tamaños: pregunta, respuesta, marcador, votación y final. Nada se sale ni se corta.
const { navegador, abrir, est, espera, pulsa, clic, comprueba } = require('./comun');
const { crearSala } = require('./salafalsa');
const TAM = (process.argv[2] || '320x568,360x520,360x640,390x844,430x932,768x1024,844x390,640x360').split(',').map(t => t.split('x').map(Number));
const CAP = process.argv[3] === 'cap';
const EQ = (process.argv[4] || '').startsWith('equipos') ? process.argv[4] : '';
const N = Number(process.argv[5] || 5);   // jugadores: de 5 a 8
(async () => {
  const b = await navegador(); const problemas = [];
  for (const [ancho, alto] of TAM) {
    const sala = crearSala(); const etiqueta = ancho + 'x' + alto;
    const H = await abrir(b, { vel: 3, ruta: p => sala.unir(p) });
    const M = await abrir(b, { vel: 3, ancho, alto, ruta: p => sala.unir(p) });
    const hasta = (p, fn, arg, ms = 30000) => p.waitForFunction(fn, arg, { timeout: ms, polling: 20 });
    const revisa = async estado => {
      await M.p.waitForTimeout(300);
      const r = await M.p.evaluate(() => {
        const W = innerWidth, Ht = innerHeight, out = []; const g = id => document.getElementById(id);
        const vis = e => { const c = e.getBoundingClientRect(); return !e.hidden && c.width > 0 && c.height > 0; };
        if (document.documentElement.scrollWidth > W + 1) out.push('desborde horizontal');
        const pm = g('p-mando'); if (pm.scrollHeight > pm.clientHeight + 1) out.push('no cabe en alto: ' + pm.scrollHeight + '>' + pm.clientHeight);
        pm.querySelectorAll('button, .marca, .mando-pregunta, .mando-aviso').forEach(e => { if (!vis(e)) return; const c = e.getBoundingClientRect(); if (c.left < -0.5 || c.right > W + 0.5 || c.top < -0.5 || c.bottom > Ht + 0.5) out.push('fuera de pantalla: ' + (e.id || e.className)); });
        const bt = g('mando-boton'); if (vis(bt) && bt.getBoundingClientRect().height < 84) out.push('pulsador bajo: ' + Math.round(bt.getBoundingClientRect().height));
        pm.querySelectorAll('.voto-opcion').forEach(e => { if (vis(e) && e.getBoundingClientRect().height < 44) out.push('tema a votar pequeño: ' + Math.round(e.getBoundingClientRect().height)); const n = e.querySelector('.voto-nombre'); if (e.scrollWidth > e.clientWidth + 1 || n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 1) out.push('tema cortado: ' + n.textContent); });
        pm.querySelectorAll('.marca-puntos').forEach(e => { if (vis(e) && e.scrollWidth > e.clientWidth + 1) out.push('puntos cortados: ' + e.textContent); });
        const pr = g('mando-pregunta'); if (vis(pr)) { ['mando-enunciado', 'mando-respuesta', 'mando-tema'].forEach(id => { const e = g(id); if (!vis(e)) return; const c = e.getBoundingClientRect(), m = pr.getBoundingClientRect(); if (c.left < m.left - 0.5 || c.right > m.right + 0.5 || c.bottom > m.bottom + 0.5) out.push(id + ' se sale de su caja'); if (e.scrollWidth > e.clientWidth + 1) out.push(id + ' cortado'); }); }
        pm.querySelectorAll('.equipo').forEach(q => { const c = q.getBoundingClientRect(); if (c.left < -0.5 || c.right > W + 0.5) out.push('equipo fuera de pantalla');
          const t = q.querySelector('.equipo-puntos'), k = t.getBoundingClientRect(); if (t.scrollWidth > t.clientWidth + 1 || k.right > c.right + 0.5 || k.left < c.left - 0.5) out.push('total de equipo cortado: ' + t.textContent);
          const ic = q.querySelector('.equipo-icono').getBoundingClientRect(); if (ic.width < 12 || ic.right > k.left + 0.5) out.push('icono de equipo pisado');
          q.querySelectorAll('.marca').forEach(m => { const r = m.getBoundingClientRect(); if (r.left < c.left - 0.5 || r.right > c.right + 0.5 || r.top < c.top - 0.5 || r.bottom > c.bottom + 0.5) out.push('ficha fuera de su equipo'); if (r.width < 9 || r.height < 8) out.push('ficha diminuta: ' + Math.round(r.width) + 'x' + Math.round(r.height)); }); });
        const mp = g('mando-puntos'); if (vis(mp) && mp.scrollWidth > mp.clientWidth + 1) out.push('puntos de la cabecera cortados: ' + mp.textContent);
        // la foto: dentro de la caja de la pregunta, de buen tamaño y con su crédito dentro
        const mf = g('mando-foto');
        if (vis(mf)) {
          const c = mf.getBoundingClientRect(), m = pr.getBoundingClientRect();
          if (c.height < 80 || c.width < 130) out.push('foto pequeña: ' + Math.round(c.width) + 'x' + Math.round(c.height));
          if (c.left < m.left - 0.5 || c.right > m.right + 0.5 || c.top < m.top - 0.5 || c.bottom > m.bottom + 0.5) out.push('foto fuera de su caja');
          const cr = g('mando-credito'); if (vis(cr)) { const k = cr.getBoundingClientRect(); if (k.left < c.left - 0.5 || k.right > c.right + 0.5 || k.top < c.top - 0.5 || k.bottom > c.bottom + 0.5 || k.height > 24) out.push('crédito de la foto mal puesto'); }
          const en = g('mando-enunciado').getBoundingClientRect(); if (en.bottom > c.top + 0.5) out.push('la foto pisa el enunciado');
          const re = g('mando-respuesta'); if (vis(re) && re.getBoundingClientRect().top < c.bottom - 0.5) out.push('la foto pisa la respuesta');
        }
        // nada pisa a nada
        const cajas = [...pm.children].filter(vis).map(e => [e.id || e.className, e.getBoundingClientRect()]);
        for (let i = 0; i < cajas.length; i++) for (let j = i + 1; j < cajas.length; j++) { const a = cajas[i][1], c = cajas[j][1]; if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) out.push('se pisan: ' + cajas[i][0] + ' y ' + cajas[j][0]); }
        return [...new Set(out)];
      });
      r.forEach(x => problemas.push(etiqueta + ' ' + estado + ': ' + x));
      if (CAP) await M.p.screenshot({ path: `cap/mando${EQ ? 'e' : ''}${N > 5 ? N : ''}-${etiqueta}-${estado}.png` });
    };
    await clic(H.p, 'btn-jugar'); await hasta(H.p, () => TSJuego.estado().redEstado === 'lista');
    for (let k = 4; k < N; k++) await clic(H.p, 'btn-mas-jugador');
    await H.p.fill('#nombre-amarillo', 'Maricarmen12'); await H.p.fill('#nombre-verde', 'WWWWWWWWWWWW'); await H.p.fill('#nombre-morado', 'Guillermina');
    if (N > 5) await H.p.fill('#nombre-naranja', 'Bartolomé'); if (N > 6) await H.p.fill('#nombre-rosa', 'Ana'); if (N > 7) await H.p.fill('#nombre-turquesa', 'Encarnación1');
    await clic(M.p, 'btn-unirse'); await hasta(M.p, () => TSJuego.estado().vista && !document.getElementById('unirse-eleccion').hidden);
    await M.p.fill('#nombre-mando', 'Íñigo'); await M.p.click('#color-azul'); await hasta(M.p, () => TSJuego.estado().pantalla === 'p-mando');
    await hasta(H.p, () => TSJuego.estado().remotos.length === 1);
    if (EQ) { await clic(H.p, 'equipos-si'); if (EQ === 'equipos4') for (const c of ['verde', 'naranja', 'turquesa']) if (await H.p.locator('#equipo-' + c).count()) await clic(H.p, 'equipo-' + c); await hasta(M.p, () => document.getElementById('mando-aviso').textContent.includes('en el equipo')); }
    await revisa('sala');
    await clic(H.p, 'nivel-2'); await clic(H.p, 'total-10'); await clic(H.p, 'btn-empezar');
    await hasta(H.p, () => TSJuego.estado().fase === 'entrada');
    await H.p.evaluate(j => { window.__retado = j; }, EQ ? 3 : 0);   // por equipos, el reto es para un rival de este móvil
    await H.p.evaluate(() => {
      const pa = TSJuego.estado().partida; const larga = TS_PREGUNTAS.reduce((a, q) => q.p.length > a.p.length ? q : a); const resp = TS_PREGUNTAS.filter(q => !q.m).reduce((a, q) => q.r.length + q.p.length > a.r.length + a.p.length ? q : a);
      const cats = [...TS_CATEGORIAS].sort((a, b) => b.nombre.length - a.nombre.length).slice(0, 3).map(c => c.id); const op = cats.map(c => TS_PREGUNTAS.find(q => q.c === c && !q.m).id);
      pa.rondas[0] = { tipo: 'normal', q: larga.id }; pa.rondas[1] = { tipo: 'duelo', a: 0, b: 2, q: resp.id }; pa.rondas[2] = { tipo: 'reto', j: window.__retado, q: op[0], op }; pa.rondas[3] = { tipo: 'normal', q: 'musica_ode_alegria' };
      pa.jugadores[0].puntos = -1200; pa.jugadores[1].puntos = 2350; pa.jugadores[2].puntos = 2350; pa.jugadores[4].puntos = 10050;
    });
    // tras la melodía, una foto (si las hay): la de respuesta y crédito más largos
    const hayFotos = await H.p.evaluate(() => {
      const fotos = TS_PREGUNTAS.filter(q => q.f), ocupa = q => q.r.length + q.fc[0].length + q.fc[1].length; if (!fotos.length) return false;
      const pa = TSJuego.estado().partida; pa.rondas[4] = { tipo: 'normal', q: fotos.reduce((a, q) => ocupa(q) > ocupa(a) ? q : a).id };
      // (y después, una de texto para todos: que no toque por azar otra foto)
      const ya = new Set(pa.rondas.map(r => r.q)); pa.rondas[5] = { tipo: 'normal', q: TS_PREGUNTAS.find(q => !ya.has(q.id) && !q.f && !q.m && !q.ap).id }; return true;
    });
    await revisa('entrada');
    await clic(H.p, 'btn-saltar');
    await hasta(M.p, () => !document.getElementById('mando-pregunta').hidden); await revisa('pregunta-larga-leyendo');
    await hasta(M.p, () => document.getElementById('mando-boton').dataset.estado === 'listo'); await revisa('pregunta-larga-listo');
    await pulsa(H.p, 1); await hasta(M.p, () => document.getElementById('mando-boton').dataset.estado === 'otro'); await revisa('otro-pulsa');
    await clic(H.p, 'btn-ver'); await clic(H.p, 'btn-acierto');
    await hasta(M.p, () => !document.getElementById('mando-respuesta').hidden); await revisa('resultado');
    await clic(H.p, 'btn-siguiente');
    await hasta(M.p, () => document.getElementById('mando-boton').dataset.estado === 'listo'); await revisa('duelo-listo');
    await M.p.evaluate(() => document.getElementById('mando-boton').dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', button: 0, bubbles: true, cancelable: true })));
    await hasta(M.p, () => document.getElementById('mando-boton').dataset.estado === 'mio'); await revisa('mio');
    await clic(H.p, 'btn-ver'); await clic(H.p, 'btn-fallo');
    await hasta(M.p, () => !document.getElementById('mando-respuesta').hidden); await revisa('respuesta-larga');
    // y con una banda sonora que suena en otras obras (la más larga), la caja sigue cabiendo
    const conOtras = await M.p.evaluate(() => {
      const largo = q => q.r.length + q.tb.join(', ').length, B = TS_PREGUNTAS.filter(q => q.tb); if (!B.length) return false;
      const q = B.reduce((a, x) => largo(x) > largo(a) ? x : a), e = document.getElementById('mando-respuesta');
      e.textContent = 'Respuesta: ' + q.r; const s = document.createElement('span'); s.className = 'mando-tambien';
      s.textContent = 'También suena en ' + (q.tb.length > 1 ? q.tb.slice(0, -1).join(', ') + ' y ' + q.tb[q.tb.length - 1] : q.tb[0]); e.appendChild(s);
      return true;
    });
    if (conOtras) { await revisa('respuesta-con-otras'); if (!await M.p.evaluate(() => !!document.querySelector('#mando-respuesta .mando-tambien'))) problemas.push(etiqueta + ' respuesta-con-otras: no se ha llegado a medir'); }
    await clic(H.p, 'btn-siguiente');
    await hasta(M.p, () => !document.getElementById('mando-voto').hidden); await revisa('votacion');
    await M.p.tap('#mando-voto-1'); await hasta(M.p, () => document.getElementById('mando-aviso').textContent.startsWith('Has votado')); await revisa('votado');
    await hasta(H.p, () => TSJuego.estado().armado, null, 60000);
    await hasta(M.p, () => document.getElementById('mando-boton').dataset.estado === 'fuera'); await revisa('reto-fuera');
    await pulsa(H.p, EQ ? 3 : 0); await clic(H.p, 'btn-ver'); await clic(H.p, 'btn-acierto'); await clic(H.p, 'btn-siguiente');
    await hasta(M.p, () => document.getElementById('mando-boton').dataset.estado === 'listo', null, 60000); await revisa('melodia');
    if (hayFotos) {
      await pulsa(H.p, 1); await clic(H.p, 'btn-ver'); await clic(H.p, 'btn-acierto'); await clic(H.p, 'btn-siguiente');
      await hasta(M.p, () => document.getElementById('mando-boton').dataset.estado === 'listo' && document.getElementById('mando-foto').classList.contains('vista'), null, 60000); await revisa('foto');
      await pulsa(H.p, 1); await hasta(M.p, () => document.getElementById('mando-boton').dataset.estado === 'otro'); await revisa('foto-otro-pulsa');
      await clic(H.p, 'btn-ver'); await clic(H.p, 'btn-acierto');
      await hasta(M.p, () => !document.getElementById('mando-credito').hidden && !document.getElementById('mando-respuesta').hidden); await revisa('foto-resultado');
      await clic(H.p, 'btn-siguiente'); await hasta(M.p, () => !document.getElementById('mando-pregunta').hidden && document.getElementById('mando-foto').hidden, null, 60000);
    }
    await clic(H.p, 'btn-pausa'); await hasta(M.p, () => document.getElementById('mando-aviso').textContent === 'Partida en pausa'); await revisa('pausa');
    await H.p.evaluate(() => { const js = TSJuego.estado().partida.jugadores; js.forEach((j, k) => { j.mejor = k === 2 ? 5 : 1; j.fallos = k === 2 ? 12 : 3; j.pulsos = 3; j.msPulso = k === 2 ? 2400 : 9000; j.aciertos = k === 2 ? 5 : 1; j.temas = {}; }); const largo = TS_CATEGORIAS.slice().sort((a, b) => b.nombre.length - a.nombre.length)[0]; js[2].temas[largo.id] = 4; });
    await clic(H.p, 'btn-terminar'); await clic(H.p, 'dialogo-si');
    await hasta(M.p, () => /Te llevas el premio al más rápido, a la mejor racha, de especialista en .+, al pulsador nervioso y al más fallón\.$/.test(document.getElementById('mando-aviso').textContent), null, 60000); await revisa('final-premios');
    comprueba(M.errores.length === 0 && H.errores.length === 0, etiqueta + ' errores: ' + M.errores.concat(H.errores).join(' | '));
    await H.ctx.close(); await M.ctx.close();
  }
  console.log(problemas.length ? 'PROBLEMAS ' + problemas.length + '\n' + problemas.join('\n') : 'OK maquetamando ' + TAM.length + ' tamaños' + (EQ ? ' ' + EQ : '') + ' ' + N + ' jugadores');
  await b.close();
  if (problemas.length) process.exit(1);
})().catch(e => { console.error('FALLO maquetamando', e.message.split('\n').slice(0, 3).join(' '), (String(e.stack).match(/maquetamando\.js:\d+/g) || []).join(' ')); process.exit(1); });
