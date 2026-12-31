# ¿Te suena?

Concurso de preguntas con presentador para jugar en casa. Un móvil lleva la partida y lee las preguntas en voz alta; cada jugador pulsa en esa pantalla o en su propio móvil.

## Jugar

1. Abre la página en el móvil que va a llevar la partida y toca **Crear partida**.
2. En «Nueva partida» aparece la sala: un enlace, un código QR y un código de seis letras.
3. Quien quiera su propio pulsador entra con el enlace (botón **Invitar por WhatsApp**), con el QR o escribiendo el código en **Unirme a una partida**.
4. Cada uno elige color y nombre. Quien no tenga móvil pulsa en la pantalla principal.

Reglas: acertar suma 100 puntos y fallar resta 100; con tres aciertos seguidos cada acierto vale 150. Una de cada cuatro preguntas es un duelo entre dos jugadores y una de cada cinco, un reto para uno solo; en el último cuarto de la partida no hay duelos ni retos.

## Cómo funciona

Es una página estática, sin servidor propio.

- `index.html`, `css/`, `js/`: el juego.
- `audio/`: la voz del presentador, pregrabada (una pregunta y su respuesta por archivo).
- `audio/m/` y `audio/x/`: las melodías de «¿Qué obra es esta?», los instrumentos de «¿Qué instrumento suena?» y las sintonías, grabadas con instrumentos muestreados a partir de partituras libres. Fuentes, licencias y cómo se rehacen: [`herramientas/musica/FUENTES.md`](herramientas/musica/FUENTES.md).
- `js/red.js`: la conexión entre móviles. Usa a la vez tres servidores MQTT públicos y gratuitos (HiveMQ, EMQX y shiftr.io); si uno falla, la partida sigue por los demás. `herramientas/comprobar-en-vivo.js` los comprueba, y también se ejecuta en GitHub Actions. Por ellos solo viajan el código de la sala, los nombres, los puntos y los toques, y no son privados.
- `vendor/`: bibliotecas de terceros (MQTT.js y un generador de códigos QR), con sus licencias.
- `herramientas/`: el guion que genera los datos y el audio, y las pruebas automáticas.
- `herramientas/empaquetar.js`: saca una copia con la voz agrupada (varias preguntas por archivo) para sitios con tope de archivos.

Las partidas no se guardan en ningún servidor: cada móvil recuerda la suya en su navegador.
