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

test('mergeScheduleDays: 같은 날짜는 칸끼리 합침(전달 스포츠 야근 보존)', () => {
  const prev = { '2026-11-30': { 가: '야근', 스: '야근' }, '2026-11-29': { 나: '일근' } };
  const cur = { '2026-11-30': { 가: '야근', 다: '일근' }, '2026-12-01': { 라: '야근' } };
  const m = L.mergeScheduleDays(prev, cur);
  assert.deepEqual({ ...m['2026-11-30'] }, { 가: '야근', 스: '야근', 다: '일근' });
  assert.deepEqual({ ...m['2026-12-01'] }, { 라: '야근' });
  assert.deepEqual({ ...m['2026-11-29'] }, { 나: '일근' });
});
