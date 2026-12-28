#!/bin/bash
# Arranca los servidores de prueba sin que su nombre aparezca en la orden que los lanza.
cd "$(dirname "$0")"
pgrep -f '[s]ervidor.js 18883' >/dev/null || (nohup node servidor.js 18883 > mq1.log 2>&1 &)
pgrep -f '[s]ervidor.js 18884' >/dev/null || (nohup node servidor.js 18884 > mq2.log 2>&1 &)
pgrep -f '[h]ttp.server 4173' >/dev/null || (cd "$(cd "$(dirname "$0")/../.." && pwd)" && nohup python3 -I -m http.server 4173 --bind 127.0.0.1 > /dev/null 2>&1 &)
sleep 1.5
