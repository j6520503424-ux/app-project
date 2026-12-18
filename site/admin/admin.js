// 맡김 운영 페이지 (matgim.app/admin)
//
// 보안 메모
//  · 이 파일에는 비밀 값이 없다. 공개 키(publishable)만 쓰고, 권한은 DB 가 정한다
//    (운영자 명단 + 2단계 인증(aal2) 를 모든 운영자 함수가 먼저 확인 → supabase/migrations/20270102000000_admin.sql).
//  · 손님·사장님이 쓴 글(후기·환불 사유·가게 이름 등)은 textContent 로만 넣는다. innerHTML 은 쓰지 않는다.
//  · 로그인 정보는 sessionStorage (탭을 닫으면 사라짐). 30분 동안 아무것도 안 하면, 또는 로그인 12시간 뒤 자동 로그아웃.
//  · 통장 사본·환불 사진은 로그인 토큰으로 직접 받아 화면에서만 보여 준다 (공유 가능한 주소를 만들지 않음).
'use strict';

(() => {
  const SB = 'https://thjlhkjsagusfcfhauon.supabase.co';
  const KEY = 'sb_publishable_E9mnUBqiVUyXI3aWNd7kgw_ab4nQvPj';
  const STORE = 'matgim-admin';
  const IDLE_MS = 30 * 60 * 1000;
  const MAX_MS = 12 * 60 * 60 * 1000;

  const app = document.getElementById('app');

  // ── 화면 조각 (글자는 늘 textContent) ─────────────────────
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = String(v);
        else if (k === 'value') el.value = v;
        else if (k === 'checked') el.checked = !!v;
        else if (k === 'disabled') el.disabled = !!v;
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, String(v));
      }
    }
    add(el, kids);
    return el;
  }
  function add(el, kids) {
    for (const k of kids) {
      if (k == null || k === false) continue;
      if (Array.isArray(k)) add(el, k);
      else if (k instanceof Node) el.appendChild(k);
      else el.appendChild(document.createTextNode(String(k)));
    }
  }
  const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); };
  const won = (n) => (Number(n) || 0).toLocaleString('ko-KR') + '원';
  const when = (s) => (s ? new Date(s).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
  const day = (s) => (s ? String(s).slice(0, 10) : '');
  const tag = (text, kind) => h('span', { class: 'tag' + (kind ? ' ' + kind : ''), text });

  let toastTimer;
  function toast(msg, bad) {
    document.querySelectorAll('.toast').forEach((t) => t.remove());
    const t = h('div', { class: 'toast' + (bad ? ' bad' : ''), role: 'status', text: msg });
    document.body.appendChild(t);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.remove(), bad ? 6000 : 2800);
  }

  // ── 로그인 정보 ─────────────────────────────────────────
  let sess = null;
  try { sess = JSON.parse(sessionStorage.getItem(STORE) || 'null'); } catch { sess = null; }
  const save = () => { if (sess) sessionStorage.setItem(STORE, JSON.stringify(sess)); else sessionStorage.removeItem(STORE); };
  function claims(token) {
    try {
      const p = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(decodeURIComponent(escape(atob(p))));
    } catch { return {}; }
  }
  function setTokens(t, keepLogin) {
    sess = {
      access: t.access_token,
      refresh: t.refresh_token,
      exp: Date.now() + (Number(t.expires_in) || 3600) * 1000,
      loginAt: keepLogin && sess ? sess.loginAt : Date.now(),
      email: (t.user && t.user.email) || (sess && sess.email) || '',
    };
    save();
  }

  async function auth(path, body, method, token) {
    const res = await fetch(SB + '/auth/v1' + path, {
      method: method || 'POST',
      headers: { apikey: KEY, 'Content-Type': 'application/json', Authorization: 'Bearer ' + (token || (sess && sess.access) || KEY) },
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'omit',
      cache: 'no-store',
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = null; }
    if (!res.ok) {
      const e = new Error((data && (data.msg || data.error_description || data.message || data.error)) || ('HTTP ' + res.status));
      e.status = res.status;
      e.code = data && (data.error_code || data.code);
      throw e;
    }
    return data;
  }

  let refreshing = null;
  async function fresh() {
    if (!sess) throw new Error('로그인이 필요해요');
    if (Date.now() - sess.loginAt > MAX_MS) { await logout('로그인한 지 12시간이 지나 다시 로그인해 주세요.'); throw new Error('expired'); }
    if (sess.exp - Date.now() > 60 * 1000) return sess.access;
    if (!refreshing) {
      refreshing = auth('/token?grant_type=refresh_token', { refresh_token: sess.refresh }, 'POST', KEY)
        .then((t) => setTokens(t, true))
        .finally(() => { refreshing = null; });
    }
    try { await refreshing; } catch { await logout('로그인이 끝났어요. 다시 로그인해 주세요.'); throw new Error('expired'); }
    return sess.access;
  }

  const ERR = [
    [/Could not find the function public\.(admin_stats|admin_traffic|admin_member)/, '이 화면에 필요한 DB 기능이 아직 없어요. Supabase SQL Editor에서 7-현황.sql 을 실행한 뒤 새로고침해 주세요.'],
    [/Could not find the function/, 'DB에 아직 없는 기능이에요. 받은 SQL 파일을 순서대로 실행했는지 확인해 주세요.'],
    [/bad phone/, '전화번호를 010-0000-0000 처럼 끝까지 넣어 주세요.'],
    [/admin only|permission denied/i, '운영자 권한이 없어요. 운영자 명단과 2단계 인증을 확인해 주세요.'],
    [/account not verified/, '정산 계좌가 아직 확인되지 않았어요. ‘가게·계좌’에서 통장 사본을 보고 확인해 주세요.'],
    [/account changed/, '이 정산 줄의 계좌가 지금 가게 계좌와 달라요. ‘계좌 다시 채우기’를 먼저 해 주세요.'],
    [/note required/, '사유를 적어 주세요.'],
    [/no bankbook/, '통장 사본이 아직 없어요.'],
    [/no account/, '정산 계좌가 아직 없어요.'],
    [/amount over refundable (\d+)/, (m) => '환불할 수 있는 금액(' + won(m[1]) + ')보다 많아요.'],
    [/cannot change|cannot be (decided|refilled)/, '지금 상태에서는 그렇게 바꿀 수 없어요. 새로고침해 주세요.'],
    [/note too long/, '메모가 너무 길어요.'],
    [/not found/, '대상을 찾지 못했어요. 새로고침해 주세요.'],
  ];
  function friendly(msg) {
    for (const [re, out] of ERR) {
      const m = String(msg).match(re);
      if (m) return typeof out === 'function' ? out(m) : out;
    }
    return '처리하지 못했어요: ' + String(msg).slice(0, 120);
  }

  async function rpc(name, args) {
    const token = await fresh();
    const res = await fetch(SB + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: { apikey: KEY, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(args || {}),
      credentials: 'omit',
      cache: 'no-store',
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = null; }
    if (!res.ok) {
      const msg = (data && (data.message || data.msg)) || ('HTTP ' + res.status);
      if (res.status === 401) { await logout('로그인이 끝났어요. 다시 로그인해 주세요.'); }
      throw new Error(friendly(msg));
    }
    return data;
  }

  // 서버 함수 부르기 (결과가 필요할 때)
  async function callFn(fn, body) {
    const token = await fresh();
    const res = await fetch(SB + '/functions/v1/' + fn, { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}), credentials: 'omit', cache: 'no-store' });
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    if (res.status === 404 && !data) throw new Error('geo 서버 함수가 아직 없어요. 연결 안내서의 ‘가게 위치’ 순서대로 올려 주세요.');
    if (!res.ok) throw new Error((data && data.message) || ('HTTP ' + res.status));
    return data;
  }
  async function locate(btn, body, okText) {
    btn.disabled = true;
    try {
      const r = await callFn('geo', body);
      toast(okText(r));
      await go(current);
    } catch (ex) {
      toast(ex.message, true);
      btn.disabled = false;
    }
  }

  // 환불 결정 뒤 결제 취소·알림을 바로 돌린다 (안 돼도 10분 작업이 마저 함)
  async function kick(fn) {
    try {
      const token = await fresh();
      fetch(SB + '/functions/v1/' + fn, { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: '{}', credentials: 'omit' }).catch(() => undefined);
    } catch { /* 무시 */ }
  }

  async function logout(msg) {
    const token = sess && sess.access;
    sess = null;
    save();
    if (token) { try { await auth('/logout?scope=local', null, 'POST', token); } catch { /* 이미 끝난 로그인 */ } }
    showLogin(msg);
  }

  // 30분 동안 아무 입력이 없으면 로그아웃
  let lastActive = Date.now();
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((ev) => window.addEventListener(ev, () => { lastActive = Date.now(); }, { passive: true }));
  setInterval(() => {
    if (sess && Date.now() - lastActive > IDLE_MS) logout('30분 동안 쓰지 않아 로그아웃했어요.');
  }, 30 * 1000);

  // ── 로그인 화면 ─────────────────────────────────────────
  function shell(title, lead, ...kids) {
    clear(app);
    const card = h('div', { class: 'card' },
      h('div', { class: 'brand' }, h('img', { src: '/img/favicon-180.png', alt: '' }), '맡김 ', h('small', { text: '운영' })),
      h('p', { class: 'lead', text: lead }),
      h('h2', { text: title }),
      kids);
    app.appendChild(h('div', { class: 'gate' }, card));
    const first = card.querySelector('input');
    if (first) first.focus();
  }

  function showLogin(msg) {
    const email = h('input', { class: 't', type: 'email', autocomplete: 'username', required: true, maxlength: 120 });
    const pw = h('input', { class: 't', type: 'password', autocomplete: 'current-password', required: true, maxlength: 200 });
    const err = h('div', { class: 'err', role: 'alert', text: msg || '' });
    const btn = h('button', { class: 'btn p wide', type: 'submit', text: '로그인' });
    const form = h('form', { novalidate: true },
      h('label', { class: 'f', text: '이메일' }), email,
      h('label', { class: 'f', text: '비밀번호' }), pw,
      btn, err);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      err.textContent = '';
      if (!email.value.trim() || !pw.value) { err.textContent = '이메일과 비밀번호를 넣어 주세요.'; return; }
      btn.disabled = true;
      try {
        const t = await auth('/token?grant_type=password', { email: email.value.trim(), password: pw.value }, 'POST', KEY);
        pw.value = '';
        setTokens(t, false);
        await secondStep();
      } catch (ex) {
        err.textContent = ex.status === 429 ? '시도가 너무 많아요. 잠시 뒤에 다시 해 주세요.' : '이메일 또는 비밀번호가 맞지 않아요.';
      } finally {
        btn.disabled = false;
      }
    });
    shell('운영자 로그인', '맡김 운영자만 들어올 수 있어요. 로그인 뒤 OTP 앱의 6자리 번호를 한 번 더 넣어요.', form);
  }

  // 2단계: OTP 앱 등록(처음 한 번) 또는 6자리 확인
  async function secondStep() {
    const user = await auth('/user', null, 'GET');
    const factors = (user && user.factors) || [];
    const ready = factors.find((f) => f.factor_type === 'totp' && f.status === 'verified');
    if (ready) return askCode(ready.id, null);
    // 지난번에 끝내지 못한 등록은 지우고 새로 시작
    for (const f of factors.filter((x) => x.status !== 'verified')) {
      try { await auth('/factors/' + encodeURIComponent(f.id), null, 'DELETE'); } catch { /* 무시 */ }
    }
    const en = await auth('/factors', { factor_type: 'totp', friendly_name: 'matgim-admin-' + Date.now() });
    askCode(en.id, en.totp || {});
  }

  function askCode(factorId, enroll) {
    const code = h('input', { class: 't code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6, pattern: '[0-9]{6}' });
    const err = h('div', { class: 'err', role: 'alert' });
    const btn = h('button', { class: 'btn p wide', type: 'submit', text: '확인' });
    const back = h('button', { class: 'btn wide', type: 'button', text: '처음으로', onclick: () => logout('') });
    const form = h('form', { novalidate: true }, h('label', { class: 'f', text: 'OTP 앱의 6자리 번호' }), code, btn, back, err);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      err.textContent = '';
      const v = code.value.replace(/\D/g, '');
      if (v.length !== 6) { err.textContent = '6자리 숫자를 넣어 주세요.'; return; }
      btn.disabled = true;
      try {
        const ch = await auth('/factors/' + encodeURIComponent(factorId) + '/challenge', {});
        const t = await auth('/factors/' + encodeURIComponent(factorId) + '/verify', { challenge_id: ch.id, code: v });
        setTokens(t, true);
        await enter();
      } catch (ex) {
        code.value = '';
        err.textContent = ex.status === 429 ? '시도가 너무 많아요. 잠시 뒤에 다시 해 주세요.' : '번호가 맞지 않아요. 새 번호로 다시 넣어 주세요.';
      } finally {
        btn.disabled = false;
      }
    });
    if (enroll) {
      // 서버는 SVG 글자를 그대로 주고(예전 버전은 data: 주소), 그림(img)으로만 보여 준다 — img 안의 SVG 는 스크립트가 돌지 않는다
      const raw = typeof enroll.qr_code === 'string' ? enroll.qr_code.trim() : '';
      const src = raw.startsWith('data:image/svg+xml') ? raw : raw.startsWith('<svg') || raw.startsWith('<?xml') ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(raw) : '';
      const qr = src ? h('img', { class: 'qr', src, alt: 'OTP 등록 QR 코드' }) : null;
      shell('2단계 인증 등록', '처음 한 번만 해요. 휴대폰의 OTP 앱(Google Authenticator, Microsoft Authenticator 등)으로 아래 QR 을 찍어 주세요.',
        h('ol', { class: 'steps' },
          h('li', { text: 'OTP 앱에서 ‘QR 코드 스캔’' }),
          h('li', { text: '앱에 뜬 6자리 번호를 아래에 입력' })),
        qr,
        h('div', { class: 'secret', text: 'QR 을 못 찍으면 직접 입력: ' + (enroll.secret || '') }),
        form);
    } else {
      shell('2단계 인증', 'OTP 앱에 뜬 6자리 번호를 넣어 주세요.', form);
    }
  }

  async function enter() {
    const who = await rpc('admin_whoami');
    if (!who || !who.ok) {
      await logout('이 계정은 운영자 명단에 없어요. Supabase SQL Editor 에서 운영자로 넣은 뒤 다시 로그인해 주세요.');
      return;
    }
    lastActive = Date.now();
    showApp();
  }

  // ── 운영 화면 ───────────────────────────────────────────
  const TABS = [
    ['home', '요약'],
    ['stats', '현황'],
    ['traffic', '방문·신청'],
    ['refunds', '환불 조정'],
    ['reports', '후기 신고'],
    ['chatreports', '문의 신고'],
    ['preregs', '입점 신청'],
    ['shops', '가게·계좌'],
    ['payouts', '정산'],
    ['member', '회원 찾기'],
    ['log', '기록'],
  ];
  let current = 'home';
  let summary = null;
  let main;
  let nav;

  function showApp() {
    clear(app);
    nav = h('nav', { class: 'tabs', role: 'tablist', 'aria-label': '메뉴' });
    main = h('main');
    app.appendChild(h('div', { class: 'layout' },
      h('header', { class: 'top' },
        h('div', { class: 'bar' },
          h('div', { class: 'brand' }, h('img', { src: '/img/favicon-180.png', alt: '' }), '맡김', h('span', { class: 'role', text: '관리자' })),
          nav,
          h('div', { class: 'me' },
            h('span', { class: 'who', text: (sess && sess.email) || '' }),
            h('button', { class: 'link', type: 'button', text: '로그아웃', onclick: () => logout('로그아웃했어요.') })))),
      main));
    go(current);
  }

  const refreshIcon = () => {
    const g = s('svg', { viewBox: '0 0 24 24', class: 'ic', 'aria-hidden': 'true' });
    g.appendChild(s('path', { d: 'M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5' }));
    return g;
  };

  function drawNav() {
    clear(nav);
    const badge = { refunds: summary && summary.refunds, reports: summary && summary.reports, chatreports: summary && summary.chatReports, preregs: summary && summary.preregs, shops: summary && summary.accounts, payouts: summary && summary.payoutsReady };
    for (const [id, label] of TABS) {
      nav.appendChild(h('button', { type: 'button', role: 'tab', class: id === current ? 'on' : '', 'aria-selected': id === current ? 'true' : 'false', onclick: () => go(id) },
        label, badge[id] ? h('span', { class: 'n', text: badge[id] }) : null));
    }
  }

  async function go(id) {
    current = id;
    clear(main);
    main.appendChild(h('p', { class: 'sub', text: '불러오는 중…' }));
    try {
      summary = await rpc('admin_summary');
      try { summary.chatReports = await rpc('admin_chat_report_count'); } catch { summary.chatReports = 0; }
      drawNav();
      const view = await VIEWS[id]();
      clear(main);
      main.appendChild(view);
    } catch (ex) {
      if (!sess) return;
      clear(main);
      main.appendChild(h('div', { class: 'empty', text: ex.message }));
    }
  }

  // 버튼 하나로 서버 함수 부르고 다시 그리기
  async function act(btn, name, args, ok, after) {
    btn.disabled = true;
    try {
      await rpc(name, args);
      if (after) after.forEach(kick);
      toast(ok);
      await go(current);
    } catch (ex) {
      toast(ex.message, true);
      btn.disabled = false;
    }
  }

  const empty = (text) => h('div', { class: 'empty', text });
  const head = (title, sub, ...right) => h('div', { class: 'phead' },
    h('div', null, h('h2', { text: title }), h('p', { class: 'sub', text: sub })),
    h('div', { class: 'pact' }, right,
      h('button', { class: 'btn iconbtn', type: 'button', title: '새로고침', 'aria-label': '새로고침', onclick: () => go(current) }, refreshIcon())));

  // 통장 사본·환불 사진: 로그인 토큰으로 받아 이 화면에서만 보여 준다
  async function loadFile(bucket, path) {
    if (typeof path !== 'string' || !path || path.includes('..')) throw new Error('파일 경로가 이상해요.');
    const token = await fresh();
    const url = SB + '/storage/v1/object/authenticated/' + bucket + '/' + path.split('/').map(encodeURIComponent).join('/');
    const res = await fetch(url, { headers: { apikey: KEY, Authorization: 'Bearer ' + token }, credentials: 'omit', cache: 'no-store' });
    if (!res.ok) throw new Error('파일을 열지 못했어요 (' + res.status + ')');
    const blob = await res.blob();
    return { obj: URL.createObjectURL(blob), type: blob.type };
  }
  const fileView = (f, alt) => (/^image\//.test(f.type) ? h('img', { src: f.obj, alt }) : h('p', { text: '사진이 아닌 파일이에요 (' + (f.type || '알 수 없음') + ').' }));
  async function viewFile(bucket, path) {
    try {
      const f = await loadFile(bucket, path);
      const close = () => { URL.revokeObjectURL(f.obj); m.remove(); document.removeEventListener('keydown', onKey); };
      const onKey = (e) => { if (e.key === 'Escape') close(); };
      const m = h('div', { class: 'modal', onclick: (e) => { if (e.target === m) close(); } },
        h('div', { class: 'box' }, fileView(f, ''),
          h('div', { class: 'row' }, h('button', { class: 'btn sm', type: 'button', text: '닫기', onclick: close }))));
      document.addEventListener('keydown', onKey);
      document.body.appendChild(m);
    } catch (ex) {
      toast(ex.message, true);
    }
  }

  // 통장 사본을 오른쪽에 펼쳐 놓고 가게 정보와 맞춰 본 뒤 그 자리에서 확인
  async function bankbookPanel(shop) {
    let f;
    try { f = await loadFile('owner-docs', shop.bankbook_path); } catch (ex) { toast(ex.message, true); return; }
    const close = () => { URL.revokeObjectURL(f.obj); bg.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    const line = (k, v) => h('div', null, h('span', { text: k }), h('b', { text: v || '-' }));
    const bg = h('div', { class: 'drawer-bg', onclick: (e) => { if (e.target === bg) close(); } },
      h('aside', { class: 'drawer', role: 'dialog', 'aria-label': '통장 사본' },
        h('div', { class: 'dh' }, h('b', { text: '통장 사본' }), h('button', { class: 'btn sm', type: 'button', text: '닫기', onclick: close })),
        h('div', { class: 'doc' }, fileView(f, '통장 사본')),
        h('div', { class: 'facts' },
          line('가게', shop.name), line('대표', shop.owner_name), line('사업자번호', shop.biz_no),
          line('은행·계좌', (shop.bank || '') + ' ' + (shop.account || '')), line('예금주', shop.holder),
          line('상태', shop.verified_at ? '확인됨 ' + day(shop.verified_at) : '확인 전')),
        h('p', { class: 'sub', text: '사본의 은행·계좌번호가 위와 같은지, 예금주가 대표 또는 사업자 이름과 같은지 보세요.' }),
        h('div', { class: 'row end' },
          shop.verified_at
            ? h('button', { class: 'btn d', type: 'button', text: '확인 풀기', onclick: (e) => { if (confirm('확인을 풀면 이 가게 정산을 보낼 수 없어요. 풀까요?')) act(e.currentTarget, 'admin_verify_account', { p_shop: shop.id, p_ok: false }, '확인을 풀었어요.').then(close); } })
            : h('button', { class: 'btn p', type: 'button', text: '맞아요 · 계좌 확인', onclick: (e) => { act(e.currentTarget, 'admin_verify_account', { p_shop: shop.id, p_ok: true }, '계좌를 확인했어요.').then(close); } }))));
    document.addEventListener('keydown', onKey);
    document.body.appendChild(bg);
  }

  const VIEWS = {};

  // 요약
  VIEWS.home = async () => {
    const s = summary || {};
    const todo = (label, n, unit, sub, to) => h('button', { class: 'todo' + (n > 0 ? ' on' : ''), type: 'button', onclick: () => go(to) },
      h('div', { class: 'k', text: label }), h('div', { class: 'v', text: (n || 0) + unit + (sub ? ' · ' + sub : '') }), h('div', { class: 'go', text: n > 0 ? '처리하기 →' : '없음' }));
    let st = null;
    try { st = await rpc('admin_stats', { p_days: 14 }); } catch { st = null; }
    return h('div', null,
      head('요약', '지금 처리할 일이 위에, 최근 숫자가 아래에 있어요. 칸을 누르면 그 화면으로 가요.'),
      h('h3', { text: '지금 처리할 일' }),
      h('div', { class: 'todos' },
        todo('맡김 조정이 필요한 환불', s.refunds, '건', null, 'refunds'),
        todo('처리할 후기 신고', s.reports, '건', null, 'reports'),
        todo('처리할 문의 신고', s.chatReports, '건', null, 'chatreports'),
        todo('새 입점 신청', s.preregs, '건', null, 'preregs'),
        todo('확인 전 정산 계좌', s.accounts, '곳', null, 'shops'),
        todo('보낼 정산', s.payoutsReady, '건', s.payoutsReady ? won(s.payoutsReadyAmount) : null, 'payouts'),
        todo('멈춘·실패한 정산', s.payoutsHeld, '건', s.payoutsHeld ? won(s.payoutsHeldAmount) : null, 'payouts')),
      h('h3', { text: '최근 30일' }),
      h('div', { class: 'kpis five' },
        kpi('결제 (환불 뺀 금액)', won(s.paid30), (s.count30 || 0) + '건'),
        kpi('맡김 수수료', won(s.fee30), '카드 수수료 포함 금액'),
        kpi('영업 중인 가게', (s.shops || 0) + '곳', '최근 7일 새 가게 ' + (s.shopsNew7 || 0) + '곳'),
        kpi('오늘 접수', (s.jobsToday || 0) + '건'),
        kpi('보냄 · 입금 확인 전 정산', (s.payoutsRequested || 0) + '건')),
      st ? h('div', { class: 'cols wide' },
        barChart('하루 결제 금액 (14일)', st.daily, 'total', { fmt: won, unit: '원', part: 0.6 }),
        h('div', { class: 'panel' },
          h('div', { class: 'ph' }, h('b', { text: '결제 많은 가게 (14일)' }), h('button', { class: 'btn sm', type: 'button', text: '현황 보기', onclick: () => go('stats') })),
          st.topShops.length ? table(['가게', '건수', '결제'], st.topShops.slice(0, 6).map((x) => [x.name, num(x.count), won(x.total)]), [1, 2]) : empty('아직 결제가 없어요.'))) : null);
  };

  // 환불 조정
  const REFUND = {
    requested: ['가게 답 기다림', ''], redo: ['다시 해 주기로 함', ''], declined: ['가게가 거절', 'warn'], review: ['맡김 조정 필요', 'hot'],
    approved: ['환불 진행', 'ok'], refunding: ['결제 취소 중', 'ok'], refunded: ['환불됨', 'ok'], failed: ['결제 취소 실패', 'bad'], closed: ['끝 (환불 없음)', ''],
  };
  const OPENED = { customer: '손님 요청', owner: '가게가 직접', admin: '맡김' };
  let refundsAll = false;
  VIEWS.refunds = async () => {
    const rows = await rpc('admin_refunds', { p_all: refundsAll });
    const box = h('div', null,
      head('환불 조정', '가게가 3일 안에 답하지 않았거나(10만 원 넘는 건), 손님과 가게 의견이 다를 때 맡김이 정해요. 정한 금액은 결제 취소로 바로 돌려줘요.'),
      h('div', { class: 'tools' },
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: refundsAll, onchange: (e) => { refundsAll = e.target.checked; go('refunds'); } }), '끝난 건도 보기')));
    if (!rows.length) { box.appendChild(empty('처리할 환불이 없어요.')); return box; }
    const list = h('div', { class: 'list' });
    for (const r of rows) {
      const st = REFUND[r.status] || [r.status, ''];
      const decidable = ['requested', 'redo', 'declined', 'review', 'failed'].includes(r.status);
      const amount = h('input', { class: 't', type: 'number', min: 0, max: r.refundable, step: 100, value: String(r.amount || Math.min(r.asked, r.refundable || 0)), 'aria-label': '환불 금액' });
      const note = h('input', { class: 't', type: 'text', maxlength: 300, placeholder: '예: 얼룩이 남은 걸 확인해 일부 환불해요', 'aria-label': '메모' });
      const money = (label, v, strong) => h('div', { class: 'money' + (strong ? ' strong' : '') }, h('span', { text: label }), h('b', { text: won(v) }));
      list.appendChild(h('div', { class: 'item refund' + (r.status === 'review' || r.status === 'failed' ? ' urgent' : '') },
        h('div', { class: 'h' }, tag(st[0], st[1]), h('span', { class: 'm', text: (OPENED[r.opened_by] || r.opened_by) + ' · ' + when(r.requested_at) + ' · 손님 끝번호 ' + (r.customer_tail || '-') })),
        h('div', { class: 'title', text: r.shop + ' · ' + (r.item ? r.item + ' ' : '') + r.service }),
        h('div', { class: 'moneys' },
          money('결제', r.paid), money('손님이 원한 금액', r.asked), money('더 돌려줄 수 있음', r.refundable, true),
          r.refunded ? money('이미 환불', r.refunded) : null, r.amount ? money('정한 금액', r.amount) : null),
        h('div', { class: 'sides' },
          h('div', { class: 'say' },
            h('div', { class: 'lbl' }, h('span', { text: '손님 사유' }),
              r.photo ? h('button', { class: 'btn sm', type: 'button', text: '사진 보기', onclick: () => viewFile('job-photos', r.photo) }) : null),
            h('b', { text: r.reason }), r.detail ? h('p', { class: 'body', text: r.detail }) : null),
          h('div', { class: 'say' },
            h('div', { class: 'lbl' }, h('span', { text: '가게 답' })),
            r.answer ? h('p', { class: 'body', text: r.answer }) : h('p', { class: 'm', text: '아직 답이 없어요.' }))),
        r.error ? h('div', { class: 'quote', text: '오류: ' + r.error }) : null,
        decidable ? h('div', { class: 'act' },
          h('label', { class: 'fld' }, h('span', { text: '환불 금액 (원)' }), amount),
          h('label', { class: 'fld grow' }, h('span', { text: '메모 · 손님과 가게에게 가요 (선택)' }), note),
          h('div', { class: 'btns' },
            h('button', { class: 'btn p', type: 'button', text: r.status === 'failed' ? '결제 취소 다시' : '이 금액 환불', onclick: (e) => {
              const v = Math.floor(Number(amount.value));
              if (!(v > 0)) { toast('환불 금액을 넣어 주세요.', true); return; }
              if (!confirm(r.shop + ' · ' + won(v) + ' 환불할까요?\n카드 결제가 바로 취소되고 되돌릴 수 없어요.')) return;
              act(e.currentTarget, 'admin_decide_refund', { p_refund: r.id, p_amount: v, p_note: note.value.trim() || null }, '환불하기로 했어요. 결제 취소가 진행돼요.', ['refund-run', 'notify-send']);
            } }),
            r.status !== 'failed' ? h('button', { class: 'btn d', type: 'button', text: '환불 안 함', onclick: (e) => {
              if (!confirm('환불하지 않고 끝낼까요? 손님에게 결과 알림이 가요.')) return;
              act(e.currentTarget, 'admin_decide_refund', { p_refund: r.id, p_amount: 0, p_note: note.value.trim() || null }, '환불 없이 끝냈어요.', ['notify-send']);
            } }) : null)) : null));
    }
    box.appendChild(list);
    return box;
  };

  // 후기 신고
  VIEWS.reports = async () => {
    const rows = await rpc('admin_reports');
    const box = h('div', null, head('후기 신고', '손님·사장님이 신고한 후기예요. 규칙(욕설·개인정보·광고·거짓)에 어긋나면 모두에게 가려요.'));
    if (!rows.length) { box.appendChild(empty('처리할 신고가 없어요.')); return box; }
    const list = h('div', { class: 'list' });
    for (const r of rows) {
      list.appendChild(h('div', { class: 'item' },
        h('div', { class: 'h' }, h('b', { text: r.shop }), tag('★ ' + r.rating), h('span', { class: 'm', text: '첫 신고 ' + when(r.first_report_at) })),
        h('div', { class: 'quote', text: r.text || '(글 없음)' }),
        r.reply ? h('div', { class: 'quote', text: '사장님 답글: ' + r.reply }) : null,
        h('div', { class: 'grid2' },
          r.owner_report && r.owner_report_status === 'pending' ? h('div', null, h('span', { text: '사장님 신고' }), r.owner_report) : null,
          Number(r.customer_reports) > 0 ? h('div', null, h('span', { text: '손님 신고 ' + r.customer_reports + '건' }), r.reasons || '') : null),
        h('div', { class: 'act' },
          h('button', { class: 'btn sm d', type: 'button', text: '모두에게 가리기', onclick: (e) => { if (confirm('이 후기를 가릴까요?')) act(e.currentTarget, 'admin_decide_report', { p_review: r.review_id, p_hide: true }, '후기를 가렸어요.'); } }),
          h('button', { class: 'btn sm', type: 'button', text: '그대로 두기', onclick: (e) => act(e.currentTarget, 'admin_decide_report', { p_review: r.review_id, p_hide: false }, '그대로 두기로 했어요.') }))));
    }
    box.appendChild(list);
    return box;
  };

  // 문의(손님↔가게 대화) 신고
  VIEWS.chatreports = async () => {
    const rows = await rpc('admin_chat_reports');
    const box = h('div', null, head('문의 신고', '손님·가게가 신고한 "가게에 문의" 대화예요. 최근 글 30개까지 보여요. 규칙(욕설·사기·개인정보 요구·광고)에 어긋나면 대화를 막으세요.'));
    if (!rows.length) { box.appendChild(empty('처리할 신고가 없어요.')); return box; }
    const list = h('div', { class: 'list' });
    for (const r of rows) {
      list.appendChild(h('div', { class: 'item' },
        h('div', { class: 'h' }, h('b', { text: r.shop }), tag(r.who), r.blocked_by ? tag(r.blocked_by === 'owner' ? '가게가 막음' : '손님이 막음') : null, h('span', { class: 'm', text: '첫 신고 ' + when(r.first_at) })),
        h('div', { class: 'grid2' }, h('div', null, h('span', { text: '신고 까닭' }), r.reasons || '')),
        (r.messages || []).map((m) => h('div', { class: 'quote', text: (m.from === 'owner' ? '가게: ' : '손님: ') + m.body + '  · ' + when(m.at) })),
        h('div', { class: 'act' },
          h('button', { class: 'btn sm d', type: 'button', text: '대화 막기', onclick: (e) => { if (confirm('이 대화를 막을까요? 손님이 더 보낼 수 없어요.')) act(e.currentTarget, 'admin_close_chat_report', { p_chat: r.chat_id, p_block: true }, '대화를 막았어요.'); } }),
          h('button', { class: 'btn sm', type: 'button', text: '그대로 두기', onclick: (e) => act(e.currentTarget, 'admin_close_chat_report', { p_chat: r.chat_id, p_block: false }, '그대로 두기로 했어요.') }))));
    }
    box.appendChild(list);
    return box;
  };

  // 입점 신청
  const PRE = { new: '새 신청', called: '연락함', joined: '입점함', no: '안 함' };
  // 이 시각 전에 신청한 가게는 첫 결제부터 1년 수수료 4.0% (DB: prereg_promo_deadline)
  const PROMO_DEADLINE = Date.parse('2027-01-19T00:00:00+09:00');
  let preFilter = '';
  VIEWS.preregs = async () => {
    const rows = await rpc('admin_preregs', { p_status: preFilter || null });
    const sel = h('select', { class: 't', onchange: (e) => { preFilter = e.target.value; go('preregs'); } },
      h('option', { value: '', text: '전체' }), Object.entries(PRE).map(([v, t]) => h('option', { value: v, text: t })));
    sel.value = preFilter;
    const box = h('div', null, head('입점 신청', 'matgim.app 신청서로 들어온 사장님이에요. 연락한 뒤 상태와 메모를 남겨 두세요. 업종마다 먼저 신청한 10곳은 창립 가게(첫 결제부터 1년 맡김 수수료 0원, 카드 3.2%만), 그 밖에 1월 18일까지 신청한 가게는 첫 결제부터 1년 4.0%가 같은 번호로 가게를 등록하면 자동으로 붙어요. 가짜 신청이면 창립 자리를 빼세요. 빈 자리는 다음 신청에 넣을 수 있어요.'), h('div', { class: 'tools' }, sel,
      h('button', { class: 'btn', type: 'button', text: '전체 내려받기 (엑셀)', onclick: (e) => preregCsv(e.currentTarget) })));
    if (!rows.length) { box.appendChild(empty('신청이 없어요.')); return box; }
    const tb = h('tbody');
    for (const r of rows) {
      const st = h('select', { class: 't' }, Object.entries(PRE).map(([v, t]) => h('option', { value: v, text: t })));
      st.value = r.status;
      const note = h('input', { class: 't', type: 'text', maxlength: 300, value: r.note || '', placeholder: '메모' });
      tb.appendChild(h('tr', null,
        h('td', null, h('div', { text: day(r.created_at) }), r.founding_no ? h('div', { class: 'm', style: 'color:#e8541b;font-weight:700', text: '창립 ' + r.founding_no + '호' }) : Date.parse(r.created_at) < PROMO_DEADLINE ? h('div', { class: 'm', text: '1년 4.0% 대상' }) : null),
        h('td', null, h('b', { text: r.shop_name }), h('div', { class: 'm', text: r.owner_name || '' })),
        h('td', { text: r.industry + ' · ' + r.region }),
        h('td', { class: 'mono', text: r.phone }),
        h('td', { class: 'wrap', text: r.memo || '' }),
        h('td', { class: 'mono', text: r.source || '' }),
        h('td', null, h('div', { class: 'row' }, st, note,
          h('button', { class: 'btn sm', type: 'button', text: '저장', onclick: (e) => act(e.currentTarget, 'admin_set_prereg', { p_id: r.id, p_status: st.value, p_note: note.value.trim() || null }, '저장했어요.') }),
          h('button', { class: 'btn sm', type: 'button', text: r.founding_no ? '창립 빼기' : '창립 넣기', onclick: (e) => act(e.currentTarget, 'admin_set_founding', { p_id: r.id, p_on: !r.founding_no }, r.founding_no ? '창립 자리를 뺐어요.' : '창립 자리를 넣었어요.') })))));
    }
    box.appendChild(h('div', { class: 'tbwrap' }, h('table', { class: 'tb' },
      h('thead', null, h('tr', null, ['신청일', '가게', '업종·지역', '연락처', '메모', '광고', '상태'].map((t) => h('th', { text: t })))), tb)));
    return box;
  };

  // 가게·정산 계좌
  let shopQ = '';
  let shopUnverified = false;
  VIEWS.shops = async () => {
    const rows = await rpc('admin_shops', { p_q: shopQ, p_unverified: shopUnverified });
    const q = h('input', { class: 't grow', type: 'search', placeholder: '가게 이름·전화·사업자번호·대표 이름', value: shopQ, maxlength: 60 });
    const search = h('form', { class: 'tools' }, q, h('button', { class: 'btn', type: 'submit', text: '찾기' }),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: shopUnverified, onchange: (e) => { shopUnverified = e.target.checked; go('shops'); } }), '확인 전 계좌만'));
    search.addEventListener('submit', (e) => { e.preventDefault(); shopQ = q.value.trim(); go('shops'); });
    const box = h('div', null,
      head('가게·정산 계좌', '통장 사본의 은행·계좌·예금주가 사업자 정보와 맞는지 보고 ‘계좌 확인’을 눌러요. 사장님이 계좌를 바꾸면 확인이 자동으로 풀려요.'),
      search);
    // 위치를 못 찾은 가게: 손님 앱 '내 주변'·가까운 순에서 뒤로 밀린다 (9-가게위치.sql 실행 뒤에만 located 가 온다)
    const lost = rows.filter((s) => s.located === false && !s.closed_at);
    if (lost.length) box.appendChild(h('div', { class: 'note row' },
      h('span', { class: 'grow', text: '위치(좌표)를 못 찾은 가게가 ' + lost.length + '곳 있어요. 손님 앱의 ‘내 주변’과 가까운 순에서 뒤로 밀려요. 주소가 정확한지 보고 ‘위치 찾기’를 눌러 주세요.' }),
      h('button', { class: 'btn sm', type: 'button', text: '모두 다시 찾기', onclick: (e) => locate(e.currentTarget, { action: 'missing' }, (r) => (r.tried || 0) + '곳 중 ' + (r.done || 0) + '곳을 찾았어요.') })));
    if (!rows.length) { box.appendChild(empty('가게가 없어요.')); return box; }
    const tb = h('tbody');
    for (const s of rows) {
      const acc = s.has_account
        ? [h('div', { text: s.bank + ' ' + s.account }), h('div', { class: 'm', text: '예금주 ' + s.holder })]
        : [h('span', { class: 'm', text: '계좌 없음' })];
      tb.appendChild(h('tr', null,
        h('td', null, h('b', { text: s.name }), h('div', { class: 'm', text: s.industry + ' · ' + day(s.created_at) + ' 가입' }), s.closed_at ? tag('탈퇴', 'bad') : null),
        h('td', null, h('div', { text: s.owner_name }), h('div', { class: 'm mono', text: s.biz_no })),
        h('td', null, h('div', { class: 'mono', text: s.phone }), h('div', { class: 'm', text: s.address }),
          s.located === false && !s.closed_at ? h('div', { class: 'row' }, tag('위치 없음', 'warn'),
            h('button', { class: 'btn sm', type: 'button', text: '위치 찾기', onclick: (e) => locate(e.currentTarget, { action: 'shop', shopId: s.id }, (r) => r.located ? '위치를 찾았어요.' : '이 주소로는 못 찾았어요. 사장님께 도로명 주소를 확인해 주세요.') })) : null),
        h('td', { class: 'num', text: (Number(s.rate) * 100).toFixed(1) + '%' }),
        h('td', { class: 'num', text: '단골 ' + s.regulars + ' · 후기 ' + s.reviews }),
        h('td', null, acc),
        h('td', null, s.has_account ? (s.verified_at ? tag('확인됨 ' + day(s.verified_at), 'ok') : tag('확인 전', 'warn')) : null),
        h('td', null, h('div', { class: 'row' },
          s.bankbook_path ? h('button', { class: 'btn sm', type: 'button', text: s.verified_at ? '통장 사본' : '통장 사본 보고 확인', onclick: () => bankbookPanel(s) }) : (s.has_account ? h('span', { class: 'm', text: '사본 없음' }) : null),
          s.has_account && !s.verified_at && s.bankbook_path ? h('button', { class: 'btn sm ok', type: 'button', text: '계좌 확인', onclick: (e) => {
            if (confirm(s.name + '\n' + s.bank + ' ' + s.account + ' (예금주 ' + s.holder + ')\n통장 사본과 사업자 정보가 맞나요?')) act(e.currentTarget, 'admin_verify_account', { p_shop: s.id, p_ok: true }, '계좌를 확인했어요.');
          } }) : null,
          s.verified_at ? h('button', { class: 'btn sm d', type: 'button', text: '확인 풀기', onclick: (e) => { if (confirm('확인을 풀면 이 가게 정산을 보낼 수 없어요. 풀까요?')) act(e.currentTarget, 'admin_verify_account', { p_shop: s.id, p_ok: false }, '확인을 풀었어요.'); } }) : null))));
    }
    box.appendChild(h('div', { class: 'tbwrap' }, h('table', { class: 'tb' },
      h('thead', null, h('tr', null, ['가게', '대표·사업자', '연락처·주소', '수수료', '등급', '정산 계좌', '상태', ''].map((t, i) => h('th', { class: i === 3 || i === 4 ? 'num' : null, text: t })))), tb)));
    return box;
  };

  // 정산
  const PAY = { ready: ['보낼 차례', 'hot'], requested: ['보냄 · 입금 확인 전', 'warn'], paid: ['입금됨', 'ok'], failed: ['실패', 'bad'], held: ['멈춤', 'bad'] };
  let payFilter = '';
  const sendable = (p) => p.status === 'ready' && p.verified && p.same_account;

  // 엑셀이 수식으로 읽지 않게 (가게 이름·예금주는 사장님이 쓴 글)
  const cell = (v) => {
    let s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  function saveCsv(name, header, rows) {
    const lines = [header.map(cell).join(',')];
    for (const r of rows) lines.push(r.map(cell).join(','));
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: name + '-' + new Date().toISOString().slice(0, 10) + '.csv' });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function downloadCsv(rows) {
    saveCsv('matgim-payouts', ['정산일', '가게', '사업자번호', '은행', '계좌번호', '예금주', '금액', '건수', '정산 번호'],
      rows.map((p) => [p.payout_on, p.shop, p.biz_no, p.bank, p.account, p.holder, p.amount, p.count, p.id]));
  }

  VIEWS.payouts = async () => {
    const rows = await rpc('admin_payouts', { p_status: payFilter || null });
    const sel = h('select', { class: 't', onchange: (e) => { payFilter = e.target.value; go('payouts'); } },
      h('option', { value: '', text: '처리할 것 + 최근 60일' }), Object.entries(PAY).map(([v, t]) => h('option', { value: v, text: t[0] })));
    sel.value = payFilter;
    const ok = rows.filter(sendable);
    const blocked = rows.filter((p) => p.status === 'ready' && !sendable(p));
    const box = h('div', null,
      head('정산', '격주 수요일 정산이에요. ① 보낼 목록 내려받기 → ② 결제대행사 지급대행에 올려 보냄 → ③ ‘보냄’ 표시 → ④ 입금되면 ‘입금됨’. 확인 안 된 계좌는 보낼 수 없어요.'),
      h('div', { class: 'tools' }, sel,
        h('button', { class: 'btn', type: 'button', disabled: !ok.length, text: '보낼 목록 내려받기 (' + ok.length + '건 · ' + won(ok.reduce((a, p) => a + p.amount, 0)) + ')', onclick: () => downloadCsv(ok) }),
        h('button', { class: 'btn p', type: 'button', disabled: !ok.length, text: '내려받은 ' + ok.length + '건 모두 ‘보냄’', onclick: async (e) => {
          if (!confirm(ok.length + '건 · ' + won(ok.reduce((a, p) => a + p.amount, 0)) + '\n지급대행에 올렸나요? 모두 ‘보냄’으로 바꿔요.')) return;
          const b = e.currentTarget;
          b.disabled = true;
          let done = 0;
          const fails = [];
          for (const p of ok) {
            try { await rpc('admin_set_payout', { p_id: p.id, p_status: 'requested', p_note: null }); done++; } catch (ex) { fails.push(p.shop + ': ' + ex.message); }
          }
          toast(done + '건을 ‘보냄’으로 바꿨어요.' + (fails.length ? ' 실패 ' + fails.length + '건: ' + fails.join(' / ') : ''), fails.length > 0);
          go('payouts');
        } })),
      h('div', { class: 'kpis three' },
        kpi('보낼 차례', ((summary && summary.payoutsReady) || 0) + '건 · ' + won(summary && summary.payoutsReadyAmount), null, summary && summary.payoutsReady > 0),
        kpi('보냄 · 입금 확인 전', ((summary && summary.payoutsRequested) || 0) + '건'),
        kpi('멈춤 · 실패', ((summary && summary.payoutsHeld) || 0) + '건 · ' + won(summary && summary.payoutsHeldAmount), null, summary && summary.payoutsHeld > 0)),
      blocked.length ? h('p', { class: 'sub', text: '보낼 차례지만 계좌 확인이 필요한 줄 ' + blocked.length + '건은 목록에서 빠져요.' }) : null);
    if (!rows.length) { box.appendChild(empty('정산이 없어요.')); return box; }
    const tb = h('tbody');
    for (const p of rows) {
      const st = PAY[p.status] || [p.status, ''];
      const warn = [];
      if (['ready', 'requested', 'failed'].includes(p.status)) {
        if (!p.verified) warn.push(tag('계좌 확인 전', 'warn'));
        if (!p.same_account) warn.push(tag('계좌 바뀜', 'bad'));
      }
      const reason = (label) => {
        const v = prompt(label + ' 사유를 적어 주세요 (예: 예금주 불일치)');
        return v && v.trim() ? v.trim().slice(0, 200) : null;
      };
      const btns = [];
      const B = (text, cls, fn) => btns.push(h('button', { class: 'btn sm ' + (cls || ''), type: 'button', text, onclick: fn }));
      const canSend = p.verified && p.same_account;
      if ((p.status === 'ready' || p.status === 'failed') && canSend) {
        B(p.status === 'failed' ? '다시 보냄' : '보냄', 'p', (e) => act(e.currentTarget, 'admin_set_payout', { p_id: p.id, p_status: 'requested', p_note: null }, '‘보냄’으로 바꿨어요.'));
      }
      if (p.status === 'requested' || ((p.status === 'ready' || p.status === 'failed') && canSend)) {
        B('입금됨', 'ok', (e) => { if (confirm(p.shop + ' ' + won(p.amount) + ' 입금된 걸 확인했나요?')) act(e.currentTarget, 'admin_set_payout', { p_id: p.id, p_status: 'paid', p_note: null }, '‘입금됨’으로 바꿨어요.'); });
      }
      if (p.status === 'requested') {
        B('실패', 'd', (e) => { const n = reason('실패'); if (n) act(e.currentTarget, 'admin_set_payout', { p_id: p.id, p_status: 'failed', p_note: n }, '‘실패’로 바꿨어요.'); });
      }
      if (p.status === 'ready' || p.status === 'held' || p.status === 'failed') {
        if (!p.same_account || p.status === 'held') B('계좌 다시 채우기', '', (e) => { if (confirm('이 정산 줄의 계좌를 가게의 지금 계좌로 바꿀까요?')) act(e.currentTarget, 'admin_refill_payout', { p_id: p.id }, '계좌를 다시 채웠어요.'); });
      }
      if (p.status === 'ready' || p.status === 'failed') {
        B('멈춤', 'd', (e) => { const n = reason('멈춤'); if (n) act(e.currentTarget, 'admin_set_payout', { p_id: p.id, p_status: 'held', p_note: n }, '멈췄어요.'); });
      }
      tb.appendChild(h('tr', null,
        h('td', { text: p.payout_on }),
        h('td', null, h('b', { text: p.shop }), h('div', { class: 'm mono', text: p.biz_no })),
        h('td', null, p.account ? [h('div', { text: (p.bank || '') + ' ' + p.account }), h('div', { class: 'm', text: '예금주 ' + (p.holder || '') })] : h('span', { class: 'm', text: '계좌 없음' })),
        h('td', { class: 'num' }, h('b', { text: won(p.amount) }), h('div', { class: 'm', text: p.count + '건' })),
        h('td', null, tag(st[0], st[1]), ' ', warn, p.note ? h('div', { class: 'm', text: p.note }) : null, p.done_at ? h('div', { class: 'm', text: when(p.done_at) }) : null),
        h('td', null, h('div', { class: 'row' }, btns))));
    }
    box.appendChild(h('div', { class: 'tbwrap' }, h('table', { class: 'tb' },
      h('thead', null, h('tr', null, ['정산일', '가게', '보낼 계좌', '금액', '상태', ''].map((t, i) => h('th', { class: i === 3 ? 'num' : null, text: t })))), tb)));
    return box;
  };

  // ── 현황판 공통 ─────────────────────────────────────────
  const INDUSTRY = {
    pet: '애견미용', pethotel: '애견호텔·유치원', car: '카센터', carwash: '세차장', body: '판금·도색', tint: '썬팅·블랙박스', moto: '오토바이 정비',
    bike: '자전거·킥보드 수리', wash: '세탁·수선', shoe: '신발 세탁·수선', bag: '가방·명품 수선', watch: '시계·주얼리 수리', glasses: '안경',
    phone: '휴대폰·태블릿 수리', pc: '컴퓨터·노트북 수리', fix: '가전 수리', inst: '악기 수리', home: '인테리어', clean: '청소',
    aircon: '에어컨·가전 청소', plumb: '설비·보일러', furniture: '가구 수리·리폼', move: '포장이사',
  };
  const num = (n) => (Number(n) || 0).toLocaleString('ko-KR');
  const pct = (a, b) => (b > 0 ? ((a / b) * 100).toFixed(1) + '%' : '-');
  const kpi = (label, value, sub, hot) => h('div', { class: 'kpi' + (hot ? ' hot' : '') },
    h('div', { class: 'k', text: label }), h('div', { class: 'v', text: value }), sub ? h('div', { class: 's', text: sub }) : null);
  const table = (heads, rows, numCols) => h('div', { class: 'tbwrap' }, h('table', { class: 'tb' },
    h('thead', null, h('tr', null, heads.map((t, i) => h('th', { class: numCols && numCols.includes(i) ? 'num' : null, text: t })))),
    h('tbody', null, rows.map((r) => h('tr', null, r.map((v, i) => h('td', { class: numCols && numCols.includes(i) ? 'num' : null, text: v })))))));
  let statDays = 30;
  const periodPicker = (tab) => {
    const sel = h('select', { class: 't period', 'aria-label': '기간', onchange: (e) => { statDays = Number(e.target.value); go(tab); } },
      [[7, '최근 7일'], [30, '최근 30일'], [90, '최근 90일'], [365, '최근 1년']].map(([v, t]) => h('option', { value: String(v), text: t })));
    sel.value = String(statDays);
    return sel;
  };
  const ymd = (d) => String(d).slice(5, 10).replace('-', '.');

  // 하루 단위 막대 그래프 (한 가지 값). 막대 위에 손을 올리면 그날 숫자, 아래 ‘표로 보기’ 에 전부.
  const SVG = 'http://www.w3.org/2000/svg';
  const s = (tag, attrs) => { const el = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, String(v)); return el; };
  // 눈금 4칸이 깔끔한 숫자가 되게 (사람·건수는 정수만)
  function niceMax(v, whole) {
    const step = Math.max(v, 1) / 4;
    const p = Math.pow(10, Math.floor(Math.log10(step)));
    for (const m of whole ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10]) {
      const s = m * p;
      if (s >= step && (!whole || Number.isInteger(s))) return s * 4;
    }
    return 40 * p;
  }
  const compact = (v) => (v >= 100000000 ? (v / 100000000).toFixed(v % 100000000 ? 1 : 0) + '억' : v >= 10000 ? (v / 10000).toFixed(v % 10000 ? 1 : 0) + '만' : num(v));
  function barChart(title, rows, key, o) {
    const fmt = o.fmt, unit = o.unit || '';
    // 화면 폭에 맞춰 그려서 글자가 작아지지 않게 (두 개 나란히면 part 0.5)
    const wide = window.innerWidth > 980;
    const W = Math.round(Math.max(300, Math.min(1300, ((main && main.clientWidth) || 960) * (o.part && wide ? o.part : 1) - (o.part && wide ? 50 : 34)))), H = 230, L = 52, R = 6, T = 16, B = 26;
    const vals = rows.map((r) => Number(r[key]) || 0);
    const total = vals.reduce((a, b) => a + b, 0);
    const top = h('div', { class: 'ph' }, h('b', { text: title }), h('span', { class: 'm', text: '합계 ' + fmt(total) }));
    if (!total) return h('div', { class: 'panel' }, top, h('div', { class: 'nochart', text: '이 기간에는 아직 없어요. 생기면 날짜별 막대로 보여요.' }));
    const max = niceMax(Math.max(...vals), o.whole);
    const pw = W - L - R, ph = H - T - B, slot = pw / rows.length, bw = Math.max(3, Math.min(22, slot * 0.6));
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': title + ', 합계 ' + fmt(total) });
    for (let i = 0; i <= 4; i++) {
      const v = (max / 4) * i, y = T + ph - (ph * i) / 4;
      svg.appendChild(s('line', { x1: L, x2: W - R, y1: y, y2: y, class: i === 0 ? 'base' : 'grid' }));
      const t = s('text', { x: L - 8, y: y + 4, class: 'ax', 'text-anchor': 'end' });
      t.textContent = v === 0 ? '0' : compact(v) + (unit === '원' ? ' 원' : unit);
      svg.appendChild(t);
    }
    const tip = h('div', { class: 'tip hidden', role: 'status' });
    const every = Math.max(1, Math.ceil(30 / slot));
    const md = (d) => Number(String(d).slice(5, 7)) + '월 ' + Number(String(d).slice(8, 10)) + '일';
    rows.forEach((r, i) => {
      const v = vals[i], bh = (ph * v) / max, x = L + slot * i + (slot - bw) / 2, y = T + ph - bh;
      if (v > 0) {
        const rr = Math.min(4, bw / 2, bh);
        svg.appendChild(s('path', { class: 'bar', d: `M${x},${T + ph}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + bw - rr}Q${x + bw},${y} ${x + bw},${y + rr}V${T + ph}Z` }));
      }
      const hit = s('rect', { x: L + slot * i, y: T, width: slot, height: ph, class: 'hit' });
      hit.addEventListener('mouseenter', () => {
        tip.textContent = md(r.day) + ': ' + fmt(v);
        tip.classList.remove('hidden');
        tip.style.left = ((L + slot * (i + 0.5)) / W) * 100 + '%';
        tip.style.top = (Math.max(y, T + 8) / H) * 100 + '%';
      });
      hit.addEventListener('mouseleave', () => tip.classList.add('hidden'));
      svg.appendChild(hit);
      if ((rows.length - 1 - i) % every === 0) {
        const t = s('text', { x: L + slot * (i + 0.5), y: H - 7, class: 'ax', 'text-anchor': 'middle' });
        t.textContent = Number(String(r.day).slice(8, 10)) + '일';
        svg.appendChild(t);
      }
    });
    return h('div', { class: 'panel' }, top,
      h('div', { class: 'chartbox' }, svg, tip),
      h('details', null, h('summary', { text: '표로 보기' }),
        table(['날짜', title], rows.slice().reverse().map((r) => [r.day, fmt(Number(r[key]) || 0)]), [1])));
  }
  // 제목 있는 흰 칸 안의 표
  const panelTable = (title, heads, rows, numCols, none) => h('div', { class: 'panel' },
    h('div', { class: 'ph' }, h('b', { text: title })),
    rows.length ? table(heads, rows, numCols) : h('div', { class: 'nochart', text: none }));

  // ── 현황 (플랫폼 전체) ──────────────────────────────────
  const BOOK = { requested: '요청', confirmed: '확정', proposed: '시간 제안', declined: '거절', canceled: '취소', done: '방문함', noshow: '노쇼', expired: '답 없음' };
  VIEWS.stats = async () => {
    const d = await rpc('admin_stats', { p_days: statDays });
    let ind = null;
    try { ind = await rpc('admin_industry_stats', { p_days: statDays }); } catch { ind = null; }
    const u = d.users, sh = d.shops, p = d.pay, pt = d.points, jb = d.jobs;
    const net = p.total - p.refunded;
    const books = Object.entries(d.bookings || {});
    const issued = Object.entries(pt.issued || {});
    const KIND = { review: '후기', invite: '초대한 사람', invited: '초대받은 친구', signup: '가입', admin: '운영' };
    const indTotal = ind ? ind.reduce((a, x) => a + x.total, 0) : 0;
    return h('div', null,
      head('현황', '맡김 전체 숫자예요. 기간을 바꾸면 그 기간만 세요.', periodPicker('stats')),
      !u.total && !p.allTotal ? h('div', { class: 'note', text: '아직 앱 출시 전이라 실제 회원·결제가 없어서 모두 0이에요. 출시 후 가입과 결제가 생기면 여기에 쌓여요.' }) : null,
      h('h3', null, '회원·가게 ', h('small', { text: '운영자 계정은 빼고 세요' })),
      h('div', { class: 'kpis four' },
        kpi('회원', num(u.total) + '명', '손님 ' + num(u.customers) + ' · 사장님 ' + num(u.owners)),
        kpi('새로 가입', num(u.new) + '명', '탈퇴 ' + num(u.deleted) + '명'),
        kpi('영업 중인 가게', num(sh.open) + '곳', '새 가게 ' + num(sh.new) + '곳'),
        kpi('결제가 있었던 가게', num(sh.withPay) + '곳', sh.open ? '영업 중 가게의 ' + pct(sh.withPay, sh.open) : '이 기간 기준')),
      h('h3', { text: '돈' }),
      h('div', { class: 'kpis four' },
        kpi('결제', won(net), '총 ' + num(p.count) + '건 · 환불 뺀 금액', true),
        kpi('맡김 수수료', won(p.fee), '카드 수수료 비용 빼기 전'),
        kpi('환불', won(p.refunded), p.refunded ? '이 기간 결제에서 돌려준 금액' : null),
        kpi('포인트 사용', won(p.points), '맡김이 부담하는 금액')),
      h('div', { class: 'cols two' },
        barChart('하루 결제 금액', d.daily, 'total', { fmt: won, unit: '원', part: 0.5 }),
        barChart('하루 새 가입', d.daily, 'signups', { fmt: (v) => num(v) + '명', whole: true, unit: '명', part: 0.5 })),
      h('div', { class: 'cols two' },
        panelTable('결제 많은 가게', ['순위', '가게명', '업종', '결제 건수', '결제 금액'],
          d.topShops.map((x, i) => [String(i + 1), x.name, INDUSTRY[x.industry] || x.industry, num(x.count) + '건', won(x.total)]), [3, 4], '이 기간 결제가 없어요.'),
        ind
          ? panelTable('업종별 가게', ['업종', '가게 수', '결제 건수', '결제 금액', '비중'],
              ind.map((x) => [INDUSTRY[x.industry] || x.industry, num(x.shops) + '곳', num(x.count) + '건', won(x.total), indTotal ? pct(x.total, indTotal) : '-']), [1, 2, 3, 4], '가게가 없어요.')
          : panelTable('업종별 가게', ['업종', '가게 수'],
              Object.entries(sh.byIndustry).sort((a, b) => b[1] - a[1]).map(([k, c]) => [INDUSTRY[k] || k, num(c) + '곳']), [1], '가게가 없어요.')),
      h('h3', { text: '일·포인트' }),
      h('div', { class: 'kpis four' },
        kpi('맡은 일', num(jb.total) + '건', '완료 ' + num(jb.done) + ' · QR 현장 접수 ' + num(jb.walkIn)),
        kpi('예약', num(books.reduce((a, [, c]) => a + Number(c), 0)) + '건', books.map(([k, c]) => (BOOK[k] || k) + ' ' + c).join(' · ') || null),
        kpi('손님이 가진 포인트', won(pt.balance), '7일 뒤 들어올 포인트 ' + won(pt.pending)),
        kpi('지금까지 전체 결제', won(p.allTotal), '수수료 ' + won(p.allFee))),
      issued.length ? h('div', { class: 'cols two' }, panelTable('이 기간 준 포인트', ['이유', '포인트'], issued.map(([k, v]) => [KIND[k] || k, won(v)]), [1], '')) : null);
  };

  // ── 방문·신청 (matgim.app) ──────────────────────────────
  async function preregCsv(btn) {
    btn.disabled = true;
    try {
      const rows = await rpc('admin_preregs', { p_status: null });
      saveCsv('matgim-preregistrations', ['신청일', '가게', '업종', '지역', '연락처', '대표', '메모', '광고', '상태', '운영 메모'],
        rows.map((r) => [String(r.created_at).slice(0, 10), r.shop_name, r.industry, r.region, r.phone, r.owner_name, r.memo, r.source, PRE[r.status] || r.status, r.note]));
      toast(rows.length + '건을 내려받았어요.');
    } catch (ex) { toast(ex.message, true); }
    btn.disabled = false;
  }
  VIEWS.traffic = async () => {
    const d = await rpc('admin_traffic', { p_days: statDays });
    const sum = (k) => d.daily.reduce((a, r) => a + (Number(r[k]) || 0), 0);
    const views = sum('views'), forms = sum('forms'), applies = sum('applies'), qr = sum('qr');
    return h('div', null,
      head('방문·신청', 'matgim.app 에 들어온 사람과 사전 입점 신청이에요. 같은 사람이 새로고침하면 한 번으로 세요. 이름·번호·IP 는 남기지 않아요.', periodPicker('traffic')),
      !views && !qr ? h('div', { class: 'note', text: '아직 기록된 방문이 없어요. 7-현황.sql 실행과 새 사이트 파일 업로드가 끝난 때부터 세기 시작해요. (그 전 방문과 신청 경로는 남지 않아요. 신청 자체는 ‘입점 신청’ 탭에 있어요.)' }) : null,
      h('div', { class: 'tools' },
        h('button', { class: 'btn', type: 'button', text: '입점 신청 전체 내려받기 (엑셀)', onclick: (e) => preregCsv(e.currentTarget) })),
      h('div', { class: 'kpis four' },
        kpi('방문', num(views) + '명', '폰 ' + num(d.mobile) + ' · PC ' + num(d.desktop)),
        kpi('신청서 쓰기 시작', num(forms) + '명', views ? '방문의 ' + pct(forms, views) : null),
        kpi('새 입점 신청', num(applies) + '건', views ? '방문의 ' + pct(applies, views) : null, applies > 0),
        kpi('가게 QR 열림', num(qr) + '번', '손님이 가게 QR 을 찍어 연 횟수')),
      h('div', { class: 'cols two' },
        barChart('하루 방문', d.daily, 'views', { fmt: (v) => num(v) + '명', whole: true, unit: '명', part: 0.5 }),
        barChart('하루 새 입점 신청', d.daily, 'applies', { fmt: (v) => num(v) + '건', whole: true, unit: '건', part: 0.5 })),
      panelTable('광고별 (주소 끝 ?src=)', ['광고 표시', '방문', '신청서 시작', '신청', '신청률'],
        d.bySrc.map((x) => [x.src, num(x.views), num(x.forms), num(x.applies), pct(x.applies, x.views)]), [1, 2, 3, 4], '아직 기록이 없어요.'),
      h('div', { class: 'cols two' },
        panelTable('들어오기 전 사이트', ['사이트', '방문'], d.byRef.map((x) => [x.ref, num(x.views)]), [1], '아직 기록이 없어요.'),
        panelTable('페이지', ['페이지', '방문'], d.pages.map((x) => [x.page === '/' ? '첫 화면 (/)' : x.page === '/s' ? '가게 QR (/s)' : x.page, num(x.views)]), [1], '아직 기록이 없어요.')));
  };

  // ── 회원 찾기 (전화번호 전체로만, 찾을 때마다 기록) ───────────
  const STAGE = ['접수', '맡음', '작업 중', '완료', '찾아감'];
  let memberPhone = '';
  VIEWS.member = async () => {
    const q = h('input', { class: 't grow', type: 'tel', inputmode: 'numeric', placeholder: '010-0000-0000 (번호 전체)', value: memberPhone, maxlength: 13, autocomplete: 'off' });
    const form = h('form', { class: 'tools' }, q, h('button', { class: 'btn p', type: 'submit', text: '찾기' }));
    form.addEventListener('submit', (e) => { e.preventDefault(); memberPhone = q.value.trim(); go('member'); });
    const box = h('div', null, head('회원 찾기', '고객센터 문의를 받을 때 써요. 번호 전체를 넣어야 찾을 수 있고, 찾은 기록이 ‘기록’ 탭에 남아요.'), form);
    if (!memberPhone) return box;
    const m = await rpc('admin_member', { p_phone: memberPhone });
    if (!m.found) {
      box.appendChild(h('div', { class: 'item' },
        h('div', { class: 'h' }, h('b', { text: '가입한 회원이 아니에요' })),
        h('div', { class: 'grid2' },
          h('div', null, h('span', { text: '이 번호로 가게가 맡은 일' }), num(m.jobs) + '건'),
          m.prereg ? h('div', null, h('span', { text: '입점 신청' }), m.prereg.shop_name + ' · ' + (PRE[m.prereg.status] || m.prereg.status)) : null)));
      return box;
    }
    box.appendChild(h('div', { class: 'item' },
      h('div', { class: 'h' }, h('b', { text: memberPhone }), m.deleted ? tag('탈퇴 ' + day(m.deleted), 'bad') : tag('이용 중', 'ok'),
        (m.apps || []).map((a) => tag(a === 'owner' ? '사장님 앱' : '손님 앱'))),
      h('div', { class: 'grid2' },
        h('div', null, h('span', { text: '가입' }), day(m.joined)),
        h('div', null, h('span', { text: '결제 (환불 뺀)' }), won(m.paid)),
        h('div', null, h('span', { text: '포인트' }), won(m.points)),
        h('div', null, h('span', { text: '예약' }), num(m.bookings) + '건'),
        h('div', null, h('span', { text: '후기' }), num(m.reviews) + '개'),
        h('div', null, h('span', { text: '광고 문자 동의' }), m.marketing ? '예' : '아니요'),
        m.shop ? h('div', null, h('span', { text: '가게' }), m.shop.name + ' · ' + (INDUSTRY[m.shop.industry] || m.shop.industry) + (m.shop.closed_at ? ' (닫음)' : '')) : null,
        m.prereg ? h('div', null, h('span', { text: '입점 신청' }), m.prereg.shop_name + ' · ' + (PRE[m.prereg.status] || m.prereg.status)) : null)));
    box.appendChild(h('h3', { text: '맡긴 일 (최근 20건)' }));
    box.appendChild(m.jobs.length
      ? table(['날짜', '가게', '맡긴 것', '단계', '결제', '환불'], m.jobs.map((j) => [
          day(j.created_at), j.shop, (j.item ? j.item + ' · ' : '') + j.service + (j.walk_in ? ' (QR 현장 접수)' : ''),
          STAGE[j.stage] || String(j.stage), j.paid != null ? won(j.paid) : '-', j.refund ? (REFUND[j.refund] || [j.refund])[0] : (j.refunded ? won(j.refunded) : '')]), [4])
      : empty('맡긴 일이 없어요.'));
    return box;
  };

  // 기록
  const ACTION = {
    refund: '환불 결정', review_hide: '후기 가림', review_keep: '후기 그대로', prereg: '입점 신청 상태', founding: '창립 자리', account_ok: '계좌 확인', account_unverify: '계좌 확인 풀기',
    payout_requested: '정산 보냄', payout_paid: '정산 입금됨', payout_failed: '정산 실패', payout_held: '정산 멈춤', payout_refill: '정산 계좌 다시 채움', member_lookup: '회원 조회', shop_locate: '가게 위치 찾기',
  };
  VIEWS.log = async () => {
    const rows = await rpc('admin_log_list', { p_limit: 300 });
    const box = h('div', null, head('기록', '운영자가 바꾼 일은 모두 여기 남아요. 이 기록은 아무도 고치거나 지울 수 없어요.'));
    if (!rows.length) { box.appendChild(empty('아직 기록이 없어요.')); return box; }
    const tb = h('tbody');
    for (const l of rows) {
      tb.appendChild(h('tr', null,
        h('td', { text: when(l.at) }),
        h('td', { text: l.admin || '' }),
        h('td', { text: ACTION[l.action] || l.action }),
        h('td', { class: 'mono', text: l.target || '' }),
        h('td', { class: 'wrap mono', text: l.detail && Object.keys(l.detail).length ? JSON.stringify(l.detail) : '' })));
    }
    box.appendChild(h('div', { class: 'tbwrap' }, h('table', { class: 'tb' },
      h('thead', null, h('tr', null, ['시각', '운영자', '한 일', '대상', '내용'].map((t) => h('th', { text: t })))), tb)));
    return box;
  };

  // ── 시작 ───────────────────────────────────────────────
  (async () => {
    if (!sess) return showLogin('');
    try {
      await fresh();
      if (claims(sess.access).aal !== 'aal2') return await secondStep();
      await enter();
    } catch {
      if (sess) logout('');
    }
  })();
})();
