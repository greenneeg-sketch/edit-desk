// 야근 배정 순수 함수 테스트: index.html의 순수 함수 스크립트만 잘라 vm에서 실행
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const starts = [...html.matchAll(/<script>/g)].map(m => m.index);
const from = starts[1] + '<script>'.length;
const to = html.indexOf('/* ================= 화면 ================= */', from);
const ctx = { module: { exports: {} }, console };
vm.runInNewContext(html.slice(from, to), ctx);
const L = ctx.module.exports;
// 점수표 함수 묶음(비밀번호 잠금 앞)도 따로 실행
{
  const a = html.indexOf('/* ================= 점수표: 배정 엑셀 분류'), b = html.indexOf('/* ================= 비밀번호 잠금', a);
  const c2 = { console };
  vm.runInNewContext(html.slice(a, b) + ';this.parseBonusRows = parseBonusRows; this.parseAssignRows = parseAssignRows;', c2);
  Object.assign(L, { parseBonusRows: c2.parseBonusRows, parseAssignRows: c2.parseAssignRows });
}

const KST = 9 * 3600 * 1000;
const kst = (y, mo, d, h, mi = 0) => Date.UTC(y, mo - 1, d, h, mi) - KST;

test('isNightTime: 21:00~09:00 KST', () => {
  assert.equal(L.isNightTime(kst(2026, 12, 4, 20, 59)), false);
  assert.equal(L.isNightTime(kst(2026, 12, 4, 21, 0)), true);
  assert.equal(L.isNightTime(kst(2026, 12, 5, 8, 59)), true);
  assert.equal(L.isNightTime(kst(2026, 12, 5, 9, 0)), false);
});

test('nightWorkday: 자정 넘으면 전날', () => {
  assert.equal(L.nightWorkday(kst(2026, 12, 5, 1, 30)), '2026-12-04');
  assert.equal(L.nightWorkday(kst(2026, 12, 4, 22, 0)), '2026-12-04');
  assert.equal(L.nightWorkday(kst(2027, 1, 1, 3, 0)), '2026-12-31');
});

test('nightCrew: 그 날짜 칸의 야근자', () => {
  const s = { days: { '2026-12-04': { 가: '야근', 나: '일근', 다: '야근' } } };
  assert.deepEqual([...L.nightCrew(s, '2026-12-04')], ['가', '다']);
  assert.deepEqual([...L.nightCrew(s, '2026-12-05')], []);
  assert.deepEqual([...L.nightCrew(null, '2026-12-04')], []);
});

test('findOrigin8: 오늘 8뉴스에서 같은 기사 찾기', () => {
  const t = kst(2026, 12, 4, 20, 10), ty = kst(2026, 12, 3, 20, 10);
  const mk = (title, body, progs, ed, tt) => ({ id: title + tt, title, body, progs, editors: [ed], t: tt, cate: '' });
  const items = [
    mk('트럼프 관세 폭탄 한국 수출 비상', '미국 트럼프 대통령이 한국산 자동차에 관세를 매기겠다고 밝혀 수출 기업들이 비상에 걸렸습니다.', ['8뉴스'], '가', t),
    mk('트럼프 관세 폭탄 한국 수출 비상', '어제 기사 본문 미국 관세 한국 수출', ['8뉴스'], '나', ty),
    mk('서울 첫눈 내려 출근길 혼잡', '서울에 첫눈이 내리면서 출근길 도로가 혼잡했습니다.', ['8뉴스'], '다', t),
    mk('트럼프 관세 폭탄 한국 수출 비상', '나이트라인 판', ['나이트라인'], '라', t),
  ];
  const o = L.findOrigin8(items, '트럼프 관세 폭탄에 한국 수출 비상\n미국 트럼프 대통령이 한국산 자동차 관세', '2026-12-04');
  assert.ok(o, '원본을 찾아야 함');
  assert.equal(o.v.editors[0], '가');
  assert.equal(L.findOrigin8(items, '프로야구 한국시리즈 우승 축하 행사', '2026-12-04'), null);
  assert.equal(L.findOrigin8(items, '트럼프 관세 폭탄', '2026-12-10'), null);
});

test('nightLoad: 근무일이 같을 때만, 무게는 새 1·밑그림 0.5·시제 0.1', () => {
  const log = { day: '2026-12-04', list: [{ name: '가', kind: 'new' }, { name: '가', kind: 'tense' }, { name: '나', kind: 'sketch' }] };
  const m = L.nightLoad(log, '2026-12-04');
  assert.deepEqual({ ...m.get('가'), w: +m.get('가').w.toFixed(2) }, { n: 2, tense: 1, w: 1.1 });
  assert.deepEqual({ ...m.get('나') }, { n: 1, tense: 0, w: 0.5 });
  assert.equal(L.nightLoad(log, '2026-12-05').size, 0);
  assert.equal(L.nightLoad(null, '2026-12-05').size, 0);
});

test('nightRank: 시제 수정이면 원본 편집자 맨 위, 나머지는 부담 감점', () => {
  const rows = [{ name: '가', score: 70 }, { name: '나', score: 60 }, { name: '다', score: 50 }, { name: '마', score: 90 }];
  const crew = ['가', '나', '다'];
  const origin = { v: { editors: ['다'] }, sim: 0.8 };
  const load = new Map([['가', { n: 2, tense: 0, w: 2 }]]);
  const t = L.nightRank(rows, crew, origin, 'tense', load, x => x);
  assert.deepEqual(t.map(r => r.name), ['다', '나', '가']);
  assert.equal(t[0].orig, true);
  assert.equal(t.find(r => r.name === '가').adj, 50);
  assert.deepEqual({ ...t.find(r => r.name === '가').night }, { n: 2, tense: 0 });
  const n = L.nightRank(rows, crew, origin, 'new', load, x => x);
  assert.deepEqual(n.map(r => r.name), ['나', '가', '다']);
  const off = L.nightRank(rows, crew, { v: { editors: ['라'] }, sim: 0.8 }, 'tense', load, x => x);
  assert.deepEqual(off.map(r => r.name), ['나', '가', '다']);
  assert.ok(off.every(r => !r.orig));
});

test('mergeScheduleDays: 두 탭에 있는 날짜는 그 달 탭 것만(옛 편성이 섞이지 않게)', () => {
  const prev = { '2026-12-31': { 가: '야근', 스: '야근' }, '2026-12-30': { 나: '일근' }, '2027-01-01': { 옛: '이슈', 라: '일근' } };
  const cur = { '2026-12-31': { 가: '야근', 다: '일근' }, '2027-01-01': { 라: '야근' } };
  const m = JSON.parse(JSON.stringify(L.mergeScheduleDays(prev, cur, '2027-01')));
  assert.deepEqual(m, { '2026-12-31': { 가: '야근', 스: '야근' }, '2026-12-30': { 나: '일근' }, '2027-01-01': { 라: '야근' } });
  assert.deepEqual({ ...L.mergeScheduleDays({}, cur, '2027-01')['2026-12-31'] }, { 가: '야근', 다: '일근' });
});
test('2027년 근무표: 13시 오출과 14시 오출을 나누고 둘 다 8뉴스 후보, 오뉴스는 13시만', () => {
  const rows = [['', '요 일', '[일근] 09:00', '[오출] 13:00', '[오출] 14:00', '[야근] 18:00'], ['', '', '', '', '', ''], ['4', '월', '가가가', '나나나', '다다다', '라라라']];
  assert.deepEqual({ ...L.parseSchedule(rows, 2027, 1).days['2027-01-04'] }, { 가가가: '일근', 나나나: '오출13', 다다다: '오출', 라라라: '야근' });
  const el = [...L.eligibleShifts('8뉴스', Date.parse('2027-01-04T10:00:00+09:00'))];
  assert.ok(el.includes('오출13') && el.includes('오출') && !el.includes('이슈'));
  assert.deepEqual([...L.eligibleShifts('오뉴스', Date.parse('2027-01-04T10:00:00+09:00'))], ['일근', '일근11', '오출13']);
});

test('parseBonusRows: 추가 점수 양식 읽기', () => {
  const rows = [
    ['편집 추가 점수 (데스크 정성 평가)'], ['노란 칸에만…'], [], ['작성 예:  2026-12-09 | 가가가 | 1 | …'], [],
    ['날짜', '이름', '추가점수', '이유', '관련 기사 (선택)', '적은 사람 (선택)'],
    ['2026-12-09', '가가가', '1', '급하게 온 리포트', '[8리] 서해', '마마마'],
    ['2026.12.10', ' 나나나 ', '-0.5', '실수·재작업 (감점)', '', ''],
    ['12/11', '다다다', '0.3', '', '', ''],
    ['', '', '', '', '', ''],
    ['2026-12-12', '', '1', '이름 없음', '', ''],
    ['2026-12-12', '라라라', '점수아님', '', '', ''],
  ];
  const b = L.parseBonusRows(rows, 2026);
  assert.equal(b.length, 3);
  assert.deepEqual({ ...b[0] }, { date: '2026-12-09', name: '가가가', pts: 1, why: '급하게 온 리포트', title: '[8리] 서해', by: '마마마' });
  assert.equal(b[1].date, '2026-12-10'); assert.equal(b[1].name, '나나나'); assert.equal(b[1].pts, -0.5);
  assert.equal(b[2].date, '2026-12-11');
  assert.equal(L.parseBonusRows([['제목', '편집기자']], 2026), null);
  // 새 양식: 날짜·이름·추가점수·내용
  const nb = L.parseBonusRows([['날짜', '이름', '추가점수', '내용'], ['2026-12-09', '가가가', '1', '급하게 온 8리 단독']], 2026);
  assert.equal(nb.length, 1); assert.equal(nb[0].why, '급하게 온 8리 단독');
});

test('eligibleShifts: 10시·12시 뉴스는 일근·11시 근무자', () => {
  assert.deepEqual([...L.eligibleShifts('12시뉴스', Date.UTC(2027, 1, 1))], ['일근', '일근11']);
  assert.deepEqual([...L.eligibleShifts('10시뉴스', Date.UTC(2027, 1, 1))], ['일근', '일근11']);
});

test('loadPenalty: 팀 평균보다 많이 한 만큼만 깎고 15점에서 멈춤', () => {
  assert.equal(L.loadPenalty(1, 1), 0);        // 평균
  assert.equal(L.loadPenalty(0.5, 1), 0);      // 평균보다 적으면 0
  assert.equal(L.loadPenalty(1.5, 1), 10);     // 1.5배 → 10점
  assert.equal(L.loadPenalty(2, 1), 15);       // 2배 → 20이지만 최대 15
  assert.equal(L.loadPenalty(9, 0), 0);        // 평균 0이면 깎지 않음
  assert.equal(L.loadPenalty(1.25, 1), 5);
});

test('nightAssign: 같은 기사·같은 사람은 한 번만, 다른 사람이면 옮기고, 다시 누르면 취소', () => {
  const day = '2026-12-11';
  let r = L.nightAssign(null, day, { name: '가가가', kind: 'new', title: '예산안 통과', t: 1 });
  assert.equal(r.action, 'added'); assert.equal(r.log.list.length, 1);
  r = L.nightAssign(r.log, day, { name: '가가가', kind: 'new', title: '예산안 통과', t: 2 });
  assert.equal(r.action, 'same'); assert.equal(r.log.list.length, 1);
  r = L.nightAssign(r.log, day, { name: '나나나', kind: 'new', title: '예산안 통과 ', t: 3 });
  assert.equal(r.action, 'moved'); assert.equal(r.log.list.length, 1); assert.equal(r.log.list[0].name, '나나나');
  r = L.nightAssign(r.log, day, { name: '가가가', kind: 'tense', title: '다른 기사', t: 4 });
  assert.equal(r.log.list.length, 2);
  // 제목이 없으면 매번 새로 쌓음
  r = L.nightAssign(r.log, day, { name: '가가가', kind: 'new', title: '', t: 5 });
  r = L.nightAssign(r.log, day, { name: '가가가', kind: 'new', title: '', t: 6 });
  assert.equal(r.log.list.length, 4);
  // 취소
  let c = L.nightCancel(r.log, '나나나', '예산안 통과');
  assert.equal(c.list.length, 3); assert.ok(!c.list.some(e => e.name === '나나나'));
  // 다른 근무일 기록은 새로 시작
  r = L.nightAssign({ day: '2026-12-10', list: [{ name: '가가가', kind: 'new', title: '예산안 통과', t: 0 }] }, day, { name: '가가가', kind: 'new', title: '예산안 통과', t: 7 });
  assert.equal(r.action, 'added'); assert.equal(r.log.list.length, 1); assert.equal(r.log.day, day);
});
