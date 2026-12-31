#!/bin/bash
cd "$(dirname "$0")"; export HF_HUB_OFFLINE=1
fails=0; s=20000
while :; do
  s=$((s+1000)); qw/bin/python gen_all.py textos.json $s 18 6 > gen_part.log 2>&1; rc=$?
  grep -E 'pendientes|LOTE|FIN|SIGUE|Error' gen_part.log >> gen_run.log; echo "rc=$rc hechos=$(find wav -name '*.wav' ! -name '*.tmp.wav' | wc -l)" >> gen_run.log
  [ $rc -ne 0 ] && { fails=$((fails+1)); [ $fails -ge 3 ] && exit 1; continue; }
  grep -q '^FIN' gen_part.log && break
done
rm -f qc[0-3].json
for i in 0 1 2 3; do OMP_NUM_THREADS=1 wh/bin/python qcs.py $i > qc$i.log 2>&1 & done; wait
cat qc?.log | grep revisados
N=$(find wav -name '*.wav' ! -name '*.tmp.wav' | wc -l); echo "audios=$N"; [ "$N" -eq 912 ]
