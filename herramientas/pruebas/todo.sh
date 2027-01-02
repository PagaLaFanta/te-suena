#!/bin/bash
# Pasa toda la batería, de cuatro en cuatro. Uso: ./todo.sh <prefijo> [web|claude]
cd "$(dirname "$0")"
P=$1; CUAL=${2:-web}
ej() { n=$1; shift; (timeout 295 node "$@" > "z_${P}_$n.log" 2>&1; echo "salida $?" >> "z_${P}_$n.log") & }
if [ "$CUAL" = web ]; then
  ej c_solo canciones.js solo; ej c_caida canciones.js caida; ej c_sin canciones.js sin; ej c_sincors canciones.js sincors; wait
  ej c_bloqueo canciones.js bloqueo; ej c_audiocaido canciones.js audiocaido; ej c_sala canciones.js sala; ej audio audio.js; wait
  ej c_artista canciones.js artista; ej c_bandas canciones.js bandas; ej c_mezcla canciones.js mezcla; ej c_tambien canciones.js tambien; wait
else
  ej audio audio.js; ej verclaude2 verclaude.js; wait
fi
ej f_solo fotos.js solo; ej f_caida fotos.js caida; ej f_sinotra fotos.js sinotra; ej f_lenta fotos.js lenta; wait
ej f_pausa fotos.js pausa; ej f_recarga fotos.js recarga; ej f_nitida fotos.js nitida; if [ "$CUAL" = web ]; then ej f_sala fotos.js sala; fi; wait
ej ch_com chispa.js comentarios; ej ch_flo chispa.js flojos; ej ch_par chispa.js partida; ej ch_mus chispa.js musica; wait
ej ch_pre chispa.js premios; ej nombres nombres.js; ej niveles niveles.js; if [ "$CUAL" = web ]; then ej f_salanitida fotos.js salanitida; fi; wait
ej d_solo desempate.js solo; ej d_tope desempate.js tope; ej d_equipos desempate.js equipos; ej d_sala desempate.js sala; wait
ej musica musica.js; ej v_pausa varias.js pausa; ej v_recarga varias.js recarga; ej v_sinaudio varias.js sinaudio; wait
ej v_ajustes varias.js ajustes; ej v_lectura varias.js lectura; ej v_directo varias.js directo; ej v_temas varias.js temas; wait
ej rebote rebote.js; ej verclaude verclaude.js; ej n_reto nuevo.js reto; ej n_premios nuevo.js premios; wait
ej n_repetir nuevo.js repetir; ej n_equipos nuevo.js equipos; ej o_solo ocho.js solo; ej sala sala.js; wait
ej partidas partidas.js 41 4; ej mono mono.js 9 500; ej salamono salamono.js 5 300; ej salavoto salavoto.js; wait
ej salaequipos salaequipos.js; ej o_sala ocho.js sala; ej partidas2 partidas.js 52 4; ej mono2 mono.js 15 500; wait
ej maq1 maqueta.js 320x568,360x520,360x640; ej maq2 maqueta.js 390x844,430x932,768x1024; ej maq3 maqueta.js 1280x720,844x390,640x360; ej maq4 maqueta.js 360x640,844x390 x equipos 8; wait
ej maqm maquetamando.js; ej maqm8 maquetamando.js 360x640,844x390 x equipos 8; ej maq5 maqueta.js 390x844,640x360 x equipos4 6; wait
# (a solas: mide tiempos de verdad, y con otras pruebas a la vez se descuadra)
if [ "$CUAL" = web ]; then ej justo justo.js; wait; fi
echo FIN > "z_${P}_FIN.log"
