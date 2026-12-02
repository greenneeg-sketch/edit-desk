// 지난 달 기사를 거슬러 모아 data/archive/YYYY-MM.json 으로 저장
// 사용: node scripts/backfill.mjs 2026-01
import fs from 'node:fs/promises';
import { programList, dReportList, article, markReEdits, compact, monthOf, PROGRAMS, KST, DAY, kstDate } from './collect.mjs';

const month = process.argv[2];
if (!/^\d{4}-\d{2}$/.test(month)) { console.error('사용: node scripts/backfill.mjs 2026-01'); process.exit(1); }
const [y, m] = month.split('-').map(Number);
const start = Date.UTC(y, m - 1, 1) - KST, end = Date.UTC(y, m, 1) - KST;
const from = start - 2 * DAY;            // 재편집 판별을 위해 앞 달 마지막 이틀도 읽음

const found = new Map();
for (let t = from; t < end; t += DAY){
  const ymd = kstDate(t);
  for (const p of PROGRAMS){
    let items = [];
    try { items = await programList(p.code, ymd); } catch (e){ console.warn('목록 실패', p.name, ymd, e.message); }
    for (const it of items){ const f = found.get(it.id) || { progs: new Set(), cate: it.cate, title: it.title }; f.progs.add(p.name); found.set(it.id, f); }
  }
}
try {
  for (const it of await dReportList(from, end, 600)){ const f = found.get(it.id) || { progs: new Set() }; f.progs.add('D리포트'); found.set(it.id, f); }
} catch (e){ console.warn('D리포트 목록 실패', e.message); }
console.log(month, '목록', found.size);

const list = [];
let n = 0;
for (const [id, f] of found){
  try {
    const a = await article(id);
    list.push({ id, t: a.t || from, title: a.title || f.title || '', cate: a.cate || f.cate || '', progs: [...f.progs], editors: a.editors, body: a.body });
  } catch (e){ console.warn('기사 실패', id, e.message); }
  if (++n % 300 === 0) console.log(month, '기사', n, '/', found.size);
}
markReEdits(list);
const mine = list.filter(a => a.t >= start && a.t < end).sort((a, b) => a.t - b.t).map(compact);
await fs.mkdir(new URL('../data/archive/', import.meta.url), { recursive: true });
await fs.writeFile(new URL(`../data/archive/${month}.json`, import.meta.url), JSON.stringify({ month, articles: Object.fromEntries(mine.map(a => [a.id, a])) }));
console.log(month, '저장', mine.length, '크레딧 있음', mine.filter(a => a.editors.length).length, '재편집', mine.filter(a => a.re).length);
