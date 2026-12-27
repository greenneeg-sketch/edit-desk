// [테스트] NDS 영상편집의뢰 화면에서 누르는 북마클릿 원본. 회사 승인 조건에 따라 테스트 운영 중.
// 목록에서 고른 의뢰 하나의 제목·프로그램·부서·상태·기사 내용을 편집 배정 보드의 배정 추천으로 넘긴다.
// 내용은 창과 창 사이 메시지(postMessage)로만 건넨다. 주소에 실으면 크롬 방문 기록에 원고가 남으므로 절대 주소에 넣지 않는다.
// 보드 주소(ORIGIN)의 창에만 전달되고, 보드가 받았다고 답하면 멈춘다. index.html 관리자 메뉴의 설치 링크가 이 코드를 한 줄로 쓴다.
(() => {
  const ORIGIN = 'https://greenneeg-sketch.github.io';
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
  const msg = { type: 'edit-desk-nds', id: Date.now() + '-' + Math.random(), t: cell('title'), p: cell('brdcPgmNm'), d: cell('reporterDepartmentName'), b: body };
  const w = window.open(ORIGIN + '/edit-desk/#nds', 'editdesk');
  if (!w){ alert('팝업이 막혔어요. 주소창 오른쪽에서 이 사이트의 팝업을 허용해 주세요.'); return; }
  let n = 0;
  const stop = () => { clearInterval(timer); removeEventListener('message', onAck); };
  const onAck = e => { if (e.origin === ORIGIN && e.data && e.data.type === 'edit-desk-ack' && e.data.id === msg.id) stop(); };
  addEventListener('message', onAck);
  const timer = setInterval(() => {
    if (w.closed || ++n > 240){ stop(); return; }
    try { w.postMessage(msg, ORIGIN); } catch (e) {}
  }, 500);
})();
