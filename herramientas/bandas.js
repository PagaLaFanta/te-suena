// Busca en el catálogo de Apple Music la pista de cada banda sonora de questions.js (BANDAS) y
// guarda su número en bandas.json. Como con las canciones, el juego pide a Apple, con ese
// número, el fragmento de 30 segundos.
//
// Uso: node herramientas/bandas.js [--todas] [--repasar] [--candidatas] [clave ...]
//   sin argumentos   busca las bandas sonoras que aún no tienen pista
//   --todas          las busca todas otra vez
//   --repasar        no busca: pregunta a Apple si las pistas guardadas siguen teniendo fragmento
//   --candidatas     no guarda nada: enseña las mejores candidatas de cada una de las pedidas
//   clave ...        busca solo esas (la clave es la de BANDAS en questions.js)
//
// No busca por texto (Apple rechaza esa búsqueda desde muchos sitios): pide las pistas de cada
// artista, cuyo número está en compositores.json, y se queda con la que encaja con «pista» (y
// con «disco», si el título solo no basta). Si no está entre las 200 más escuchadas del
// artista, mira en sus discos. Una pista que ya esté en el tema «Canciones» no vale.
//
// Hace falta curl. Apple admite unas veinte consultas por minuto: va despacio a propósito.
// Con TS_CACHE=<carpeta> las respuestas de Apple se guardan ahí y no se piden dos veces.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const RUTA = path.join(__dirname, 'bandas.json');
const PAIS = 'es';
const PAUSA_MS = 3300;
const { BANDAS } = require('./questions.js');
const CANCIONES_APPLE = require('./canciones.json');
const ARTISTAS = JSON.parse(fs.readFileSync(path.join(__dirname, 'compositores.json'), 'utf8'));

const args = process.argv.slice(2);
const todas = args.includes('--todas');
const repasar = args.includes('--repasar');
const candidatas = args.includes('--candidatas');
const pedidas = args.filter(a => !a.startsWith('--'));

const norma = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();

function pedir(url) {
  for (let intento = 0; intento < 4; intento++) {
    try {
      const txt = execFileSync('curl', ['-sS', '--fail', '--max-time', '25', url], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
      return JSON.parse(txt);
    } catch (e) {
      // Demasiadas peticiones seguidas (o un corte): se espera y se repite.
      execFileSync('sleep', [String(20 * (intento + 1))]);
    }
  }
  return null;
}

const CACHE = process.env.TS_CACHE || '';
const vistas = new Map();
function consulta(nombre, url) {
  if (!vistas.has(nombre)) {
    const copia = CACHE ? path.join(CACHE, nombre + '.json') : '';
    let d = null;
    if (copia && fs.existsSync(copia)) d = JSON.parse(fs.readFileSync(copia, 'utf8'));
    else {
      d = pedir(url);
      execFileSync('sleep', [String(PAUSA_MS / 1000)]);
      if (copia && d && Array.isArray(d.results)) fs.writeFileSync(copia, JSON.stringify(d));
    }
    vistas.set(nombre, d && Array.isArray(d.results) ? d.results : null);
  }
  return vistas.get(nombre);
}

// Grabaciones que no valen: no suenan como la música de la película.
const MALA_PISTA = /\b(live|en vivo|en directo|karaoke|tribute|tributo|cover|remix|mix|mixed|medley|demo|piano version|piano solo|for piano|music box|lullaby|8 bit|trailer|sped up|slowed|a cappella|parody|rehearsal|interview|commentary|radio edit|dance version|techno|trance|epic version|instrumental)\b/;
const MAL_DISCO = /\b(live|in concert|en concierto|en vivo|en directo|karaoke|tribute|tributo|lullab(y|ies)|music box|8 bit|remix|remixes|relax|relaxing|sleep|study|piano covers?|para dormir|cover versions?|workout|dj mix|mixed)\b/;
const BANDA = /\b(soundtrack|banda sonora|motion picture|original score|original series|bso|music from)\b/;
const USADAS = new Set(Object.values(CANCIONES_APPLE).map(v => v.id));
const CANTADAS = new Set(Object.values(CANCIONES_APPLE).map(v => norma(v.titulo) + '|' + norma(v.artista)));

function puntuar(r, b) {
  if (!r || r.wrapperType !== 'track' || r.kind !== 'song' || !r.previewUrl || !Number.isInteger(r.trackId)) return -1;
  if (USADAS.has(r.trackId) || CANTADAS.has(norma(r.trackName) + '|' + norma(r.artistName))) return -1;
  const pista = norma(r.trackName), disco = norma(r.collectionName);
  if (b.apple && r.trackId === b.apple) return 200;
  if (!new RegExp(b.pista).test(pista)) return -1;
  if (b.no && new RegExp(b.no).test(pista)) return -1;
  if (b.disco && !new RegExp(b.disco).test(disco) && !new RegExp(b.disco).test(pista)) return -1;
  let n = 100;
  if (MALA_PISTA.test(pista)) n -= 60;
  if (MAL_DISCO.test(disco)) n -= 50;
  if (BANDA.test(disco)) n += 15;                       // mejor el disco de la película que un recopilatorio
  if (/\b(suite|reprise|alternate|version|extended|film version|finale|end credits?)\b/.test(pista)) n -= 12;
  if (r.trackExplicitness === 'explicit') n -= 10;
  if (r.isStreamable === false) n -= 5;
  if (r.trackTimeMillis && r.trackTimeMillis < 25000) n -= 20;   // demasiado corta para reconocerla
  return n;
}

// Entre las candidatas con mejor nota, la que Apple pone antes (la más escuchada).
function elegir(resultados, b) {
  const notas = resultados.map(r => puntuar(r, b));
  const nota = Math.max(0, ...notas);
  if (nota <= 0) return { mejor: null, nota: 0 };
  const k = notas.findIndex(n => n >= nota - 9);
  return { mejor: resultados[k], nota: notas[k] };
}

function porDiscos(id, b) {
  const d = consulta('discos-' + id, 'https://itunes.apple.com/lookup?id=' + id + '&entity=album&limit=200&country=' + PAIS);
  if (!d) return [];
  const re = new RegExp(b.disco || b.pista);
  const discos = d.filter(r => r.wrapperType === 'collection' && re.test(norma(r.collectionName)) && !MAL_DISCO.test(norma(r.collectionName)))
    .map((r, k) => ({ r, k, p: BANDA.test(norma(r.collectionName)) ? 0 : 1 })).sort((a, c) => a.p - c.p || a.k - c.k).slice(0, 4);
  let todo = [];
  for (const x of discos) {
    const pistas = consulta('disco-' + x.r.collectionId, 'https://itunes.apple.com/lookup?id=' + x.r.collectionId + '&entity=song&limit=200&country=' + PAIS);
    if (!pistas) continue;
    todo = todo.concat(pistas);
    if (elegir(todo, b).nota >= 110) break;
  }
  return todo;
}

function buscar(clave, b) {
  let resultados = [];
  if (b.apple) {
    const d = consulta('pista-' + b.apple, 'https://itunes.apple.com/lookup?id=' + b.apple + '&country=' + PAIS);
    if (d) resultados = resultados.concat(d);
  }
  const ids = [].concat(...[].concat(b.artista).map(n => ARTISTAS[n] || [])).filter((id, i, v) => v.indexOf(id) === i);
  if (!ids.length && !resultados.length) return { error: 'no sé el número del artista' };
  if (elegir(resultados, b).nota < 200) {
    for (const id of ids) {
      const lista = consulta('artista-' + id, 'https://itunes.apple.com/lookup?id=' + id + '&entity=song&limit=200&country=' + PAIS);
      if (!lista) return { error: 'Apple no contesta' };
      resultados = resultados.concat(lista);
    }
    if (elegir(resultados, b).nota < 100) for (const id of ids) { resultados = resultados.concat(porDiscos(id, b)); if (elegir(resultados, b).nota >= 100) break; }
  }
  if (candidatas) {
    resultados.map((r, k) => ({ r, k, n: puntuar(r, b) })).filter(x => x.n > 0).sort((a, c) => c.n - a.n || a.k - c.k).slice(0, 10)
      .forEach(x => console.log('   ' + x.n + ' #' + x.k + ' ' + x.r.trackId + ' · ' + x.r.trackName + ' · ' + x.r.artistName + ' · ' + x.r.collectionName +
        ' (' + String(x.r.releaseDate || '').slice(0, 4) + ', ' + Math.round((x.r.trackTimeMillis || 0) / 1000) + ' s)'));
  }
  const { mejor, nota } = elegir(resultados, b);
  if (!mejor) return { error: 'sin coincidencias entre ' + resultados.length };
  return {
    ficha: { id: mejor.trackId, titulo: mejor.trackName, artista: mejor.artistName, disco: mejor.collectionName,
      anio: Number(String(mejor.releaseDate || '').slice(0, 4)) || null, segundos: Math.round((mejor.trackTimeMillis || 0) / 1000) || undefined,
      explicita: mejor.trackExplicitness === 'explicit' || undefined },
    dudosa: nota < 100,
  };
}

function guardar(datos) {
  const orden = {};
  Object.keys(BANDAS).forEach(k => { if (datos[k]) orden[k] = datos[k]; });
  fs.writeFileSync(RUTA, '{\n' + Object.entries(orden).map(([k, v]) => JSON.stringify(k) + ': ' + JSON.stringify(v)).join(',\n') + '\n}\n');
}

(() => {
  const datos = fs.existsSync(RUTA) ? JSON.parse(fs.readFileSync(RUTA, 'utf8')) : {};
  Object.keys(datos).forEach(k => { if (!BANDAS[k]) delete datos[k]; });

  if (repasar) {
    const claves = Object.keys(datos);
    const sin = [];
    for (let i = 0; i < claves.length; i += 40) {
      const lote = claves.slice(i, i + 40);
      const d = pedir('https://itunes.apple.com/lookup?id=' + lote.map(k => datos[k].id).join(',') + '&country=' + PAIS);
      if (!d) { console.error('Apple no contesta'); process.exit(1); }
      const con = new Set(d.results.filter(r => r.previewUrl).map(r => r.trackId));
      lote.forEach(k => { if (!con.has(datos[k].id)) sin.push(k); });
      execFileSync('sleep', [String(PAUSA_MS / 1000)]);
    }
    console.log('pistas', claves.length, 'sin fragmento', sin.length, sin.join(' '));
    process.exit(sin.length ? 1 : 0);
  }

  const lista = Object.keys(BANDAS).filter(k => pedidas.length ? pedidas.includes(k) : (todas || !datos[k]));
  const fallos = [];
  for (const k of lista) {
    const r = buscar(k, BANDAS[k]);
    if (r.error) {
      fallos.push(k);
      console.log('NO   ' + k + ' · ' + r.error);
    } else {
      if (!candidatas) datos[k] = r.ficha;
      console.log((r.dudosa ? 'DUDA ' : 'bien ') + k + ' · ' + r.ficha.titulo + ' · ' + r.ficha.artista + ' · ' + r.ficha.disco + ' (' + r.ficha.anio + ', ' + r.ficha.segundos + ' s)' + (r.ficha.explicita ? ' [explícita]' : ''));
    }
    if (!candidatas) guardar(datos);
  }
  const repes = Object.values(datos).map(v => v.id).filter((id, i, v) => v.indexOf(id) !== i);
  console.log('buscadas', lista.length, 'sin encontrar', fallos.length, fallos.join(' '), '· con pista', Object.keys(datos).length, 'de', Object.keys(BANDAS).length, repes.length ? '· PISTAS REPETIDAS ' + repes.join(' ') : '');
})();
