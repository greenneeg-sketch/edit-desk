// 수집이 겉으로만 성공하고 실제로는 아무것도 못 가져오는 상황을 찾음
//  home   홈페이지 목록이 비었거나 새 기사를 열어도 제목·시각을 못 읽음 (주소·화면 구조가 바뀜)
//  credit 기사는 들어오는데 최근 이틀 영상편집 크레딧이 하나도 없음 (크레딧 적는 형식이 바뀜)
//  yt     유튜브를 못 읽음
const H = 3600e3;
export function healthOf({ now, listed, opened, parsed, articles, yt }){
  const out = [];
  // 이틀 치를 읽으므로 주말·명절에도 목록이 0건일 수는 없음
  if (!listed || (opened >= 3 && !parsed)) out.push('home');
  // 막 올라온 기사는 크레딧이 늦게 붙으므로 6시간 지난 것만
  const recent = articles.filter(a => String(a.id)[0] === 'N' && now - a.t > 6 * H && now - a.t < 54 * H);
  if (recent.length >= 15 && !recent.some(a => a.editors && a.editors.length)) out.push('credit');
  if (yt === 'fail') out.push('yt');
  return out;
}
// 문제마다 처음 생긴 시각. 풀리면 지움
export function trackIssues(prev, codes, now){
  return Object.fromEntries(codes.map(c => [c, (prev && prev[c]) || now]));
}
