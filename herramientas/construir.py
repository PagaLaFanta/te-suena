"""Construye los datos y el audio de ¿Te suena? a partir del banco de preguntas y de los WAV de la voz.

Uso: python construir.py <questions.js> <textos.json> <carpeta_wav> <carpeta_del_juego> [--estricto]

Genera en la carpeta del juego:
  js/preguntas.js    categorías, melodías y preguntas (con el corte en bytes de su audio)
  js/frases.js       cortes en bytes de cada frase fija dentro de audio/frases.mp3
  audio/frases.mp3   todas las frases fijas seguidas
  audio/q/<id>.mp3   pregunta y respuesta de cada pregunta, seguidas
"""
import json, os, re, subprocess, sys, hashlib
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf

FUENTE, TEXTOS, WAV, SALIDA = sys.argv[1:5]
ESTRICTO = '--estricto' in sys.argv
CACHE = os.path.join(os.path.dirname(os.path.abspath(TEXTOS)), 'mp3')
OBJETIVO_DB = -21.0     # volumen medio de la voz
PICO_MAX = 0.89


def limpiar(x, sr):
    """Recorta silencios, iguala el volumen y suaviza los bordes."""
    if x.ndim > 1:
        x = x.mean(axis=1)
    x = x.astype(np.float32)
    v = int(sr * 0.01)
    n = len(x) // v
    if n < 5:
        return x
    energia = np.sqrt((x[:n * v].reshape(n, v) ** 2).mean(axis=1) + 1e-12)
    activas = np.where(energia > max(0.004, energia.max() * 0.03))[0]
    if not len(activas):
        return x
    a = max(0, activas[0] * v - int(0.05 * sr))
    b = min(len(x), (activas[-1] + 1) * v + int(0.14 * sr))
    y = x[a:b].copy()
    ganancia = 10 ** (OBJETIVO_DB / 20) / np.sqrt((energia[activas] ** 2).mean())
    pico = float(np.abs(y).max()) * ganancia
    if pico > PICO_MAX:
        ganancia *= PICO_MAX / pico
    y *= ganancia
    fi, fo = int(0.008 * sr), int(0.04 * sr)
    y[:fi] *= np.linspace(0, 1, fi, dtype=np.float32)
    y[-fo:] *= np.linspace(1, 0, fo, dtype=np.float32)
    return y


def a_mp3(clave):
    """Devuelve los bytes MP3 de un clip (o None si aún no existe su WAV)."""
    wav = os.path.join(WAV, clave + '.wav')
    if not os.path.exists(wav):
        return None
    sello = '%s-%d' % (clave, os.path.getmtime(wav) * 1000)
    destino = os.path.join(CACHE, hashlib.sha1(sello.encode()).hexdigest()[:16] + '.mp3')
    if not os.path.exists(destino):
        x, sr = sf.read(wav, dtype='float32')
        y = limpiar(x, sr)
        # Sin etiquetas ni cabecera Xing: solo tramas MP3, para poder unir clips y cortarlos por bytes.
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-',
                        '-ar', '24000', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '48k', '-write_xing', '0',
                        '-id3v2_version', '0', '-map_metadata', '-1', '-f', 'mp3', destino + '.tmp'],
                       input=y.tobytes(), check=True)
        os.replace(destino + '.tmp', destino)
    with open(destino, 'rb') as f:
        return f.read()


def comillas(s):
    return re.sub(r'"([^"]*)"', r'«\1»', s)


datos = json.loads(subprocess.run(
    ['node', '-e', "const m=require(process.argv[1]);process.stdout.write(JSON.stringify({q:m.QUESTIONS,m:m.MELODIES,c:m.CATEGORIAS,tf:Object.keys(m.PREGUNTA_FOTO),fotos:Object.keys(m.FOTOS)}))",
     os.path.abspath(FUENTE)], capture_output=True, text=True, check=True).stdout)
claves = [o['k'] for o in json.load(open(TEXTOS, encoding='utf-8'))]
# Las melodías se graban aparte (herramientas/musica/musica.py); aquí solo se comprueba que están.
grabadas = json.load(open(os.path.join(os.path.dirname(os.path.abspath(FUENTE)), 'musica', 'melodias.json'), encoding='utf-8'))
sin_grabar = [k for k in datos['m'] if k not in grabadas or not os.path.exists(os.path.join(SALIDA, 'audio', 'm', k + '.mp3'))]
os.makedirs(CACHE, exist_ok=True)
os.makedirs(os.path.join(SALIDA, 'audio', 'q'), exist_ok=True)
os.makedirs(os.path.join(SALIDA, 'js'), exist_ok=True)

with ThreadPoolExecutor(int(os.environ.get('HILOS', '4'))) as grupo:
    mp3 = dict(zip(claves, grupo.map(a_mp3, claves)))
faltan = [k for k, v in mp3.items() if v is None]

# Niveles (1, 2 o 3) de las fotos y de la música: herramientas/niveles.json, «id de la pregunta: nivel».
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'niveles.json'), encoding='utf-8') as f:
    NIVELES = json.load(f)
CON_NIVEL = ('fotos', 'musica', 'canciones', 'bandas')   # los temas que van por nivel
sin_nivel = []

# preguntas
preguntas, sin_audio = [], []
for cat in datos['c']:
    for q in datos['q'][cat['id']]:
        p = mp3.get('p/' + q['id']) or b''
        r = mp3.get('r/' + q['id']) or b''
        musical = q.get('clueTipo') == 'audio'
        cancion = q.get('clueTipo') == 'cancion'
        foto = q.get('clueTipo') == 'foto'
        if not r or (not p and not musical and not cancion and not foto):
            sin_audio.append(q['id'])
        with open(os.path.join(SALIDA, 'audio', 'q', q['id'] + '.mp3'), 'wb') as f:
            f.write(p + r)
        ficha = {'id': q['id'], 'c': q['categoria'], 'd': q['dificultad'],
                 'p': comillas(q['pregunta']), 'r': comillas(q['respuesta']).replace(' — ', ', de '), 's': len(p)}
        if musical:
            ficha['m'] = q['melodyId']
            assert q['melodyId'] in datos['m'], q['melodyId']
        if cancion:
            assert isinstance(q['appleId'], int) and q['appleId'] > 0, q['id']
            ficha['ap'] = q['appleId']
            if 'artista' in q:
                # Canciones: la respuesta escrita es «Título, de Artista»; el artista va también aparte.
                assert q['respuesta'].endswith(' — ' + q['artista']), q['id']
                ficha['ar'] = comillas(q['artista'])
                assert ficha['r'].endswith(', de ' + ficha['ar']), q['id']
            if q.get('tambien'):
                # Bandas sonoras: otras películas o series donde suena lo mismo (también valen).
                assert all(isinstance(x, str) and x for x in q['tambien']), q['id']
                ficha['tb'] = [comillas(x) for x in q['tambien']]
        if foto:
            # Fotos: el archivo de img/f (sin extensión), qué se pregunta y de quién es la foto.
            assert os.path.exists(os.path.join(SALIDA, 'img', 'f', q['foto'] + '.webp')), q['id']
            assert q['fotoTipo'] in datos['tf'] and len(q['credito']) == 3 and all(q['credito']), q['id']
            ficha['f'] = q['foto']
            ficha['ft'] = q['fotoTipo']
            ficha['fc'] = q['credito']
        if q['categoria'] in CON_NIVEL:
            # Las fotos y la música se eligen por nivel y no por la dificultad (ver «Nivel» en js/juego.js).
            if NIVELES.get(q['id']) in (1, 2, 3):
                ficha['n'] = NIVELES[q['id']]
            else:
                sin_nivel.append(q['id'])
        preguntas.append(ficha)
assert len({q['id'] for q in preguntas}) == len(preguntas), 'ids repetidos'

# frases fijas
frases, cursor, trozos = {}, 0, []
for k in claves:
    if k.startswith('f/') and mp3[k]:
        frases[k[2:]] = [cursor, cursor + len(mp3[k])]
        cursor += len(mp3[k])
        trozos.append(mp3[k])
with open(os.path.join(SALIDA, 'audio', 'frases.mp3'), 'wb') as f:
    f.write(b''.join(trozos))

def js(v):
    return json.dumps(v, ensure_ascii=False, separators=(',', ':'))

with open(os.path.join(SALIDA, 'js', 'preguntas.js'), 'w', encoding='utf-8') as f:
    f.write('// Banco de preguntas de ¿Te suena? Archivo generado por construir.py: no editar a mano.\n')
    f.write('// p: pregunta, r: respuesta, c: categoría, d: dificultad, m: melodía,\n')
    f.write('// ap: canción o banda sonora (número de la pista en el catálogo de Apple Music; ver js/canciones.js),\n')
    f.write('// ar: artista de la canción (a veces se pregunta quién la canta),\n')
    f.write('// tb: otras películas o series donde suena la misma música (también valen como respuesta),\n')
    f.write('// f: foto (img/f/<f>.webp; ver js/fotos.js), ft: qué se pregunta de ella, fc: [autor, licencia, página de la foto],\n')
    f.write('// n: nivel de las fotos y de la música (1, las que reconoce casi todo el mundo; 2, medias; 3, difíciles),\n')
    f.write('// s: byte donde acaba la pregunta y empieza la respuesta en audio/q/<id>.mp3\n')
    f.write('window.TS_CATEGORIAS = [\n' + ',\n'.join('  ' + js({'id': c['id'], 'nombre': c['nombre'], 'color': c['color']}) for c in datos['c']) + '\n];\n')
    f.write('window.TS_MELODIAS = {\n' + ',\n'.join('  %s: %s' % (js(k), js(dict(grabadas[k], id=k))) for k in datos['m'] if k in grabadas) + '\n};\n')
    f.write('window.TS_PREGUNTAS = [\n' + ',\n'.join('  ' + js(q) for q in preguntas) + '\n];\n')
with open(os.path.join(SALIDA, 'js', 'frases.js'), 'w', encoding='utf-8') as f:
    f.write('// Cortes en bytes de cada frase fija dentro de audio/frases.mp3. Generado por construir.py.\n')
    f.write('window.TS_FRASES = {\n' + ',\n'.join('  %s: %s' % (js(k), js(v)) for k, v in frases.items()) + '\n};\n')

total = sum(len(v) for v in mp3.values() if v)
print('preguntas', len(preguntas), 'frases', len(frases), 'audio %.1f MB' % (total / 1e6), 'faltan', len(faltan), 'preguntas sin audio', len(sin_audio), 'melodías sin grabar', len(sin_grabar))
# Fotos de la lista que no han entrado: les falta la ficha (fotos.py no las ha bajado o no sirven).
con_foto = {q['id'] for q in preguntas if q.get('f')}
sin_foto = [k for k in datos['fotos'] if 'fotos_' + k not in con_foto]
if sin_foto:
    print('fotos de la lista sin bajar:', len(sin_foto), sin_foto[:10])
if sin_nivel:
    print('fotos o música sin nivel en niveles.json:', len(sin_nivel), sin_nivel[:10])
if ESTRICTO and (faltan or sin_audio or sin_grabar or sin_foto or sin_nivel):
    sys.exit('Faltan clips, fotos o niveles: %s' % ((faltan + sin_grabar + sin_foto + sin_nivel)[:10],))
