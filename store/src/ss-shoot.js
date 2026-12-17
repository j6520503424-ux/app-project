const { chromium } = require('playwright');
const OUT = process.argv[2] || __dirname;
const enc = encodeURIComponent;
const SHOTS = {
  cu: [8106, [['find', '/find'], ['shop', '/shop/demo-shop-mk-carwash'], ['book', '/book/demo-shop-mk-carwash'], ['job', '/job/' + enc('carwash:demo-job-3')], ['extra', '/extra/' + enc('carwash:demo-job-3')], ['pay', '/pay/' + enc('wash:demo-job-5')], ['home', '/'], ['refund', '/refund/' + enc('shoe:demo-job-6')]]],
  ow: [8105, [['home', '/'], ['board', '/board'], ['bookings', '/bookings'], ['job', '/job/demo-job-3'], ['jobextra', '/job/extra?id=demo-job-2'], ['settle', '/settle'], ['profile', '/profile'], ['shop', '/shop'], ['customers', '/customers']]],
};
const hide = () => {
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const hits = []; let n; while ((n = w.nextNode())) if (/^\s*시연/.test(n.nodeValue)) hits.push(n.parentElement);
  for (let el of hits) { while (el.parentElement && el.parentElement.textContent.length < 45 && el.parentElement !== document.body) el = el.parentElement; el.style.display = 'none'; }
  return hits.length;
};
(async () => {
  const b = await chromium.launch();
  for (const [app, [port, list]] of Object.entries(SHOTS)) {
    const ctx = await b.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 3 });
    const p = await ctx.newPage(); p.on('pageerror', e => console.log(app, 'ERR', e.message));
    await p.goto(`http://localhost:${port}/`); await p.waitForTimeout(2500);
    for (const [name, url] of list) {
      await p.goto(`http://localhost:${port}${url}`); await p.waitForTimeout(2200);
      await p.waitForFunction(() => [...document.images].every(i => i.complete), null, { timeout: 8000 }).catch(() => console.log('img wait timeout')); await p.waitForTimeout(600);
      if (name === 'book') { await p.getByText('10:30', { exact: true }).first().click(); await p.waitForTimeout(500); }
      const h = await p.evaluate(hide); await p.waitForTimeout(200);
      await p.screenshot({ path: `${OUT}/${app}-${name}.png` });
      console.log(app, name, 'hidden', h, p.url().replace(/^http:\/\/localhost:\d+/, ''));
    }
    await ctx.close();
  }
  await b.close();
})();
