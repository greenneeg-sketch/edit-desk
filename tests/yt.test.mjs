import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ytEditors, ytProg, ytTitle, ytItem, findSame, mergeYt } from '../scripts/yt.mjs';

test('ytEditors: 다음 역할 앞에서 끊음', () => {
  assert.deepEqual(ytEditors('본문\n영상편집 : 가가가, 디자인 : 나나나'), ['가가가']);
  assert.deepEqual(ytEditors('(영상취재 : 다다다, 영상편집 : 라라라 / 구성 : 마마마)'), ['라라라']);
  assert.deepEqual(ytEditors('영상 편집: 가가가·나나나\n제작 : 바바바'), ['가가가', '나나나']);
  assert.deepEqual(ytEditors('제작 : 바바바'), []);
});

test('ytProg / ytTitle', () => {
  assert.equal(ytProg('조희대 탄핵소추안 발의 / SBS 12시뉴스'), '12시뉴스');
  assert.equal(ytProg('무슨 일 / SBS 12뉴스'), '12시뉴스');
  assert.equal(ytProg('무슨 일 / SBS 10시 뉴스'), '10시뉴스');
  assert.equal(ytProg('무슨 일 / SBS 8뉴스'), '8뉴스');
  assert.equal(ytProg('[모닝와이드] 무슨 일'), '모닝와이드');
  assert.equal(ytProg('털썩 주저 앉은 말 (자막뉴스) / SBS'), '기타 영상');
  assert.equal(ytTitle('OTP까지 해외 빼돌렸다 / SBS 8뉴스'), 'OTP까지 해외 빼돌렸다');
});

const H = 3600e3, T = Date.UTC(2026, 11, 8, 12);
const hp = (id, title, progs, eds, t, body = '') => ({ id, title, progs, editors: eds, t, body, cate: '' });
const yt = (vid, title, desc, t) => ytItem({ title, description: desc, publishedAt: new Date(t).toISOString() }, vid);

test('findSame: 제목이 바뀌어도 같은 편집자·가까운 시간·비슷한 본문이면 같은 것', () => {
  const a = hp('N1', 'OTP까지 해외 빼돌렸다…500억대 해외 도박 조직 검거', ['8뉴스'], ['가가가'], T, '경찰이 해외 도박 조직을 검거했습니다 OTP까지 빼돌려');
  const y = yt('v1', 'OTP까지 해외 빼돌렸다..싹 잡아들인 남성들 정체 / SBS 8뉴스', '경찰이 해외 도박 조직을 검거했습니다 OTP까지 빼돌려\n영상편집 : 가가가', T + 0.2 * H);
  assert.equal(findSame(y, [a]), a);
  // 다른 편집자면 제목 60% 미만이라 다른 것
  const y2 = yt('v2', 'OTP까지 해외 빼돌렸다..싹 잡아들인 남성들 정체 / SBS 8뉴스', '영상편집 : 나나나', T + 0.2 * H);
  assert.equal(findSame(y2, [a]), null);
  // 12시뉴스로 다시 나간 건 다른 방송이라 합치지 않음
  const y3 = yt('v3', 'OTP까지 해외 빼돌렸다…500억대 해외 도박 조직 검거 / SBS 12시뉴스', '영상편집 : 가가가', T + 15 * H);
  assert.equal(findSame(y3, [a]), null);
});

test('mergeYt: 크레딧 없는 영상은 버리고, 같은 것은 합치고, 새것은 더함', () => {
  const db = { N1: hp('N1', '서울 첫눈 출근길 혼잡', ['8뉴스'], ['가가가'], T) };
  const r = mergeYt(db, [
    yt('a', '서울 첫눈 출근길 혼잡 / SBS 8뉴스', '영상편집 : 가가가', T + H),
    yt('b', '정부 무기형 도입 / SBS 12시뉴스', '영상편집 : 나나나', T + 16 * H),
    yt('c', '라이브 / SBS', '제작 : 다다다', T),
  ]);
  assert.deepEqual(r, { added: 1, matched: 1 });
  assert.ok(db.Yb); assert.deepEqual(db.Yb.progs, ['12시뉴스']);
  assert.equal(db.N1.ytid, 'Ya');
  // 다시 돌려도 늘지 않음
  assert.deepEqual(mergeYt(db, [yt('a', '서울 첫눈 출근길 혼잡 / SBS 8뉴스', '영상편집 : 가가가', T + H), yt('b', '정부 무기형 도입 / SBS 12시뉴스', '영상편집 : 나나나', T + 16 * H)]), { added: 0, matched: 0 });
});

import { markReEdits, reporterOf } from '../scripts/collect.mjs';
test('재편집: 같은 주제라도 취재기자가 다르면 새 리포트', () => {
  assert.equal(reporterOf('… 강하게 반발했습니다. 가가가 기자입니다. 민주당이'), '가가가');
  assert.equal(reporterOf('보도에 나나나 기자입니다. 지난'), '나나나');
  assert.equal(reporterOf('결론 내기로 했습니다. 다다다 기자가 전해드립니다.'), '다다다');
  assert.equal(reporterOf('워싱턴 라라라 특파원입니다.'), '라라라');
  const t = Date.UTC(2026, 11, 8, 8);
  const a = { id: 'A', t, progs: ['오뉴스'], editors: ['마'], title: '조희대 탄핵안 내일 발의…의총서 최종 처리 방식 결정', body: '조희대 대법원장 탄핵을 당론으로 정한 민주당이 내일 오전 국회에 탄핵소추안을 냅니다. 다다다 기자가 전해드립니다.' };
  const b = { id: 'B', t: t + 19 * 3600e3, progs: ['12시뉴스'], editors: ['바'], title: '조희대 탄핵소추안 발의..이르면 내일 표결', body: '민주당이 오늘 오전 조희대 대법원장에 대한 탄핵소추안을 발의했습니다. 가가가 기자입니다.' };
  markReEdits([a, b]);
  assert.equal(b.re, undefined);
  // 같은 기자면 재편집
  const c = { ...b, id: 'C', body: '민주당이 오늘 오전 조희대 대법원장에 대한 탄핵소추안을 발의했습니다. 다다다 기자가 전해드립니다.', title: '조희대 탄핵안 내일 발의…의총서 최종 처리 방식 결정' };
  markReEdits([a, c]);
  assert.equal(c.re, 1);
});

test('재편집: 기자 이름 한 글자 오타는 같은 사람, 제목이 같으면 재편집', () => {
  const t = Date.UTC(2026, 11, 8, 15);
  const a = { id: 'A', t, progs: ['나이트라인'], editors: ['마'], title: '6가지 탄핵 사유 생중계…오늘 탄핵안 발의', body: '민주당이 탄핵 사유 여섯 가지를 생중계로 공개했습니다 오늘 탄핵안을 발의합니다 아아아 기자입니다' };
  const b = { id: 'B', t: t + 6 * 3600e3, progs: ['모닝와이드'], editors: ['바'], title: '탄핵 사유 생중계…오늘 탄핵안 발의', body: '민주당이 탄핵 사유 여섯 가지를 생중계로 공개했습니다 오늘 탄핵안을 발의합니다 아아오 기자입니다' };
  markReEdits([a, b]); assert.equal(b.re, 1);
  const c = { id: 'C', t: t + 6 * 3600e3, progs: ['모닝와이드'], editors: ['바'], title: a.title, body: '전혀 다른 앵커 멘트 사사사 기자입니다' };
  markReEdits([a, c]); assert.equal(c.re, 1);
});
