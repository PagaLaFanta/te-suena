"""Qué fragmento de cada obra suena en el juego y con qué instrumentos.

fuente      MIDI completo (sin .mid) del que sale el fragmento
de, a       principio y final del fragmento, en negras de la partitura
tempo       negras por minuto, o una lista [[negra, tempo], ...] si cambia
pistas      {pista del MIDI: [(instrumento General MIDI, octavas en semitonos, fuerza), ...]}
calderones  [[de, a, factor]]: tramos que se alargan (lo que LilyPond no interpreta)
mordentes   [[negra, duración, salto]]: adorno nota-vecina-nota sobre lo que empieza ahí
colgar      negras que se dejan sonar las últimas notas
sala        cuánta reverberación recibe (0-127); reverb = (tamaño, absorción, anchura, nivel)
"""
PIANO, CLAVE, CELESTA, ORGANO, GUITARRA = 0, 6, 8, 19, 24
VIOLIN, VIOLA, CHELO, CONTRABAJO, PIZZICATO, ARPA, TIMBAL = 40, 41, 42, 43, 45, 46, 47
CUERDAS, CORO, TROMPETA, TROMBON, TUBA, TROMPA, METALES = 48, 52, 56, 57, 58, 60, 61
OBOE, FAGOT, CLARINETE, FLAUTA = 68, 70, 71, 73
CAMPANITAS, VIBRAFONO, PERCUSION = 9, 11, -1

SALA_PIANO = (0.62, 0.4, 0.8, 0.55)
SALA_GRANDE = (0.85, 0.3, 0.9, 0.8)
IGLESIA = (0.95, 0.15, 1.0, 1.0)


def piano(*pistas):
    return {p: [(PIANO, 0, 1.0)] for p in pistas}


OBRAS = {
    'fur_elise': dict(fuente='elisa', de=0, a=12, tempo=[[0, 66], [10.5, 58]], pistas=piano(1, 2),
                      pedal=True, colgar=1.5, cola=2.5, sala=60, reverb=SALA_PIANO),
    'ode_alegria': dict(fuente='alegria', de=0, a=32, tempo=[[0, 116], [29, 100]],
                        pistas={1: [(CUERDAS, 0, 1.0), (CORO, 0, 0.75)], 2: [(CUERDAS, 0, 0.85)],
                                3: [(CUERDAS, 0, 0.9), (CONTRABAJO, -12, 0.8)]},
                        colgar=1.5, cola=2.8, sala=90, reverb=SALA_GRANDE),
    'quinta_sinfonia': dict(fuente='quinta', de=0, a=42, tempo=200,
                            calderones=[[2, 4, 2.3], [6, 10, 1.45], [40, 42, 2.2]],
                            pistas={1: [(FLAUTA, 0, 0.9)], 2: [(OBOE, 0, 0.9)], 3: [(CLARINETE, 0, 1.0)],
                                    4: [(FAGOT, 0, 1.0)], 5: [(TROMPA, 0, 0.9)], 6: [(TROMPETA, 0, 0.8)],
                                    7: [(TIMBAL, 0, 1.0)], 8: [(CUERDAS, 0, 1.0)], 9: [(CUERDAS, 0, 1.0)],
                                    10: [(CUERDAS, 0, 1.0)], 11: [(CUERDAS, 0, 1.0)], 12: [(CONTRABAJO, 0, 1.0)]},
                            cola=2.6, sala=85, reverb=SALA_GRANDE),
    'pequena_serenata': dict(fuente='MozartWA-KV525-mov-01', de=0, a=40, tempo=132,
                             pistas={1: [(CUERDAS, 0, 1.0)], 2: [(CUERDAS, 0, 0.9)], 3: [(CUERDAS, 0, 0.9)],
                                     4: [(CUERDAS, 0, 1.0), (CONTRABAJO, -12, 0.8)]},
                             suelto=0.9, cola=2.4, sala=80, reverb=SALA_GRANDE),
    'toccata_fuga': dict(fuente='tocata', de=0, a=10, tempo=60,
                         calderones=[[0, 0.5, 2.6], [1, 1.25, 3.5], [2, 2.5, 2.6], [3, 3.25, 3.5],
                                     [4, 4.5, 2.6], [5, 5.25, 3.5], [6, 9, 1.25], [9, 10, 2.0]],
                         mordentes=[[0, 0.06, -2], [2, 0.06, -2], [4, 0.06, -2]],
                         # El acorde disminuido entra nota a nota, de abajo arriba, como se toca.
                         quitar=[[7, 2, 49], [7, 2, 52], [7, 2, 55], [7, 1, 58], [7, 1, 61], [7, 1, 64]],
                         anadir=[[6.5, 2.5, 49, 100, 2], [6.9, 2.1, 52, 100, 2], [7.3, 1.7, 55, 100, 2],
                                 [7.7, 1.3, 58, 100, 1], [8.1, 0.9, 61, 100, 1], [8.5, 0.5, 64, 100, 1]],
                         pistas={1: [(ORGANO, 0, 1.0)], 2: [(ORGANO, 0, 1.0)], 3: [(ORGANO, 0, 1.0), (ORGANO, -12, 0.8)]},
                         fuerza_fija=100, colgar=1.2, cola=3.5, fundido=2.0, sala=110, reverb=IGLESIA),
    'primavera_vivaldi': dict(fuente='primavera', de=0, a=37.5, tempo=112,
                              pistas={1: [(VIOLIN, 0, 0.8)], 2: [(CUERDAS, 0, 1.0)], 3: [(CUERDAS, 0, 0.9)],
                                      4: [(CUERDAS, 0, 0.9)], 5: [(CUERDAS, 0, 1.0), (CONTRABAJO, -12, 0.8), (CLAVE, 0, 0.6)]},
                              suelto=0.92, cola=2.4, sala=80, reverb=SALA_GRANDE),
    'danubio_azul': dict(fuente='danubio', de=0, a=48, tempo=[[0, 132], [4, 160]],
                         pistas={1: [(CUERDAS, 0, 1.0), (FLAUTA, 12, 0.55)], 2: [(PIZZICATO, 0, 1.0), (TROMPA, 0, 0.5)]},
                         cola=2.6, sala=85, reverb=SALA_GRANDE),
    'gruta_rey_montana': dict(fuente='gruta', de=4, a=36, tempo=[[4, 116], [20, 126]],
                              pistas={1: [(FAGOT, 12, 1.0), (PIZZICATO, 12, 0.9)], 2: [(PIZZICATO, 12, 0.9), (CONTRABAJO, 12, 0.6)]},
                              fuerza_fija=92, suelto=0.8, cola=2.2, sala=75, reverb=SALA_GRANDE),
    'canon_re': dict(fuente='canon', de=8, a=24.2, tempo=60,
                     pistas={1: [(CUERDAS, 0, 1.0)], 2: [(CUERDAS, 0, 0.9)], 3: [(CUERDAS, 0, 0.9)],
                             4: [(CHELO, 0, 1.0), (CONTRABAJO, -12, 0.7), (CLAVE, 12, 0.5)]},
                     colgar=2.5, cola=3.0, sala=90, reverb=SALA_GRANDE),
    'aleluya': dict(fuente='aleluya', de=12, a=44, tempo=108,
                    pistas={1: [(CORO, 0, 1.0), (TROMPETA, 0, 0.6)], 2: [(CORO, 0, 0.9)], 3: [(CORO, 0, 0.9)],
                            4: [(CORO, 0, 1.0)], 5: [(CUERDAS, 0, 0.9)], 6: [(CUERDAS, 0, 0.8)], 7: [(CUERDAS, 0, 0.8)],
                            8: [(CUERDAS, 0, 0.9), (CONTRABAJO, -12, 0.8), (ORGANO, 0, 0.45)]},
                    colgar=1.5, cola=3.0, sala=100, reverb=IGLESIA),
    'marcha_turca': dict(fuente='turca', de=0, a=32, tempo=128, pistas=piano(1, 2),
                         suelto=0.85, colgar=1.0, cola=2.2, sala=55, reverb=SALA_PIANO),
    'cabalgata_valquirias': dict(fuente='valquirias', de=0, a=36, tempo=138,
                                 pistas={1: [(METALES, 0, 1.0), (TROMPA, 0, 0.9)], 2: [(TROMBON, 0, 0.9), (TUBA, -12, 0.7)],
                                         3: [(CUERDAS, 0, 0.75)], 4: [(TIMBAL, 0, 1.0)]},
                                 colgar=1.0, cola=2.8, sala=90, reverb=SALA_GRANDE),
    'claro_de_luna': dict(fuente='claro', de=0, a=22.7, tempo=66, pistas=piano(1, 2),
                          fuerza_fija=62, colgar=2.0, cola=3.0, fundido=2.2, sala=85, reverb=(0.8, 0.35, 0.9, 0.75)),
    # ---- añadidas en la segunda tanda ----
    'sonata_claro_de_luna': dict(fuente='luna', de=0, a=20.2, tempo=60, pistas=piano(1, 2),
                                 fuerza_fija=66, colgar=2.5, cola=3.0, fundido=2.2, sala=85, reverb=(0.8, 0.35, 0.9, 0.75)),
    'gymnopedia': dict(fuente='gymnopedia', de=9, a=30, tempo=72, pistas=piano(1, 2),
                       fuerza_fija=64, colgar=2.0, cola=3.5, fundido=2.5, sala=85, reverb=(0.8, 0.35, 0.9, 0.75)),
    'el_animador': dict(fuente='animador', de=0, a=23.5, tempo=84, pistas=piano(1, 2),
                        suelto=0.9, colgar=0.5, cola=2.0, sala=50, reverb=SALA_PIANO),
    'preludio_do': dict(fuente='preludio', de=0, a=16.3, tempo=68, pistas=piano(1, 2),
                        colgar=2.5, cola=3.0, sala=65, reverb=SALA_PIANO),
    'nocturno_chopin': dict(fuente='nocturno', de=0, a=12.7, tempo=66, pistas=piano(1, 2),
                            pedal=True, colgar=1.5, cola=3.0, sala=70, reverb=SALA_PIANO),
    'sonata_facil': dict(fuente='facil', de=0, a=32.2, tempo=132, pistas=piano(1, 2),
                         colgar=1.0, cola=2.2, sala=55, reverb=SALA_PIANO),
    'nana_brahms': dict(fuente='nana', de=3, a=29, tempo=80,
                        pistas={1: [(CELESTA, 12, 1.0), (FLAUTA, 0, 0.6)], 2: [(ARPA, 0, 0.8)], 3: [(ARPA, 0, 0.8)]},
                        colgar=1.5, cola=3.0, sala=85, reverb=SALA_GRANDE),
    'aire_bach': dict(fuente='aire', de=0, a=12, tempo=46,
                      pistas={1: [(CUERDAS, 0, 1.0)], 2: [(CUERDAS, 0, 0.85)], 3: [(CUERDAS, 0, 0.85)],
                              4: [(CHELO, 0, 0.9), (CONTRABAJO, -12, 0.7)]},
                      colgar=1.0, cola=3.0, fundido=2.0, sala=95, reverb=SALA_GRANDE),
    'ave_maria': dict(fuente='avemaria', de=7, a=18, tempo=42,
                      pistas={1: [(FLAUTA, 0, 1.0), (CUERDAS, 0, 0.5)], 2: [(ARPA, 0, 0.75)], 3: [(ARPA, 0, 0.8)]},
                      colgar=1.0, cola=3.0, fundido=2.0, sala=95, reverb=SALA_GRANDE),
    'greensleeves': dict(fuente='greensleeves', de=0, a=24, tempo=84,
                         pistas={1: [(ARPA, 0, 1.0), (FLAUTA, 12, 0.45)], 2: [(ARPA, 0, 0.85)]},
                         colgar=1.5, cola=3.0, sala=85, reverb=SALA_GRANDE),
    'romance_anonimo': dict(fuente='romance', de=0, a=24.2, tempo=88, pistas={1: [(GUITARRA, 0, 1.0)]},
                            colgar=2.0, cola=3.0, sala=75, reverb=SALA_PIANO),
    'minueto_sol': dict(fuente='minueto', de=0, a=24, tempo=126, pistas={1: [(CLAVE, 0, 1.0)], 2: [(CLAVE, 0, 0.9)]},
                        colgar=1.0, cola=2.4, sala=70, reverb=SALA_PIANO),
    # ---- sintonías y efectos del juego (música original, partituras/efectos.ly) ----
    'x_entrada': dict(efecto=True, fuente='efectos', de=0, a=3.5, tempo=150, pico=0.75,
                      pistas={1: [(TROMPETA, 0, 1.0), (METALES, 0, 0.8)], 2: [(TROMBON, 0, 0.9), (TUBA, -12, 0.7)],
                              3: [(CAMPANITAS, 0, 0.8)], 4: [(TIMBAL, 0, 1.0)], 5: [(PERCUSION, 0, 0.75)]},
                      fuerza_fija=104, cola=1.5, fundido=0.9, sala=80, reverb=SALA_GRANDE),
    'x_fanfarria': dict(efecto=True, fuente='efectos-1', de=0, a=12, tempo=126, pico=0.8,
                        pistas={1: [(TROMPETA, 0, 1.0), (METALES, 0, 0.85)], 2: [(TROMPA, 0, 0.9)],
                                3: [(TROMBON, 0, 0.9), (TUBA, 0, 0.7)], 4: [(TIMBAL, 0, 0.9)], 5: [(PERCUSION, 0, 0.75)]},
                        fuerza_fija=106, cola=2.0, fundido=1.4, sala=85, reverb=SALA_GRANDE),
    'x_acierto': dict(efecto=True, fuente='efectos-2', de=0, a=2.2, tempo=138, pico=0.6,
                      pistas={1: [(CAMPANITAS, 0, 1.0)], 2: [(VIBRAFONO, 0, 0.8)], 3: [(ARPA, 0, 0.9)]},
                      fuerza_fija=100, cola=1.0, fundido=0.8, sala=80, reverb=SALA_GRANDE),
    'x_fallo': dict(efecto=True, fuente='efectos-3', de=0, a=2.2, tempo=96, pico=0.6,
                    pistas={1: [(TROMBON, 0, 1.0)], 2: [(TUBA, 0, 0.9)], 3: [(TIMBAL, 0, 0.8)]},
                    fuerza_fija=96, cola=0.6, fundido=0.6, sala=60, reverb=SALA_PIANO),
    'x_listo': dict(efecto=True, fuente='efectos-4', de=0, a=2, tempo=132, pico=0.5,
                    pistas={1: [(CAMPANITAS, 0, 1.0)], 2: [(VIBRAFONO, 0, 0.7)]},
                    fuerza_fija=96, cola=0.9, fundido=0.7, sala=75, reverb=SALA_GRANDE),
}
