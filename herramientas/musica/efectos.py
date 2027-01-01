"""Música original del juego escrita nota a nota: la tensión de la cuenta atrás y el redoble.

«python musica.py componer_efectos» las pasa a mid/x_<id>.mid y
«python musica.py grabar <juego> x_tension x_redoble» las graba en audio/x/<id>.mp3.

Las notas se escriben como en instrumentos.py («nota:duración@fuerza», la duración en negras),
pero aquí cada voz es un diccionario, con su instrumento:
  prog       instrumento General MIDI; PERCUSION es la batería (canal 10 del MIDI)
  bateria    con PERCUSION, qué batería del banco de sonidos (sin él, la normal)
  fuerza     fuerza de las notas que no llevan «@n»
  notas      las notas; todas las voces empiezan a la vez
  expresion  [[negra, valor], ...]: reguladores sobre notas tenidas (0-127, de un valor al siguiente)
  resuena    negras que se deja sonar cada nota como mínimo
De cada pieza, además de bpm, sala y reverb (como en obras.py), se dice cómo se graba:
  entrada      segundos de margen antes del primer compás, que «grabar» descarta: así el audio
               empieza justo en el primer golpe y sus tiempos son exactamente los de aquí
  cola         segundos que se graban después de la última nota; fundido, los que tarda en apagarse
  pico         pico máximo de la grabación
  nivel_tramo  (de, a, dB): nivel medio que debe tener ese tramo, en segundos
El MP3 sale 0,45 dB más bajo que lo que se pide aquí (el codificador atenúa un 5 %): los niveles
de abajo ya lo tienen en cuenta.
"""
from obras import GUITARRA, TIMBAL, CUERDAS, TROMPETA, PERCUSION

MARIMBA, BAJO, TREMOLO = 12, 32, 44
CAJA, CAJA_2, BOMBO, PLATO = 38, 40, 36, 49


def veces(n, texto):
    return ' '.join([texto] * n)


# ---------------------------------------------------------------------------------------------
# tension: 15 s justos a 120 (una negra = medio segundo; cada compás de 2/4 = un segundo).
# En La menor, para que case con el «tic» del juego (la5, y mi6 en los cinco últimos segundos).
# Todo lo que marca el pulso suena entre 300 y 3000 Hz, que es lo que da el altavoz de un móvil;
# el bajo y el timbal solo lo refuerzan en altavoces mejores.
#
#   0-5 s    «pensando»: un golpe en cada segundo (marimba y guitarra en quintas huecas, bajo y
#            timbal suaves) y su eco, la tercera menor, en cada medio segundo; un la tenido en las
#            cuerdas. El bajo lleva la frase: La - La - La - Fa - Sol, y vuelta a La menor.
#   5-10 s   la misma frase (aquí empieza la cuenta atrás de 10 s), que esta vez acaba en
#            Re menor - Mi con la cuarta suspendida.
#   10-15 s  «urgente»: el mismo golpe y su eco al doble (un golpe cada medio segundo) y, desde
#            el 13, cuatro golpes iguales por segundo; los acordes suben un grado cada segundo
#            (La m - Sol - Do - Re m - Mi) sobre un trémolo de cuerdas que crece. No resuelve: se
#            corta en seco en el 15, que es donde suena la sintonía del juego.
# ---------------------------------------------------------------------------------------------
def tictac(golpe, eco, fuerte, flojo, n=1, dur=1):
    """Un golpe y su eco, n veces: «dur» negras cada uno."""
    return veces(n, '%s:%g@%d %s:%g@%d' % (golpe, dur, fuerte, eco, dur, flojo))


def golpes(acorde, fuerzas, dur=1):
    return ' '.join('%s:%g@%d' % (acorde, dur, f) for f in fuerzas)


# Grabada: -26 dBFS de media de 0 a 10 s y de -24 a -20 dBFS, segundo a segundo, de 10 a 15.
TENSION = dict(bpm=120, entrada=0.1, cola=0, fundido=0.1, sala=45, reverb=(0.55, 0.45, 0.8, 0.5),
               pico=0.72, nivel_tramo=(0, 10, -25.55), voces=[
    dict(prog=MARIMBA, fuerza=68, notas=' | '.join([
        tictac('a4+e5', 'c5', 68, 46, n=4), tictac('b4+e5', 'd5', 72, 48),
        tictac('a4+e5', 'c5', 68, 46, n=3), tictac('a4+e5', 'd5', 68, 46), tictac('a4+e5', 'b4', 68, 46),
        tictac('a4+e5', 'c5', 60, 56, n=2, dur=.5), tictac('b4+g5', 'd5', 70, 60, n=2, dur=.5),
        tictac('c5+g5', 'e5', 70, 62, n=2, dur=.5),
        tictac('d5+a5', 'f5+a5', 70, 72, n=2, dur=.5), tictac('e5+b5', 'g#5+b5', 82, 86, n=2, dur=.5)])),
    dict(prog=GUITARRA, fuerza=64, notas=' | '.join([
        veces(3, 'e4+a4:2'), 'f4+a4:2', 'g4+b4:2@70',
        veces(3, 'e4+a4:2'), 'f4+a4:2', 'e4+b4:2',
        golpes('c4+e4+a4', [56, 56]), golpes('d4+g4+b4', [64, 64]), golpes('e4+g4+c5', [62, 62]),
        golpes('f4+a4+d5', [58, 58, 60, 60], .5), golpes('g#4+b4+e5', [66, 68, 68, 70], .5)])),
    dict(prog=BAJO, fuerza=46, notas=' | '.join([
        veces(3, 'a2:2'), 'f2:2', 'g2:2',
        veces(3, 'a2:2'), 'd3:2', 'e3:2',
        golpes('a2', [46, 46]), golpes('b2', [48, 48]), golpes('c3', [50, 50]),
        golpes('d3', [48, 48, 48, 50], .5), golpes('e3', [50, 52, 52, 54], .5)])),
    dict(prog=TIMBAL, fuerza=70, notas=' | '.join([
        veces(4, 'a2:2'), 'e3:2',
        veces(4, 'a2:2'), 'e3:2',
        golpes('a2', [66, 66]), golpes('b2', [68, 68]), golpes('c3', [72, 72]),
        golpes('d3', [78, 78, 80, 82], .5), golpes('e3', [88, 90, 92, 96], .5)])),
    dict(prog=CUERDAS, fuerza=70, notas='a4:9.7 r:.3 | a4:10 | r:10',
         expresion=[[0, 72], [9, 92], [10, 72], [19, 96]]),
    dict(prog=TREMOLO, fuerza=70, notas='r:20 | e4+a4:2 d4+g4+b4:2 e4+g4+c5:2 f4+a4+d5:2 g#4+b4+e5:2',
         expresion=[[0, 62], [20, 62], [26, 88], [30, 114]]),
])


# ---------------------------------------------------------------------------------------------
# redoble: 1,6 s a 60, así que aquí las duraciones son segundos. Un redoble de caja que crece
# durante 0,90 s sobre un trémolo de timbal en sol y, en el 0,90, el golpe: plato, bombo, caja,
# timbal en do y un sol-do-sol seco de trompetas (sin tercera: ni alegre ni triste, que la
# respuesta todavía no se ha juzgado). Después el plato se apaga solo.
# La batería es la «Power» del banco: sus cajas tienen más cuerpo por encima de 300 Hz (lo que
# da el altavoz de un móvil) y cada golpe enlaza mejor con el siguiente. El timbal y el bombo
# van bajos: son el refuerzo para altavoces mejores.
# ---------------------------------------------------------------------------------------------
POWER = 16
GOLPE = 0.888       # el golpe se escribe 12 ms antes: es lo que tardan en abrirse sus sonidos
# Para que suene a redoble y no a metralleta, ningún golpe es igual al anterior: estas tablas
# desvían un poco el momento (en milésimas de segundo) y la fuerza de cada uno.
DESVIO = [0, 2, -3, 1, -1, 3, -2, 0, 2, -1, 1, -3, 3, 0, -2, 1, -1]
MATIZ = [2, -2, 1, -3, 3, -1, 0, -3, 1, -2, 3, -1, -2, 1, -3, 2, 0, -1, 2]


def redoble(nota, largo, cuantos, de, a, curva=1.3, salto=0):
    """«cuantos» golpes seguidos en «largo» segundos, de la fuerza «de» a la fuerza «a»."""
    cuando = [round(largo * k / cuantos + (DESVIO[(k + salto) % len(DESVIO)] / 1000 if k else 0), 4) for k in range(cuantos)]
    fuerza = [de + (a - de) * (k / (cuantos - 1)) ** curva + MATIZ[(k + 2 * salto) % len(MATIZ)] for k in range(cuantos)]
    return ' '.join('%s:%.4f@%d' % (nota, sig - t, f) for t, sig, f in zip(cuando, cuando[1:] + [largo], fuerza))


def percusion(fuerza, notas, resuena=0.4):
    return dict(prog=PERCUSION, bateria=POWER, fuerza=fuerza, resuena=resuena, notas=notas)


# Grabado: el golpe cae en 0,90 s con un pico de 0,70.
REDOBLE = dict(bpm=60, entrada=0.05, cola=0, fundido=0.6, sala=70, reverb=(0.7, 0.35, 0.8, 0.7), pico=0.715, voces=[
    # el redoble: 26 golpes (29 por segundo) en dos cajas a la vez, cada una con sus desvíos, y el timbal
    percusion(100, redoble(CAJA_2, GOLPE, 26, 68, 114) + ' %d:%g@127' % (CAJA_2, 1.6 - GOLPE)),
    percusion(100, redoble(CAJA, GOLPE, 26, 40, 74, salto=5) + ' %d:%g@112' % (CAJA, 1.6 - GOLPE)),
    dict(prog=TIMBAL, fuerza=100, resuena=0.5, notas=redoble('g2', GOLPE, 15, 44, 74, salto=3) + ' c3:%g@100' % (1.6 - GOLPE)),
    # el golpe (las cajas y el timbal lo dan con su última nota)
    percusion(98, 'r:%g %d:%g' % (GOLPE, BOMBO, 1.6 - GOLPE)),
    percusion(116, 'r:%g %d:%g' % (GOLPE, PLATO, 1.6 - GOLPE), resuena=0.7),
    dict(prog=TROMPETA, fuerza=118, notas='r:%g g4+c5+g5:0.16 r:%g' % (GOLPE, 1.44 - GOLPE)),
])


EFECTOS = {'tension': TENSION, 'redoble': REDOBLE}
