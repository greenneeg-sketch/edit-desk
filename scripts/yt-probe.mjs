// 유튜브 키 시험: SBS 뉴스 채널 최근 업로드에서 "영상편집" 크레딧이 얼마나 잡히는지 (키는 출력하지 않음)
const KEY = process.env.YT_KEY;
if (!KEY){ console.log('YT_KEY 없음'); process.exit(1); }
const api = async (path, params) => {
  const r = await fetch('https://www.googleapis.com/youtube/v3/' + path + '?' + new URLSearchParams({ ...params, key: KEY }));
  const j = await r.json(); if (j.error) throw new Error(j.error.code + ' ' + j.error.message); return j;
};
const ch = await api('channels', { part: 'snippet,contentDetails,statistics', forHandle: '@sbsnews8' });
const c = ch.items && ch.items[0];
if (!c){ console.log('채널을 못 찾음'); process.exit(1); }
console.log('채널', c.snippet.title, c.id, '영상 수', c.statistics.videoCount);
const up = c.contentDetails.relatedPlaylists.uploads;
const since = Date.now() - (+process.env.HOURS || 48) * 3600e3;
const vids = []; let tok = '';
for (let i = 0; i < 80; i++){
  const j = await api('playlistItems', { part: 'snippet', playlistId: up, maxResults: 50, ...(tok ? { pageToken: tok } : {}) });
  for (const it of j.items){ const t = Date.parse(it.snippet.publishedAt); if (t >= since) vids.push(it.snippet); }
  const last = j.items[j.items.length - 1]; if (!j.nextPageToken || Date.parse(last.snippet.publishedAt) < since) break; tok = j.nextPageToken;
}
const ed = v => { const m = (v.description || '').match(/영상\s*편집\s*[:：]\s*([가-힣]{2,4}(?:\s*[,·\/]\s*[가-힣]{2,4})*)/); return m ? m[1] : ''; };
const withEd = vids.filter(ed);
console.log('최근 48시간 업로드', vids.length, '· 영상편집 크레딧 있음', withEd.length);
const kinds = {}; vids.forEach(v => { const k = (v.title.match(/^\[([^\]]{1,12})\]/) || v.title.match(/(\d+시\s*뉴스|8뉴스|나이트라인|모닝와이드|오뉴스|D리포트|자막뉴스|현장영상|뉴스딱)/) || ['', '(없음)'])[1]; kinds[k] = (kinds[k] || 0) + 1; });
console.log('제목 머리 분포', JSON.stringify(Object.entries(kinds).sort((a, b) => b[1] - a[1]).slice(0, 25)));
const dl = {}; vids.forEach(v => { const m = (v.description || '').match(/(\d+시\s*뉴스|SBS\s*8\s*뉴스|8뉴스|나이트라인|모닝와이드|오뉴스|뉴스\s*브리핑|D리포트)/); const k = m ? m[1].replace(/\s/g, '') : '(설명에 프로그램 없음)'; dl[k] = (dl[k] || 0) + 1; });
console.log('설명란 프로그램 단서', JSON.stringify(dl));
withEd.slice(0, 12).forEach(v => console.log('예', v.publishedAt.slice(5, 16), '|', v.title.slice(0, 40), '| 편집:', ed(v)));
const noEd = vids.filter(v => !ed(v)).slice(0, 6);
noEd.forEach(v => console.log('크레딧없음', v.title.slice(0, 40), '| 설명 끝:', (v.description || '').slice(-80).replace(/\n/g, ' ')));

import fs from 'node:fs';
fs.writeFileSync('yt-probe.json', JSON.stringify(vids.map(v => ({ id: v.resourceId && v.resourceId.videoId, t: v.publishedAt, title: v.title, credit: ((v.description || '').match(/영상\s*편집\s*[:：][^\n]*/) || [''])[0], tail: (v.description || '').slice(-200) }))));

// 홈페이지 기사(data/articles.json)와 비교: 합계만 출력(공개 로그라 이름은 찍지 않음)
const hp = Object.values(JSON.parse(fs.readFileSync('data/articles.json', 'utf8')).articles).filter(a => a.t >= since && a.editors && a.editors.length);
const core = t => String(t).replace(/\s*\/\s*SBS.*$/, '').replace(/\([^)]*\)|\[[^\]]*\]|#\S+/g, ' ').replace(/[^가-힣A-Za-z0-9]/g, '');
const bg = s => { const m = new Map(); for (let i = 0; i < s.length - 1; i++){ const k = s.slice(i, i + 2); m.set(k, (m.get(k) || 0) + 1); } return m; };
const dice = (A, B) => { let x = 0, n = 0; for (const [k, v] of A){ x += Math.min(v, B.get(k) || 0); n += v; } for (const v of B.values()) n += v; return n ? 2 * x / n : 0; };
const names = d => ((d.match(/영상\s*편집\s*[:：]\s*([^\n]*)/) || [, ''])[1].split(/\s*(?:디자인|그래픽|제작|구성|취재|촬영|CG|자막)\s*[:：]/)[0].match(/[가-힣]{2,4}/g) || []);
const progOf = v => { const m = v.title.match(/\/\s*SBS\s*([^\/|#]+)$/) || v.title.match(/^\[([^\]]+)\]/); return m ? m[1].replace(/\s/g, '') : '(표시 없음)'; };
const hpB = hp.map(a => ({ a, bg: bg(core(a.title)), bd: bg(String(a.body || '').replace(/[^가-힣A-Za-z0-9]/g, '').slice(0, 300)) }));
const dbg = []; let matched = 0, ytOnly = 0, teamOnly = 0; const onlyBy = {}, allBy = {}, teamBy = {};
const ytNames = new Set(), hpNames = new Set(hp.flatMap(a => a.editors));
for (const v of vids){
  const ns = names(v.description || ''); if (!ns.length) continue;
  ns.forEach(n => ytNames.add(n));
  const t = Date.parse(v.publishedAt), B = bg(core(v.title));
  const D = bg(String(v.description || '').replace(/[^가-힣A-Za-z0-9]/g, '').slice(0, 300));
  const hit = hpB.find(h => Math.abs(h.a.t - t) < 36 * 3600e3 && dice(B, h.bg) >= 0.6)
    || hpB.find(h => Math.abs(h.a.t - t) < 6 * 3600e3 && h.a.editors.some(e => ns.includes(e)) && (dice(B, h.bg) >= 0.3 || dice(D, h.bd) >= 0.35));
  const p = progOf(v); allBy[p] = (allBy[p] || 0) + 1;
  if (hit) matched++; else { ytOnly++; onlyBy[p] = (onlyBy[p] || 0) + 1; if (ns.some(n => hpNames.has(n))){ if (p === '8뉴스' && dbg.length < 12){ let best = null; for (const h of hpB){ const d = dice(B, h.bg); if (!best || d > best.d) best = { d, h }; } dbg.push(`${v.publishedAt.slice(5, 16)} ${v.title.slice(0, 34)} ‖ 가장 비슷한 홈페이지: ${best ? best.d.toFixed(2) + ' ' + best.h.a.title.slice(0, 30) + ' ' + new Date(best.h.a.t + 9 * 3600e3).toISOString().slice(5, 16) : '-'}`); } teamOnly++; teamBy[p] = (teamBy[p] || 0) + 1; } }
}
console.log(`비교(최근 ${process.env.HOURS || 48}시간) 홈페이지 크레딧 기사 ${hp.length} · 유튜브 크레딧 영상 ${matched + ytOnly} → 홈페이지와 같은 것 ${matched}, 유튜브에만 ${ytOnly}`);
console.log('유튜브 크레딧 영상 프로그램별', JSON.stringify(Object.entries(allBy).sort((a, b) => b[1] - a[1]).slice(0, 20)));
console.log('유튜브에만 있는 것 프로그램별', JSON.stringify(Object.entries(onlyBy).sort((a, b) => b[1] - a[1]).slice(0, 20)));
console.log('유튜브에만 있는 것 중 홈페이지에도 이름이 나오는 편집자(우리 팀) 것', teamOnly, JSON.stringify(Object.entries(teamBy).sort((a, b) => b[1] - a[1])));
dbg.forEach(x => console.log('8뉴스만', x));
console.log('편집자 이름 수: 유튜브', ytNames.size, '· 홈페이지', hpNames.size, '· 겹침', [...ytNames].filter(n => hpNames.has(n)).length);
