// Sala simulada para las pruebas: imita la sala («room») de Claude entre varias páginas,
// cada una en su propio contexto de navegador (como móviles distintos).
function instalar() {
  const yo = 'p' + Math.random().toString(36).slice(2, 12);
  let mia = {};
  const otros = new Map();
  const oyentes = new Set();
  let programado = false;
  const copia = o => JSON.parse(JSON.stringify(o));
  const congelar = o => { Object.values(o).forEach(v => { if (v && typeof v === 'object') congelar(v); }); return Object.freeze(o); };
  const lista = () => {
    const v = [{ peer: yo, by: null, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: congelar(copia(mia)), updatedAt: Date.now() }];
    otros.forEach((o, id) => v.push({ peer: id, by: null, isMe: false, sameTab: false, kind: 'viewer', guest: true, presence: o.presence, updatedAt: o.t }));
    return Object.freeze(v.map(Object.freeze));
  };
  const programar = () => { if (programado) return; programado = true; setTimeout(() => { programado = false; const peers = lista(); oyentes.forEach(fn => fn({ peers, joined: [], left: [], updated: [] })); }, 12); };
  const enviar = m => { if (window.__salaCortada) return; window.__salaEnviar(m); };
  window.__salaRecibir = m => {
    if (window.__salaCortada || m.id === yo) return;
    if (m.t === 'pres') { otros.set(m.id, { presence: congelar(copia(m.p)), t: Date.now() }); programar(); }
    else if (m.t === 'adios') { if (otros.delete(m.id)) programar(); }
    else if (m.t === 'hola') { enviar({ t: 'pres', id: yo, p: mia }); }
  };
  const room = {
    presence(parche) {
      const n = Object.assign({}, mia);
      Object.keys(parche).forEach(k => { if (parche[k] === null) delete n[k]; else n[k] = copia(parche[k]); });
      const bytes = new TextEncoder().encode(JSON.stringify(n)).length;
      window.__salaBytesMax = Math.max(window.__salaBytesMax || 0, bytes);
      if (bytes > 4096) return Promise.reject({ code: 'invalid_argument', message: 'más de 4 KiB' });
      mia = n; enviar({ t: 'pres', id: yo, p: mia }); programar(); return Promise.resolve();
    },
    peers: lista,
    onPeers(fn) { oyentes.add(fn); programar(); return () => oyentes.delete(fn); },
    connected: () => !window.__salaCortada,
    onConnection(fn) { setTimeout(() => fn(true), 0); return () => {}; },
    emit: () => Promise.resolve(), on: () => () => {}, join: () => Promise.reject({ code: 'not_permitted' }),
  };
  window.__sala = { yo, room, forzar: ts => room.presence({ ts }) };
  window.claude = { use: nombre => new Promise(res => setTimeout(() => res(nombre === 'room' ? room : null), 40)) };
  window.addEventListener('DOMContentLoaded', () => enviar({ t: 'hola', id: yo }));
}
function crearSala() {
  const miembros = new Map();
  const difundir = (origen, m) => { for (const p of miembros.keys()) if (p !== origen && !p.isClosed()) p.evaluate(x => window.__salaRecibir && window.__salaRecibir(x), m).catch(() => {}); };
  return {
    async unir(page) {
      miembros.set(page, { id: null });
      await page.exposeBinding('__salaEnviar', ({ page: origen }, m) => {
        const yo = miembros.get(origen); if (!yo) return;
        if (yo.id && yo.id !== m.id) difundir(origen, { t: 'adios', id: yo.id });
        yo.id = m.id; difundir(origen, m);
      });
      page.on('close', () => { const yo = miembros.get(page); miembros.delete(page); if (yo && yo.id) difundir(page, { t: 'adios', id: yo.id }); });
      await page.addInitScript(instalar);
    },
  };
}
module.exports = { crearSala };
