const { chromium } = require('playwright');
const [,, out, h = '1920', only, page = 'ad.html'] = process.argv; const fps = 30, H = +h;
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: H } });
  await p.goto('file://' + __dirname + '/' + page + '?h=' + H); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(500);
  const dur = await p.evaluate(() => window.DUR);
  const ts = only ? only.split(',').map(Number) : [...Array(Math.round(dur * fps)).keys()].map(i => i / fps);
  for (let i = 0; i < ts.length; i++) {
    await p.evaluate(t => window.render(t), ts[i]);
    await p.screenshot({ path: `${out}/f${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92 });
  }
  await b.close(); console.log('frames', ts.length, 'dur', dur);
})();
