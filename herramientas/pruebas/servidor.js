// Servidor MQTT local para las pruebas (sustituye a los servidores públicos).
const http = require('http'); const { WebSocketServer, createWebSocketStream } = require('ws');
const puerto = Number(process.argv[2] || 18883);
const aedes = require('aedes')();
const srv = http.createServer(); const wss = new WebSocketServer({ server: srv });
wss.on('connection', ws => aedes.handle(createWebSocketStream(ws)));
srv.listen(puerto, '127.0.0.1', () => console.log('mqtt', puerto));
