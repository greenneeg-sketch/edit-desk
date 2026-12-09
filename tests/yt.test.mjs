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
