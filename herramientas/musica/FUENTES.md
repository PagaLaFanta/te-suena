# De dónde sale la música de ¿Te suena?

Las melodías del juego son obras de dominio público. No se han compuesto ni tecleado de memoria:
cada grabación sale de una partitura libre, se convierte a notas con LilyPond y se interpreta con
instrumentos muestreados (el banco de sonidos **FluidR3_GM**, de Frank Wen, licencia MIT) usando
FluidSynth. Los fragmentos ya recortados están en `mid/` y las grabaciones en `audio/m/`.

## Partituras

Casi todas vienen del [Mutopia Project](https://www.mutopiaproject.org)
([código](https://github.com/MutopiaProject/MutopiaProject), revisión `0aa3694357e5`).
Gracias a quienes las transcribieron. De cada una se usa solo el principio, con los instrumentos y el
tempo que se indican en `obras.py`; LilyPond no interpreta calderones ni adornos, así que en la
Tocata y en la Quinta se han añadido a mano.

| Melodía del juego | Obra | Transcripción en Mutopia | Licencia |
|---|---|---|---|
| `fur_elise` | Beethoven, Para Elisa (WoO 59) | `BeethovenLv/WoO59/fur_Elise_WoO59` — Stelios Samelis | CC0 1.0 |
| `quinta_sinfonia` | Beethoven, Sinfonía n.º 5, I | `BeethovenLv/O67/Symphony5_1` — Stelios Samelis, adaptada por Johannes Heinecke | CC0 1.0 |
| `pequena_serenata` | Mozart, Pequeña serenata nocturna (KV 525), I | `MozartWA/KV525` — Mike Blackstock | CC0 1.0 |
| `toccata_fuga` | Bach, Tocata y fuga en re menor (BWV 565) | `BachJS/BWV565/ToccataFugue` | CC0 1.0 |
| `primavera_vivaldi` | Vivaldi, La primavera (op. 8 n.º 1), I | `VivaldiA/O8/spring` | CC BY-SA 4.0 |
| `danubio_azul` | J. Strauss II, El Danubio azul (op. 314) | `StraussJJ/O314/blue_danube` — arreglo para piano de Nikos Kouremenos | CC BY-SA 4.0 |
| `gruta_rey_montana` | Grieg, En la gruta del rey de la montaña (op. 46), versión para piano del autor | `GriegE/O46/Dans_l_antre_du_roi_de_la_montagne` — Coyau | CC0 1.0 |
| `canon_re` | Pachelbel, Canon en re | `PachelbelJ/Canon_per_3_Violini_e_Basso` — Michael Fischer v. Mollard | CC BY 4.0 |
| `aleluya` | Händel, El Mesías (HWV 56), coro «Hallelujah» | `HandelGF/HWV56/Messiah` — Nicolas Sceaux | CC BY 4.0 |
| `marcha_turca` | Mozart, Sonata KV 331, III (Rondo alla turca) | `MozartWA/KV331/KV331_3_RondoAllaTurca` — Rune Zedeler y Chris Sawer | CC0 1.0 |
| `claro_de_luna` | Debussy, Suite bergamasque, «Clair de lune» | `DebussyC/L75/debussy_Ste_Bergamesq_Clair` — Keith OHara | CC0 1.0 |
| `sonata_claro_de_luna` | Beethoven, Sonata op. 27 n.º 2, I | `BeethovenLv/O27/moonlight` — Stewart Holmes | CC BY-SA |
| `gymnopedia` | Satie, Gymnopédie n.º 1 | `SatieE/gymnopedie_1` — Evin Robertson | CC0 1.0 |
| `el_animador` | Joplin, The Entertainer | `JoplinS/entertainer` — Chris Sawer | CC0 1.0 |
| `preludio_do` | Bach, Preludio en do mayor (BWV 846) | `BachJS/BWV846/wtk1-prelude1` — Tobias Erbsland | CC0 1.0 |
| `nocturno_chopin` | Chopin, Nocturno op. 9 n.º 2 | `ChopinFF/O9/chopin_nocturne_op9_n2` — Renato Biolcati Rinaldi | CC BY-SA 4.0 |
| `sonata_facil` | Mozart, Sonata KV 545, I | `MozartWA/KV545/K545-1` — Alejandro Sierra | CC BY-SA 4.0 |
| `nana_brahms` | Brahms, Wiegenlied (op. 49 n.º 4) | `BrahmsJ/O49/Wiegenlied` — 森 章吾 | Dominio público |
| `aire_bach` | Bach, Suite n.º 3 (BWV 1068), Aria | `BachJS/BWV1068/bach-air` — Jeff Covey | CC BY-SA 4.0 |
| `ave_maria` | Schubert, Ave María (D 839) | `SchubertF/D839/SchubertF-D839_AveMaria` — Ph. Raynaud | CC0 1.0 |
| `greensleeves` | Greensleeves (tradicional) | `Traditional/greensleeves` — Steve Dunlop | CC0 1.0 |
| `romance_anonimo` | Romance anónimo | `Anonymous/spanish-romance` — Jeff Covey | CC BY-SA 4.0 |
| `minueto_sol` | Minueto en sol mayor (BWV Anh. 114) | `BachJS/BWVAnh114/anna-magdalena-04` — Allen Garvin | CC0 1.0 |

Los fragmentos y las grabaciones que salen de una partitura con licencia **CC BY-SA** o **CC BY**
se comparten con esa misma licencia y con este crédito
([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.es),
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.es)).

## Transcritas para el juego

- `ode_alegria` (Beethoven, Sinfonía n.º 9, «Oda a la alegría»): la melodía original con una
  armonización sencilla, en `partituras/alegria.ly`.
- `cabalgata_valquirias` (Wagner, La valquiria): el tema de las trompas con un acompañamiento
  sencillo, en `partituras/valquirias.ly`.
- Sintonías y efectos (`audio/x/`): música original del juego, en `partituras/efectos.ly`.
- Música de tensión de la cuenta atrás y redoble de «Ver la respuesta» (`audio/x/tension.mp3` y
  `audio/x/redoble.mp3`): música original del juego, escrita nota a nota en `efectos.py`. No cita
  ni imita ninguna sintonía conocida.
- Tema «¿Qué instrumento suena?» (`audio/m/inst_*.mp3`): frases cortas originales del juego, una
  por instrumento, escritas nota a nota en `instrumentos.py`.

## Cómo se rehace

1. `python musica.py recortar <carpeta con los MIDI completos>` deja el fragmento de cada obra en `mid/`.
   (Los MIDI completos salen de compilar con LilyPond las partituras de arriba; solo hace falta para
   cambiar un fragmento.)
2. `python musica.py componer` pasa las frases de `instrumentos.py` a `mid/inst_*.mid`.
3. `python musica.py componer_efectos` pasa la música de tensión y el redoble de `efectos.py` a
   `mid/x_tension.mid` y `mid/x_redoble.mid`.
4. `python musica.py grabar <carpeta del juego>` graba `audio/m/*.mp3` y `audio/x/*.mp3`, y escribe
   `melodias.json`, que `construir.py` copia al juego. Con nombres detrás graba solo esos:
   `python musica.py grabar <carpeta del juego> x_tension x_redoble`.

Hace falta: Python con `mido`, `numpy` y `soundfile`; `fluidsynth`; el banco `FluidR3_GM.sf2`
(en Debian/Ubuntu, paquete `fluid-soundfont-gm`) y `ffmpeg`.
