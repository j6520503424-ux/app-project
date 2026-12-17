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
    ['refunds', '환불 조정'],
    ['reports', '후기 신고'],
    ['preregs', '입점 신청'],
    ['shops', '가게·계좌'],
    ['payouts', '정산'],
    ['log', '기록'],
  ];
  let current = 'home';
  let summary = null;
  let main;
  let nav;

  function showApp() {
    clear(app);
    nav = h('nav', { class: 'tabs', role: 'tablist' });
    main = h('main');
    app.appendChild(h('header', { class: 'top' },
      h('div', { class: 'bar' },
        h('div', { class: 'brand' }, h('img', { src: '/img/favicon-180.png', alt: '' }), '맡김 ', h('small', { text: '운영' })),
        h('span', { class: 'who', text: (sess && sess.email) || '' }),
        h('button', { class: 'btn sm', type: 'button', text: '새로고침', onclick: () => go(current) }),
        h('button', { class: 'btn sm', type: 'button', text: '로그아웃', onclick: () => logout('로그아웃했어요.') })),
      nav));
    app.appendChild(main);
    go(current);
  }

  function drawNav() {
    clear(nav);
    const badge = { refunds: summary && summary.refunds, reports: summary && summary.reports, preregs: summary && summary.preregs, shops: summary && summary.accounts, payouts: summary && summary.payoutsReady };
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
  const head = (title, sub) => [h('h2', { text: title }), h('p', { class: 'sub', text: sub })];

  // 통장 사본·환불 사진: 로그인 토큰으로 받아 이 화면에서만 보여 준다
  async function viewFile(bucket, path) {
    if (typeof path !== 'string' || !path || path.includes('..')) return;
    try {
      const token = await fresh();
      const url = SB + '/storage/v1/object/authenticated/' + bucket + '/' + path.split('/').map(encodeURIComponent).join('/');
      const res = await fetch(url, { headers: { apikey: KEY, Authorization: 'Bearer ' + token }, credentials: 'omit', cache: 'no-store' });
      if (!res.ok) throw new Error('파일을 열지 못했어요 (' + res.status + ')');
      const blob = await res.blob();
      const obj = URL.createObjectURL(blob);
      const close = () => { URL.revokeObjectURL(obj); m.remove(); document.removeEventListener('keydown', onKey); };
      const onKey = (e) => { if (e.key === 'Escape') close(); };
      const isImg = /^image\//.test(blob.type);
      const m = h('div', { class: 'modal', onclick: (e) => { if (e.target === m) close(); } },
        h('div', { class: 'box' },
          isImg ? h('img', { src: obj, alt: '' }) : h('p', { text: '사진이 아닌 파일이에요 (' + (blob.type || '알 수 없음') + ').' }),
          h('div', { class: 'row' },
            h('button', { class: 'btn sm', type: 'button', text: '닫기', onclick: close }))));
      document.addEventListener('keydown', onKey);
      document.body.appendChild(m);
    } catch (ex) {
      toast(ex.message, true);
    }
  }

  const VIEWS = {};

  // 요약
  VIEWS.home = async () => {
    const s = summary || {};
    const k = (label, value, sub, to, hot) => h(to ? 'button' : 'div', { class: 'kpi' + (hot ? ' hot' : ''), type: to ? 'button' : null, onclick: to ? () => go(to) : null },
      h('div', { class: 'k', text: label }), h('div', { class: 'v', text: value }), sub ? h('div', { class: 's', text: sub }) : null);
    return h('div', null,
      head('요약', '지금 처리할 일과 최근 30일 숫자예요. 숫자를 누르면 그 화면으로 가요.'),
      h('div', { class: 'kpis' },
        k('맡김 조정이 필요한 환불', String(s.refunds || 0) + '건', '진행 중인 환불 전체 ' + (s.refundsOpen || 0) + '건', 'refunds', s.refunds > 0),
        k('처리할 후기 신고', String(s.reports || 0) + '건', null, 'reports', s.reports > 0),
        k('새 입점 신청', String(s.preregs || 0) + '건', null, 'preregs', s.preregs > 0),
        k('확인 전 정산 계좌', String(s.accounts || 0) + '곳', '통장 사본 대조 필요', 'shops', s.accounts > 0),
        k('보낼 정산', String(s.payoutsReady || 0) + '건', won(s.payoutsReadyAmount), 'payouts', s.payoutsReady > 0),
        k('보냄(입금 확인 전)', String(s.payoutsRequested || 0) + '건', null, 'payouts'),
        k('멈춘·실패한 정산', String(s.payoutsHeld || 0) + '건', won(s.payoutsHeldAmount), 'payouts', s.payoutsHeld > 0),
        k('영업 중인 가게', String(s.shops || 0) + '곳', '최근 7일 새 가게 ' + (s.shopsNew7 || 0) + '곳', 'shops'),
        k('오늘 접수', String(s.jobsToday || 0) + '건'),
        k('최근 30일 결제', won(s.paid30), (s.count30 || 0) + '건 · 환불 뺀 금액'),
        k('최근 30일 수수료', won(s.fee30), '카드 수수료 포함 금액')));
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
      const note = h('input', { class: 't grow', type: 'text', maxlength: 300, placeholder: '손님·가게에게 보낼 한 줄 (선택)', 'aria-label': '메모' });
      list.appendChild(h('div', { class: 'item' },
        h('div', { class: 'h' }, tag(st[0], st[1]), h('b', { text: r.shop }), h('span', { class: 'm', text: (r.item ? r.item + ' · ' : '') + r.service + ' · 손님 끝번호 ' + (r.customer_tail || '-') }), h('span', { class: 'm', text: '· ' + (OPENED[r.opened_by] || r.opened_by) + ' · ' + when(r.requested_at) })),
        h('div', { class: 'grid2' },
          h('div', null, h('span', { text: '사유' }), r.reason),
          h('div', null, h('span', { text: '손님이 원한 금액' }), won(r.asked)),
          h('div', null, h('span', { text: '결제' }), won(r.paid)),
          h('div', null, h('span', { text: '이미 환불' }), won(r.refunded)),
          h('div', null, h('span', { text: '더 돌려줄 수 있음' }), won(r.refundable)),
          r.amount ? h('div', null, h('span', { text: '정한 금액' }), won(r.amount)) : null),
        r.detail ? h('div', { class: 'quote', text: r.detail }) : null,
        r.answer ? h('div', { class: 'quote', text: '답: ' + r.answer }) : null,
        r.error ? h('div', { class: 'quote', text: '오류: ' + r.error }) : null,
        h('div', { class: 'act' },
          r.photo ? h('button', { class: 'btn sm', type: 'button', text: '손님 사진 보기', onclick: () => viewFile('job-photos', r.photo) }) : null,
          decidable ? [
            amount, note,
            h('button', { class: 'btn sm p', type: 'button', text: r.status === 'failed' ? '결제 취소 다시' : '이 금액 환불', onclick: (e) => {
              const v = Math.floor(Number(amount.value));
              if (!(v > 0)) { toast('환불 금액을 넣어 주세요.', true); return; }
              if (!confirm(r.shop + ' · ' + won(v) + ' 환불할까요?\n카드 결제가 바로 취소되고 되돌릴 수 없어요.')) return;
              act(e.currentTarget, 'admin_decide_refund', { p_refund: r.id, p_amount: v, p_note: note.value.trim() || null }, '환불하기로 했어요. 결제 취소가 진행돼요.', ['refund-run', 'notify-send']);
            } }),
            r.status !== 'failed' ? h('button', { class: 'btn sm d', type: 'button', text: '환불 안 함', onclick: (e) => {
              if (!confirm('환불하지 않고 끝낼까요? 손님에게 결과 알림이 가요.')) return;
              act(e.currentTarget, 'admin_decide_refund', { p_refund: r.id, p_amount: 0, p_note: note.value.trim() || null }, '환불 없이 끝냈어요.', ['notify-send']);
            } }) : null,
          ] : null)));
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

  // 입점 신청
  const PRE = { new: '새 신청', called: '연락함', joined: '입점함', no: '안 함' };
  let preFilter = '';
  VIEWS.preregs = async () => {
    const rows = await rpc('admin_preregs', { p_status: preFilter || null });
    const sel = h('select', { class: 't', onchange: (e) => { preFilter = e.target.value; go('preregs'); } },
      h('option', { value: '', text: '전체' }), Object.entries(PRE).map(([v, t]) => h('option', { value: v, text: t })));
    sel.value = preFilter;
    const box = h('div', null, head('입점 신청', 'matgim.app 신청서로 들어온 사장님이에요. 연락한 뒤 상태와 메모를 남겨 두세요.'), h('div', { class: 'tools' }, sel));
    if (!rows.length) { box.appendChild(empty('신청이 없어요.')); return box; }
    const tb = h('tbody');
    for (const r of rows) {
      const st = h('select', { class: 't' }, Object.entries(PRE).map(([v, t]) => h('option', { value: v, text: t })));
      st.value = r.status;
      const note = h('input', { class: 't', type: 'text', maxlength: 300, value: r.note || '', placeholder: '메모' });
      tb.appendChild(h('tr', null,
        h('td', { text: day(r.created_at) }),
        h('td', null, h('b', { text: r.shop_name }), h('div', { class: 'm', text: r.owner_name || '' })),
        h('td', { text: r.industry + ' · ' + r.region }),
        h('td', { class: 'mono', text: r.phone }),
        h('td', { class: 'wrap', text: r.memo || '' }),
        h('td', { class: 'mono', text: r.source || '' }),
        h('td', null, h('div', { class: 'row' }, st, note,
          h('button', { class: 'btn sm', type: 'button', text: '저장', onclick: (e) => act(e.currentTarget, 'admin_set_prereg', { p_id: r.id, p_status: st.value, p_note: note.value.trim() || null }, '저장했어요.') })))));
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
    if (!rows.length) { box.appendChild(empty('가게가 없어요.')); return box; }
    const tb = h('tbody');
    for (const s of rows) {
      const acc = s.has_account
        ? [h('div', { text: s.bank + ' ' + s.account }), h('div', { class: 'm', text: '예금주 ' + s.holder })]
        : [h('span', { class: 'm', text: '계좌 없음' })];
      tb.appendChild(h('tr', null,
        h('td', null, h('b', { text: s.name }), h('div', { class: 'm', text: s.industry + ' · ' + day(s.created_at) + ' 가입' }), s.closed_at ? tag('탈퇴', 'bad') : null),
        h('td', null, h('div', { text: s.owner_name }), h('div', { class: 'm mono', text: s.biz_no })),
        h('td', null, h('div', { class: 'mono', text: s.phone }), h('div', { class: 'm', text: s.address })),
        h('td', { class: 'num', text: (Number(s.rate) * 100).toFixed(1) + '%' }),
        h('td', { class: 'num', text: '단골 ' + s.regulars + ' · 후기 ' + s.reviews }),
        h('td', null, acc),
        h('td', null, s.has_account ? (s.verified_at ? tag('확인됨 ' + day(s.verified_at), 'ok') : tag('확인 전', 'warn')) : null),
        h('td', null, h('div', { class: 'row' },
          s.bankbook_path ? h('button', { class: 'btn sm', type: 'button', text: '통장 사본', onclick: () => viewFile('owner-docs', s.bankbook_path) }) : (s.has_account ? h('span', { class: 'm', text: '사본 없음' }) : null),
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
  function downloadCsv(rows) {
    const lines = [['정산일', '가게', '사업자번호', '은행', '계좌번호', '예금주', '금액', '건수', '정산 번호'].map(cell).join(',')];
    for (const p of rows) lines.push([p.payout_on, p.shop, p.biz_no, p.bank, p.account, p.holder, p.amount, p.count, p.id].map(cell).join(','));
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: '맡김-정산-' + new Date().toISOString().slice(0, 10) + '.csv' });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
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

  // 기록
  const ACTION = {
    refund: '환불 결정', review_hide: '후기 가림', review_keep: '후기 그대로', prereg: '입점 신청 상태', account_ok: '계좌 확인', account_unverify: '계좌 확인 풀기',
    payout_requested: '정산 보냄', payout_paid: '정산 입금됨', payout_failed: '정산 실패', payout_held: '정산 멈춤', payout_refill: '정산 계좌 다시 채움',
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
