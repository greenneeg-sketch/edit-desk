// 유튜브로 지난 기록 채우기
//   MODE=uploads : 업로드 목록(최근 약 2만 개, 올해 8월 초까지) 전체를 합침
//   MODE=search  : 2022-01 ~ 업로드 목록이 닿지 않는 때까지 "12시뉴스"·"10시뉴스"를 주 단위로 검색해 합침.
//                  하루 사용 한도에 걸리면 진행 위치를 data/yt-progress.json에 남기고 멈춤(다음 날 이어서)
import fs from 'node:fs/promises';
import { ytUploads, ytSearch, mergeYt, kstMonth } from './yt.mjs';
import { markReEdits, compact } from './collect.mjs';

const DATA = new URL('../data/', import.meta.url);
const ART = new URL('articles.json', DATA), PROG = new URL('yt-progress.json', DATA);
const readJ = async (u, d) => { try { return JSON.parse(await fs.readFile(u, 'utf8')); } catch { return d; } };

// 유튜브 기사들을 달별로 나눠 최근 파일(articles.json) 또는 보관 파일에 합침
async function store(yts){
  const art = await readJ(ART, { articles: {} });
  const recentFrom = Math.min(...Object.values(art.articles).map(a => a.t));
  const recent = yts.filter(y => y.t >= recentFrom), old = yts.filter(y => y.t < recentFrom);
  let added = 0, matched = 0;
  if (recent.length){
    const r = mergeYt(art.articles, recent); added += r.added; matched += r.matched;
    markReEdits(Object.values(art.articles));
    await fs.writeFile(ART, JSON.stringify(art));
  }
  const byM = {}; old.forEach(y => (byM[kstMonth(y.t)] = byM[kstMonth(y.t)] || []).push(y));
  for (const [m, list] of Object.entries(byM)){
    const f = new URL(`archive/${m}.json`, DATA);
    const cur = await readJ(f, { month: m, articles: {} });
    const before = new Set(Object.keys(cur.articles));
    const r = mergeYt(cur.articles, list); added += r.added; matched += r.matched;
    // 보관 파일은 본문이 없어 기존 기사의 재편집 표시는 그대로 두고, 새로 더한 유튜브 기사만 판별
    const clones = Object.values(cur.articles).map(a => ({ ...a, body: a.body || '' }));
    markReEdits(clones);
    clones.forEach(c => { if (!before.has(c.id) && cur.articles[c.id]){ if (c.re) cur.articles[c.id].re = 1; else delete cur.articles[c.id].re; } });
    const sorted = Object.values(cur.articles).map(compact).sort((a, b) => a.t - b.t);
    await fs.mkdir(new URL('archive/', DATA), { recursive: true });
    await fs.writeFile(f, JSON.stringify({ month: m, articles: Object.fromEntries(sorted.map(a => [a.id, a])) }));
  }
  return { added, matched };
}

const MODE = process.env.MODE || 'uploads';
if (MODE === 'uploads'){
  const yts = await ytUploads(Date.UTC(2022, 0, 1), 400);
  const r = await store(yts);
  const oldest = yts.length ? new Date(Math.min(...yts.map(y => y.t))).toISOString().slice(0, 10) : '-';
  console.log(`업로드 목록 ${yts.length}개 (가장 오래된 ${oldest}) · 크레딧 있음 ${yts.filter(y => y.editors.length).length} · 같은 것 ${r.matched} · 새로 더함 ${r.added}`);
  const pg = await readJ(PROG, {});
  pg.uploadsOldest = oldest; await fs.writeFile(PROG, JSON.stringify(pg, null, 1));
} else {
  const pg = await readJ(PROG, {});
  const stop = Date.UTC(2022, 0, 3) - 9 * 3600e3;                 // 2022-01-03(월)까지
  let end = pg.nextEnd ? Date.parse(pg.nextEnd) : Date.parse((pg.uploadsOldest || '2026-08-09') + 'T00:00:00+09:00');
  let weeks = 0, total = { added: 0, matched: 0 }, quota = false;
  try {
    while (end > stop){
      const start = end - 7 * 86400e3;
      const yts = [...await ytSearch('12시뉴스', start, end), ...await ytSearch('10시뉴스', start, end)];
      const r = await store(yts); total.added += r.added; total.matched += r.matched;
      end = start; weeks++;
      pg.nextEnd = new Date(end).toISOString();
      await fs.writeFile(PROG, JSON.stringify(pg, null, 1));
    }
  } catch (e){ if (/quota|rateLimit/i.test(e.reason || e.message)) quota = true; else throw e; }
  pg.done = end <= stop; pg.lastRun = new Date().toISOString();
  await fs.writeFile(PROG, JSON.stringify(pg, null, 1));
  console.log(`검색 ${weeks}주 · 같은 것 ${total.matched} · 새로 더함 ${total.added} · 다음 위치 ${pg.nextEnd || '-'}${quota ? ' · 한도에 걸려 멈춤(저장함)' : ''}${pg.done ? ' · 끝' : ''}`);
}
