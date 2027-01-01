// Prepara una copia del juego con la voz agrupada: varias preguntas por archivo.
//
// Uso: node empaquetar.js <carpeta del juego> <carpeta de salida> [preguntas por archivo = 4]
//
// Hace falta donde hay un tope de archivos (la versión que vive dentro de Claude admite 512).
// La copia lleva audio/k/<n>.mp3 en lugar de audio/q/<id>.mp3, y en js/preguntas.js cada
// pregunta gana el campo "k": [número de paquete, primer byte, longitud]. Lo demás es igual.
const fs = require('fs');
const path = require('path');

const [origen, destino] = process.argv.slice(2, 4).map(p => path.resolve(p));
const porPaquete = Number(process.argv[4] || 4);
if (!origen || !destino || !(porPaquete >= 1)) { console.error('Uso: node empaquetar.js <juego> <salida> [n]'); process.exit(2); }

global.window = {};
require(path.join(origen, 'js', 'preguntas.js'));
const { TS_MELODIAS } = global.window;
// Las canciones se quedan fuera: suenan desde los servidores de Apple Music, y una página
// que vive dentro de Claude no puede pedirles nada.
const TS_PREGUNTAS = global.window.TS_PREGUNTAS.filter(q => !q.ap);
const TS_CATEGORIAS = global.window.TS_CATEGORIAS.filter(c => TS_PREGUNTAS.some(q => q.c === c.id));

fs.rmSync(destino, { recursive: true, force: true });
const copiar = rel => {
  const a = path.join(destino, rel);
  fs.mkdirSync(path.dirname(a), { recursive: true });
  fs.copyFileSync(path.join(origen, rel), a);
};
const listar = rel => fs.readdirSync(path.join(origen, rel)).map(f => rel + '/' + f);
copiar('audio/frases.mp3');
// (y la página, sin el guion de las canciones)
const pagina = fs.readFileSync(path.join(origen, 'index.html'), 'utf8');
const sinCanciones = pagina.replace('<script src="js/canciones.js"></script>\n', '');
if (sinCanciones === pagina) { console.error('No encuentro el guion de las canciones en index.html'); process.exit(1); }
fs.mkdirSync(destino, { recursive: true });
fs.writeFileSync(path.join(destino, 'index.html'), sinCanciones);
['css', 'audio/m', 'audio/x'].forEach(d => listar(d).forEach(copiar));
listar('js').filter(f => f !== 'js/preguntas.js' && f !== 'js/canciones.js').forEach(copiar);

fs.mkdirSync(path.join(destino, 'audio', 'k'), { recursive: true });
let paquetes = 0;
for (let i = 0; i < TS_PREGUNTAS.length; i += porPaquete) {
  const trozos = [];
  let cursor = 0;
  for (const q of TS_PREGUNTAS.slice(i, i + porPaquete)) {
    const b = fs.readFileSync(path.join(origen, 'audio', 'q', q.id + '.mp3'));
    q.k = [paquetes, cursor, b.length];
    cursor += b.length;
    trozos.push(b);
  }
  fs.writeFileSync(path.join(destino, 'audio', 'k', paquetes + '.mp3'), Buffer.concat(trozos));
  paquetes++;
}

const lineas = lista => '[\n' + lista.map(x => '  ' + JSON.stringify(x)).join(',\n') + '\n]';
fs.writeFileSync(path.join(destino, 'js', 'preguntas.js'),
  '// Banco de preguntas de ¿Te suena? con la voz agrupada. Archivo generado por empaquetar.js: no editar a mano.\n' +
  '// k: [paquete, primer byte, longitud] de la pregunta dentro de audio/k/<paquete>.mp3\n' +
  'window.TS_CATEGORIAS = ' + lineas(TS_CATEGORIAS) + ';\n' +
  'window.TS_MELODIAS = ' + JSON.stringify(TS_MELODIAS) + ';\n' +
  'window.TS_PREGUNTAS = ' + lineas(TS_PREGUNTAS) + ';\n');

const todos = [];
(function andar(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) f.isDirectory() ? andar(path.join(d, f.name)) : todos.push(path.join(d, f.name)); })(destino);
console.log('preguntas', TS_PREGUNTAS.length, 'paquetes', paquetes, 'archivos', todos.length,
  'MB', (todos.reduce((a, f) => a + fs.statSync(f).size, 0) / 1e6).toFixed(1));
