// SBS 뉴스 홈페이지에서 프로그램별 방송 아이템과 영상편집 크레딧을 모아 data/articles.json 에 저장
// 사용: DAYS=2 node scripts/collect.mjs   (DAYS = 오늘부터 며칠 전까지 다시 읽을지)
import fs from 'node:fs/promises';
import { ytUploads, mergeYt } from './yt.mjs';
import { healthOf, trackIssues } from './health.mjs';

const BASE = 'https://news.sbs.co.kr';
const PROGRAMS = [
  { code: 'R2', name: '모닝와이드' },   // 1부
  { code: 'R8', name: '모닝와이드' },   // 2부
  { code: 'RO', name: '오뉴스' },
  { code: 'R1', name: '8뉴스' },
  { code: 'R5', name: '나이트라인' },
];
const D_THEME = '10000000349';         // D리포트
const FILE = new URL('../data/articles.json', import.meta.url);
const DAYS = Math.max(1, +(process.env.DAYS || 2));
const KEEP_DAYS = 93;                  // 직전 3개월 + 여유 (이보다 오래된 기사는 정리)
const BODY_LEN = 220;                  // 적합도 비교용 본문 길이
const RECHECK_HOURS = 48;              // 크레딧이 없던 기사는 이 시간 동안 다시 확인
const KST = 9 * 3600e3, DAY = 86400e3;

const sleep = ms => new Promise(r => setTimeout(r, ms));
let requests = 0;
async function get(path){
  for (let tryNo = 0; tryNo < 3; tryNo++){
    try {
      await sleep(250);
      requests++;
      const r = await fetch(BASE + path, { headers: { 'User-Agent': 'Mozilla/5.0 (edit-desk collector)' } });
      if (r.ok) return await r.text();
      if (r.status < 500) throw new Error('HTTP ' + r.status);
    } catch (e){
      if (tryNo === 2) throw e;
    }
    await sleep(1500);
  }
}

const decode = s => (s || '')
  .replace(/&hellip;/g, '…').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>').replace(/&middot;/g, '·').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));

// 영상편집 크레딧 → 이름 목록 (index.html 의 parseEditors 와 같은 규칙)
function parseEditors(text){
  const out = [];
  const re = /(?:영상\s*)?편\s*집\s*[:：]\s*([^,，)\]\n|<]+)/g;
  let m;
  while ((m = re.exec(text))){
    const before = text.slice(Math.max(0, m.index - 2), m.index);
    if (/구성|자막/.test(before)) continue;
    const chunk = m[1].split(/[\/\s]*[가-힣A-Za-z]+\s*[:：]/)[0].replace(/(기자|PD|감독)/g, ' ');
    for (const part of chunk.split(/[·ㆍ・\/、&+]|및/)){
      const words = part.split(/\s+/).map(w => w.replace(/[^가-힣A-Za-z]/g, '')).filter(Boolean);
      const names = words.length && words.every(w => w.length === 1) ? [words.join('')] : words;
      for (const n of names) if (n.length >= 2 && n.length <= 6 && !out.includes(n)) out.push(n);
    }
  }
  return out;
}

function kstDate(ms){
  const d = new Date(ms + KST);
  return d.getUTCFullYear() + String(d.getUTCMonth() + 1).padStart(2, '0') + String(d.getUTCDate()).padStart(2, '0');
}

// 프로그램 하루치 목록
async function programList(code, ymd){
  const html = await get(`/news/programMain.do?prog_cd=${code}&broad_date=${ymd}`);
  // 없는 날짜는 다른 날로 넘어가므로 제목의 날짜를 확인
  const y = +ymd.slice(0, 4), mo = +ymd.slice(4, 6), d = +ymd.slice(6, 8);
  if (!html.includes(`${y}년 ${mo}월 ${d}일`)) return [];
  const list = html.split('id="article-list"')[1] || '';
  const items = [];
  const re = /news_id=(N\d+)&amp;plink=THUMB[\s\S]*?<em class="cate">([^<]*)<\/em>([^<]*)/g;
  let m;
  while ((m = re.exec(list))) items.push({ id: m[1], cate: m[2].trim(), title: decode(m[3].trim()) });
  return items;
}

// D리포트 목록 (페이지 단위, 최신순). [sinceMs, untilMs) 구간만
async function dReportList(sinceMs, untilMs = Infinity, maxPages = 60){
  const out = [];
  for (let page = 1; page <= maxPages; page++){
    const html = await get(`/news/newsPlusList.do?themeId=${D_THEME}&pageIdx=${page}`);
    const re = /<a class="news" href="\/news\/endPage\.do\?news_id=(N\d+)"[\s\S]*?<span class="date">\s*(\d{4})\.(\d{2})\.(\d{2}) (\d{2}):(\d{2})/g;
    let m, oldest = Infinity, n = 0;
    while ((m = re.exec(html))){
      const t = Date.UTC(+m[2], +m[3] - 1, +m[4], +m[5], +m[6]) - KST;
      oldest = Math.min(oldest, t); n++;
      if (t >= sinceMs && t < untilMs) out.push({ id: m[1] });
    }
    if (!n || oldest < sinceMs) break;
  }
  return out;
}

async function article(id){
  const html = await get(`/news/endPage.do?news_id=${id}`);
  const meta = p => { const m = html.match(new RegExp(`<meta property="${p}" content="([^"]*)"`)); return m ? decode(m[1]) : ''; };
  const bodyStart = html.indexOf('itemprop="articleBody"');
  const bodyHtml = bodyStart >= 0 ? html.slice(bodyStart, bodyStart + 30000) : '';
  const bodyText = decode(bodyHtml.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' '))
    .replace(/^[^>]*>/, '');
  const credits = bodyText.match(/\([^()]*편\s*집\s*[:：][^()]*\)/g) || [];
  const editors = parseEditors(credits.join('\n') || bodyText);
  const clean = bodyText.replace(/<\s*(앵커|기자|리포트|인터뷰|녹취|현장음)[^>]*>/g, ' ')
    .replace(/\([^()]*(취재|편집|디자인)\s*[:：][^()]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  return {
    title: meta('og:title'),
    t: Date.parse(meta('article:published_time')) || null,
    cate: meta('article:section'),
    editors,
    body: clean.slice(0, BODY_LEN),
  };
}

const RE_WINDOW = 36 * 3600e3, RE_SIM = 0.6;
function bigramVec(text){
  const m = new Map();
  for (const w of (text || '').toLowerCase().replace(/[^가-힣a-z0-9]+/g, ' ').split(' ')){
    if (w.length < 2) continue;
    for (let i = 0; i < w.length - 1; i++){ const k = w.slice(i, i + 2); m.set(k, (m.get(k) || 0) + 1); }
  }
  let n = 0; for (const v of m.values()) n += v * v; n = Math.sqrt(n) || 1;
  for (const [k, v] of m) m.set(k, v / n);
  return m;
}
function cos(a, b){
  let s = 0; const [x, y] = a.size < b.size ? [a, b] : [b, a];
  for (const [k, v] of x){ const o = y.get(k); if (o) s += v * o; }
  return s;
}
// 본문 앵커 멘트에서 취재기자 이름: "가가가 기자입니다", "보도에 가가가 기자입니다", "가가가 기자가 전해드립니다", "가가가 특파원입니다"
function reporterOf(body){
  const m = String(body || '').match(/([가-힣]{2,4})\s*(?:기자|특파원)(?:입니다|가\s*(?:전해|보도|취재)[가-힣]*)/);
  return m ? m[1] : '';
}
const normTitle = t => (t || '').replace(/^\[[^\]]*\]\s*/, '').replace(/[^가-힣a-zA-Z0-9]/g, '');
function markReEdits(list){
  const asc = [...list].sort((a, b) => a.t - b.t);
  const vecs = asc.map(a => bigramVec(a.title + ' ' + a.body));
  for (let i = 0; i < asc.length; i++){
    const a = asc[i];
    delete a.re; delete a.src;
    for (let j = i - 1; j >= 0 && a.t - asc[j].t < RE_WINDOW; j--){
      const b = asc[j];
      const sameTitle = normTitle(a.title) && normTitle(a.title) === normTitle(b.title);
      const otherProg = !a.progs.some(p => b.progs.includes(p));
      // 8뉴스·오뉴스는 앞선 기사를 키우거나 결과를 담아 새로 만드는 경우가 많아, 제목이 같을 때만 재편집으로 봄
      const titleOnly = a.progs.includes('8뉴스') || a.progs.includes('오뉴스');
      if (sameTitle){ a.re = 1; a.src = b.id; break; }
      // 내용이 비슷해도 앵커 멘트의 취재기자가 다르면(한 글자 오타는 같은 사람) 같은 주제의 새 리포트
      const ra = reporterOf(a.body), rb = reporterOf(b.body);
      if (ra && rb && ra.length === rb.length && [...ra].filter((ch, k) => ch !== rb[k]).length > 1) continue;
      if (ra && rb && ra.length !== rb.length) continue;
      if (!titleOnly && otherProg && cos(vecs[i], vecs[j]) >= RE_SIM){ a.re = 1; a.src = b.id; break; }
    }
  }
}

// 보관용으로 줄인 기사 (본문 제외)
const compact = a => ({ id: a.id, t: a.t, title: a.title, cate: a.cate, progs: a.progs, editors: a.editors, ...(a.re ? { re: 1 } : {}), ...(a.yt ? { yt: 1 } : {}), ...(a.ytid ? { ytid: a.ytid } : {}) });
const monthOf = t => new Date(t + KST).toISOString().slice(0, 7);
async function saveArchive(articles){
  const dir = new URL('../data/archive/', import.meta.url);
  await fs.mkdir(dir, { recursive: true });
  const byMonth = {};
  for (const a of articles) (byMonth[monthOf(a.t)] = byMonth[monthOf(a.t)] || []).push(a);
  for (const [m, list] of Object.entries(byMonth)){
    const f = new URL(`${m}.json`, dir);
    let cur = {};
    try { cur = JSON.parse(await fs.readFile(f, 'utf8')).articles || {}; } catch {}
    for (const a of list) cur[a.id] = compact(a);
    const sorted = Object.values(cur).sort((x, y) => x.t - y.t);
    await fs.writeFile(f, JSON.stringify({ month: m, articles: Object.fromEntries(sorted.map(a => [a.id, a])) }));
  }
  console.log('보관 파일로 이동', articles.length, Object.keys(byMonth).join(','));
}

async function main(){
  let db = {}, prev = {};
  try { prev = JSON.parse(await fs.readFile(FILE, 'utf8')); db = prev.articles || {}; } catch {}
  const now = Date.now();
  const sinceMs = Math.floor((now + KST) / DAY) * DAY - KST - (DAYS - 1) * DAY;

  // 1) 날짜별 프로그램 목록
  const found = new Map(); // id -> {progs:Set, cate, title, airDay}
  for (let i = 0; i < DAYS; i++){
    const ymd = kstDate(now - i * DAY);
    for (const p of PROGRAMS){
      let items = [];
      try { items = await programList(p.code, ymd); } catch (e){ console.warn('목록 실패', p.name, ymd, e.message); }
      for (const it of items){
        const f = found.get(it.id) || { progs: new Set(), cate: it.cate, title: it.title, airDay: ymd };
        f.progs.add(p.name);
        found.set(it.id, f);
      }
    }
  }
  try {
    for (const it of await dReportList(sinceMs)){
      const f = found.get(it.id) || { progs: new Set() };
      f.progs.add('D리포트');
      found.set(it.id, f);
    }
  } catch (e){ console.warn('D리포트 목록 실패', e.message); }

  // 2) 새 기사 / 크레딧 없던 기사만 열어봄
  let fetched = 0, added = 0, opened = 0, parsed = 0, yt = 'off';
  for (const [id, f] of found){
    const old = db[id];
    const progs = [...new Set([...(old ? old.progs : []), ...f.progs])];
    const needFetch = !old || (!old.editors.length && now - (old.chk || 0) > 3 * 3600e3 && now - old.t < RECHECK_HOURS * 3600e3);
    if (!needFetch){ old.progs = progs; continue; }
    opened++;
    try {
      const a = await article(id); fetched++;
      if (a.title && a.t) parsed++;
      if (!old) added++;
      db[id] = {
        id, t: a.t || (old && old.t) || now, title: a.title || f.title || '', cate: a.cate || f.cate || '',
        progs, editors: a.editors, body: a.body, chk: now,
      };
    } catch (e){ console.warn('기사 실패', id, e.message); }
  }

  // 2-1) 유튜브 설명란 크레딧: 홈페이지에 없는 10시·12시 뉴스, 자막뉴스 등을 더함 (키가 있을 때만)
  if (process.env.YT_KEY){
    try {
      yt = 'fail';
      const yts = await ytUploads(sinceMs - 12 * 3600e3);
      if (yts.length) yt = 'ok';
      const r = mergeYt(db, yts);
      const lastCred = Math.max(0, ...yts.filter(y => y.editors.length).map(y => y.t));
      console.log(`유튜브 영상 ${yts.length} · 크레딧 있음 ${yts.filter(y => y.editors.length).length}(가장 최근 ${lastCred ? new Date(lastCred + KST).toISOString().slice(5, 16) : '-'}) · 홈페이지와 같은 것 ${r.matched} · 새로 더함 ${r.added}`);
    } catch (e){ console.warn('유튜브 실패', e.message); }
  }

  // 3) 재편집 판별: 36시간 안에 다른 프로그램으로 먼저 나간 기사와 내용이 거의 같으면 재편집
  markReEdits(Object.values(db));

  // 4) 3개월 지난 기사는 지우지 않고 월별 보관 파일로 옮김 (연간 통계용)
  const old = Object.values(db).filter(a => now - a.t > KEEP_DAYS * DAY);
  if (old.length){ await saveArchive(old); old.forEach(a => delete db[a.id]); }
  const list = Object.values(db).sort((a, b) => b.t - a.t);
  await fs.mkdir(new URL('../data/', import.meta.url), { recursive: true });
  // 겉으로만 성공한 수집을 가려냄: 홈페이지를 못 읽었으면 '마지막 수집' 시각을 올리지 않음
  const codes = healthOf({ now, listed: found.size, opened, parsed, articles: list, yt });
  const issues = trackIssues(prev.issues, codes, now);
  if (codes.length) console.warn('수집 이상', codes.join(','));
  const updated = codes.includes('home') ? prev.updated || 0 : now;
  await fs.writeFile(FILE, JSON.stringify({ updated, issues, articles: Object.fromEntries(list.map(a => [a.id, a])) }));
  const noCredit = list.filter(a => !a.editors.length).length;
  console.log(`목록 ${found.size}건 · 새 기사 ${added} · 기사 열람 ${fetched} · 요청 ${requests}회 · 저장 ${list.length}건 (크레딧 없음 ${noCredit})`);
}

export { get, programList, dReportList, article, markReEdits, reporterOf, compact, monthOf, PROGRAMS, KST, DAY, kstDate };
if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e); process.exit(1); });
