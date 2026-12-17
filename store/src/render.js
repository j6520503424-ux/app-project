const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const D = __dirname, OUT = process.argv[2];
const J = JSON.parse(fs.readFileSync(D + '/shots.json'));
(async () => {
  const b = await chromium.launch();
  for (const [app, list] of Object.entries(J)) for (const [store, w, h] of [['appstore', 1290, 2796], ['play', 1080, 1920]]) {
    const dir = `${OUT}/${app}/${store}`; fs.mkdirSync(dir, { recursive: true });
    const p = await b.newPage({ viewport: { width: w, height: h } });
    for (const [i, [img, lab, hh, pp, dark]] of list.entries()) {
      const q = new URLSearchParams({ img: img + '.png', lab, h: hh, p: pp }); if (dark) q.set('dark', '1');
      await p.goto('file://' + D + '/comp.html?' + q); await p.waitForTimeout(400);
      await p.evaluate(() => document.fonts.ready);
      await p.screenshot({ path: `${dir}/${i + 1}-${img.split('-')[1]}.png` });
    }
    await p.close();
  }
  await b.close();
})();
