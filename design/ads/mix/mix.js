// 세그먼트: [폴더, 원본 시작, 원본 끝, 배속]
const { chromium } = require('playwright'); const fs = require('fs');
const [,, out, only] = process.argv; const FPS = 30;
const SEG = [['b', 0, 2.2, 1], ['a', 0, 3.6, 1.5], ['a', 3.6, 7.0, 1.5], ['a', 7.0, 10.6, 1.4], ['b', 4.3, 6.4, 1], ['a', 10.6, 15.2, 1.4], ['b', 8.5, 10.6, 1], ['a', 15.2, 18.0, 1.2], ['a', 18.0, 22.2, 1.3]];
(async () => {
  const b = await chromium.launch(); const pages = {};
  for (const k of ['a', 'b']) { const p = await b.newPage({ viewport: { width: 1080, height: 1920 } }); await p.goto('file://' + __dirname + '/' + k + '/ad.html'); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(500); pages[k] = p; }
  let n = 0, total = 0; const marks = [];
  for (const [k, s, e, sp] of SEG) {
    const frames = Math.round((e - s) / sp * FPS); marks.push(total.toFixed(2)); total += frames / FPS;
    for (let i = 0; i < frames; i++, n++) {
      if (only && !only.split(',').includes(String(n))) continue;
      const t = Math.min(e - 0.001, s + (i / FPS) * sp);
      await pages[k].evaluate(t => window.render(t), t);
      await pages[k].screenshot({ path: `${out}/f${String(n).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92 });
    }
  }
  console.log('frames', n, 'sec', total.toFixed(2), 'cuts', marks.join(' '));
  await b.close();
})();
