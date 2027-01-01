// Decodifica en el navegador todos los clips de voz, tal como los corta el juego, y comprueba su duración.
const { navegador, abrir, comprueba } = require('./comun'); const fs = require('fs');
(async () => {
  const b = await navegador(); const { p, errores } = await abrir(b, { vel: 1 });
  const qc = JSON.parse(fs.readFileSync('../tts/qc_todo.json', 'utf8'));
  const r = await p.evaluate(async () => {
    const ctx = new AudioContext(); const out = { clips: {}, fallos: [] };
    const dec = async (buf, clave) => { if (!buf.byteLength) { out.fallos.push('vacío ' + clave); return; } try { const a = await ctx.decodeAudioData(buf); let pico = 0; const d = a.getChannelData(0); for (let i = 0; i < d.length; i += 7) pico = Math.max(pico, Math.abs(d[i])); out.clips[clave] = [a.duration, pico, a.sampleRate]; } catch (e) { out.fallos.push('no decodifica ' + clave); } };
    const fr = await (await fetch('audio/frases.mp3')).arrayBuffer();
    let fin = 0; for (const [k, t] of Object.entries(TS_FRASES)) { if (t[0] !== fin) out.fallos.push('hueco en frases ' + k); fin = t[1]; await dec(fr.slice(t[0], t[1]), 'f/' + k); }
    if (fin !== fr.byteLength) out.fallos.push('sobran bytes en frases.mp3');
    const lote = async qs => { for (const q of qs) { const res = await fetch(q.k ? 'audio/k/' + q.k[0] + '.mp3' : 'audio/q/' + q.id + '.mp3'); if (!res.ok) { out.fallos.push('falta ' + q.id); continue; } const todo = await res.arrayBuffer(); const buf = q.k ? todo.slice(q.k[1], q.k[1] + q.k[2]) : todo; if (q.k && q.k[1] + q.k[2] > todo.byteLength) { out.fallos.push('paquete corto ' + q.id); continue; } if (q.m || q.ap || q.f) { if (q.s !== 0) out.fallos.push('melodía, canción o foto con pregunta hablada ' + q.id); } else { if (!(q.s > 0 && q.s < buf.byteLength)) { out.fallos.push('corte fuera de rango ' + q.id); continue; } await dec(buf.slice(0, q.s), 'p/' + q.id); } await dec(buf.slice(q.s), 'r/' + q.id); } };
    const N = 6, partes = Array.from({ length: N }, (_, i) => TS_PREGUNTAS.filter((_, k) => k % N === i));
    await Promise.all(partes.map(lote));
    const notasBien = m => m.notas.every(n => n[0] === 'REST' || [].concat(n[0]).every(x => /^[A-G][#b]?\d$/.test(x))) && m.notas.every(n => n[1] > 0);
    out.melodias = TS_PREGUNTAS.filter(q => q.m).map(q => { const m = TS_MELODIAS[q.m]; return [q.id, !!m, !m ? false : q.c === 'instrumentos' ? !m.notas && m.d > 4 : notasBien(m)]; });
    out.cats = TS_CATEGORIAS.map(c => c.id).filter(c => !TS_FRASES['cat_' + c]);
    // grabaciones de las melodías y sintonías
    for (const [k, m] of Object.entries(TS_MELODIAS)) { const res = await fetch('audio/m/' + k + '.mp3'); if (!res.ok) { out.fallos.push('falta la melodía ' + k); continue; } const a = await ctx.decodeAudioData(await res.arrayBuffer()); let pico = 0; for (let c = 0; c < a.numberOfChannels; c++) { const d = a.getChannelData(c); for (let i = 0; i < d.length; i += 5) pico = Math.max(pico, Math.abs(d[i])); } if (Math.abs(a.duration - m.d) > 0.3 || a.numberOfChannels !== 2 || pico < 0.2 || pico > 0.99 || m.id !== k) out.fallos.push('melodía rara ' + k + ' ' + a.duration.toFixed(1) + ' s, pico ' + pico.toFixed(2)); }
    for (const k of ['entrada', 'fanfarria', 'acierto', 'fallo', 'listo']) { const res = await fetch('audio/x/' + k + '.mp3'); if (!res.ok) { out.fallos.push('falta la sintonía ' + k); continue; } const a = await ctx.decodeAudioData(await res.arrayBuffer()); if (a.duration < 0.8 || a.duration > 9) out.fallos.push('sintonía rara ' + k); }
    // la música de la cuenta atrás dura lo que la cuenta más larga, y el redoble acaba poco después de su golpe
    for (const [k, min, max] of [['tension', 14.9, 15.2], ['redoble', 1.2, 1.8]]) { const res = await fetch('audio/x/' + k + '.mp3'); if (!res.ok) { out.fallos.push('falta ' + k); continue; } const a = await ctx.decodeAudioData(await res.arrayBuffer()); if (a.duration < min || a.duration > max) out.fallos.push(k + ' dura ' + a.duration.toFixed(2) + ' s'); }
    return out;
  });
  comprueba(r.fallos.length === 0, 'fallos: ' + r.fallos.slice(0, 8).join(' | '));
  comprueba(r.cats.length === 0, 'categorías sin frase: ' + r.cats);
  comprueba(r.melodias.length === 49 && r.melodias.every(m => m[1] && m[2]), 'melodías: ' + JSON.stringify(r.melodias.filter(m => !m[1] || !m[2])));
  // De las canciones solo cuentan las que están en el banco: las que Apple no tiene se quedan
  // fuera, y la versión agrupada (la de dentro de Claude) no lleva ninguna.
  const ids = new Set(await p.evaluate(() => TS_PREGUNTAS.map(q => q.id)));
  const claves = Object.keys(qc).filter(k => !/^r\/(canciones|bandas)_/.test(k) || ids.has(k.slice(2))); const raros = [];
  comprueba(Object.keys(r.clips).length === claves.length, 'clips decodificados ' + Object.keys(r.clips).length + ' de ' + claves.length);
  let total = 0;
  for (const k of claves) { const c = r.clips[k]; if (!c) { raros.push('sin decodificar ' + k); continue; } total += c[0]; const bruto = qc[k].d; if (c[0] < 0.4 || c[0] > bruto + 0.35 || c[0] < bruto * 0.55) raros.push(`${k} dura ${c[0].toFixed(2)} (original ${bruto})`); if (c[1] < 0.2 || c[1] > 1.0) raros.push(`${k} pico ${c[1].toFixed(2)}`); }
  comprueba(raros.length === 0, 'clips raros ' + raros.length + ': ' + raros.slice(0, 12).join(' | '));
  comprueba(errores.length === 0, 'errores: ' + errores.join(' | '));
  console.log('OK audio:', claves.length, 'clips,', (total / 60).toFixed(1), 'min de voz');
  await b.close();
})().catch(e => { console.error('FALLO audio', e.message.split('\n').slice(0, 2).join(' ').slice(0, 1200)); process.exit(1); });
