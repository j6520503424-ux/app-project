// 사업자 정보: 여기 한 곳만 채우면 신청 페이지·약관·안내 페이지 아래쪽에 모두 보여요.
// 빈 칸은 보이지 않아요. (PG 심사 때 상호·대표·사업자등록번호·통신판매업신고·주소·전화·이메일이 필요해요)
window.MATGIM_BIZ = {
  상호: '스쿨에이치',
  대표: '주찬자',
  사업자등록번호: '652-05-03424',
  통신판매업신고: '제2025-전남순천-6995호',
  주소: '(58004) 전남광주통합특별시 순천시 도장길 40 (연향동) 율산에코지오아파트 1201-1405',  // 비상주 사무실 계약하면 바꾸기
  전화: '070-8983-9337',
  이메일: ''
};

// 페이지에 id="biz" 가 있으면 채운 줄만 이어서 보여 줘요.
document.addEventListener('DOMContentLoaded', function () {
  var B = window.MATGIM_BIZ;
  var lines = Object.keys(B).filter(function (k) { return B[k]; }).map(function (k) { return k + ' ' + B[k]; });
  document.querySelectorAll('[data-biz]').forEach(function (el) {
    el.textContent = lines.join(' · ');
    if (!lines.length) el.hidden = true;
  });
  // 연락처만 필요한 자리: data-contact
  var c = ['전화', '이메일'].filter(function (k) { return B[k]; }).map(function (k) { return k + ' ' + B[k]; });
  document.querySelectorAll('[data-contact]').forEach(function (el) {
    el.textContent = c.length ? c.join(' · ') : '연락처는 서비스 시작 전에 이 자리에 적어 둘게요.';
  });
});
