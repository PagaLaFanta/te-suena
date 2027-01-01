"""Junta las fotos del tema «Fotos» en láminas: varias fotos puestas una al lado de otra en una
sola imagen. Lo usa empaquetar.js para la versión agrupada (sitios con tope de archivos).

Uso: python laminas.py <carpeta de fotos> <carpeta de salida>     (necesita Pillow)

Por la entrada recibe, en JSON, los grupos de fotos (listas de nombres de archivo sin «.webp»):
cada grupo da una lámina, <n>.webp. Por la salida devuelve, en JSON, dónde ha quedado cada foto:
archivo -> [lámina, x, y, ancho, alto]. Las fotos no se tocan ni se reducen; entre una y otra
queda un margen relleno con el borde de la foto, para que al comprimir no se manchen entre sí.
"""
import json, os, sys
from PIL import Image

ORIGEN, DESTINO = sys.argv[1], sys.argv[2]
ANCHO = 2760     # ancho máximo de una lámina, en píxeles
MARGEN = 8       # alrededor de cada foto
CALIDAD = 88     # de la lámina (las fotos ya vienen comprimidas: que no pierdan más)

grupos, sitios = json.load(sys.stdin), {}
for n, grupo in enumerate(grupos):
    fotos = [(f, Image.open(os.path.join(ORIGEN, f + '.webp')).convert('RGB')) for f in grupo]
    # Por filas, de la más alta a la más baja, para que las filas queden parejas.
    fotos.sort(key=lambda x: (-x[1].height, x[0]))
    x = y = fila = ancho = 0
    puestas = []
    for f, im in fotos:
        w, h = im.width + 2 * MARGEN, im.height + 2 * MARGEN
        if x and x + w > ANCHO:
            x, y, fila = 0, y + fila, 0
        puestas.append((f, im, x, y))
        x, fila, ancho = x + w, max(fila, h), max(ancho, x + w)
    lamina = Image.new('RGB', (ancho, y + fila), (0, 0, 0))
    for f, im, a, b in puestas:
        # (debajo, la foto estirada hasta el margen; encima, la foto tal cual)
        lamina.paste(im.resize((im.width + 2 * MARGEN, im.height + 2 * MARGEN), Image.BILINEAR), (a, b))
        lamina.paste(im, (a + MARGEN, b + MARGEN))
        sitios[f] = [n, a + MARGEN, b + MARGEN, im.width, im.height]
    lamina.save(os.path.join(DESTINO, '%d.webp' % n), 'WEBP', quality=CALIDAD, method=6)
json.dump(sitios, sys.stdout)
