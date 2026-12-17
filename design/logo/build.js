// 맡김 로고 파일 만들기: node build.js <Pretendard-ExtraBold.otf> [opentype.js 가 있는 node_modules]
// raw/s1.svg (힉스필드 Recraft 번호표 심볼)에서 군더더기를 빼고, 색 바꾼 판·가로 로고·앱 아이콘·파비콘을 만든다.
const fs = require('fs');
const path = require('path');
const [, , FONT, NM] = process.argv;
const opentype = require(NM ? path.join(NM, 'opentype.js') : 'opentype.js');
const { chromium } = require('playwright');
const D = __dirname;
const out = (f) => path.join(D, f);

const ORANGE = '#FF5A1F', INK = '#17191C', WHITE = '#FFFFFF';
// raw 의 path 4개: 0 흰 배경, 1 검은 테두리, 2 주황 몸통, 3 흰 체크
const raw = fs.readFileSync(out('raw/s1.svg'), 'utf8').replace(/<metadata>[\s\S]*?<\/metadata>/, '');
const paths = [...raw.matchAll(/<path[^>]*\sd="([^"]+)"[^>]*\/>/g)].map((m) => m[1]);
if (paths.length !== 4) throw new Error('raw/s1.svg 모양이 예상과 달라요: path ' + paths.length);
const [, OUTLINE, BODY, CHECK] = paths;
const VB = '473 464 1120 1120'; // 심볼 둘레 (정사각형, 여백 조금)

const sym = (outline, body, check) =>
  `<path fill="${outline}" d="${OUTLINE}"/><path fill="${body}" d="${BODY}"/><path fill="${check}" d="${CHECK}"/>`;
const SYM = {
  color: sym(INK, ORANGE, WHITE), // 밝은 바탕
  white: sym(WHITE, WHITE, ORANGE), // 주황 바탕
  orange: sym(ORANGE, ORANGE, WHITE), // 어두운 바탕
};
const svg = (vb, body, w, h) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"${w ? ` width="${w}" height="${h}"` : ''}>${body}</svg>\n`;

// 글자 "맡김" 을 path 로 (서체가 없어도 똑같이 보이게)
const font = opentype.parse(fs.readFileSync(FONT).buffer.slice(0));
function word(text, size) {
  const p = font.getPath(text, 0, 0, size);
  const b = p.getBoundingBox();
  return { d: p.toPathData(2), x1: b.x1, y1: b.y1, w: b.x2 - b.x1, h: b.y2 - b.y1 };
}
// 가로 로고: 심볼(높이 S) + 간격 + 글자. 글자 높이는 심볼의 약 62%
function lockup(symBody, textColor, sub) {
  const S = 1000, gap = 150;
  const wd = word('맡김', 820);
  const scale = (S * 0.62) / wd.h;
  const tw = wd.w * scale, th = wd.h * scale;
  const tx = S + gap, ty = (S - th) / 2;
  let extra = '', W = tx + tw;
  if (sub) {
    const sd = word(sub, 820), ss = (S * 0.3) / sd.h;
    const sx = W + gap * 0.7, sy = ty + th - sd.h * ss;
    extra = `<g transform="translate(${sx - sd.x1 * ss} ${sy - sd.y1 * ss}) scale(${ss})"><path fill="${textColor}" fill-opacity="0.6" d="${sd.d}"/></g>`;
    W = sx + sd.w * ss;
  }
  const body = `<svg x="0" y="0" width="${S}" height="${S}" viewBox="${VB}">${symBody}</svg>` +
    `<g transform="translate(${tx - wd.x1 * scale} ${ty - wd.y1 * scale}) scale(${scale})"><path fill="${textColor}" d="${wd.d}"/></g>` + extra;
  return svg(`0 0 ${Math.ceil(W)} ${S}`, body);
}

// 앱 아이콘: 바탕색 + 가운데 심볼 (iOS 는 둥근 모서리를 OS 가 깎으므로 네모 그대로)
const icon = (bg, symBody, ratio = 0.62, round = 0) => {
  const N = 1024, s = N * ratio, o = (N - s) / 2;
  return svg(`0 0 ${N} ${N}`, `${bg ? `<rect width="${N}" height="${N}" rx="${round}" fill="${bg}"/>` : ''}<svg x="${o}" y="${o}" width="${s}" height="${s}" viewBox="${VB}">${symBody}</svg>`);
};

const files = {
  'symbol.svg': svg(VB, SYM.color),
  'symbol-white.svg': svg(VB, SYM.white),
  'symbol-orange.svg': svg(VB, SYM.orange),
  'logo.svg': lockup(SYM.color, INK),
  'logo-dark.svg': lockup(SYM.orange, WHITE),
  'logo-owner.svg': lockup(SYM.color, INK, '사장님'),
  'logo-owner-dark.svg': lockup(SYM.orange, WHITE, '사장님'),
};
for (const [f, s] of Object.entries(files)) fs.writeFileSync(out(f), s);

// PNG 로 굽기
const png = [
  // [파일, svg, 가로, 세로, 투명 배경?]
  ['png/logo.png', files['logo.svg'], 0, 240, true],
  ['png/logo-dark.png', files['logo-dark.svg'], 0, 240, true],
  ['png/logo-owner.png', files['logo-owner.svg'], 0, 240, true],
  ['png/app-icon-customer.png', icon(ORANGE, SYM.white), 1024, 1024],
  ['png/app-icon-owner.png', icon('#17181C', SYM.orange), 1024, 1024],
  ['png/insta-profile.png', icon(ORANGE, SYM.white, 0.56), 1080, 1080],
  ['png/favicon-512.png', icon(ORANGE, SYM.white, 0.66, 230), 512, 512, true],
  ['png/favicon-180.png', icon(ORANGE, SYM.white, 0.66), 180, 180],
  ['png/favicon-48.png', icon(ORANGE, SYM.white, 0.7, 230), 48, 48, true],
  ['png/favicon-32.png', icon(ORANGE, SYM.white, 0.72, 230), 32, 32, true],
  ['png/symbol-512.png', svg(VB, SYM.color), 512, 512, true],
  ['png/mark-white-96.png', svg(VB, SYM.white), 96, 96, true],
];
// 앱에 바로 넣는 파일
const app = (a, bg, symBody) => [
  [`../../apps/${a}/assets/images/icon.png`, icon(bg, symBody), 1024, 1024],
  [`../../apps/${a}/assets/images/android-icon-background.png`, svg('0 0 10 10', `<rect width="10" height="10" fill="${bg}"/>`), 512, 512],
  // 안드로이드 전경: 가운데 66% 안전 영역 안에
  [`../../apps/${a}/assets/images/android-icon-foreground.png`, icon(null, symBody, 0.46), 512, 512, true],
  [`../../apps/${a}/assets/images/android-icon-monochrome.png`, icon(null, sym(WHITE, WHITE, '#000000'), 0.46), 432, 432, true, 'mono'],
  [`../../apps/${a}/assets/images/favicon.png`, icon(bg, symBody, 0.7, 230), 48, 48, true],
  [`../../apps/${a}/assets/images/splash-icon.png`, svg(VB, symBody), 228, 228, true],
  [`../../apps/${a}/assets/images/mark-white.png`, svg(VB, SYM.white), 96, 96, true],
];
png.push(...app('customer', ORANGE, SYM.white), ...app('owner', '#17181C', SYM.orange));

(async () => {
  fs.mkdirSync(out('png'), { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage();
  for (const [f, s, w0, h, transparent, mode] of png) {
    const vb = s.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
    const w = w0 || Math.round((h * vb[2]) / vb[3]);
    await p.setViewportSize({ width: w, height: h });
    await p.setContent(`<html><body style="margin:0;background:transparent">${s.replace('<svg ', `<svg style="display:block;width:${w}px;height:${h}px" `)}</body></html>`);
    const file = out(f);
    await p.screenshot({ path: file, omitBackground: !!transparent });
    if (mode === 'mono') {
      // 흰 부분만 남기고 검은 체크는 구멍으로
      const buf = await p.evaluate(async ({ w, h }) => {
        const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
        const img = new Image(); img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(document.querySelector('svg').outerHTML)));
        await img.decode(); x.drawImage(img, 0, 0, w, h);
        const d = x.getImageData(0, 0, w, h);
        for (let i = 0; i < d.data.length; i += 4) { const a = d.data[i + 3] * (d.data[i] / 255); d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; d.data[i + 3] = a; }
        x.putImageData(d, 0, 0); return c.toDataURL('image/png');
      }, { w, h });
      fs.writeFileSync(file, Buffer.from(buf.split(',')[1], 'base64'));
    }
    console.log(f, w + 'x' + h);
  }
  await b.close();
})();
