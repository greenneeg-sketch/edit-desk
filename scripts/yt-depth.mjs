// 업로드 목록을 끝까지 넘겨 몇 개·언제까지 나오는지 (키·이름 출력 없음)
const KEY = process.env.YT_KEY;
const api = async (path, params) => { const r = await fetch('https://www.googleapis.com/youtube/v3/' + path + '?' + new URLSearchParams({ ...params, key: KEY })); const j = await r.json(); if (j.error) throw new Error(j.error.code + ' ' + j.error.message); return j; };
const up = 'UUkinYTS9IHqOEwR1Sze2JTw';
let tok = '', n = 0, pages = 0, oldest = '';
const perYear = {};
while (pages < 1200){
  const j = await api('playlistItems', { part: 'snippet', playlistId: up, maxResults: 50, ...(tok ? { pageToken: tok } : {}) });
  pages++; for (const it of j.items){ n++; oldest = it.snippet.publishedAt; const y = oldest.slice(0, 4); perYear[y] = (perYear[y] || 0) + 1; }
  if (pages % 50 === 0) console.log('pages', pages, 'n', n, 'oldest', oldest);
  if (!j.nextPageToken) break; tok = j.nextPageToken;
}
console.log('끝', 'pages', pages, 'n', n, 'oldest', oldest, JSON.stringify(perYear));
