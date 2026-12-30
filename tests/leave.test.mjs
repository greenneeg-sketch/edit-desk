// 휴가 현황 테스트: 탭 고르기·색 판정·표 읽기 (가짜 이름만)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = html.indexOf('/* ================= 휴가: 근무표 칸 색 읽기'), b = html.indexOf('/* ================= 비밀번호 잠금', a);
const L = { console };
vm.runInNewContext(html.slice(a, b) + ';Object.assign(this,{leaveTab,leavePick,leaveKind,leaveItems,leaveMerge,leaveSplit,leaveFirst,dayRanges,xlsxStrings,xlsxPalette,xlsxGrid})', L);
const J = x => JSON.parse(JSON.stringify(x));

test('탭 고르기: 2027년부터, 반영본 우선, 스포츠·인제스트 제외, 01월도 인식', () => {
  const t = L.leavePick(['26년 12월 근무표', '27년 2월 근무표', '27년 2월 근무표_설 반영', '27년 9월 근무표 (추석 반영)', '27년 9월 근무표', '스포츠 27년 1월 근무표', '인제스트 27년 1월 근무표', '27년 01월 근무표', '27년 3월 근무표 사본'].map(name => ({ name })));
  assert.deepEqual(J(t.map(x => [x.ym, x.name])), [['2027-01', '27년 01월 근무표'], ['2027-02', '27년 2월 근무표_설 반영'], ['2027-03', '27년 3월 근무표 사본'], ['2027-09', '27년 9월 근무표 (추석 반영)']]);
});
test('색 → 종류', () => {
  for (const [f, k] of [[null, 'OFF'], ['#ffffff', 'OFF'], ['efefef', '보건'], ['d9d9d9', '보건'], ['FFC5E0B3', '연차'], ['b6d7a8', '연차'], ['b4c6e7', '공휴'], ['f4cccc', '자율'], ['ead1dc', '자율'], ['f6b26b', '기타']]) assert.equal(L.leaveKind(f, '#000000'), k, String(f));
  assert.equal(L.leaveKind('#ffffff', '#0000ff'), '재량'); assert.equal(L.leaveKind('ead1dc', '1155CC'), '재량');
});
const WD = '일월화수목금토', c = (v, fill, font) => ({ v, fill, font });
function month(y, m, cells){
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate(), G = [[c('제목')], [c(''), c('요 일'), c('[일근]'), c('[야근]'), c('휴가 / OFF'), c(''), c('교육/파견'), c('데스크')]];
  G.push([c('30'), c('월'), c(''), c(''), c('가가가', 'c5e0b3')]);   // 앞달 날짜(요일 안 맞음)
  for (let d = 1; d <= n; d++) G.push([c(String(d)), c(WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]), c('라라라'), c('마마마'), ...(cells[d] || [c(''), c('')]), c('바바바', 'c5e0b3'), c('사사사')]);
  return G;
}
test('휴가 칸만, 그 달 날짜만 셈', () => {
  const it = L.leaveItems(month(2027, 1, { 4: [c('가가가'), c('나 나', 'c5e0b3')], 5: [c('가가가', 'b4c6e7'), c('미확정!!', 'c5e0b3')] }), 2027, 1);
  assert.deepEqual(J(it), [{ d: 4, name: '가가가', kind: 'OFF' }, { d: 4, name: '나나', kind: '연차' }, { d: 5, name: '가가가', kind: '공휴' }]);
  assert.equal(L.leaveItems([[c('딴 표')]], 2027, 1), null);
  assert.equal(L.leaveItems(month(2027, 1, {}), 2027, 2), null);   // 다른 달 표
});
test('날짜 묶기', () => assert.equal(L.dayRanges([5, 1, 2, 3, 9, 10]), '1~3, 5, 9~10'));
test('엑셀 XML: 글자·채우기 색·글자색(테마 포함)', () => {
  const pal = L.xlsxPalette('<fonts><font><color rgb="FF000000"/></font><font><color rgb="FF0000FF"/></font></fonts><fills><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFC5E0B3"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor theme="0"/></patternFill></fill></fills><cellStyleXfs><xf fillId="1"/></cellStyleXfs><cellXfs><xf fontId="0" fillId="0"/><xf fontId="0" fillId="1" applyFill="1"><alignment/></xf><xf fontId="1" fillId="2"/></cellXfs>',
    '<a:clrScheme name="x"><a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1></a:clrScheme>');
  const g = L.xlsxGrid('<row r="2"><c r="B2" s="1" t="s"><v>0</v></c><c r="C2" s="2"/><c r="AA2"><v>7</v></c></row><row r="99"><c r="A99"><v>1</v></c></row>', L.xlsxStrings('<si><r><t>가</t></r><r><t xml:space="preserve">가가</t></r></si>'), pal);
  assert.equal(g.length, 2); assert.equal(g[1][1].v, '가가가'); assert.equal(L.leaveKind(g[1][1].fill, g[1][1].font), '연차');
  assert.equal(L.leaveKind(g[1][2].fill, g[1][2].font), '재량'); assert.equal(g[1][26].v, '7');
});
test('기본값과 기기 자료 합치기: 나중에 읽은 쪽, 4월부터는 기기 자료, 2027년 전은 버림', () => {
  const base = { saved: 100, months: { '2027-01': { tab: 'ㄱ', items: [[4, '가가가', 'OFF']] }, '2027-02': { tab: 'ㄴ', items: [] } } };
  const r = J(L.leaveMerge(base, { '2026-12': { saved: 999 }, '2027-01': { saved: 50, src: 'web' }, '2027-02': { saved: 200, src: 'web' }, '2027-04': { saved: 1, src: 'web' } }));
  assert.deepEqual(Object.keys(r).sort(), ['2027-01', '2027-02', '2027-04']);
  assert.equal(r['2027-01'].src, 'base'); assert.deepEqual(r['2027-01'].items, [{ d: 4, name: '가가가', kind: 'OFF' }]); assert.equal(r['2027-02'].src, 'web');
  assert.deepEqual(J(L.leaveMerge(null, {})), {});
});
test('기본값은 암호문만 담음', () => {
  const E = JSON.parse(html.match(/const LEAVE_BASE = (\{.*?\});/)[1]);
  assert.deepEqual(Object.keys(E).sort(), ['ct', 'iter', 'iv', 'salt']); assert.ok(E.iter >= 600000);
});
test('쉬는 주말·공휴일: 근무·데스크에 없으면 휴무, 잠깐 나온 이름은 뺌, 야근 다음 날도 뺌', () => {
  const n = 31, G = [[c('제목')], [c(''), c('요 일'), c('[일근]'), c('[야근]'), c('휴가 / OFF'), c('교육/파견'), c('데스크')]];
  for (let d = 1; d <= n; d++){
    const w = WD[new Date(Date.UTC(2027, 0, d)).getUTCDay()], red = '토일'.includes(w) || d === 1;
    // 1일(금) 공휴일. 2일(토) 나나나 근무, 3일(일) 가가가 데스크, 8일(금) 야근 다다다 → 9일(토) 쉼
    G.push([c(String(d)), c(w, d === 1 ? 'b4c6e7' : undefined), c(d === 2 ? '나나나(9시)' : red ? '' : '가가가'), c(d === 8 ? '다다다' : d === 1 ? '하루만' : ''), c(red ? (d === 1 ? '나나나' : '') : '나나나', d === 1 ? 'b4c6e7' : undefined), c(!red && d !== 8 ? '다다다' : ''), c(d === 3 ? '가가가' : '')]);
  }
  const it = J(L.leaveItems(G, 2027, 1)), red = x => it.filter(i => i.name === x && i.kind === '공휴').map(i => i.d);
  assert.deepEqual(red('가가가'), [1, 2, 9, 10, 16, 17, 23, 24, 30, 31]);
  assert.deepEqual(red('나나나'), [1, 3, 9, 10, 16, 17, 23, 24, 30, 31]);
  assert.deepEqual(red('하루만'), []);
  assert.deepEqual(red('다다다'), [1, 2, 3, 10, 16, 17, 23, 24, 30, 31]);   // 8일 야근 → 9일 뺌
  // 1일은 전달 마지막 날 야근자를 뺌. 근무표에 직접 적힌 휴무(나나나)는 그대로
  const f = J(L.leaveFirst(L.leaveItems(G, 2027, 1), ['가가가', '나나나'])).filter(i => i.d === 1).map(i => i.name).sort();
  assert.deepEqual(f, ['나나나', '다다다']);
  G[G.length - 1][3] = c('가가가'); assert.deepEqual(J(L.leaveItems(G, 2027, 1).last), ['가가가']);
});
test('쉰 주말과 공휴일 나누기', () => {
  assert.deepEqual([[2, '공휴'], [3, '공휴'], [1, '공휴'], [2, '연차'], [4, 'OFF']].map(([d, k]) => L.leaveSplit(k, '2027-01', d)), ['주말', '주말', '공휴', '연차', 'OFF']);
});
