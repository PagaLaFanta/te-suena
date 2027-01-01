"""Graba las melodías de ¿Te suena? con instrumentos reales a partir de partituras.

  python musica.py ver <completo.mid> <de> <a>     enseña las notas de un tramo (para elegir el recorte)
  python musica.py recortar <dir de MIDI completos> [id ...]
        -> herramientas/musica/mid/<id>.mid  (el fragmento, ya instrumentado y con su tempo)
  python musica.py componer [id ...]
        -> herramientas/musica/mid/inst_<id>.mid  (las frases de «¿Qué instrumento suena?», de instrumentos.py)
  python musica.py componer_efectos [id ...]
        -> herramientas/musica/mid/x_<id>.mid  (la tensión de la cuenta atrás y el redoble, de efectos.py)
  python musica.py grabar <dir del juego> [id ...]
        -> <juego>/audio/m/<id>.mp3 y herramientas/musica/melodias.json
           (las sintonías y efectos, que aquí se llaman x_<nombre>, van a <juego>/audio/x/<nombre>.mp3)

Los MIDI completos salen de compilar con LilyPond las partituras libres que se citan en
FUENTES.md. «recortar» solo hace falta para cambiar un fragmento: los recortes ya están en
mid/. «grabar» necesita fluidsynth, el banco de sonidos FluidR3_GM.sf2 y ffmpeg.
Paquetes de Python: mido, numpy, soundfile.
"""
import json, os, subprocess, sys, tempfile
import mido

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from obras import OBRAS  # noqa: E402
from instrumentos import INSTRUMENTOS  # noqa: E402
from efectos import EFECTOS  # noqa: E402

# Los instrumentos se graban como las obras, con el nombre inst_<id>.
for _k, _v in INSTRUMENTOS.items():
    OBRAS['inst_' + _k] = dict({x: _v[x] for x in ('sala', 'reverb', 'nivel', 'fundido') if x in _v}, instrumento=True)
# Y las piezas de efectos.py, como los demás efectos, con el nombre x_<id>.
for _k, _v in EFECTOS.items():
    OBRAS['x_' + _k] = dict({x: _v[x] for x in ('reverb', 'fundido', 'pico', 'entrada', 'nivel_tramo') if x in _v}, efecto=True)

SF2 = os.environ.get('SF2', '/usr/share/sounds/sf2/FluidR3_GM.sf2')
TPS = 960            # tics por segundo en los recortes (480 por negra a 120)
NOMBRES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']


def nombre(n):
    return NOMBRES[n % 12] + str(n // 12 - 1)


def leer(ruta):
    """Notas y pedales de un MIDI, con los tiempos en negras."""
    f = mido.MidiFile(ruta)
    tpb = f.ticks_per_beat
    notas, pedales = [], []
    for i, pista in enumerate(f.tracks):
        t, abiertas = 0, {}
        for m in pista:
            t += m.time
            if m.type == 'note_on' and m.velocity > 0:
                abiertas.setdefault(m.note, []).append((t, m.velocity))
            elif m.type in ('note_off', 'note_on') and abiertas.get(m.note):
                t0, v = abiertas[m.note].pop(0)
                notas.append([t0 / tpb, t / tpb, m.note, v, i])
            elif m.type == 'control_change' and m.control == 64:
                pedales.append((t / tpb, m.value, i))
    notas.sort()
    return notas, pedales


def ver(ruta, de, a):
    notas, _ = leer(ruta)
    for i in sorted({n[4] for n in notas}):
        linea = ['%g:%s/%g' % (round(n[0], 3), nombre(n[2]), round(n[1] - n[0], 3)) for n in notas if n[4] == i and de <= n[0] < a]
        if linea:
            print('[%d] %s' % (i, ' '.join(linea)))


def reloj(o):
    """Devuelve la función negra -> segundo del fragmento, con su tempo y sus calderones."""
    tempo = o['tempo']
    tramos = [(o['de'], tempo)] if not isinstance(tempo, list) else [tuple(x) for x in tempo]
    cortes = sorted({o['de'], o['a'] + 64} | {b for b, _ in tramos} | {x for c in o.get('calderones', []) for x in c[:2]})
    cortes = [c for c in cortes if c >= o['de']]

    def ritmo(b):
        bpm = [v for x, v in tramos if x <= b + 1e-9][-1] if any(x <= b + 1e-9 for x, _ in tramos) else tramos[0][1]
        freno = 1.0
        for b0, b1, f in o.get('calderones', []):
            if b0 - 1e-9 <= b < b1 - 1e-9:
                freno *= f
        return 60.0 / bpm * freno

    acum = [0.0]
    for x0, x1 in zip(cortes, cortes[1:]):
        acum.append(acum[-1] + (x1 - x0) * ritmo(x0))

    def seg(b):
        b = max(b, o['de'])
        for k in range(len(cortes) - 1):
            if b <= cortes[k + 1] or k == len(cortes) - 2:
                return acum[k] + (b - cortes[k]) * ritmo(cortes[k])
    return seg


def recortar(origen, ident):
    o = OBRAS[ident]
    notas, pedales = leer(os.path.join(origen, o['fuente'] + '.mid'))
    de, a = o['de'], o['a']
    seg = reloj(o)
    elegidas = []
    for t0, t1, n, v, i in notas:
        if i not in o['pistas'] or not (de - 1e-6 <= t0 < a - 1e-6):
            continue
        if (round(t0, 3), i, n) in {tuple(x) for x in o.get('quitar', [])}:
            continue
        t1 = min(t1, a + o.get('colgar', 0))
        if t1 >= a - 1e-6:
            t1 = a + o.get('colgar', 0)          # lo que llega al final se deja sonar
        elegidas.append([t0, t1, n, v, i])
    # Mordentes que el MIDI de LilyPond no interpreta: nota, vecina, nota.
    for b, corto, salto in o.get('mordentes', []):
        nuevas = []
        for t0, t1, n, v, i in elegidas:
            if abs(t0 - b) < 1e-3:
                nuevas += [[t0, t0 + corto, n, v, i], [t0 + corto, t0 + 2 * corto, n + salto, v, i], [t0 + 2 * corto, t1, n, v, i]]
            else:
                nuevas.append([t0, t1, n, v, i])
        elegidas = nuevas
    for extra in o.get('anadir', []):               # [negra, duración, nota MIDI, fuerza, pista]
        elegidas.append([extra[0], extra[0] + extra[1], extra[2], extra[3], extra[4]])
    assert elegidas, ident
    fuerzas = [n[3] for n in elegidas]
    salida = mido.MidiFile(ticks_per_beat=480)
    cabecera = mido.MidiTrack()
    cabecera.append(mido.MetaMessage('set_tempo', tempo=500000, time=0))
    cabecera.append(mido.MetaMessage('track_name', name=ident, time=0))
    salida.tracks.append(cabecera)
    canal = 0
    for i, capas in o['pistas'].items():
        for prog, octava, fuerza in capas:
            if canal == 9:
                canal += 1
            mio, bateria = canal, prog < 0           # instrumento -1: percusión (canal 10 del MIDI)
            if bateria:
                canal = 9
            ev = ([] if bateria else [(0, 0, mido.Message('program_change', channel=canal, program=prog))]) + [
                  (0, 0, mido.Message('control_change', channel=canal, control=7, value=110)),
                  (0, 0, mido.Message('control_change', channel=canal, control=91, value=o.get('sala', 70))),
                  (0, 0, mido.Message('control_change', channel=canal, control=93, value=0))]
            for t0, t1, n, v, pista in elegidas:
                if pista != i:
                    continue
                s0, s1 = seg(t0), seg(t1)
                if o.get('suelto'):                    # notas algo más cortas, para que respiren
                    s1 = s0 + max(0.05, (s1 - s0) * o['suelto'])
                fuerza_nota = o['fuerza_fija'] if o.get('fuerza_fija') else v
                vel = max(1, min(127, round(fuerza_nota * fuerza)))
                ev.append((round(s0 * TPS), 2, mido.Message('note_on', channel=canal, note=n + octava, velocity=vel)))
                ev.append((max(round(s0 * TPS) + 20, round(s1 * TPS)), 1, mido.Message('note_off', channel=canal, note=n + octava)))
            if o.get('pedal'):
                for t, valor, pista in pedales:
                    if pista == i and de <= t < a:
                        ev.append((round(seg(t) * TPS), 0 if valor < 64 else 3, mido.Message('control_change', channel=canal, control=64, value=valor)))
                ev.append((round((seg(a) + o.get('cola', 2.0) * 0.6) * TPS), 0, mido.Message('control_change', channel=canal, control=64, value=0)))
            ev.sort(key=lambda e: (e[0], e[1]))
            tr, antes = mido.MidiTrack(), 0
            for t, _, m in ev:
                tr.append(m.copy(time=t - antes))
                antes = t
            salida.tracks.append(tr)
            canal = mio if bateria else canal + 1
    # Un evento mudo al final para que quepa la cola de la sala.
    fin = round((seg(a + o.get('colgar', 0)) + o.get('cola', 2.0)) * TPS)
    cabecera.append(mido.MetaMessage('marker', text='fin', time=fin))
    os.makedirs(os.path.join(AQUI, 'mid'), exist_ok=True)
    salida.save(os.path.join(AQUI, 'mid', ident + '.mid'))
    print('%-22s %3d notas  %5.1f s  fuerza %d-%d' % (ident, len(elegidas), fin / TPS, min(fuerzas), max(fuerzas)))


ESCALA = {'c': 0, 'd': 2, 'e': 4, 'f': 5, 'g': 7, 'a': 9, 'b': 11}


def tono(x):
    if x.isdigit():
        return int(x)
    n, resto = ESCALA[x[0]], x[1:]
    if resto[0] == '#':
        n, resto = n + 1, resto[1:]
    return n + 12 * (int(resto) + 1)


def componer(ident):
    """Escribe mid/inst_<id>.mid a partir de la frase de instrumentos.py."""
    escribir('inst_' + ident, INSTRUMENTOS[ident])


def componer_efecto(ident):
    """Escribe mid/x_<id>.mid a partir de la pieza de efectos.py."""
    escribir('x_' + ident, EFECTOS[ident])


def escribir(nombre, o):
    """Pasa a mid/<nombre>.mid unas voces escritas nota a nota.

    Cada voz es (fuerza, notas), con el instrumento de la frase (instrumentos.py), o un
    diccionario con su propio instrumento y sus matices (efectos.py).
    """
    negra = 60.0 / o['bpm']
    entrada = o.get('entrada', 0)                # margen antes del primer compás; «grabar» lo descarta
    salida = mido.MidiFile(ticks_per_beat=480)
    cabecera = mido.MidiTrack()
    cabecera.append(mido.MetaMessage('set_tempo', tempo=500000, time=0))
    cabecera.append(mido.MetaMessage('track_name', name=nombre, time=0))
    salida.tracks.append(cabecera)
    largo, cuantas = 0.0, 0
    for k, voz in enumerate(o['voces']):
        if isinstance(voz, tuple):
            voz = dict(fuerza=voz[0], notas=voz[1])
        prog = voz.get('prog', o.get('prog'))
        canal = 9 if prog < 0 else (k if k < 9 else k + 1)
        ev = [(0, 0, mido.Message('control_change', channel=canal, control=7, value=110)),
              (0, 0, mido.Message('control_change', channel=canal, control=91, value=o.get('sala', 70))),
              (0, 0, mido.Message('control_change', channel=canal, control=93, value=0))]
        if prog >= 0:
            ev.insert(0, (0, 0, mido.Message('program_change', channel=canal, program=prog)))
        elif voz.get('bateria'):                 # otra batería del banco en vez de la normal
            ev.insert(0, (0, 0, mido.Message('program_change', channel=canal, program=voz['bateria'])))
        # Reguladores: la expresión (controlador 11) va de un valor al siguiente poco a poco.
        curva = voz.get('expresion', [])
        for (b0, v0), (b1, v1) in zip(curva, curva[1:] + curva[-1:]):
            pasos = max(1, round((b1 - b0) * negra / 0.02))
            for p in range(pasos):
                ev.append((round((entrada + (b0 + (b1 - b0) * p / pasos) * negra) * TPS), 0,
                           mido.Message('control_change', channel=canal, control=11, value=round(v0 + (v1 - v0) * p / pasos))))
        suelto, resuena = o.get('suelto', 1.0), voz.get('resuena', o.get('resuena', 0))
        t = 0.0
        for trozo in voz['notas'].replace('|', ' ').split():
            cuerpo, _, propia = trozo.partition('@')
            nombres, dur = cuerpo.split(':')
            dur = float(dur)
            if nombres != 'r':
                suena = max(dur * suelto, resuena)
                for x in nombres.split('+'):
                    s0, s1 = entrada + t * negra, entrada + (t + suena) * negra
                    vel = max(1, min(127, int(propia) if propia else voz['fuerza']))
                    ev.append((round(s0 * TPS), 2, mido.Message('note_on', channel=canal, note=tono(x), velocity=vel)))
                    ev.append((max(round(s0 * TPS) + 20, round(s1 * TPS)), 1, mido.Message('note_off', channel=canal, note=tono(x))))
                    cuantas += 1
            t += dur
        largo = max(largo, t)
        ev.sort(key=lambda e: (e[0], e[1]))
        pista, antes = mido.MidiTrack(), 0
        for cuando, _, m in ev:
            pista.append(m.copy(time=cuando - antes))
            antes = cuando
        salida.tracks.append(pista)
    fin = round((entrada + largo * negra + o.get('cola', 2.0)) * TPS)
    cabecera.append(mido.MetaMessage('marker', text='fin', time=fin))
    salida.save(os.path.join(AQUI, 'mid', nombre + '.mid'))
    print('%-22s %3d notas  %5.1f s' % (nombre, cuantas, fin / TPS))


def linea_sencilla(ruta):
    """Versión de reserva para el sintetizador del navegador: la voz de arriba y el bajo."""
    notas, _ = leer(ruta)                  # aquí una negra es medio segundo
    if not notas:
        return []
    momentos = sorted({round(n[0], 3) for n in notas})
    fin = max(n[1] for n in notas)
    salida, cursor = [], 0.0
    for k, t in enumerate(momentos):
        juntas = [n for n in notas if abs(n[0] - t) < 2e-3]
        arriba = max(n[2] for n in juntas)
        sonando = [n[2] for n in notas if n[0] <= t + 2e-3 and n[1] > t + 0.02]
        abajo = min(sonando)
        sig = momentos[k + 1] if k + 1 < len(momentos) else min(fin, t + 2)
        if t - cursor > 0.02:
            salida.append(['REST', round((t - cursor) / 2, 3)])
        dur = round((sig - t) / 2, 3)
        if dur <= 0:
            continue
        salida.append([[nombre(arriba), nombre(abajo)] if arriba - abajo >= 7 else nombre(arriba), dur])
        cursor = sig
    return salida


def grabar(juego, ident):
    import numpy as np
    import soundfile as sf
    o = OBRAS[ident]
    mid = os.path.join(AQUI, 'mid', ident + '.mid')
    with tempfile.TemporaryDirectory() as tmp:
        wav = os.path.join(tmp, 'a.wav')
        sala = o.get('reverb', (0.7, 0.35, 0.8, 0.7))     # tamaño, absorción, anchura, nivel
        subprocess.run(['fluidsynth', '-ni', '-q', '-F', wav, '-r', '44100', '-O', 'float', '-g', '0.45',
                        '-o', 'synth.reverb.room-size=%g' % sala[0], '-o', 'synth.reverb.damp=%g' % sala[1],
                        '-o', 'synth.reverb.width=%g' % sala[2], '-o', 'synth.reverb.level=%g' % sala[3],
                        '-o', 'synth.chorus.active=0', '-o', 'synth.polyphony=512', SF2, mid],
                       check=True, capture_output=True)
        y, sr = sf.read(wav, dtype='float32', always_2d=True)
    total = mido.MidiFile(mid).length
    if o.get('entrada'):                     # tiempos exactos: el audio empieza justo en el primer compás
        y = y[round(o['entrada'] * sr):round(total * sr)]
        y[:44] *= np.linspace(0, 1, 44)[:, None]
    else:
        fuerte = np.where(np.abs(y).max(axis=1) > 10 ** (-48 / 20))[0]
        y = y[max(0, fuerte[0] - int(0.02 * sr)):]
        y = y[:int(total * sr)]
    n = int(o.get('fundido', 1.2) * sr)
    y[-n:] *= np.linspace(1, 0, n)[:, None] ** 2
    # Mismo volumen para todas: nivel medio de los tramos con sonido, y sin saturar.
    bloques = np.sqrt((y[:len(y) // 4410 * 4410].reshape(-1, 4410, 2) ** 2).mean(axis=(1, 2)))
    medio = np.sqrt((np.sort(bloques)[len(bloques) // 3:] ** 2).mean())
    gana = min(10 ** (o.get('nivel', -20.5) / 20) / medio, 0.89 / np.abs(y).max())
    if o.get('efecto'):                      # los efectos cortos se igualan por el pico
        gana = o.get('pico', 0.7) / np.abs(y).max()
    if o.get('nivel_tramo'):                 # (de, a, dB): ese tramo queda a ese nivel medio, sin pasar del pico
        de, a, db = o['nivel_tramo']
        gana = min(10 ** (db / 20) / np.sqrt((y[round(de * sr):round(a * sr)] ** 2).mean()), gana)
    y *= gana
    destino = os.path.join(juego, 'audio', 'x' if o.get('efecto') else 'm', (ident[2:] if o.get('efecto') else ident) + '.mp3')
    os.makedirs(os.path.dirname(destino), exist_ok=True)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(sr), '-ac', '2', '-i', '-',
                    '-c:a', 'libmp3lame', '-b:a', '96k', '-map_metadata', '-1', '-id3v2_version', '0', destino],
                   input=y.astype('float32').tobytes(), check=True)
    print('%-22s %5.1f s  %4d KB  pico %.2f  medio %.1f dB' % (
        ident, len(y) / sr, os.path.getsize(destino) // 1024, np.abs(y).max(), 20 * np.log10(medio * gana)))
    if o.get('efecto'):
        return None
    if o.get('instrumento'):                 # sin versión de reserva: un sintetizador no sirve de pista
        return {'d': round(len(y) / sr, 2)}
    return {'d': round(len(y) / sr, 2), 'tempo': 60, 'wave': 'triangle', 'notas': linea_sencilla(mid)}


if __name__ == '__main__':
    orden = sys.argv[1]
    if orden == 'ver':
        ver(sys.argv[2], float(sys.argv[3]), float(sys.argv[4]))
    elif orden == 'recortar':
        for ident in (sys.argv[3:] or [k for k in OBRAS if 'fuente' in OBRAS[k]]):
            recortar(sys.argv[2], ident)
    elif orden == 'componer':
        for ident in (sys.argv[2:] or list(INSTRUMENTOS)):
            componer(ident)
    elif orden == 'componer_efectos':
        for ident in (sys.argv[2:] or list(EFECTOS)):
            componer_efecto(ident)
    elif orden == 'grabar':
        ficha = os.path.join(AQUI, 'melodias.json')
        datos = json.load(open(ficha, encoding='utf-8')) if os.path.exists(ficha) else {}
        for ident in (sys.argv[3:] or list(OBRAS)):
            datos[ident] = grabar(sys.argv[2], ident)
        datos = {k: datos[k] for k in OBRAS if datos.get(k)}
        with open(ficha, 'w', encoding='utf-8') as f:
            f.write('{\n' + ',\n'.join('%s: %s' % (json.dumps(k), json.dumps(v, separators=(',', ':'))) for k, v in datos.items()) + '\n}\n')
    else:
        sys.exit(__doc__)
