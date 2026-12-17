const { chromium } = require('playwright');
const [,, dir, mode, what] = process.argv; // what: "preview" or "frames"
(async () => {
  const H = mode === 'feed' ? 1350 : 1920;
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: H }, deviceScaleFactor: 1 });
  await p.goto(`file://${dir}/index.html${mode === 'feed' ? '#feed' : ''}`);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(300);
  if (what === 'preview') {
    const ts = [2.6, 6.2, 9.9, 13.0, 15.5, 18.6, 3.5];
    for (const [i, t] of ts.entries()) { await p.evaluate((t) => render(t), t); await p.screenshot({ path: `${dir}/pv-${mode}-${i}.jpg`, type: 'jpeg', quality: 80 }); }
  } else {
    const fps = 30, n = Math.round((await p.evaluate(() => DUR)) * fps);
    for (let f = 0; f < n; f++) { await p.evaluate((t) => render(t), f / fps); await p.screenshot({ path: `${dir}/frames/${String(f).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92 }); }
    console.log('frames', n);
  }
  await b.close();
})();
