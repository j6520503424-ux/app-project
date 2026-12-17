const { chromium } = require('playwright');
const path = require('path');
const R = process.argv[2], F = process.argv[3];
const ads = [
  { id: 'A', img: 'a-45.png', pos: '30% 50%', h1: '매달 나가는 앱 사용료,<br>맡김은 <em>0원</em>이에요', sub: '입점비 0원 · 수수료 5% (카드 수수료 포함)' },
  { id: 'B', img: 'b-45.png', img916: 'b-916.png', drop916: 300, pos: '40% 50%', h1: '추가금은 손님이<br><em>문자로 직접 동의</em>해요', sub: '맡을 때 사진, 동의 기록이 다 남아요' },
  { id: 'C', img: 'c-45.png', img916: 'c-916.png', pos: '45% 50%', h1: '작업 중 예약 전화 대신<br><em>바로 확정</em>되는 예약', sub: '손님이 가격표에서 고르고 빈 시간에 예약해요' },
  { id: 'P1', img: 'a-45.png', pos: '30% 50%', h1: '사장님, 아직도<br><em>전화로 예약</em> 받으세요?', sub: '빈 시간만 열어 두면 손님이 골라서 예약해요' },
  { id: 'P2', img: 'b-45.png', img916: 'b-916.png', drop916: 300, pos: '40% 50%', h1: '사장님, 아직도<br><em>전화로 예약</em> 받으세요?', sub: '빈 시간만 열어 두면 손님이 골라서 예약해요' },
  { id: 'P3', img: 'c-45.png', img916: 'c-916.png', pos: '45% 50%', h1: '사장님, 아직도<br><em>전화로 예약</em> 받으세요?', sub: '빈 시간만 열어 두면 손님이 골라서 예약해요' },
];
const css = (W, H, story) => `
@font-face{font-family:P;src:url(file://${F}/Pretendard-Medium.otf);font-weight:500}
@font-face{font-family:P;src:url(file://${F}/Pretendard-Bold.otf);font-weight:700}
@font-face{font-family:P;src:url(file://${F}/Pretendard-ExtraBold.otf);font-weight:800}
*{margin:0;box-sizing:border-box}
body{background:#3a3634;width:${W}px;height:${H}px;overflow:hidden;font-family:P;word-break:keep-all}
.bg{position:absolute;inset:0;background-size:cover}
.shade{position:absolute;left:0;right:0;top:0;height:${story ? 62 : 56}%;background:linear-gradient(180deg,rgba(12,13,15,.78) 0%,rgba(12,13,15,.55) 45%,rgba(12,13,15,0) 100%)}
.top{position:absolute;left:72px;right:72px;top:${story ? 300 : 84}px;color:#fff}
.chip{display:inline-flex;align-items:center;gap:12px;font-weight:700;font-size:30px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.28);padding:10px 20px 10px 10px;border-radius:999px}
.chip i{width:44px;height:44px;border-radius:12px;background:#ff5a1f;display:grid;place-items:center;font-style:normal;font-size:26px;font-weight:800}
h1{font-weight:800;font-size:${story ? 78 : 74}px;line-height:1.24;letter-spacing:-.025em;margin:34px 0 22px;text-shadow:0 2px 18px rgba(0,0,0,.25)}
h1 em{font-style:normal;color:#ff8a5c}
.sub{font-weight:500;font-size:36px;color:rgba(255,255,255,.92)}
.bar{position:absolute;left:48px;right:48px;bottom:${story ? 330 : 48}px;background:#fff;border-radius:28px;padding:30px 34px;display:flex;align-items:center;justify-content:space-between;box-shadow:0 12px 40px rgba(0,0,0,.25)}
.bar b{display:block;font-size:38px;font-weight:800;color:#17191c;letter-spacing:-.02em}
.bar span{display:block;font-size:26px;font-weight:500;color:#6b7078;margin-top:4px}
.btn{background:#ff5a1f;color:#fff;font-weight:800;font-size:32px;padding:24px 30px;border-radius:20px;white-space:nowrap}
`;
(async () => {
  const b = await chromium.launch();
  for (const story of [false, true]) {
    const [W, H] = story ? [1080, 1920] : [1080, 1350];
    for (const a of ads.filter((x) => !process.argv[4] || x.id.startsWith(process.argv[4]))) {
      const img = story && a.img916 ? a.img916 : a.img;
      const pos = story && a.img916 ? '50% 50%' : a.pos;
      const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
      const html = path.join(F, `ad-${a.id}-${story}.html`); require('fs').writeFileSync(html, `<!doctype html><html><head><style>${css(W, H, story)}</style></head><body>
        <div class="bg" style="${story && a.drop916 ? `top:${a.drop916}px;bottom:-${a.drop916}px;background-position:50% 0;` : ""}background-image:url(file://${R}/raw/${img});background-position:${story && a.drop916 ? '50% 0' : pos}"></div>${story && a.drop916 ? `<div style="position:absolute;left:0;right:0;top:${a.drop916}px;height:320px;background:linear-gradient(#3a3634,rgba(58,54,52,0))"></div>` : ""}<div class="shade"></div>
        <div class="top"><span class="chip"><i><img src="file:///home/user/app-project/design/logo/png/mark-white-96.png" style="width:30px;height:30px"></i>맡김 사장님</span><h1>${a.h1}</h1><p class="sub">${a.sub}</p></div>
        <div class="bar"><div><b>입점비 0원 · 월 사용료 0원</b><span>예약 · 사진 기록 · 추가금 동의 · 정산</span></div><div class="btn">사전 입점 신청</div></div>
        </body></html>`); await p.goto('file://' + html, { waitUntil: 'load' });
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(150);
      const out = `${R}/ad-${a.id}-${story ? '9x16' : '4x5'}.jpg`;
      await p.screenshot({ path: out, type: 'jpeg', quality: 90 });
      console.log(out);
      await p.close();
    }
  }
  await b.close();
})();
