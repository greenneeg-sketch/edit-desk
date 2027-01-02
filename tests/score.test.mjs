// 점수 계산 테스트: 규칙·재송·날짜·데스크 양식 (가짜 이름만)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = html.indexOf('/* ================= 점수표: 배정 엑셀 분류'), b = html.indexOf('/* ================= 비밀번호 잠금', a);
const S = { console };
vm.runInNewContext(html.slice(a, b) + ';Object.assign(this,{parseScoreRules,classifyItem,guessFileDays,parseBonusRows,findResends,fillScoreForm,SCORE_RULES_DEFAULT})', S);
const R = S.parseScoreRules(S.SCORE_RULES_DEFAULT), pts = t => { const k = S.classifyItem(t, R); return k ? k.pts : null; };

test('정해 둔 점수 규칙', () => {
  const T = { '[8리]시험': 1, '[8중]시험': 1, '[8단]시험': .5, '시험 밑그림': .5, '시험 반제품': .5, '모닝 주요뉴스': .1, '[10시서버테스트01]': 0,
    '밤사이 뉴스': .1, '뉴스딱': .5, '생생지구촌': .5, '친절한경제': .5, '파워스포츠': .5, '굿모닝연예': 0, '핫토픽': 0, '알찬뉴스': .5, '스포츠 클로징': .5,
    '네트워크 참여': .1, '뉴블 주요뉴스': .1, '뉴블인트로': 1, '[8화상]시험': 1, '[8LTE]시험': 1, '[8MNG]시험': 1, '[8출연]시험': .5, '[8MC]시험': .5,
    '날씨 - 8뉴스': .2, '날씨 - 나이트라인': .1, '글로벌 시황': .1, '중CM': .1, '[영상구성]시험': 1, '필러': 0, '특보 타이틀': .5, '전화 출연': .5 };
  for (const [t, p] of Object.entries(T)) assert.equal(pts(t), p, t);
  assert.equal(pts('오디션 1'), null);   // 미분류
});
test('리포트·단신 말머리가 있으면 기사 제목 속 낱말로 깎지 않음', () => {
  assert.equal(pts('[8리]싱크홀 사고에도 보험금'), 1);
  assert.equal(pts('[8리/단독] 무허가 필러 시술'), 1);
  assert.equal(pts('[12리]대출 연장 불허'), 1);
  assert.equal(pts('[나리]밤사이 폭설'), 1);
  assert.equal(pts('[8단]밤사이 산불'), .5);
  assert.equal(pts('[8리]가가가 오디오 수정'), .1);   // 수정 작업은 그대로
});
const row = (title, ed, d, req) => ({ title, ed, d, req, cancel: '', f: 'x' });
const find = rows => S.findResends(rows, { tags: ['아리'], thr: .5, who: n => n });
test('재송: 앞서 의뢰된 리포트가 있을 때만', () => {
  const src = row('[8리]가짜 도시 화재 세 명 부상', '가가가', 4, '18:20'), ari = row('[아리]가짜 도시 화재 세 명 부상', '나나나', 4, '22:10');
  assert.equal(find([src, ari]).get(ari).src, src);
  const next = row('[아리]가짜 도시 화재 세 명 부상', '나나나', 5, '04:10');
  assert.equal(find([src, next]).size, 1);   // 전날 리포트
});
test('재송: 다른 사람이 나중에 다시 만든 리포트는 아리를 깎지 않음', () => {
  const ari = row('[아리]가짜 도시 화재 세 명 부상', '나나나', 5, '04:10');
  assert.equal(find([ari, row('[8리]가짜 도시 화재 세 명 부상', '가가가', 5, '18:00')]).size, 0);
  assert.equal(find([ari, row('[7리]가짜 도시 화재 세 명 부상', '나나나', 5, '06:10')]).size, 1);   // 같은 사람이 다시 낸 것은 합쳐 1.1점
});
const files = (n, name, title) => Array.from({ length: n }, (_, i) => [0, 1, 2].map(() => ({ f: name(i + 1), title: title(i + 1) }))).flat();
test('날짜: 번호가 뒤섞여도 제목 속 날짜를 믿음', () => {
  const d = S.guessFileDays(files(20, i => `data (${(i * 7) % 20 + 1}).xlsx`, i => `가짜 의뢰 12/${i}(월)`), '2026-12');
  for (let i = 1; i <= 20; i++) assert.equal(d[`data (${(i * 7) % 20 + 1}).xlsx`], i);
});
test('날짜: 번호가 뒤섞였으면 한 번만 적힌 제목 날짜도 번호보다 먼저', () => {
  const nm = i => `data (${(i * 7) % 20 + 1}).xlsx`, rows = Array.from({ length: 20 }, (_, i) => ({ f: nm(i + 1), title: `가짜 의뢰 12/${i + 1}(월)` }));
  const d = S.guessFileDays(rows, '2026-12');
  for (let i = 1; i <= 20; i++) assert.equal(d[nm(i)], i);
});
test('날짜: 제목에 날짜가 없는 파일은 번호로 채움', () => {
  const d = S.guessFileDays(files(20, i => `data (${i}).xlsx`, i => i % 5 ? `가짜 의뢰 12월 ${i}일` : '날짜 없음'), '2026-12');
  for (let i = 1; i <= 20; i++) assert.equal(d[`data (${i}).xlsx`], i);
});
test('날짜: 다른 날짜가 한 번만 적힌 파일은 번호를 믿음', () => {
  const rows = files(20, i => `data (${i}).xlsx`, i => i === 7 ? '제목' : `가짜 의뢰 12/${i}(월)`); rows.push({ f: 'data (7).xlsx', title: '가짜 예고 12/25(금)' });
  assert.equal(S.guessFileDays(rows, '2026-12')['data (7).xlsx'], 7);
});
test('데스크 양식: 쉼표 점수를 읽고, 빠진 줄은 이유와 함께 알림', () => {
  const H = ['날짜', '이름', '추가점수', '내용'];
  const o = S.parseBonusRows([['안내'], H, ['12/9', '가가가', '0,5', 'a'], ['', '나나나', '1', 'b'], ['12/9', '다다다', '', 'c'], ['12/9', '', '', ''], ['', '', '', ''], ['13/45', '라라라', '1', ''], ['12/9', '', '1', '']], 2026);
  assert.equal(o.length, 1); assert.equal(o[0].pts, .5);
  assert.equal(o.skipped.map(x => x.row + x.why).join('|'), '4날짜|5점수|8날짜|9이름');
});

test('팀 서식 채우기: 월 칸·합계·순위·동점·빈 달', () => {
  const form = { sheet: '<dimension ref="A2:U139"/><sheetData></sheetData>', table: 'ref="A5:P48" <calculatedColumnFormula>SUM(B6:M6)</calculatedColumnFormula>', strings: '<sst><si><t>{{title}}</t></si><si><t>{{writer}}</t></si></sst>', workbook: "'점수'!$A$2:$U$15" };
  const M = (o) => Array.from({ length: 12 }, (_, i) => o[i + 1] === undefined ? null : o[i + 1]);
  const f = S.fillScoreForm(form, { year: 2027, writer: '라라라', people: [{ name: '가가가', m: M({ 1: 0.1, 2: 0.2 }) }, { name: '나나나', m: M({ 1: 5.5, 3: 4.5 }) }, { name: '다<다', m: M({}) }, { name: '마마마', m: M({ 2: 0.3 }) }] });
  const cell = r => { const m = f.sheet.match(new RegExp(`<c r="${r}"[^>]*?(?:/>|>(.*?)</c>)`)); return m && m[1] ? m[1].match(/<v>(.*?)<\/v>/)[1] : null; };
  assert.deepEqual(['B6', 'C6', 'D6', 'N6', 'N7', 'N8', 'B9'].map(cell), ['0.1', '0.2', null, '0.3', '10', '0', null]);
  assert.deepEqual(['P6', 'P7', 'P8', 'P9'].map(cell), ['2', '1', '4', '3']);           // 동점은 위에 적힌 사람이 먼저
  assert.deepEqual(['S6', 'S7', 'S8', 'S9'].map(cell), ['나나나', '가가가', '마마마', '다&lt;다']);
  assert.deepEqual(['U6', 'U9', 'A10', 'N10', 'R10', 'T10', 'R11'].map(cell), ['5', '', '4', '10.6', '합계', '10.6', '']);
  assert.ok(f.table.includes('ref="A5:P10"') && f.workbook.endsWith('$A$2:$U$10') && f.strings.includes('작성자 : 라라라') && f.strings.includes('다&lt;다'));
});

test('2027-01-02 추가 규칙', () => {
  const R = S.parseScoreRules(S.SCORE_RULES_DEFAULT), c = x => { const r = S.classifyItem(x, R); return r && r.pts; };
  for (const x of ['오뉴스 주식시황 (12/1)', '[잠깐만요 디지털S] 가상 제목', '[디지털 S] 가상', '[1. 잠깐만요 디지털S] 가상', '[8MC/완제] 가상 경기', '[8시 앵설/완제] 가상', '완제품 가상', '[12/네트워크] 제주 리포트(단독)', '네트워크 (대전)', '네트워크 대구', '[부산] 네트워크 참여 (ok)']) assert.equal(c(x), 0.1, x);
  for (const x of ['가나다 8리 뉴미디어 수정', '12시 가나다 뉴미수정', '[뉴미수정/8리/단독] 가상', '가나다 8리 뉴미디어 자막 수정']) assert.equal(c(x), 0.2, x);
  assert.equal(c('디지털S 필러 편집의뢰용'), 0); assert.equal(c('[8MC] 가상'), 0.5); assert.equal(c('[8리] 네트워크 장비 가상'), 1); assert.equal(c('8리 자막 수정'), 0.1);
  for (const x of ['가나다 8리 디지털 수정', '디지털용 수정', '[디지털수정/8리] 가상']) assert.equal(c(x), 0.2, x);
  assert.ok(!S.SCORE_RULES_DEFAULT.includes('\\'));
});
