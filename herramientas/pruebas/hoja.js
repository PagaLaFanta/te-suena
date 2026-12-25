// Une capturas en una hoja de contactos.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
(async () => {
  const [salida, cols, ...imgs] = process.argv.slice(2);
  const b = await chromium.launch(); const p = await b.newPage({ deviceScaleFactor: 1 });
  const html = '<body style="margin:0;background:#888;display:grid;gap:6px;padding:6px;grid-template-columns:repeat(' + cols + ',max-content)">' +
    imgs.map(f => '<img src="data:image/png;base64,' + fs.readFileSync(f).toString('base64') + '">').join('') + '</body>';
  await p.setContent(html); await p.waitForTimeout(200);
  const el = await p.$('body'); const caja = await el.boundingBox();
  await p.setViewportSize({ width: Math.ceil(caja.width), height: Math.ceil(caja.height) });
  await p.screenshot({ path: salida, fullPage: true }); await b.close();
})();
