// Genera la imagen de vista previa (og.png) y el icono para iOS a partir de la portada y del icono SVG.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const RAIZ = path.resolve(__dirname, '../..');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await p.addInitScript(() => { window.TS_PRUEBA = { velocidad: 1, servidores: ['ws://127.0.0.1:18883'] }; });
  await p.goto('http://127.0.0.1:4173/index.html'); await p.waitForFunction(() => window.TSJuego); await p.evaluate(() => document.fonts.ready);
  await p.addStyleTag({ content: '.app{max-width:none}.portada-acciones,.portada-barra,.micro{display:none!important}.pantalla{padding:0!important}.portada-centro{gap:44px}.rotulo{padding:56px 76px 48px;border-radius:44px;border-width:4px}.rotulo-texto{font-size:150px}.rotulo-texto span{display:inline}.lema{font-size:40px;max-width:none;color:#fff6e0}.bombillas i{width:16px;height:16px;margin:-8px 0 0 -8px;animation:none!important;opacity:1!important}' });
  await p.evaluate(() => { document.querySelector('.lema').textContent = 'Entra con tu móvil y coge tu pulsador'; window.dispatchEvent(new Event('resize')); });
  await p.waitForTimeout(500);
  await p.screenshot({ path: path.join(RAIZ, 'og.png') });
  const q = await b.newPage({ viewport: { width: 180, height: 180 }, deviceScaleFactor: 1 });
  await q.setContent('<body style="margin:0">' + fs.readFileSync(path.join(RAIZ, 'icono.svg'), 'utf8') + '</body>');
  await q.screenshot({ path: path.join(RAIZ, 'icono-180.png') });
  await b.close(); console.log('imágenes listas');
})();
