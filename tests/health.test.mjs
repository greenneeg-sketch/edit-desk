// 근무표 제목·수집 건강 상태·NDS 연결 버튼 테스트 (실명 없이 가짜 자료만)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { healthOf, trackIssues } from '../scripts/health.mjs';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const starts = [...html.matchAll(/<script>/g)].map(m => m.index);
const ctx = { module: { exports: {} }, console };
vm.runInNewContext(html.slice(starts[1] + 8, html.indexOf('/* ================= 화면 ================= */')), ctx);
const L = ctx.module.exports;

test('monthTitleRe: "1월"·"01월" 모두 찾고 다른 달은 안 찾음', () => {
  assert.ok(L.monthTitleRe(2027, 1).test('2027년 01월 근무표'));
  assert.ok(L.monthTitleRe(2027, 1).test('2027년 1월 근무표'));
  assert.ok(L.monthTitleRe(2026, 12).test('2026년 12월 근무표'));
  assert.ok(!L.monthTitleRe(2027, 1).test('2027년 11월 근무표'));
  assert.ok(!L.monthTitleRe(2027, 2).test('2027년 12월 근무표'));
  assert.ok(L.monthTitleRe(2027, 1, '스포츠').test('2027년 01월 스포츠 근무표'));
  assert.ok(!L.monthTitleRe(2027, 1, '스포츠').test('2027년 01월 근무표'));
});

const now = Date.UTC(2027, 0, 5, 3), H = 3600e3;
const art = (i, h, eds) => ({ id: 'N' + i, t: now - h * H, editors: eds });
const good = Array.from({ length: 20 }, (_, i) => art(i, 8 + i, i % 2 ? ['가가가'] : []));

test('healthOf: 정상이면 빈 목록', () => {
  assert.deepEqual(healthOf({ now, listed: 57, opened: 3, parsed: 3, articles: good, yt: 'ok' }), []);
  assert.deepEqual(healthOf({ now, listed: 57, opened: 0, parsed: 0, articles: good, yt: 'off' }), []);
});
test('healthOf: 목록 0건·기사 해석 실패·크레딧 전멸·유튜브 실패를 구분', () => {
  assert.deepEqual(healthOf({ now, listed: 0, opened: 0, parsed: 0, articles: good, yt: 'ok' }), ['home']);
  assert.deepEqual(healthOf({ now, listed: 50, opened: 4, parsed: 0, articles: good, yt: 'ok' }), ['home']);
  assert.deepEqual(healthOf({ now, listed: 50, opened: 1, parsed: 0, articles: good, yt: 'ok' }), []);   // 한 건 실패는 넘어감
  assert.deepEqual(healthOf({ now, listed: 50, opened: 0, parsed: 0, articles: good.map(a => ({ ...a, editors: [] })), yt: 'ok' }), ['credit']);
  assert.deepEqual(healthOf({ now, listed: 50, opened: 0, parsed: 0, articles: good, yt: 'fail' }), ['yt']);
});
test('trackIssues: 처음 생긴 시각을 지키고, 풀리면 지움', () => {
  assert.deepEqual(trackIssues({ home: 100 }, ['home', 'yt'], 500), { home: 100, yt: 500 });
  assert.deepEqual(trackIssues({ home: 100 }, [], 500), {});
  assert.deepEqual(trackIssues(undefined, ['yt'], 500), { yt: 500 });
});

test('NDS 버튼: 원고를 주소에 싣지 않고, 화면의 설치 링크가 원본과 같음', () => {
  const src = fs.readFileSync(new URL('../tools/nds-bookmarklet.js', import.meta.url), 'utf8');
  assert.ok(!/#nds=/.test(src));
  const href = html.match(/id="ndsLink" href="(javascript:[^"]*)"/)[1];
  const norm = s => s.split('\n').filter(l => !l.trim().startsWith('//')).join('\n').replace(/\s+/g, ' ').trim();
  assert.equal(norm(decodeURIComponent(href.slice('javascript:'.length))), norm(src));
});
