// 맡김 사이트 방문 집계 (운영자 페이지 ‘방문·신청’ 에 보임)
// 남기는 것: 본 페이지, 한 일(봄·신청서 작성 시작·QR 페이지 열림), 광고 표시(?src=), 들어오기 전 사이트의 도메인, 폰/PC,
//           탭을 닫으면 사라지는 임의 번호(같은 사람의 새로고침을 한 번으로 세려고).
// 남기지 않는 것: 이름·전화번호·IP 주소·쿠키. 다른 회사의 추적 도구는 쓰지 않는다.
(function () {
  var URL_ = 'https://thjlhkjsagusfcfhauon.supabase.co/rest/v1/rpc/track_visit';
  var KEY = 'sb_publishable_E9mnUBqiVUyXI3aWNd7kgw_ab4nQvPj';
  var sid = '';
  try {
    sid = sessionStorage.getItem('matgim_sid') || '';
    if (!/^[a-z0-9]{8,32}$/.test(sid)) {
      var a = new Uint32Array(3);
      crypto.getRandomValues(a);
      sid = Array.prototype.map.call(a, function (n) { return n.toString(36); }).join('').slice(0, 24);
      sessionStorage.setItem('matgim_sid', sid);
    }
  } catch (e) { sid = ''; }

  var ref = '';
  try {
    var h = document.referrer ? new URL(document.referrer).hostname : '';
    if (h && h !== location.hostname) ref = h.toLowerCase().slice(0, 60);
  } catch (e) { ref = ''; }
  var mobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || (window.matchMedia && matchMedia('(max-width: 760px)').matches);
  var sent = {};

  window.matgimTrack = function (kind, page, src) {
    if (!sid || navigator.webdriver) return;
    var p = page || '/';
    if (sent[kind + p]) return;
    sent[kind + p] = 1;
    try {
      fetch(URL_, {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json', apikey: KEY, Authorization: 'Bearer ' + KEY },
        body: JSON.stringify({ p_page: p, p_kind: kind, p_src: src || '', p_ref: ref, p_mobile: !!mobile, p_sid: sid })
      }).catch(function () {});
    } catch (e) { /* 집계 실패는 무시 */ }
  };
})();
