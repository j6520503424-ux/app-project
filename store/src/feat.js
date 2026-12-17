const { chromium } = require('playwright'); const D = __dirname, O = process.argv[2];
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1024, height: 500 } });
for (const [app, n, h, pp, a, c] of [
 ['customer', '맡김', '맡기고 기다리는 가게,<br>한 앱에서', '예약 · 맡긴 일 사진 · 추가금 동의 · 결제', 'cu-home.png', 'cu-extra.png'],
 ['owner', '맡김 사장님', '예약 받고, 사진 남기고,<br>정산까지', '입점비 0원 · 월 사용료 0원', 'ow-home.png', 'ow-job.png']]) {
  await p.goto('file://' + D + '/feat.html?' + new URLSearchParams({ n, h, p: pp, a, c })); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
  await p.screenshot({ path: `${O}/${app}/play/feature-1024x500.png` }); }
await b.close(); })();
