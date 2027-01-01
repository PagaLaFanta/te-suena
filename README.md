# ¿Te suena?

Concurso de preguntas con presentador para jugar en casa, de dos a ocho jugadores. Un móvil lleva la partida y lee las preguntas en voz alta; cada jugador pulsa en esa pantalla o en su propio móvil.

## Jugar

1. Abre la página en el móvil que va a llevar la partida y toca **Crear partida**.
2. En «Nueva partida» aparece la sala: un enlace, un código QR y un código de seis letras.
3. Quien quiera su propio pulsador entra con el enlace (botón **Invitar por WhatsApp**), con el QR o escribiendo el código en **Unirme a una partida**.
4. Cada uno elige color y nombre. Quien no tenga móvil pulsa en la pantalla principal.

Reglas: acertar suma 100 puntos y fallar resta 100; con tres aciertos seguidos cada acierto vale 150. Una de cada cuatro preguntas es un duelo entre dos jugadores y una de cada cinco, un reto para uno solo: sus rivales votan el tema entre tres (cada uno en su móvil, o con un toque por persona en la pantalla principal) y, si empatan, se elige a suertes entre los empatados. En el último cuarto de la partida no hay duelos ni retos. Si al acabar hay empate en cabeza, se hace una pregunta de desempate solo para los empatados (por equipos, para todos): quien acierta se pone por delante y quien falla, por detrás; si nadie pulsa se hace otra, hasta tres, y si el empate sigue, queda en empate. Al final se anuncian tres premios: al más rápido con el pulsador, a la mejor racha de aciertos y al más fallón.

Modo por equipos: al preparar la partida, quien la lleva puede cambiar «Individual» por «Por equipos» y repartir a los jugadores entre los equipos Sol y Luna (con las flechas de cada jugador o con «Mezclar equipos al azar»). Cada jugador conserva su color y su pulsador, y sus puntos suman para su equipo; los duelos son siempre entre rivales, el tema de un reto lo vota el equipo contrario y gana el equipo que más suma. Los premios del final siguen siendo individuales.

Tema «Canciones»: en lugar de una pregunta suena un trozo de una canción famosa y hay que decir cuál es; más o menos una de cada tres veces se pregunta quién la canta en vez del título. Se puede pulsar en cuanto empieza a sonar. Los trozos son los fragmentos de 30 segundos que ofrece Apple Music: suenan solo en el móvil que lleva la partida, que necesita conexión (cada canción gasta alrededor de 1 MB de datos). Si una canción no se puede cargar, la ronda sigue con otra pregunta.

Tema «Bandas Sonoras»: funciona igual, con fragmentos de Apple Music, pero suena la música de una película o de una serie y hay que decir de cuál es. Hay bandas sonoras de cine, canciones de Disney y Pixar, sintonías de series y de programas de la tele y cabeceras de anime. Cuando una música es famosa por más de una película o serie, con la respuesta aparece «También suena en…» y el presentador lo dice: cualquiera de ellas se da por buena.

Tema «Fotos»: en lugar de una pregunta sale una foto —un lugar, un monumento, un personaje histórico, un cuadro famoso, una escultura o un objeto— y hay que decir qué es o quién es. La foto aparece borrosa y se va aclarando durante unos segundos; se puede pulsar desde el primer momento, y si alguien pulsa se queda como estaba. Al preparar la partida se puede elegir que las fotos salgan nítidas desde el principio (bloque «Fotos»: Difuminadas o Nítidas). Se ve en la pantalla principal y en el móvil de cada jugador. Las fotos son de [Wikimedia Commons](https://commons.wikimedia.org/), de dominio público o con licencia libre: con la respuesta se enseña de quién es cada una, con un enlace a su página, y la lista completa está en [`img/CREDITOS.md`](img/CREDITOS.md).

Nivel de fotos y música: las fotos, las canciones, las bandas sonoras y la música clásica están clasificadas en tres niveles (1, las que reconoce casi todo el mundo; 2, las de dificultad media; 3, las difíciles, para quien sabe mucho). Al preparar la partida se elige hasta qué nivel salen; de entrada, hasta el 2, para que nadie se frustre con las más difíciles. En estos temas cuenta el nivel y no «Familiar / Adultos / Mixta». La clasificación está en `herramientas/niveles.json`.

El presentador llama por su nombre a quien se llame Jeny, Dani, Antonio, Juan, Chispa, Mami, Mariam, Carmen, Víctor, Papá, Mamá, Yasmina, Amira, Leila, María, Soto o Vicky (da igual con tilde o sin ella, en mayúsculas o en minúsculas): «¡Dani ha pulsado primero!». A los demás, y a dos jugadores que se llamen igual, los sigue llamando por el color de su pulsador. Son los nombres que tiene grabados: para añadir otro hay que grabar sus frases (`f/pulsa_n_<nombre>`, `gana_n_`, `reto_n_`, `color_n_` y `duelo1_n_` en `herramientas/textos.json`) y apuntarlo en `NOMBRES_CON_VOZ` (`js/juego.js`).

En su móvil, cada jugador ve la pregunta escrita, el marcador de todos y su pulsador. Si alguien no ha oído bien la pregunta, «Repetir pregunta» hace que el presentador la lea otra vez y la cuenta atrás vuelve a empezar.

## Cómo funciona

Es una página estática, sin servidor propio.

- `index.html`, `css/`, `js/`: el juego.
- `audio/`: la voz del presentador, pregrabada (una pregunta y su respuesta por archivo).
- `audio/m/` y `audio/x/`: las melodías de «¿Qué obra es esta?», los instrumentos de «¿Qué instrumento suena?» y las sintonías, grabadas con instrumentos muestreados a partir de partituras libres. Fuentes, licencias y cómo se rehacen: [`herramientas/musica/FUENTES.md`](herramientas/musica/FUENTES.md).
- `js/canciones.js`: los temas «Canciones» y «Bandas Sonoras». El juego no guarda música: de cada canción solo conoce el número de su pista en el catálogo de Apple Music (`herramientas/canciones.json`). Cuando toca, pregunta a Apple (`itunes.apple.com/lookup`) dónde está su fragmento de 30 segundos y lo reproduce desde los servidores de Apple, sin descargarlo; con la respuesta se enlaza la canción en Apple Music. La lista de canciones está en `herramientas/questions.js`; `herramientas/canciones.js --por-artista` busca la pista de cada una entre las canciones de su artista (los números de artista están en `herramientas/artistas.json`) y `herramientas/canciones.js --repasar` comprueba que las pistas siguen teniendo fragmento. Las canciones que Apple marca como de letra explícita solo salen en las partidas para adultos. Las bandas sonoras van igual: la lista (`BANDAS`) está en `herramientas/questions.js`, las pistas en `herramientas/bandas.json` y las busca `herramientas/bandas.js` (números de artista en `herramientas/compositores.json`; con `apple: <número>` en la lista se da la pista directamente; `--repasar` comprueba los fragmentos). En `tambien` van las otras películas o series famosas donde suena la misma música: se enseñan con la respuesta y el presentador las dice.
- `js/fotos.js` e `img/f/`: el tema «Fotos». Las fotos van dentro del juego, reducidas; `herramientas/fotos.py` las baja de Wikimedia Commons a partir de la lista de `herramientas/questions.js` (`FOTOS`), comprueba que la licencia de cada una permite usarla y apunta su autor, su licencia y su página en `herramientas/fotos.json` y en [`img/CREDITOS.md`](img/CREDITOS.md). Cada foto sigue siendo de su autor y conserva su licencia. La herramienta se presenta a Commons con la dirección de este repositorio, como piden sus normas, y va despacio a propósito.
- `js/red.js`: la conexión entre móviles. Usa a la vez tres servidores MQTT públicos y gratuitos (HiveMQ, EMQX y shiftr.io); si uno falla, la partida sigue por los demás. `herramientas/comprobar-en-vivo.js` los comprueba, y también se ejecuta en GitHub Actions. Por ellos solo viajan el código de la sala, los nombres, los puntos y los toques, y no son privados.
- `vendor/`: bibliotecas de terceros (MQTT.js y un generador de códigos QR), con sus licencias.
- `herramientas/`: el guion que genera los datos y el audio, y las pruebas automáticas.
- `herramientas/empaquetar.js`: saca una copia con la voz y las fotos agrupadas (varias por archivo) para sitios con tope de archivos. Las fotos van en láminas (imágenes con varias fotos, que monta `herramientas/laminas.py`) y el juego recorta de ellas la que toca.

Las partidas no se guardan en ningún servidor: cada móvil recuerda la suya en su navegador.
