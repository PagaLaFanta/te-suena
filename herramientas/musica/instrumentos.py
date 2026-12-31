"""Frases del tema «¿Qué instrumento suena?».

Cada instrumento toca una frase corta original, escrita aquí nota a nota, con el sonido General
MIDI que le corresponde. «python musica.py componer» las pasa a mid/inst_<id>.mid y
«python musica.py grabar <juego>» las graba como el resto de la música.

Notación de cada voz: notas separadas por espacios, «nota:duración» con la duración en negras.
  c4 = do central, # = sostenido, r = silencio, + = notas a la vez (acorde), | = solo para leer.
  «36:1» (un número) es una nota MIDI tal cual: sirve para la batería.
  «@n» al final cambia la fuerza de esa nota (1-127).
Cada voz es (fuerza, texto) y todas empiezan a la vez.
"""


def veces(n, texto):
    return ' '.join([texto] * n)


def redoble(nota, cuantas, de, a):
    return ' '.join('%s:0.125@%d' % (nota, round(de + (a - de) * k / (cuantas - 1))) for k in range(cuantas))


INSTRUMENTOS = {
    'piano': dict(prog=0, bpm=108, cola=2.2, voces=[
        (100, 'e5:1 g5:1 c6:1.5 b5:.5 | a5:1 f5:1 d5:2 | d5:1 f5:1 b5:1.5 a5:.5 | g5:1 e5:1 c5:2'),
        (62, veces(2, 'c3:.5 g3:.5 e4:.5 g3:.5') + ' | f2:.5 c3:.5 a3:.5 c3:.5 d3:.5 a3:.5 f4:.5 a3:.5 | '
             + 'g2:.5 d3:.5 b3:.5 d3:.5 g2:.5 d3:.5 f4:.5 d3:.5 | c3:.5 g3:.5 e4:.5 g3:.5 c3+g3+e4:2')]),
    'violin': dict(prog=40, bpm=104, cola=1.8, voces=[
        (100, 'd5:1.5 e5:.5 f5:1 a5:1 | g5:1.5 f5:.5 e5:2 | f5:.5 g5:.5 a5:.5 a#5:.5 a5:1 f5:1 | e5:1 c#5:1 d5:2')]),
    'trompeta': dict(prog=56, bpm=120, suelto=0.88, cola=1.6, voces=[
        (108, 'g4:.5 g4:.25 g4:.25 c5:1 e5:1 g5:2 | e5:.5 e5:.25 e5:.25 g5:1 e5:1 c5:2 | g4:.5 c5:.5 e5:.5 g5:.5 c6:3')]),
    'flauta': dict(prog=73, bpm=112, cola=1.6, voces=[
        (100, 'd5:1 g5:.5 a5:.5 b5:1 d6:1 | c6:.5 b5:.5 a5:.5 g5:.5 a5:2 | b5:.5 c6:.5 d6:.5 e6:.5 d6:1 b5:1 | '
              'a5:.5 g5:.5 f#5:.5 a5:.5 g5:2')]),
    'guitarra': dict(prog=24, bpm=120, resuena=2.0, cola=2.4, voces=[
        (96, 'a2:.5 e3:.5 a3:.5 c4:.5 e4:.5 c4:.5 a3:.5 e3:.5 | g2:.5 d3:.5 g3:.5 b3:.5 d4:.5 b3:.5 g3:.5 d3:.5 | '
             'f2:.5 c3:.5 f3:.5 a3:.5 c4:.5 a3:.5 f3:.5 c3:.5 | e2:.5 b2:.5 e3:.5 g#3:.5 b3:.5 e4:.5 '
             'e2+b2+e3+g#3+b3+e4:2@108')]),
    'bateria': dict(prog=-1, bpm=110, cola=1.8, sala=40, voces=[
        (84, veces(16, '42:.5') + ' r:4 49:2@110'),
        (112, veces(2, '36:1 r:1 36:.5 36:.5 r:1') + ' r:4 36:2'),
        (104, veces(2, 'r:1 38:1 r:1 38:1') + ' ' + veces(4, '38:.25') + ' ' + veces(4, '50:.25') + ' '
              + veces(4, '47:.25') + ' ' + veces(4, '43:.25'))]),
    'organo': dict(prog=19, bpm=80, cola=3.0, sala=100, reverb=(0.9, 0.2, 0.9, 0.9), voces=[
        (92, 'c4+e4+g4+c5:2 c4+f4+a4+c5:2 | b3+d4+g4+d5:2 c4+e4+g4+e5:1 b3+d4+g4+d5:1 | c4+e4+g4+c5:3'),
        (96, 'c2:2 f2:2 | g2:2 c3:1 g2:1 | c2:3')]),
    'acordeon': dict(prog=21, bpm=168, cola=1.4, voces=[
        (102, 'e5:1 a5:1 c6:1 | b5:2 a5:1 | g#5:1 b5:1 d6:1 | c6:3 | a5:1 c6:1 e6:1 | d6:2 c6:1 | b5:1 g#5:1 e5:1 | a5:3'),
        (58, 'a2:1 a3+c4+e4:.6 r:.4 a3+c4+e4:.6 r:.4 | a2:1 a3+c4+e4:.6 r:.4 a3+c4+e4:.6 r:.4 | '
             'e2:1 g#3+b3+d4:.6 r:.4 g#3+b3+d4:.6 r:.4 | a2:1 a3+c4+e4:.6 r:.4 a3+c4+e4:.6 r:.4 | '
             'a2:1 a3+c4+e4:.6 r:.4 a3+c4+e4:.6 r:.4 | d3:1 f3+a3+d4:.6 r:.4 f3+a3+d4:.6 r:.4 | '
             'e2:1 g#3+b3+d4:.6 r:.4 g#3+b3+d4:.6 r:.4 | a2:1 a3+c4+e4:2')]),
    'xilofono': dict(prog=13, bpm=132, cola=1.4, voces=[
        (104, 'c5:.5 e5:.5 g5:.5 c6:.5 b5:.5 g5:.5 e5:.5 g5:.5 | a5:.5 f5:.5 d5:.5 f5:.5 g5:1 r:1 | '
              'c5:.25 d5:.25 e5:.25 f5:.25 g5:.25 a5:.25 b5:.25 c6:.25 d6:.5 b5:.5 c6:.5 g5:.5 | c6:1')]),
    'gaita': dict(prog=109, bpm=112, cola=1.2, voces=[
        (100, 'a4:1 c#5:.5 e5:.5 a5:1 g5:.5 f#5:.5 | e5:1 c#5:.5 e5:.5 a4:2 | b4:.5 c#5:.5 d5:.5 e5:.5 f#5:1 e5:.5 c#5:.5 | '
              'b4:1 a4:.5 b4:.5 a4:2'),
        (66, 'a2+e3+a3:16')]),
    'campanas': dict(prog=14, bpm=92, resuena=5.0, cola=4.0, sala=100, reverb=(0.9, 0.2, 0.9, 0.8), voces=[
        (104, 'c6:1 b5:1 a5:1 g5:1 f5:1 e5:1 d5:1 c5:2')]),
    'caja_musica': dict(prog=10, bpm=132, resuena=1.5, cola=2.2, voces=[
        (100, 'e6:1 g6:1 c7:1 | b6:2 g6:1 | a6:1 f6:1 d6:1 | g6:3 | c7:1 g6:1 e6:1 | c6:3'),
        (60, 'c5:1 e5:1 g5:1 | b4:1 d5:1 g5:1 | a4:1 c5:1 f5:1 | c5:1 e5:1 g5:1 | c5:1 e5:1 g5:1 | c5:3')]),
    'guitarra_electrica': dict(prog=30, bpm=132, cola=2.0, sala=50, voces=[
        (104, veces(2, 'a2+e3:.5 a2+e3:.5 a2+f#3:.5 a2+e3:.5 a2+g3:.5 a2+f#3:.5 a2+e3:.5 a2+f#3:.5') + ' | '
              'd3+a3:.5 d3+a3:.5 d3+b3:.5 d3+a3:.5 d3+c4:.5 d3+b3:.5 d3+a3:.5 d3+b3:.5 | '
              'a2+e3:.5 a2+e3:.5 a2+f#3:.5 a2+e3:.5 a2+e3+a3:2@112')]),
    'arpa': dict(prog=46, bpm=132, resuena=2.0, cola=2.6, sala=90, voces=[
        (98, 'c3:.25 g3:.25 c4:.25 e4:.25 g4:.25 c5:.25 e5:.25 g5:.25 c6:.25 g5:.25 e5:.25 c5:.25 g4:.25 e4:.25 c4:.25 g3:.25 | '
             'a2:.25 e3:.25 a3:.25 c4:.25 e4:.25 a4:.25 c5:.25 e5:.25 a5:.25 e5:.25 c5:.25 a4:.25 e4:.25 c4:.25 a3:.25 e3:.25 | '
             'f2:.25 c3:.25 f3:.25 a3:.25 c4:.25 f4:.25 a4:.25 c5:.25 f5:.25 c5:.25 a4:.25 f4:.25 c4:.25 a3:.25 f3:.25 c3:.25 | '
             'g2:.25 d3:.25 g3:.25 b3:.25 d4:.25 g4:.25 b4:.25 d5:.25 g5:.25 d5:.25 b4:.25 g4:.25 d4:.25 b3:.25 g3:.25 d3:.25 | '
             'c3:.12 g3:.12 c4:.12 e4:.12 g4:.12 c5:2.4')]),
    'saxofon': dict(prog=65, bpm=108, cola=1.6, voces=[
        (102, 'c4:.75 d4:.25 f4:1 a4:.5 g4:.5 f4:1 | d4:.5 f4:.5 g#4:.25 a4:.75 c5:2 | a4:.5 g4:.5 f4:.5 d4:.5 c4:1 d#4:.5 e4:.5 | f4:3')]),
    'clarinete': dict(prog=71, bpm=108, cola=1.6, voces=[
        (100, 'g3:.5 b3:.5 d4:.5 g4:.5 b4:1 a4:.5 g4:.5 | f#4:.5 a4:.5 c5:.5 e5:.5 d5:2 | '
              'b4:.5 d5:.5 g5:.5 f#5:.5 e5:.5 c5:.5 a4:.5 f#4:.5 | g4:3')]),
    'violonchelo': dict(prog=42, bpm=104, cola=2.0, voces=[
        (104, 'g2:1 d3:1 b3:1.5 a3:.5 | g3:1 e3:1 d3:2 | c3:1 a3:1 g3:1 f#3:1 | g3:3')]),
    'armonica': dict(prog=22, bpm=104, cola=1.4, voces=[
        (102, 'd5:.5 g5:.5 b5:1 a5:.5 g5:.5 e5:1 | g5:.5 a5:.5 b5:.5 d6:.5 b5:2 | a5:.5 g5:.5 e5:.5 d5:.5 e5:1 g5:1 | b4+d5+g5:3')]),
    'banjo': dict(prog=105, bpm=132, resuena=0.6, cola=1.8, voces=[
        (102, veces(2, 'g3:.25 b3:.25 g4:.25 d4:.25 b3:.25 g4:.25 d4:.25 b3:.25') + ' | '
              + veces(2, 'c4:.25 e4:.25 g4:.25 c4:.25 e4:.25 g4:.25 c4:.25 e4:.25') + ' | '
              + veces(2, 'd4:.25 f#4:.25 g4:.25 a3:.25 d4:.25 g4:.25 f#4:.25 d4:.25') + ' | '
              'g3:.25 b3:.25 d4:.25 g4:.25 b4:.5 g4:.5 g3+b3+d4+g4:2')]),
    'clavecin': dict(prog=6, bpm=100, cola=1.8, voces=[
        (100, 'd5:.25 e5:.25 f5:.25 e5:.25 d5:.25 c#5:.25 d5:.25 a4:.25 f5:.25 g5:.25 a5:.25 g5:.25 f5:.25 e5:.25 f5:.25 d5:.25 | '
              'a#5:.25 a5:.25 g5:.25 f5:.25 e5:.25 d5:.25 c#5:.25 e5:.25 a5:.25 g5:.25 f5:.25 e5:.25 d5:.25 c#5:.25 b4:.25 c#5:.25 | '
              'd5:.25 a4:.25 f5:.25 a4:.25 d5:.25 a4:.25 f5:.25 a4:.25 e5:.25 a4:.25 g5:.25 a4:.25 c#5:.25 a4:.25 e5:.25 a4:.25 | '
              'd4+a4+d5+f5:2'),
        (84, 'd3:.5 a3:.5 d4:.5 a3:.5 d3:.5 a3:.5 d4:.5 a3:.5 | g3:.5 d4:.5 a#3:.5 g3:.5 a3:.5 e3:.5 a2:.5 a3:.5 | '
             'd3:.5 f3:.5 a3:.5 d4:.5 a2:.5 c#3:.5 e3:.5 a3:.5 | d3+a3:2')]),
    'tuba': dict(prog=58, bpm=116, suelto=0.85, cola=1.6, voces=[
        (108, 'c2:1 g2:.5 g2:.5 c3:1 g2:1 | a2:.5 g2:.5 f2:.5 e2:.5 d2:1 g2:1 | c2:1 e2:.5 g2:.5 c3:1 b2:.5 a2:.5 | g2:1 g1:1 c2:2')]),
    'timbales': dict(prog=47, bpm=100, cola=2.4, sala=95, voces=[
        (104, 'c3:1 g2:1 c3:.5 c3:.5 g2:1 | ' + veces(4, 'c3:.25') + ' ' + veces(4, 'g2:.25') + ' c3:.5 g2:.5 c3:1 | '
              + redoble('g2', 16, 46, 112) + ' c3:2@120')]),
    'contrabajo': dict(prog=32, bpm=126, cola=1.6, voces=[
        (108, 'f2:1 a2:1 c3:1 d3:1 | d#3:1 d3:1 c3:1 a2:1 | a#2:1 d3:1 f3:1 d3:1 | c3:1 e2:1 f2:2')]),
    'flauta_pan': dict(prog=75, bpm=112, suelto=0.9, cola=1.6, voces=[
        (100, 'e5:.5 g5:.5 a5:1 a5:.5 c6:.5 a5:1 | g5:.5 e5:.5 g5:1 e5:.5 d5:.5 e5:1 | a5:.5 c6:.5 d6:1 c6:.5 a5:.5 g5:1 | '
              'a5:.5 g5:.5 e5:.5 d5:.5 e5:2')]),
}
