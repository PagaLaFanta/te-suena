# La voz del presentador

Los audios del juego están ya grabados en `audio/`: para jugar no hace falta nada de esta carpeta.
Aquí se guarda lo necesario para grabar frases o preguntas nuevas **con la misma voz**.

- `referencia.wav`: muestra de la voz del presentador (voz sintética, creada con Qwen3-TTS VoiceDesign).
  Su texto es: «¡Bienvenidos a Te Suena! Dedos en los pulsadores... ¡empezamos!».
- `generar.py`: clona esa voz con el modelo `Qwen/Qwen3-TTS-12Hz-1.7B-Base` (se descarga de Hugging Face
  a `models/qb`) y graba en `wav/` cada texto de `../textos.json` que aún no tenga audio.
- `ejecutar.sh`: repite `generar.py` por tandas hasta terminar (el script original; las rutas son las del
  entorno donde se grabó y hay que adaptarlas).

Se grabó sin tarjeta gráfica, solo con procesador: unas horas para los 912 audios.
Paquetes usados: qwen-tts 0.1.1, torch 2.16.0, transformers 4.57.3, soundfile 0.14.0.
Después, `../construir.py` convierte los WAV en los MP3 que usa el juego.
