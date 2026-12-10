// [테스트] NDS 영상편집의뢰 화면에서 누르는 북마클릿 원본. 회사 승인 조건에 따라 테스트 운영 중.
// 목록에서 고른 의뢰 하나의 제목·프로그램·부서·상태·기사 내용을 읽어 편집 배정 보드의 배정 추천으로 넘긴다.
// 데이터는 주소의 # 뒤에만 실려 그 PC 브라우저 안에서만 오가고(# 뒤는 서버로 전송되지 않음),
// 보드도 받은 내용을 저장하거나 어디로 보내지 않는다. index.html 관리자 메뉴의 설치 링크가 이 코드를 한 줄로 쓴다.
(() => {
  const BOARD = 'https://greenneeg-sketch.github.io/edit-desk/';
  const rows = [...document.querySelectorAll('.ag-row-selected')].filter(r => r.querySelector('[col-id="title"]'));
  if (!rows.length){ alert('목록에서 의뢰를 하나 누른 뒤 다시 눌러 주세요.'); return; }
  const r = rows[0];
  const cell = c => { const e = r.querySelector('[col-id="' + c + '"]'); return e ? e.innerText.trim() : ''; };
  let body = '';
  const label = [...document.querySelectorAll('span')].find(s => s.textContent.trim() === '기사 내용');
  if (label){
    let a = label.parentElement;
    while (a && !a.querySelector('.vdc-readonly, .ProseMirror')) a = a.parentElement;
    const ed = a && (a.querySelector('.vdc-readonly') || a.querySelector('.ProseMirror'));
    if (ed) body = ed.innerText.trim().slice(0, 4000);
  }
  const p = { t: cell('title'), p: cell('brdcPgmNm'), d: cell('reporterDepartmentName'), s: cell('requestStatusCodeName'), b: body };
  const enc = btoa(unescape(encodeURIComponent(JSON.stringify(p)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const w = window.open(BOARD + '#nds=' + enc, 'editdesk');
  if (!w) alert('팝업이 막혔어요. 주소창 오른쪽에서 이 사이트의 팝업을 허용해 주세요.');
})();
