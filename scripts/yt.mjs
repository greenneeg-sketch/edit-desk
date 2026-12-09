// SBS 뉴스 유튜브 채널: 설명란 "영상편집 : 이름" 크레딧을 읽어 홈페이지 기사와 합침
// 키는 환경변수 YT_KEY (GitHub Secrets). 키와 이름은 로그에 찍지 않음.
export const YT_CHANNEL = 'UCkinYTS9IHqOEwR1Sze2JTw';
export const YT_UPLOADS = 'UUkinYTS9IHqOEwR1Sze2JTw';
const KST = 9 * 3600e3;

const wait = ms => new Promise(r => setTimeout(r, ms));
let lastCall = 0;
// 검색은 분당 호출 수 제한이 있어 1.5초 간격으로, 429(rateLimitExceeded)는 30초·60초…씩 기다렸다 5번까지 다시
export async function ytApi(path, params, key = process.env.YT_KEY){
  for (let tryNo = 0; ; tryNo++){
    const gap = path === 'search' ? 1500 : 150;
    const since = Date.now() - lastCall; if (since < gap) await wait(gap - since);
    lastCall = Date.now();
    const r = await fetch('https://www.googleapis.com/youtube/v3/' + path + '?' + new URLSearchParams({ ...params, key }));
    const j = await r.json();
    const reason = j.error && j.error.errors && j.error.errors[0] && j.error.errors[0].reason;
    if (j.error && (r.status === 429 || /rateLimit/i.test(reason || '')) && tryNo < 5){ await wait(30000 * (tryNo + 1)); continue; }
    if (j.error){ const e = new Error(j.error.code + ' ' + (reason || j.error.message)); e.reason = reason; throw e; }
    return j;
  }
}

// "영상편집 : 가가가, 나나나 디자인 : 다다다" → ['가가가','나나나']
const ROLE = '(?:디자인|그래픽|제작|구성|취재|촬영|영상취재|CG|자막|작가|기자|출연|진행|글|편집기자)';
export function ytEditors(desc){
  const m = String(desc || '').match(/영상\s*편집\s*[:：]\s*([^\n]*)/);
  if (!m) return [];
  const part = m[1].split(new RegExp('\\s*[,/·|]?\\s*' + ROLE + '\\s*[:：]'))[0];
  return [...new Set((part.match(/[가-힣]{2,4}/g) || []).filter(n => !new RegExp('^' + ROLE + '$').test(n)))];
}

// 제목 끝 "/ SBS 12시뉴스" 또는 앞 [모닝와이드] → 프로그램 이름
export function ytProg(title){
  const t = String(title || '');
  const tail = (t.match(/\/\s*SBS\s*([^\/|#]*)$/) || [, ''])[1].replace(/\s/g, '');
  const head = (t.match(/^\[([^\]]+)\]/) || [, ''])[1].replace(/\s/g, '');
  const s = tail + '|' + head;
  if (/12(시)?뉴스/.test(s)) return '12시뉴스';
  if (/10(시)?뉴스/.test(s)) return '10시뉴스';
  if (/8(시)?뉴/.test(s)) return '8뉴스';
  if (/모닝와이드/.test(s)) return '모닝와이드';
  if (/나이트라인/.test(s)) return '나이트라인';
  if (/오뉴스/.test(s)) return '오뉴스';
  if (/D리포트/i.test(s)) return 'D리포트';
  return '기타 영상';
}
// 제목에서 "/ SBS …" 꼬리와 #태그를 뗌
export const ytTitle = t => String(t || '').replace(/\s*\/\s*SBS[^\/]*$/, '').replace(/\s*#\S+/g, '').trim();

// 유튜브 영상 정보(snippet + id) → 기사 모양
export function ytItem(sn, videoId){
  const desc = String(sn.description || '');
  return {
    id: 'Y' + videoId, t: Date.parse(sn.publishedAt), title: ytTitle(sn.title), cate: '',
    progs: [ytProg(sn.title)], editors: ytEditors(desc), yt: 1,
    body: desc.split(/영상\s*편집|Copyright|#/)[0].replace(/\s+/g, ' ').trim().slice(0, 220),
  };
}

const core = t => String(t || '').replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/[^가-힣A-Za-z0-9]/g, '');
const flat = t => String(t || '').replace(/[^가-힣A-Za-z0-9]/g, '').slice(0, 300);
function bg(s){ const m = new Map(); for (let i = 0; i < s.length - 1; i++){ const k = s.slice(i, i + 2); m.set(k, (m.get(k) || 0) + 1); } return m; }
function dice(A, B){ let x = 0, n = 0; for (const [k, v] of A){ x += Math.min(v, B.get(k) || 0); n += v; } for (const v of B.values()) n += v; return n ? 2 * x / n : 0; }

// 유튜브 영상이 이미 있는 홈페이지 기사와 같은 것인지: 프로그램이 같거나(또는 기타 영상) 하고
//  (가) 36시간 안·제목 60% 이상 같음, 또는 (나) 6시간 안·같은 편집자·제목 30%나 본문 35% 이상 같음
export function findSame(y, pool){
  const yb = bg(core(y.title)), yd = bg(flat(y.body));
  const p = y.progs[0];
  for (const a of pool){
    if (a.yt) continue;
    if (p !== '기타 영상' && !a.progs.includes(p)) continue;
    const dt = Math.abs(a.t - y.t);
    if (dt > 36 * 3600e3) continue;
    const ab = a._bg || (a._bg = bg(core(a.title)));
    const ts = dice(yb, ab);
    if (ts >= 0.6) return a;
    if (dt <= 6 * 3600e3 && a.editors.some(e => y.editors.includes(e))){
      const ad = a._bd || (a._bd = bg(flat(a.body)));
      if (ts >= 0.3 || (a.body && dice(yd, ad) >= 0.35)) return a;
    }
  }
  return null;
}

// db(id→기사)에 유튜브 기사들을 합침. 크레딧 없는 영상은 버림. 돌려줌: { added, matched }
export function mergeYt(db, ytItems){
  let added = 0, matched = 0;
  const pool = Object.values(db);
  for (const y of ytItems){
    if (!y.editors.length || !y.t) continue;
    if (db[y.id]){ db[y.id].editors = y.editors; continue; }
    if (pool.some(a => a.ytid === y.id)) continue;
    const same = findSame(y, pool);
    if (same){ matched++; same.ytid = y.id; continue; }
    db[y.id] = y; pool.push(y); added++;
  }
  pool.forEach(a => { delete a._bg; delete a._bd; });
  return { added, matched };
}

// 업로드 목록에서 sinceMs 이후 영상 (최근 2만 개까지만 볼 수 있음)
export async function ytUploads(sinceMs, maxPages = 400){
  const out = []; let tok = '';
  for (let i = 0; i < maxPages; i++){
    const j = await ytApi('playlistItems', { part: 'snippet', playlistId: YT_UPLOADS, maxResults: 50, ...(tok ? { pageToken: tok } : {}) });
    let older = false;
    for (const it of j.items){
      const t = Date.parse(it.snippet.publishedAt);
      if (t < sinceMs){ older = true; continue; }
      out.push(ytItem(it.snippet, it.snippet.resourceId.videoId));
    }
    if (older || !j.nextPageToken) break;
    tok = j.nextPageToken;
  }
  return out;
}

// 검색(한 번에 100 단위): 기간 안에서 q로 찾은 영상의 전체 설명을 videos로 다시 읽음
export async function ytSearch(q, afterMs, beforeMs, maxPages = 4){
  const ids = []; let tok = '';
  for (let i = 0; i < maxPages; i++){
    const j = await ytApi('search', { part: 'id', channelId: YT_CHANNEL, q, type: 'video', order: 'date', maxResults: 50,
      publishedAfter: new Date(afterMs).toISOString(), publishedBefore: new Date(beforeMs).toISOString(), ...(tok ? { pageToken: tok } : {}) });
    j.items.forEach(it => it.id && it.id.videoId && ids.push(it.id.videoId));
    if (!j.nextPageToken) break;
    tok = j.nextPageToken;
  }
  const out = [];
  for (let i = 0; i < ids.length; i += 50){
    const j = await ytApi('videos', { part: 'snippet', id: ids.slice(i, i + 50).join(','), maxResults: 50 });
    j.items.forEach(v => out.push(ytItem(v.snippet, v.id)));
  }
  return out;
}
export const kstMonth = t => new Date(t + KST).toISOString().slice(0, 7);
