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
