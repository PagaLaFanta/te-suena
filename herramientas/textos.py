"""Añade a textos.json lo que tiene que decir la voz en las preguntas que aún no lo tienen.

Uso: python textos.py <questions.js> <textos.json>      (necesita el paquete num2words)

Cada pregunta da dos textos: p/<id> (la pregunta) y r/<id> (la respuesta). Los que ya están en
textos.json no se tocan, para no tener que volver a grabar su audio. Para decidir cómo se
pronuncia algo (siglas, números romanos, nombres extranjeros) se usan los campos opcionales
«voz» y «vozR» de la pregunta en questions.js.
"""
import json, os, re, subprocess, sys
from num2words import num2words

FUENTE, TEXTOS = os.path.abspath(sys.argv[1]), sys.argv[2]
preguntas = json.loads(subprocess.run(
    ['node', '-e', "const m=require(process.argv[1]);process.stdout.write(JSON.stringify(Object.values(m.QUESTIONS).flat()))", FUENTE],
    capture_output=True, text=True, check=True).stdout)
textos = json.load(open(TEXTOS, encoding='utf-8'))
hechas = {o['k'] for o in textos}


def numeros(s):
    s = re.sub(r'(?<=\d)[.](?=\d{3})', '', s)
    return re.sub(r'\d+', lambda m: num2words(int(m[0]), lang='es'), s)


def limpiar(s):
    s = re.sub(r'\s*\(([^)]*)\)', r', \1', s)
    return re.sub(r'\s+', ' ', numeros(s)).strip()


def pregunta(q):
    t = q.get('voz') or limpiar(q['pregunta'])
    m = re.fullmatch(r'"([^"]*)"', t)
    t = m[1] if m else t
    t = t.replace('«', '').replace('»', '')
    return t if t[-1] in '.?!…' else t + '.'


def respuesta(q):
    r = (q.get('vozR') or limpiar(q['respuesta'])).rstrip('.')
    return 'La respuesta era: ' + r + ('' if r[-1] in '?!' else '.')


nuevos = []
for q in preguntas:
    if q['clueTipo'] == 'texto' and 'p/' + q['id'] not in hechas:
        nuevos.append({'k': 'p/' + q['id'], 't': pregunta(q)})
    if 'r/' + q['id'] not in hechas:
        nuevos.append({'k': 'r/' + q['id'], 't': respuesta(q)})
con_cifras = [o for o in nuevos if re.search(r'\d', o['t'])]
assert not con_cifras, con_cifras
# Las frases fijas (f/...) van al final: las preguntas nuevas se meten antes.
corte = next((i for i, o in enumerate(textos) if o['k'].startswith('f/')), len(textos))
textos[corte:corte] = nuevos
json.dump(textos, open(TEXTOS, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print('añadidos', len(nuevos), 'total', len(textos), 'caracteres nuevos', sum(len(o['t']) for o in nuevos))
