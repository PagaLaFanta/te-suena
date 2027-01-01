// Comprueba que en cada tamaño de pantalla nada se corta ni se sale, en los estados con más contenido.
const { navegador, abrir, est, espera, enFase, pulsa, clic, prepara, comprueba } = require('./comun');
const TAM = (process.argv[2] || '320x568,360x520,360x640,390x844,430x932,768x1024,1280x720,844x390,640x360').split(',').map(t => t.split('x').map(Number));
const CAP = process.argv[3] === 'cap';
const EQ = (process.argv[4] || '').startsWith('equipos') ? process.argv[4] : '';   // 'equipos' (repartidos) o 'equipos4' (todos menos uno en el mismo)
const N = Number(process.argv[5] || 5);   // jugadores: de 5 a 8
(async () => {
  const b = await navegador(); const problemas = [];
  for (const [ancho, alto] of TAM) {
    const { p, ctx, errores } = await abrir(b, { vel: 3, ancho, alto });
    const etiqueta = ancho + 'x' + alto;
    const revisa = async (estado, extra = {}) => {
      await p.waitForTimeout(350);
      const r = await p.evaluate(() => {
        const W = window.innerWidth, H = window.innerHeight, out = [];
        const visible = e => { const c = e.getBoundingClientRect(); return c.width > 0 && c.height > 0; };
        if (document.documentElement.scrollWidth > W + 1) out.push('desborde horizontal ' + document.documentElement.scrollWidth);
        const pant = document.querySelector('.pantalla.activa');
        if (pant.id === 'p-juego' && pant.scrollHeight > pant.clientHeight + 1) out.push('la partida no cabe en alto: ' + pant.scrollHeight + '>' + pant.clientHeight);
        const capa = [...document.querySelectorAll('.capa')].find(c => !c.hidden);
        const raiz = capa || pant;
        raiz.querySelectorAll('button').forEach(e => {
          if (!visible(e)) return; const c = e.getBoundingClientRect(); const n = e.id || e.className;
          const scroller = e.closest('.ajustes-cuerpo, .final-cuerpo, .hoja, #p-portada, #p-final');
          if (!scroller && (c.left < -0.5 || c.right > W + 0.5 || c.top < -0.5 || c.bottom > H + 0.5)) out.push('botón fuera de pantalla: ' + n + ' ' + [c.left, c.top, c.right, c.bottom].map(Math.round));
          if (e.scrollWidth > e.clientWidth + 1) out.push('texto de botón cortado: ' + n);
          const min = e.classList.contains('pulsador') ? 46 : e.classList.contains('enlace') ? 30 : 38;
          if (c.height < min || c.width < 38) out.push('botón pequeño: ' + n + ' ' + Math.round(c.width) + 'x' + Math.round(c.height));
        });
        // botones solapados entre sí
        const aLaVista = e => { const s = e.closest('.ajustes-cuerpo, .final-cuerpo, .hoja'); if (!s) return true; const c = e.getBoundingClientRect(), m = s.getBoundingClientRect(); return c.bottom > m.top + 1 && c.top < m.bottom - 1; };
        const recorte = e => { const c = e.getBoundingClientRect(); const s = e.closest('.ajustes-cuerpo, .final-cuerpo, .hoja'); if (!s) return c; const m = s.getBoundingClientRect(); return { left: c.left, right: c.right, top: Math.max(c.top, m.top), bottom: Math.min(c.bottom, m.bottom) }; };
        const bs = [...raiz.querySelectorAll('button')].filter(visible).filter(aLaVista).map(e => [e.id || e.className, recorte(e)]);
        for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) { const a = bs[i][1], c = bs[j][1]; if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) out.push('botones solapados: ' + bs[i][0] + ' y ' + bs[j][0]); }
        if (pant.id === 'p-juego' && !capa) {
          const pc = document.getElementById('panel-contenido'); if (pc.scrollHeight > pc.clientHeight + 1) out.push('la pregunta no cabe en el panel: ' + pc.scrollHeight + '>' + pc.clientHeight);
          const z = [...document.querySelectorAll('.zona-capa')].find(x => !x.hidden); if (z.scrollHeight > z.clientHeight + 1) out.push('la zona no cabe: ' + z.id + ' ' + z.scrollHeight + '>' + z.clientHeight);
          const pan = document.getElementById('panel').getBoundingClientRect();
          document.querySelectorAll('#panel .bombillas i').forEach(l => { const c = l.getBoundingClientRect(); if (c.left < pan.left || c.right > pan.right || c.top < pan.top || c.bottom > pan.bottom) out.push('bombilla fuera del panel'); });
          const t0 = document.getElementById('panel-texto').getBoundingClientRect(), m0 = document.getElementById('panel-contenido').getBoundingClientRect(); const txt = { width: t0.width, left: t0.left, right: t0.right, top: Math.max(t0.top, m0.top), bottom: Math.min(t0.bottom, m0.bottom) };
          document.querySelectorAll('#panel .bombillas i').forEach(l => { const c = l.getBoundingClientRect(); if (txt.width && c.left < txt.right && c.right > txt.left && c.top < txt.bottom && c.bottom > txt.top) out.push('bombilla sobre el texto'); });
          document.querySelectorAll('.marca-puntos, .hud-numero, .juez-quien, .res-titulo').forEach(e => { if (visible(e) && e.scrollWidth > e.clientWidth + 1) out.push('texto cortado: ' + e.className); });
          // la foto: con sitio de sobra, dentro del panel, sin bombillas encima y con su crédito dentro
          const pf = document.getElementById('panel-foto');
          if (!pf.hidden) {
            const c = pf.getBoundingClientRect();
            if (c.height < 70 || c.width < 130) out.push('foto pequeña: ' + Math.round(c.width) + 'x' + Math.round(c.height));
            if (c.left < m0.left - 0.5 || c.right > m0.right + 0.5 || c.top < m0.top - 0.5 || c.bottom > m0.bottom + 0.5) out.push('foto fuera del panel');
            document.querySelectorAll('#panel .bombillas i').forEach(l => { const k = l.getBoundingClientRect(); if (k.left < c.right && k.right > c.left && k.top < c.bottom && k.bottom > c.top) out.push('bombilla sobre la foto'); });
            const cr = document.getElementById('foto-credito');
            if (!cr.hidden) { const k = cr.getBoundingClientRect(); if (k.left < c.left - 0.5 || k.right > c.right + 0.5 || k.top < c.top - 0.5 || k.bottom > c.bottom + 0.5 || k.height > 24 || k.height < 10) out.push('crédito de la foto mal puesto: ' + [k.left, k.top, k.right, k.bottom].map(Math.round)); }
            const lz = document.getElementById('foto-lienzo'); if (pf.classList.contains('vista') && (lz.width < 100 || Math.abs(lz.getBoundingClientRect().width - c.width) > 1.5)) out.push('lienzo de la foto descuadrado');
          }
        }
        if (pant.id === 'p-final') document.querySelectorAll('.premio:not([hidden])').forEach(li => { const c = li.getBoundingClientRect(); if (c.left < -0.5 || c.right > W + 0.5) out.push('premio fuera de pantalla'); li.querySelectorAll('span').forEach(e => { const k = e.getBoundingClientRect(); if (k.left < c.left - 0.5 || k.right > c.right + 0.5 || k.top < c.top - 0.5 || k.bottom > c.bottom + 0.5) out.push('texto del premio fuera de su caja: ' + e.className); }); });
        document.querySelectorAll('.voto-opcion').forEach(e => { if (!visible(e)) return; if (e.getBoundingClientRect().height < 38) out.push('tema a votar pequeño: ' + Math.round(e.getBoundingClientRect().height)); const n = e.querySelector('.voto-nombre'); if (n.scrollWidth > n.clientWidth + 1) out.push('tema cortado: ' + n.textContent); });
        // por equipos: las cajas, sus totales y sus fichas
        document.querySelectorAll('.pantalla.activa .equipo').forEach(q => { const c = q.getBoundingClientRect(); if (c.left < -0.5 || c.right > W + 0.5) out.push('equipo fuera de pantalla');
          const t = q.querySelector('.equipo-puntos'), k = t.getBoundingClientRect(); if (t.scrollWidth > t.clientWidth + 1 || k.right > c.right + 0.5 || k.left < c.left - 0.5) out.push('total de equipo cortado: ' + t.textContent);
          const ic = q.querySelector('.equipo-icono').getBoundingClientRect(); if (ic.width < 12 || ic.right > k.left + 0.5) out.push('icono de equipo pisado');
          q.querySelectorAll('.marca').forEach(m => { const r = m.getBoundingClientRect(); if (r.left < c.left - 0.5 || r.right > c.right + 0.5 || r.top < c.top - 0.5 || r.bottom > c.bottom + 0.5) out.push('ficha fuera de su equipo'); if (r.width < 9 || r.height < 8) out.push('ficha diminuta: ' + Math.round(r.width) + 'x' + Math.round(r.height)); }); });
        document.querySelectorAll('.pantalla.activa .podio-equipo').forEach(q => { const c = q.getBoundingClientRect(); if (c.left < -0.5 || c.right > W + 0.5) out.push('podio de equipo fuera de pantalla'); q.querySelectorAll('.podio-nombre, .podio-puntos').forEach(e => { if (e.scrollWidth > e.clientWidth + 1) out.push('podio de equipo cortado: ' + e.textContent); }); const mi = q.querySelector('.podio-miembros').getBoundingClientRect(); if (mi.left < c.left - 0.5 || mi.right > c.right + 0.5) out.push('nombres del podio fuera'); });
        document.querySelectorAll('.pantalla.activa .lista-jugadores.por-equipos .fila-jugador input').forEach(e => { if (e.getBoundingClientRect().width < 96) out.push('nombre estrecho en ajustes: ' + Math.round(e.getBoundingClientRect().width)); });
        if (capa) { const h = capa.querySelector('.hoja').getBoundingClientRect(); if (h.left < 0 || h.right > W || h.top < 0 || h.bottom > H) out.push('la hoja se sale'); }
        return [...new Set(out)];
      });
      r.forEach(x => problemas.push(etiqueta + ' ' + estado + ': ' + x));
      if (CAP) await p.screenshot({ path: `cap/m${EQ ? 'e' : ''}${N > 5 ? N : ''}-${etiqueta}-${estado}.png` });
    };
    // Todas las bandas sonoras que suenan en más de una obra: su respuesta, con las otras obras, cabe en la zona.
    const cabenTodas = async (estado, idTexto, idMas, idZona) => {
      const mal = await p.evaluate(([idTexto, idMas, idZona]) => {
        const t = document.getElementById(idTexto), m = document.getElementById(idMas), z = document.getElementById(idZona), antes = [t.textContent, m.textContent, m.hidden], mal = [];
        TS_PREGUNTAS.filter(q => q.tb).forEach(q => {
          t.textContent = q.r; m.hidden = false;
          m.textContent = 'También suena en ' + (q.tb.length > 1 ? q.tb.slice(0, -1).join(', ') + ' y ' + q.tb[q.tb.length - 1] : q.tb[0]);
          if (z.scrollHeight > z.clientHeight + 1) mal.push(q.id + ' ' + z.scrollHeight + '>' + z.clientHeight);
        });
        t.textContent = antes[0]; m.textContent = antes[1]; m.hidden = antes[2];
        return mal;
      }, [idTexto, idMas, idZona]);
      mal.forEach(x => problemas.push(etiqueta + ' ' + estado + ': no cabe la respuesta con las otras obras: ' + x));
    };
    await revisa('portada');
    await clic(p, 'btn-ayuda'); await revisa('ayuda'); await clic(p, 'btn-ayuda-cerrar');
    await prepara(p, N, 10, 'mixto');
    await p.fill('#nombre-amarillo', 'Maricarmen12'); await p.fill('#nombre-verde', 'WWWWWWWWWWWW'); await p.fill('#nombre-azul', 'Íñigo'); await p.fill('#nombre-morado', 'Guillermina');
    if (N > 5) await p.fill('#nombre-naranja', 'Bartolomé'); if (N > 6) await p.fill('#nombre-rosa', 'Ana'); if (N > 7) await p.fill('#nombre-turquesa', 'Encarnación1');
    if (EQ) { await clic(p, 'equipos-si'); if (EQ === 'equipos4') for (const c of ['verde', 'naranja', 'turquesa']) if (await p.locator('#equipo-' + c).count()) await clic(p, 'equipo-' + c); }
    await revisa('ajustes');
    if (EQ) { await p.evaluate(() => document.getElementById('btn-mezclar').scrollIntoView({ block: 'center' })); await revisa('ajustes-equipos'); }
    await clic(p, 'btn-empezar'); await espera(p, () => TSJuego.estado().fase === 'entrada');
    await revisa('entrada');
    await p.evaluate(() => {
      const pa = TSJuego.estado().partida; const larga = TS_PREGUNTAS.reduce((a, q) => q.p.length > a.p.length ? q : a); const resp = TS_PREGUNTAS.reduce((a, q) => q.r.length > a.r.length ? q : a);
      pa.rondas[0] = { tipo: 'duelo', a: 0, b: 1, q: larga.id }; pa.rondas[1] = { tipo: 'reto', j: 1, q: 'musica_ode_alegria' }; pa.rondas[2] = { tipo: 'normal', q: resp.id }; pa.rondas[3] = { tipo: 'normal', q: TS_PREGUNTAS.find(q => q.c === 'frases').id };
      pa.jugadores[1].racha = 2; pa.jugadores[0].puntos = -1200; pa.jugadores[1].puntos = 2350; pa.jugadores[2].puntos = 2350;
    });
    await clic(p, 'btn-saltar'); await espera(p, () => TSJuego.estado().armado);
    await revisa('pregunta-larga-duelo');
    await enFase(p, ['abierta']); await p.waitForTimeout(400); await revisa('cuenta');
    await clic(p, 'btn-pausa'); await revisa('pausa'); await clic(p, 'btn-terminar'); await revisa('dialogo'); await clic(p, 'dialogo-no'); await clic(p, 'btn-reanudar');
    await pulsa(p, 1); await revisa('juez'); await clic(p, 'btn-ver'); await revisa('juez-respuesta'); await clic(p, 'btn-acierto'); await revisa('resultado-racha');
    await clic(p, 'btn-siguiente'); await espera(p, () => TSJuego.estado().armado); await p.waitForTimeout(500); await revisa('melodia-reto');
    await pulsa(p, 1); await clic(p, 'btn-ver'); await revisa('juez-melodia'); await clic(p, 'btn-fallo'); await revisa('resultado-fallo');
    await clic(p, 'btn-siguiente'); await espera(p, () => TSJuego.estado().armado); await pulsa(p, 4); await clic(p, 'btn-ver'); await revisa('juez-respuesta-larga'); await clic(p, 'btn-acierto'); await revisa('resultado-largo');
    await clic(p, 'btn-siguiente'); await espera(p, () => TSJuego.estado().armado); await revisa('frase');
    // reto con votación del tema: los nombres de tema más largos
    let hayCanciones = false, hayFotos = false;
    await p.evaluate(() => {
      const pa = TSJuego.estado().partida; const cats = [...TS_CATEGORIAS].sort((a, b) => b.nombre.length - a.nombre.length).slice(0, 3).map(c => c.id);
      const op = cats.map(c => TS_PREGUNTAS.find(q => q.c === c && !q.m).id);
      // antes, una canción (si esta versión las lleva): la de respuesta más larga, preguntando
      // por el artista, que es como más ocupa
      const canciones = TS_PREGUNTAS.filter(q => q.c === 'canciones'), bandas = TS_PREGUNTAS.filter(q => q.c === 'bandas');
      // (en las bandas sonoras cuentan también las otras obras donde suena lo mismo)
      const largo = q => q.r.length + (q.tb ? q.tb.join(', ').length + 18 : 0);
      const masLarga = l => l.reduce((a, q) => largo(q) > largo(a) ? q : a).id;
      let k = 4;
      if (canciones.length) { pa.rondas[k++] = { tipo: 'normal', q: masLarga(canciones), art: true }; pa.rondas[k++] = { tipo: 'normal', q: masLarga(bandas) }; }
      // después, dos fotos (si las hay): la de respuesta y crédito más largos y la más alargada
      const fotos = TS_PREGUNTAS.filter(q => q.f), ocupa = q => q.r.length + q.fc[0].length + q.fc[1].length;
      if (fotos.length) {
        const a = fotos.reduce((a, q) => ocupa(q) > ocupa(a) ? q : a), b = fotos.filter(q => q !== a).reduce((x, q) => q.fc[0].length > x.fc[0].length ? q : x);
        pa.rondas[k++] = { tipo: 'normal', q: a.id }; pa.rondas[k++] = { tipo: 'normal', q: b.id };
      }
      pa.rondas[k] = { tipo: 'reto', j: 0, q: op[0], op };
      return [canciones.length, fotos.length];
    }).then(n => { hayCanciones = n[0] > 0; hayFotos = n[1] > 0; });
    await pulsa(p, 2); await clic(p, 'btn-ver'); await clic(p, 'btn-acierto'); await clic(p, 'btn-siguiente');
    if (hayCanciones) {
      await espera(p, () => TSJuego.estado().armado && document.getElementById('panel-estado').textContent === 'Suena la canción', null, 60000); await revisa('cancion');
      await pulsa(p, 0); await clic(p, 'btn-ver'); await revisa('juez-cancion'); await clic(p, 'btn-acierto');
      comprueba(await p.isVisible('#res-apple'), etiqueta + ' no se ve el enlace de Apple Music');
      await revisa('resultado-cancion'); await clic(p, 'btn-siguiente');
      await espera(p, () => TSJuego.estado().armado && document.getElementById('panel-estado').textContent === 'Suena la música', null, 60000); await revisa('banda');
      await pulsa(p, 1); await clic(p, 'btn-ver'); await revisa('juez-banda'); await cabenTodas('juez-banda', 'juez-respuesta-texto', 'juez-tambien', 'zona-juez'); await clic(p, 'btn-acierto');
      comprueba(await p.isVisible('#res-apple'), etiqueta + ' no se ve el enlace de Apple Music en la banda sonora');
      await revisa('resultado-banda'); await cabenTodas('resultado-banda', 'res-respuesta', 'res-tambien', 'zona-resultado'); await clic(p, 'btn-siguiente');
    }
    if (hayFotos) for (const k of [1, 2]) {
      await espera(p, () => TSJuego.estado().armado && document.getElementById('panel-foto').classList.contains('vista'), null, 60000); await revisa('foto' + k + '-borrosa');
      await espera(p, () => TSJuego.estado().fase === 'abierta', null, 60000); await revisa('foto' + k);
      await pulsa(p, k); await clic(p, 'btn-ver'); await revisa('juez-foto' + k); await clic(p, 'btn-acierto');
      comprueba(await p.isVisible('#foto-credito'), etiqueta + ' no se ve de quién es la foto');
      await revisa('resultado-foto' + k); await clic(p, 'btn-siguiente');
    }
    await espera(p, () => TSJuego.estado().fase === 'votando');
    await revisa('votacion');
    const votantes = await p.evaluate(() => { const pa = TSJuego.estado().partida, r = pa.rondas[pa.i]; return pa.jugadores.filter((j, k) => k !== r.j && (!pa.equipos || j.eq !== pa.jugadores[r.j].eq)).length; });
    const toques = [0, 2, 2].slice(0, votantes);   // por equipos solo votan los rivales
    for (const k of toques) await p.tap('#voto-' + k);
    await revisa('votacion-votos');
    comprueba((await est(p)).voto.locales.length === toques.length, etiqueta + ' no se pudo votar con el dedo: ' + JSON.stringify((await est(p)).voto));
    await espera(p, () => TSJuego.estado().armado, null, 60000); await revisa('reto-elegido');
    // desempate: esta ronda pasa a ser la última y, al fallarla, quedan todos empatados
    await p.evaluate(() => { const pa = TSJuego.estado().partida; pa.rondas.length = pa.i + 1; pa.jugadores.forEach((j, k) => { j.puntos = k === pa.rondas[pa.i].j ? 100 : 0; j.racha = 0; }); });
    await pulsa(p, 0); await clic(p, 'btn-ver'); await clic(p, 'btn-fallo');
    comprueba(await p.evaluate(() => document.getElementById('btn-siguiente').textContent.trim()) === 'Desempate', etiqueta + ' el botón no anuncia el desempate');
    await revisa('resultado-empate');
    await clic(p, 'btn-siguiente'); await espera(p, () => TSJuego.estado().armado, null, 60000);
    comprueba(await p.evaluate(() => { const pa = TSJuego.estado().partida; return pa.rondas[pa.i].tipo === 'desempate' && pa.rondas[pa.i].js.length === pa.jugadores.length; }), etiqueta + ' no empezó el desempate');
    await revisa('desempate');
    // premios con muchos nombres largos
    await p.evaluate(() => { const js = TSJuego.estado().partida.jugadores; js.forEach((j, k) => { j.mejor = k < 4 ? 5 : 0; j.fallos = k > 0 ? 12 : 0; j.pulsos = 3; j.msPulso = k === 1 ? 2400 : 9000; }); });
    await clic(p, 'btn-pausa'); await clic(p, 'btn-terminar'); await clic(p, 'dialogo-si'); await p.waitForTimeout(900); await revisa('final');
    await espera(p, () => document.querySelectorAll('#premios > li:not([hidden])').length === 3, null, 60000);
    await revisa('final-premios');
    await p.evaluate(() => document.getElementById('premios').scrollIntoView({ block: 'end' })); await revisa('final-premios-abajo');
    comprueba(errores.length === 0, etiqueta + ' errores: ' + errores.join(' | '));
    await ctx.close();
  }
  console.log(problemas.length ? 'PROBLEMAS ' + problemas.length + '\n' + problemas.join('\n') : 'OK maqueta ' + TAM.length + ' tamaños' + (EQ ? ' ' + EQ : '') + ' ' + N + ' jugadores');
  await b.close();
  if (problemas.length) process.exit(1);
})().catch(e => { console.error('FALLO maqueta', e.message.split('\n').slice(0, 2).join(' ')); process.exit(1); });
