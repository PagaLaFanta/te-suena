// Busca en el catálogo de Apple Music la pista de cada canción de questions.js y guarda su
// número en canciones.json. El juego pide a Apple, con ese número, el fragmento de 30 segundos.
//
// Uso: node herramientas/canciones.js [--todas] [--por-artista] [--repasar] [clave ...]
//   sin argumentos   busca las canciones que aún no tienen pista
//   --todas          las busca todas otra vez
//   --por-artista    en vez de buscar por texto, pide a Apple las canciones de cada artista
//                    (su número está en artistas.json) y elige entre ellas
//   --repasar        no busca: pregunta a Apple si las pistas guardadas siguen teniendo fragmento
//   --candidatas     no guarda nada: enseña las mejores candidatas de cada canción pedida
//   clave ...        busca solo esas (la clave es la de CANCIONES en questions.js)
//
// En questions.js una canción puede llevar «apple»: el título con el que está en Apple cuando
// no es el de siempre («Theme from New York, New York»).
//
// Hace falta curl. Apple admite unas veinte consultas por minuto: va despacio a propósito.
// La búsqueda por texto no funciona desde todas partes (desde muchos centros de datos Apple
// la rechaza); la consulta por artista, sí.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const RUTA = path.join(__dirname, 'canciones.json');
const PAIS = 'es';
const PAUSA_MS = 3300;
const { CANCIONES } = require('./questions.js');

const args = process.argv.slice(2);
const todas = args.includes('--todas');
const repasar = args.includes('--repasar');
const porArtista = args.includes('--por-artista');
const candidatas = args.includes('--candidatas');
const RUTA_ARTISTAS = path.join(__dirname, 'artistas.json');
const pedidas = args.filter(a => !a.startsWith('--'));

const dormir = ms => new Promise(r => setTimeout(r, ms));
const norma = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
const sinExtras = s => String(s || '').replace(/\s*[([][^)\]]*[)\]]/g, ' ').replace(/\s+-\s+.*$/, ' ');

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

// Versiones que no valen: no suenan como la canción que todo el mundo conoce.
const MALAS = /\b(live|en vivo|en directo|directo|concierto|karaoke|instrumental|tribute|tributo|cover|remix|mix|mixed|mezcla|acoustic|acustic[oa]|unplugged|demo|version|sped up|slowed|a cappella|medley|parody|parodia|re recorded|rerecorded|edit|mono|orchestral|sinfonic[oa])\b/;

// ¿El disco es un recopilatorio de varios artistas?
function varios(r) {
  const del = norma(r.collectionArtistName || '');
  return !!del && !norma(r.artistName).split(' ').some(p => p.length > 2 && del.includes(p));
}

function puntuar(r, c) {
  if (!r || r.wrapperType !== 'track' || r.kind !== 'song' || !r.previewUrl || !Number.isInteger(r.trackId)) return -1;
  // Los nombres de artista se comparan sin «y», «and», «the»…: «Ricchi e Poveri» es «Ricchi & Poveri».
  const nombre = x => (' ' + norma(x) + ' ').replace(/ (and|y|e|the) /g, ' ').replace(/ (and|y|e|the) /g, ' ').trim();
  const artistas = [nombre(c.artista.replace(/\s*\([^)]*\)/g, ''))].concat(c.artista.split(/\s+y\s+|,|&|\(/).map(nombre)).filter((a, i, v) => a && v.indexOf(a) === i);
  const pista = norma(r.trackName), limpia = norma(sinExtras(r.trackName)), quien = nombre(r.artistName), disco = norma(r.collectionName);
  if (c.apple) {
    // Título exacto de Apple: no hay nada que adivinar.
    const ap = norma(c.apple);
    if (pista !== ap && limpia !== ap || !artistas.some(a => quien.includes(a) || a.includes(quien))) return -1;
    return (pista === ap ? 150 : MALAS.test(pista.replace(ap, ' ')) ? 80 : 140) -
      (/\b(karaoke|tribute|tributo|live|en vivo|en directo|directo|concierto|unplugged|dj mix|mixed)\b/.test(disco) ? 50 : 0) - (varios(r) ? 10 : 0);
  }
  const titulo = norma(sinExtras(c.titulo));
  // El título entero dentro del de Apple, o al revés si a Apple le falta poco («Chica de ayer»).
  const dentro = (a, b) => (' ' + a + ' ').includes(' ' + b + ' ');
  if (!limpia || !dentro(limpia, titulo) && !(dentro(titulo, limpia) && limpia.length >= titulo.length * 0.7)) return -1;
  if (!artistas.some(a => quien.includes(a) || a.includes(quien))) return -1;
  let n = 100;
  if (limpia === titulo) n += 40;
  if (artistas.slice(1).every(a => quien.includes(a))) n += 10;
  // Firmada con alguien más: suele ser una versión nueva con otros artistas.
  const otros = artistas.reduce((t, a) => t.replace(a, ' '), ' ' + quien + ' ').replace(/ (feat|ft|featuring|with|con|vs|los|las) /g, ' ').trim();
  if (otros) n -= 15;
  const extra = pista.replace(titulo, ' ');
  if (MALAS.test(extra) && !MALAS.test(titulo)) n -= 60;
  if (/\b(karaoke|tribute|tributo|live|en vivo|en directo|directo|concierto|unplugged|remix|remixes|instrumental|dj mix|mixed)\b/.test(disco)) n -= 50;
  if (varios(r)) n -= 10;                                     // mejor un disco del artista que un recopilatorio de varios
  // Un paréntesis que no sea «feat.» o «remasterizada» suele ser otra mezcla u otra versión.
  const anadidos = (String(r.trackName).match(/[([][^)\]]*[)\]]|\s-\s.*$/g) || []).map(norma)
    .filter(x => x && !/^(feat|ft|with|con|remaster|\d{4} remaster|remastered|remasterizad|single version|album version|version original|original version)/.test(x) && !/remaster/.test(x) && !titulo.includes(x));
  if (anadidos.length && limpia === titulo) n -= 12;
  if (r.trackExplicitness === 'explicit') n -= 10;             // si hay versión limpia, esa
  if (r.isStreamable === false) n -= 5;
  return n;
}

// Entre las candidatas con mejor nota, la que Apple pone antes: es la más escuchada, o sea,
// la grabación que conoce todo el mundo.
function elegir(resultados, c) {
  const notas = resultados.map(r => puntuar(r, c));
  const nota = Math.max(0, ...notas);
  if (nota <= 0) return { mejor: null, nota: 0 };
  const mejor = resultados[notas.findIndex(n => n >= nota - 9)];
  return { mejor, nota: puntuar(mejor, c) };
}

const partesDe = artista => artista.replace(/\s*\([^)]*\)/g, '').split(/\s+y\s+|,\s*|\s*&\s*/).map(x => x.trim()).filter(Boolean);

// Con TS_CACHE=<carpeta> las respuestas de Apple se guardan ahí y no se piden dos veces.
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

// Apple solo da las 200 canciones más escuchadas de cada artista. Si la que se busca no está
// (pasa con quien tiene miles de grabaciones), se mira en sus discos: primero el que se llame
// como la canción y los de grandes éxitos.
const EXITOS = /\b(greatest|best|essential|esencial|grandes|exitos|hits|number ones|gold|collection|coleccion|mejor|antologia|definitiv[ao]|ultimate|singles|platinum|basicos|anthology|legend)\b/;

function porDiscos(idArtista, c) {
  const d = consulta('discos-' + idArtista, 'https://itunes.apple.com/lookup?id=' + idArtista + '&entity=album&limit=200&country=' + PAIS);
  if (!d) return [];
  const titulo = norma(sinExtras(c.apple || c.titulo)), pista = c.disco ? norma(c.disco) : '';
  const peso = n => (pista && n.includes(pista) ? 0 : n.includes(titulo) ? 1 : EXITOS.test(n) ? 2 : 3);
  const discosDel = d.filter(r => r.wrapperType === 'collection' && !/\b(karaoke|tribute|tributo|live|en vivo|en directo|directo|concierto|unplugged|remix|remixes|instrumental|dj mix|mixed)\b/.test(norma(r.collectionName)))
    .map((r, k) => ({ r, k, p: peso(norma(r.collectionName)) })).sort((a, b) => a.p - b.p || a.k - b.k).slice(0, 8);
  let todo = [];
  for (const x of discosDel) {
    const pistas = consulta('disco-' + x.r.collectionId, 'https://itunes.apple.com/lookup?id=' + x.r.collectionId + '&entity=song&limit=200&country=' + PAIS);
    if (!pistas) continue;
    todo = todo.concat(pistas);
    if (elegir(todo, c).nota >= 135) break;
  }
  return todo;
}

function buscar(clave, c, artistas) {
  let resultados = [];
  if (artistas) {
    const ids = [].concat(...[c.artista.replace(/\s*\([^)]*\)/g, '').trim()].concat(partesDe(c.artista)).map(n => artistas[n] || [])).filter((id, i, v) => v.indexOf(id) === i);
    if (!ids.length) return { error: 'no sé el número del artista' };
    for (const id of ids) {
      const lista = consulta('artista-' + id, 'https://itunes.apple.com/lookup?id=' + id + '&entity=song&limit=200&country=' + PAIS);
      if (!lista) return { error: 'Apple no contesta' };
      resultados = resultados.concat(lista);
    }
    if (elegir(resultados, c).nota < 120) for (const id of ids) resultados = resultados.concat(porDiscos(id, c));
  } else {
    const termino = c.busca || (c.artista.replace(/\s*\([^)]*\)/g, '') + ' ' + sinExtras(c.titulo));
    const url = 'https://itunes.apple.com/search?term=' + encodeURIComponent(termino.replace(/\s+/g, ' ').trim()) +
      '&country=' + PAIS + '&media=music&entity=song&limit=30';
    const d = pedir(url);
    execFileSync('sleep', [String(PAUSA_MS / 1000)]);
    if (!d || !Array.isArray(d.results)) return { error: 'Apple no contesta' };
    resultados = d.results;
  }
  if (candidatas) {
    resultados.map((r, k) => ({ r, k, n: puntuar(r, c) })).filter(x => x.n > 0).sort((a, b) => b.n - a.n || a.k - b.k).slice(0, 10)
      .forEach(x => console.log('   ' + x.n + ' #' + x.k + ' ' + x.r.trackId + ' · ' + x.r.trackName + ' · ' + x.r.artistName + ' · ' + x.r.collectionName +
        ' (' + String(x.r.releaseDate || '').slice(0, 4) + ')' + (x.r.collectionArtistName ? ' [disco de ' + x.r.collectionArtistName + ']' : '')));
  }
  const { mejor, nota } = elegir(resultados, c);
  if (!mejor) return { error: 'sin coincidencias entre ' + resultados.length };
  return {
    ficha: { id: mejor.trackId, titulo: mejor.trackName, artista: mejor.artistName, disco: mejor.collectionName,
      anio: Number(String(mejor.releaseDate || '').slice(0, 4)) || null, explicita: mejor.trackExplicitness === 'explicit' || undefined },
    dudosa: nota < 130,
  };
}

function guardar(datos) {
  const orden = {};
  Object.keys(CANCIONES).forEach(k => { if (datos[k]) orden[k] = datos[k]; });
  fs.writeFileSync(RUTA, '{\n' + Object.entries(orden).map(([k, v]) => JSON.stringify(k) + ': ' + JSON.stringify(v)).join(',\n') + '\n}\n');
}

(async () => {
  const datos = fs.existsSync(RUTA) ? JSON.parse(fs.readFileSync(RUTA, 'utf8')) : {};
  Object.keys(datos).forEach(k => { if (datos[k].provisional || !CANCIONES[k]) delete datos[k]; });

  if (repasar) {
    const claves = Object.keys(datos);
    const sin = [];
    for (let i = 0; i < claves.length; i += 40) {
      const lote = claves.slice(i, i + 40);
      const d = pedir('https://itunes.apple.com/lookup?id=' + lote.map(k => datos[k].id).join(',') + '&country=' + PAIS);
      if (!d) { console.error('Apple no contesta'); process.exit(1); }
      const con = new Set(d.results.filter(r => r.previewUrl).map(r => r.trackId));
      lote.forEach(k => { if (!con.has(datos[k].id)) sin.push(k); });
      await dormir(PAUSA_MS);
    }
    console.log('pistas', claves.length, 'sin fragmento', sin.length, sin.join(' '));
    process.exit(sin.length ? 1 : 0);
  }

  const lista = Object.keys(CANCIONES).filter(k => pedidas.length ? pedidas.includes(k) : (todas || !datos[k]));
  const artistas = porArtista ? JSON.parse(fs.readFileSync(RUTA_ARTISTAS, 'utf8')) : null;
  const fallos = [];
  for (const k of lista) {
    const r = buscar(k, CANCIONES[k], artistas);
    if (r.error) {
      fallos.push(k);
      console.log('NO   ' + k + ' · ' + r.error);
    } else {
      if (!candidatas) datos[k] = r.ficha;
      console.log((r.dudosa ? 'DUDA ' : 'bien ') + k + ' · ' + r.ficha.titulo + ' · ' + r.ficha.artista + ' · ' + r.ficha.disco + ' (' + r.ficha.anio + ')' + (r.ficha.explicita ? ' [explícita]' : ''));
    }
    if (!candidatas) guardar(datos);
  }
  const repes = Object.values(datos).map(v => v.id).filter((id, i, v) => v.indexOf(id) !== i);
  console.log('buscadas', lista.length, 'sin encontrar', fallos.length, fallos.join(' '), '· con pista', Object.keys(datos).length, 'de', Object.keys(CANCIONES).length, repes.length ? '· PISTAS REPETIDAS ' + repes.join(' ') : '');
})();
