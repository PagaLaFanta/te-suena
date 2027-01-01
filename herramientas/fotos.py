"""Baja de Wikimedia Commons las fotos del tema «Fotos» y apunta de quién es cada una.

Uso: python fotos.py <questions.js> <carpeta del juego> [--todas] [--repasar] [--creditos] [--apuntes=<archivo>] [clave ...]

Por cada foto de FOTOS (questions.js) que aún no tenga ficha en fotos.json —o las que se
nombren, o todas con --todas— pregunta a Commons por el archivo («commons»), comprueba que su
licencia sirve, baja una copia, la recorta si se pide («recorte»), la reduce a LADO píxeles de
lado mayor y la guarda en img/f/<archivo>.webp. El nombre del archivo sale de la clave, pero no
dice qué es la foto. Quita las fotos que ya no estén en la lista y escribe img/CREDITOS.md
(con --creditos, solo eso). Las que no sirven (licencia, archivo que no está…) se dicen al final
y se quedan sin ficha: el juego no las lleva. Necesita Pillow.

La licencia que cuenta es la de la foto. De la foto de un edificio o de una escultura antiguos,
Commons contesta a veces «dominio público» por lo fotografiado; por eso, de las que da por
libres del todo se miran además las plantillas de licencia de su página, y si la foto tiene una
Creative Commons, se apunta esa.

Va despacio a propósito: Commons limita a los programas. Los datos se piden de 40 en 40 fotos
por consulta, y cuando Commons dice que son demasiadas peticiones se espera lo que pida. Con
--apuntes=<archivo> guarda ahí lo que Commons va contestando y no lo vuelve a preguntar: viene
bien si hay que repetir una tanda larga que se quedó a medias. Con --repasar vuelve a mirar en
Commons el autor y la licencia de las fotos que ya están bajadas, sin bajarlas otra vez.
"""
import hashlib, html, io, json, os, re, subprocess, sys, time, urllib.error, urllib.parse, urllib.request
from PIL import Image, ImageOps

API = 'https://commons.wikimedia.org/w/api.php'
PAGINA = 'https://commons.wikimedia.org/wiki/File:'
# Commons pide a los programas que digan quiénes son y dónde encontrarlos.
AGENTE = 'te-suena-fotos/1.0 (https://github.com/PagaLaFanta/te-suena) python-urllib'
LADO = 900       # lado mayor de la foto guardada
ANCHOS = (960, 1280, 1920, 500)   # anchos de copia que Commons suele tener hechos, por orden de preferencia
CALIDAD = 80
PAUSA = 2.0      # segundos entre peticiones
# Plantillas de licencia que puede llevar la página de una foto (además de lo que diga la ficha).
PLANTILLAS = ['Cc-by%s-%s%s' % (sa, v, pais) for sa in ('-sa', '') for v in ('4.0', '3.0', '2.5', '2.0', '1.0') for pais in ('',)] + [
    'Cc-by-sa-3.0-de', 'Cc-by-sa-3.0-at', 'Cc-by-sa-3.0-nl', 'Cc-by-sa-3.0-es', 'Cc-by-sa-3.0-fr', 'Cc-by-sa-3.0-us', 'Cc-by-sa-3.0-igo',
    'Cc-by-sa-2.0-de', 'Cc-by-sa-2.0-fr', 'Cc-by-sa-2.0-uk', 'Cc-by-sa-2.5-es', 'Cc-by-sa-2.5-it', 'Cc-by-3.0-de', 'Cc-by-3.0-us', 'Cc-by-2.0-de',
    'Cc-by-sa-3.0-migrated', 'Cc-by-sa-3.0,2.5,2.0,1.0', 'Cc-by-sa-4.0,3.0,2.5,2.0,1.0', 'Cc-by-sa-2.5,2.0,1.0', 'GFDL', 'FAL']

args = sys.argv[1:]
TODAS = '--todas' in args
SOLO_CREDITOS = '--creditos' in args
REPASAR = '--repasar' in args
APUNTES = next((a.split('=', 1)[1] for a in args if a.startswith('--apuntes=')), None)
args = [a for a in args if not a.startswith('--')]
FUENTE, JUEGO, pedidas = os.path.abspath(args[0]), os.path.abspath(args[1]), args[2:]
FICHAS = os.path.join(os.path.dirname(FUENTE), 'fotos.json')
CARPETA = os.path.join(JUEGO, 'img', 'f')

FOTOS = json.loads(subprocess.run(
    ['node', '-e', "const m=require(process.argv[1]);process.stdout.write(JSON.stringify(m.FOTOS))", FUENTE],
    capture_output=True, text=True, check=True).stdout)
fichas = json.load(open(FICHAS, encoding='utf-8')) if os.path.exists(FICHAS) else {}
os.makedirs(CARPETA, exist_ok=True)


class NoSirve(Exception):
    pass


def pedir(url, binario=False, intentos=8, margen=2):
    for intento in range(intentos):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': AGENTE}), timeout=60) as r:
                datos = r.read()
            time.sleep(PAUSA)
            return datos if binario else datos.decode('utf-8', 'replace')
        except urllib.error.HTTPError as e:
            # 429: demasiadas peticiones; se espera lo que pida (y un poco más cada vez), salvo que
            # pida esperar mucho: entonces no se insiste.
            pide = e.headers.get('retry-after') or ''
            if (e.code != 429 and e.code < 500) or intento == intentos - 1 or (pide.isdigit() and int(pide) > 90):
                raise
            time.sleep((int(pide) if pide.isdigit() else 10) + margen + min(intento, 5) * margen)
        except Exception:  # la red falla a ratos: se insiste un poco
            if intento == intentos - 1:
                raise
            time.sleep(5 * (intento + 1))


def texto_limpio(s):
    s = re.sub(r'<(style|script)[^>]*>.*?</\1>', ' ', s or '', flags=re.S)
    s = html.unescape(re.sub(r'<[^>]+>', ' ', s))
    return re.sub(r'\s+', ' ', s).strip()


def dato(meta, campo):
    return (meta.get(campo) or {}).get('value') or ''


def autor_de(meta):
    """El autor, del campo «Artist» de la ficha."""
    celda = dato(meta, 'Artist')
    # (las fichas de artistas llevan el nombre aparte, antes de fechas y biografía)
    n = re.search(r'id="creator"[^>]*>(.*?)</(?:span|bdi|a)>', celda, re.S)
    return pulir(texto_limpio(n.group(1) if n else celda))


def pulir(a):
    """El nombre del autor, sin adornos: fuera direcciones web, espacios sueltos y coletillas."""
    a = re.sub(r'https?://[^\s)]+|\bwww\.[^\s)]+', '', a)
    a = re.sub(r'^[^:]{1,90}\.(?:jpe?g|png|tiff?|gif)\s*:\s*', '', a, flags=re.I)     # «Foto_original.jpg: Fulano…»
    a = re.split(r'\s*\b(?:derivative work|reproduction number|uploaded by|restored by|color composite by)\b', a, flags=re.I)[0]
    a = re.sub(r'^(?:photo|foto|original file)(?: by)?\s*:?\s+', '', a, flags=re.I)
    a = re.sub(r'^(User|Usuario|Benutzer|Utilisateur):', '', a).strip()
    a = re.sub(r'\s*\((talk|discusión)[^)]*\)', '', a)
    a = re.sub(r'\s*\[\s*\d+\s*\]', '', a)                                          # llamadas a notas
    a = re.sub(r'\s*\((?:active\s+)?(?:c\.\s*)?\d{4}\s*[–-]\s*(?:c\.\s*)?\d{4}\)', '', a)   # (1916-2002)
    a = re.sub(r'\s*\((?:original photo|per|see|via)?\s*\)', '', a, flags=re.I)
    a = re.sub(r'\s+from\s+[A-ZÁÉÍÓÚ][^;]*$', '', a)                           # «… from Glasgow, UK»
    a = re.sub(r'\(\s+', '(', a)
    a = re.sub(r'\s+([,;:.)])', r'\1', a)
    a = re.sub(r'\s+', ' ', a).strip(' ,;:-·|/&')
    a = re.sub(r'^Attributed to ', 'Atribuido a ', a)
    a = re.sub(r'^Workshop of ', 'Taller de ', a)
    m = re.fullmatch(r'([^,]+), ([^,]+), \d{4}-\d{4}\.?', a)                  # «Apellido, Nombre, 1880-1964.»
    if m:
        a = m.group(2) + ' ' + m.group(1)
    a = re.sub(r'^(?:unknown author\s*)+$', '', a, flags=re.I)
    if not a or a.lower() in ('unknown', 'unknown author', 'unknown photographer', 'not credited', 'anonymous', 'anónimo', 'desconocido'):
        return 'autor desconocido'
    return a if len(a) <= 70 else a[:69].rstrip(' ,;:') + '…'


def licencia_de(x):
    """La licencia con la que se puede usar la foto, o None si no sirve para el juego: valen el
    dominio público, CC0 y las Creative Commons que solo piden citar al autor (y compartir igual)."""
    meta = x.get('extmetadata') or {}
    corta = texto_limpio(dato(meta, 'LicenseShortName')).replace('CC-BY', 'CC BY')
    b = corta.lower()
    if not b or 'fair' in b or re.search(r'\bn[cd]\b', b):
        return None
    if re.match(r'cc by(-sa)? \d', b):
        return corta
    # Ojo: de la foto de un edificio o de una escultura antiguos, Commons contesta a veces
    # «dominio público» por lo fotografiado, aunque la foto tenga su autor y su licencia. Esa es
    # la que vale, y se ve en las plantillas de licencia de su página.
    suyas = [re.match(r'Template:Cc-by(-sa)?-(\d\.\d)', t) for t in x.get('plantillas') or []]
    suyas = sorted({'CC BY%s %s' % ((m.group(1) or '').upper(), m.group(2)) for m in suyas if m}, key=lambda t: (t[:8] == 'CC BY-SA', t))
    if suyas:
        return suyas[-1] if all(t[:8] == 'CC BY-SA' for t in suyas) else [t for t in suyas if t[:8] != 'CC BY-SA'][-1]
    if any(t in ('Template:GFDL', 'Template:FAL') for t in x.get('plantillas') or []):
        return None
    if b.startswith('cc0'):
        return 'CC0'
    if b.startswith('public domain') or b.startswith('pd') or b in ('no restrictions', 'pdm'):
        return 'dominio público'
    if b in ('attribution', 'copyrighted free use'):
        return 'uso libre citando al autor'
    return None


def fichas_de_commons(nombres):
    """Lo que Commons sabe de cada archivo: dónde está, su tamaño, su licencia y su autor."""
    datos = json.load(open(APUNTES, encoding='utf-8')) if APUNTES and os.path.exists(APUNTES) else {}
    faltan = [n for n in nombres if n not in datos]
    for i in range(0, len(faltan), 40):
        lote = faltan[i:i + 40]
        r = json.loads(pedir(API + '?' + urllib.parse.urlencode({
            'action': 'query', 'format': 'json', 'formatversion': 2, 'redirects': 1, 'prop': 'imageinfo',
            'iiprop': 'url|size|extmetadata', 'iiextmetadatafilter': 'LicenseShortName|Artist|Categories',
            'titles': '|'.join('File:' + n for n in lote)}), intentos=60, margen=1))
        q = r.get('query') or {}
        alias = {}
        for n in (q.get('normalized') or []) + (q.get('redirects') or []):
            alias[n['from']] = n['to']
        pags = {x['title']: x for x in q.get('pages') or []}
        for n in lote:
            t = 'File:' + n
            for _ in range(3):
                t = alias.get(t, t)
            x = pags.get(t)
            datos[n] = x['imageinfo'][0] if x and x.get('imageinfo') else None
        apuntar(datos)
        print('datos de Commons: %d de %d' % (min(i + 40, len(faltan)), len(faltan)), flush=True)
    libres = [n for n in nombres if datos.get(n) and 'plantillas' not in datos[n]
              and re.match(r'public domain|pd|cc0|no restrictions', texto_limpio(dato(datos[n].get('extmetadata') or {}, 'LicenseShortName')).lower())]
    for i in range(0, len(libres), 40):
        lote = libres[i:i + 40]
        mas, halladas = {}, {}
        while True:
            r = json.loads(pedir(API + '?' + urllib.parse.urlencode(dict({
                'action': 'query', 'format': 'json', 'formatversion': 2, 'redirects': 1, 'prop': 'templates',
                'tlnamespace': 10, 'tllimit': 'max', 'tltemplates': '|'.join('Template:' + t for t in PLANTILLAS),
                'titles': '|'.join('File:' + n for n in lote)}, **mas)), intentos=60, margen=1))
            q = r.get('query') or {}
            alias = {}
            for n in (q.get('normalized') or []) + (q.get('redirects') or []):
                alias[n['from']] = n['to']
            for pag in q.get('pages') or []:
                halladas.setdefault(pag['title'], []).extend(t['title'] for t in pag.get('templates') or [])
            if 'continue' not in r:
                break
            mas = r['continue']
        for n in lote:
            t = 'File:' + n
            for _ in range(3):
                t = alias.get(t, t)
            datos[n]['plantillas'] = sorted(halladas.get(t, []))
        apuntar(datos)
        print('licencias propias de las fotos: %d de %d' % (min(i + 40, len(libres)), len(libres)), flush=True)
    return datos


def apuntar(datos):
    if APUNTES:
        with open(APUNTES, 'w', encoding='utf-8') as f:
            json.dump(datos, f, ensure_ascii=False)


def archivo_de(clave):
    return hashlib.sha1(('foto/' + clave).encode()).hexdigest()[:10]


def copias(original, ancho0):
    """Las direcciones de donde bajar la foto, por orden: el original si es pequeño; si no, las
    copias reducidas que Commons suele tener hechas. Los originales grandes no se bajan: Commons
    pide a los programas que no lo hagan."""
    corriente = re.search(r'\.(jpe?g|png|webp|gif)$', original, re.I)
    m = re.match(r'(https://upload\.wikimedia\.org/wikipedia/commons)/(\w/\w\w)/([^/]+)$', original)
    if not m:
        raise NoSirve('no entiendo dónde está el archivo')
    raiz, carpeta, nombre = m.groups()
    ext = nombre.rsplit('.', 1)[-1].lower()
    if ext not in ('jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'tif', 'tiff'):
        raise NoSirve('no es una imagen corriente (.%s)' % ext)
    antes = 'lossy-page1-' if ext in ('tif', 'tiff') else ''
    cola = {'svg': '.png', 'tif': '.jpg', 'tiff': '.jpg'}.get(ext, '')
    copia = lambda a: '%s/thumb/%s/%s/%s%dpx-%s%s' % (raiz, carpeta, nombre, antes, a, nombre, cola)
    lista = [copia(a) for a in ANCHOS[:2] if a < ancho0]
    if corriente and ancho0 <= 1600:
        lista.append(original)
    return lista + [copia(a) for a in ANCHOS[2:] if a < ancho0]


def bajar(clave, x):
    f = FOTOS[clave]
    if x is None:
        raise NoSirve('en Commons no hay «%s»' % f['commons'])
    meta = x.get('extmetadata') or {}
    licencia = licencia_de(x)
    if not licencia:
        raise NoSirve('licencia que no sirve o no se entiende: «%s»' % texto_limpio(dato(meta, 'LicenseShortName')))
    ancho0, alto0 = x['width'], x['height']
    datos = None
    for url in copias(x['url'].split('?')[0], ancho0):
        try:
            datos = pedir(url, binario=True, intentos=3)
            break
        except urllib.error.HTTPError:
            time.sleep(PAUSA)   # esa copia no la da: se prueba con la siguiente
    if datos is None:
        raise NoSirve('Commons no deja bajar «%s» ahora' % f['commons'])
    im = Image.open(io.BytesIO(datos))
    im = ImageOps.exif_transpose(im)
    if im.mode not in ('RGB', 'L'):
        fondo = Image.new('RGB', im.size, (255, 255, 255))
        fondo.paste(im.convert('RGBA'), mask=im.convert('RGBA').split()[3])
        im = fondo
    im = im.convert('RGB')
    cambios = []
    if f.get('recorte'):
        a, b, c, d = f['recorte']
        im = im.crop((round(a * im.width), round(b * im.height), round(c * im.width), round(d * im.height)))
        cambios.append('recortada')
    if max(im.size) > LADO:
        k = LADO / max(im.size)
        im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    if (im.width, im.height) != (ancho0, alto0):
        cambios.append('reducida')
    archivo = archivo_de(clave)
    destino = os.path.join(CARPETA, archivo + '.webp')
    im.save(destino, 'WEBP', quality=CALIDAD, method=6)
    ficha = {
        'archivo': archivo, 'commons': f['commons'],
        'autor': f.get('autor') or autor_de(meta), 'licencia': licencia,
        'pagina': x.get('descriptionurl') or PAGINA + urllib.parse.quote(f['commons'].replace(' ', '_')),
        'ancho': im.width, 'alto': im.height, 'bytes': os.path.getsize(destino),
        'original': [ancho0, alto0], 'cambios': ' y '.join(cambios) or 'ninguno',
    }
    if f.get('recorte'):
        ficha['recorte'] = f['recorte']
    return ficha


def creditos():
    lineas = [
        '# Créditos de las fotos',
        '',
        'Las fotos del tema «Fotos» vienen de [Wikimedia Commons](https://commons.wikimedia.org/). Cada una',
        'es de su autor y se usa con la licencia que se indica; en el juego, el autor y la licencia se',
        'enseñan con la respuesta, con un enlace a la página de la foto. Las copias de esta carpeta',
        'están reducidas (y alguna, recortada): quien quiera reutilizarlas debe seguir la licencia de',
        'cada foto, que se explica en su página.',
        '',
        '| Foto | Autor | Licencia | Cambios | Archivo |',
        '| --- | --- | --- | --- | --- |',
    ]
    barra = lambda s: s.replace('|', '\\|')
    for clave in sorted(fichas, key=lambda k: FOTOS[k]['es'].lower()):
        x = fichas[clave]
        lineas.append('| [%s](%s) | %s | %s | %s | `f/%s.webp` |' % (
            barra(FOTOS[clave]['es']), x['pagina'], barra(x['autor']), x['licencia'], x['cambios'], x['archivo']))
    with open(os.path.join(JUEGO, 'img', 'CREDITOS.md'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(lineas) + '\n')


def guardar():
    with open(FICHAS, 'w', encoding='utf-8') as f:
        json.dump({k: fichas[k] for k in FOTOS if k in fichas}, f, ensure_ascii=False, indent=1)
        f.write('\n')


for x in fichas.values():
    x['autor'] = pulir(x['autor'])
desconocidas = [c for c in pedidas if c not in FOTOS]
if desconocidas:
    raise SystemExit('No están en FOTOS: %s' % desconocidas)
# Lo que ya no está en la lista, fuera.
for clave in [k for k in fichas if k not in FOTOS]:
    viejo = os.path.join(CARPETA, fichas[clave]['archivo'] + '.webp')
    if os.path.exists(viejo):
        os.remove(viejo)
    del fichas[clave]
    print('quitada', clave)

fallos = []
if REPASAR:
    sabido = fichas_de_commons(sorted({x['commons'] for x in fichas.values()}))
    for clave, x in fichas.items():
        meta = (sabido.get(x['commons']) or {}).get('extmetadata') or {}
        licencia, autor = licencia_de(sabido.get(x['commons']) or {}), FOTOS[clave].get('autor') or autor_de(meta)
        if not licencia:
            fallos.append('%s: licencia que no sirve o no se entiende: «%s»' % (clave, texto_limpio(dato(meta, 'LicenseShortName'))))
        elif (licencia, autor) != (x['licencia'], x['autor']):
            print('%s · %s · %s  (antes: %s · %s)' % (clave, autor, licencia, x['autor'], x['licencia']))
            x['licencia'], x['autor'] = licencia, autor
elif not SOLO_CREDITOS:
    def al_dia(c):
        x = fichas.get(c)
        return bool(x) and x.get('commons') == FOTOS[c]['commons'] and x.get('recorte') == FOTOS[c].get('recorte') \
            and (not FOTOS[c].get('autor') or x.get('autor') == FOTOS[c]['autor']) \
            and os.path.exists(os.path.join(CARPETA, x['archivo'] + '.webp'))
    tocan = pedidas or [c for c in FOTOS if TODAS or not al_dia(c)]
    sabido = fichas_de_commons(sorted({FOTOS[c]['commons'] for c in tocan}))
    for n, clave in enumerate(tocan):
        try:
            x = fichas[clave] = bajar(clave, sabido[FOTOS[clave]['commons']])
            print('%d/%d %s · %s · %s · %dx%d · %d KB' % (n + 1, len(tocan), clave, x['autor'][:40], x['licencia'], x['ancho'], x['alto'], x['bytes'] // 1024), flush=True)
        except NoSirve as e:
            viejo = os.path.join(CARPETA, archivo_de(clave) + '.webp')
            if clave in fichas:
                del fichas[clave]
            if os.path.exists(viejo):
                os.remove(viejo)
            fallos.append('%s: %s' % (clave, e))
            print('%d/%d %s · NO SIRVE · %s' % (n + 1, len(tocan), clave, e), flush=True)
            guardar()
        if n % 5 == 4:
            guardar()
guardar()
creditos()
total = sum(x['bytes'] for x in fichas.values())
print('fotos', len(fichas), 'de', len(FOTOS), '· %.1f MB' % (total / 1e6))
if fallos:
    print('\nSin foto (%d):\n  %s' % (len(fallos), '\n  '.join(fallos)))
    sys.exit(1)
