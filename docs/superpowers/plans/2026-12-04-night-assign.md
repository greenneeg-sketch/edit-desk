# 야근 배정 모드 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 배정 추천 탭에 21:00~09:00 자동 야근 모드를 넣어, 오늘 야근자만 후보로, 8뉴스 원본 편집자 우선·오늘 밤 부담 감점으로 추천하고 배정을 기기에 기록한다.

**Architecture:** `index.html` 첫 번째 순수 함수 `<script>`(437행~, `module.exports` 가드 있음)에 야근용 순수 함수 5개를 더하고, `startApp` 안 `renderFit()`에 야근 분기를 넣는다. 기록은 localStorage `es_night`.

**Tech Stack:** 단일 HTML·바닐라 JS, 테스트는 Node 내장 `node:test` + `vm`으로 순수 함수 스크립트만 실행, 화면은 puppeteer-core(`/usr/bin/google-chrome`).

**Spec:** `docs/superpowers/specs/2026-12-04-night-assign-design.md`

## Global Constraints
- 야근 시간: KST 21:00 이상 또는 09:00 미만. 근무일 = (지금 − 9시간)의 KST 날짜.
- 부담 무게: 새 리포트 1, 밑그림 0.5, 시제 수정 0.1. 감점 = 무게 1당 10%p(`NIGHT_PENALTY = 10`).
- 화면 문구에 "점" 또는 0.1/0.5/1 무게 숫자 금지. 보이는 건 "오늘 밤 N건 (시제 k)"와 종류 이름(새 리포트·시제 수정·밑그림)뿐.
- 기록 키 `es_night` = `{ day: 'YYYY-MM-DD', list: [{ name, kind: 'new'|'tense'|'sketch', title, t }] }`. `day`가 지금 근무일과 다르면 빈 목록으로 본다.
- 점수 탭·서버와 연결하지 않음. 낮 모드 화면은 바뀌지 않음.

## Review Focus
1. 자정~09:00: 후보는 **전날 날짜 칸의 야근자**여야 함(오늘 날짜 칸이 아님). → Task 1 `nightCrew` 테스트.
2. 8뉴스 원본 편집자가 일근이라 퇴근한 경우: 원본은 보여 주되 후보 맨 위로 올리지 않음. → Task 2 `nightRank` 테스트.
3. 8뉴스 크레딧이 아직 안 모였거나 비슷한 기사가 없을 때: 원본 없음 + 안내 문구, 오류 없음. → Task 1 `findOrigin8` 테스트(후보 0건).
4. 근무표를 못 읽었을 때: 야근 모드여도 후보를 비우지 말고 "근무표를 읽지 못해 전체 근무자" 경고와 함께 낮과 같은 목록. → Task 3 화면 확인.
5. 전날 기록이 남은 기기: 근무일이 바뀌면 건수 0. → Task 1 `nightLoad` 테스트.

---

### Task 1: 야근 순수 함수

**Files:**
- Modify: `index.html` 첫 순수 함수 스크립트(`eligibleShifts` 아래, `module.exports` 위) + `module.exports`에 5개 추가
- Create: `tests/night.test.mjs`

**Interfaces:**
- Produces:
  - `isNightTime(nowMs: number) → boolean`
  - `nightWorkday(nowMs: number) → 'YYYY-MM-DD'`
  - `nightCrew(sched: {days}, workday: string) → string[]` — `sched.days[workday]`에서 값이 `'야근'`인 이름
  - `findOrigin8(items, text, workday, idf?) → { v, sim } | null` — `items` 중 `progs`에 `'8뉴스'`가 있고 KST 날짜 `new Date(v.t + KST).toISOString().slice(0, 10) === workday`인 것만 후보(`ymd`는 `startApp` 안에만 있어 쓸 수 없음), `tokenize`+`toVec`+`cosine`(기존 함수)으로 최고값, `sim >= ORIGIN_MIN`일 때만 반환. `ORIGIN_MIN = 0.3`(테스트 데이터로 조정 가능).
  - `nightLoad(log, workday) → Map<name, { n, tense, w }>` — `log.day !== workday`면 빈 Map. 무게 `{ new: 1, sketch: 0.5, tense: 0.1 }`.

- [ ] **Step 1: 실패하는 테스트 작성** `tests/night.test.mjs` — `index.html`에서 두 번째 `<script>` 시작부터 `/* ================= 화면 ================= */` 줄 직전까지 잘라(그 뒤는 DOM 코드) `vm.runInNewContext(code, { module: { exports: {} } })`로 실행해 exports를 얻는다.
  - `isNightTime`: KST 20:59 → false, 21:00 → true, 08:59 → true, 09:00 → false.
  - `nightWorkday`: KST 2026-12-05 01:30 → `'2026-12-04'`, 2026-12-04 22:00 → `'2026-12-04'`.
  - `nightCrew({ days: { '2026-12-04': { 가: '야근', 나: '일근', 다: '야근' } } }, '2026-12-04')` → `['가','다']`; 없는 날 → `[]`.
  - `findOrigin8`: 오늘 8뉴스 기사 `{ title: '트럼프 관세 폭탄 한국 수출 비상', body: '…', progs: ['8뉴스'], editors: ['가'], t }` 와 어제 같은 제목 기사가 있을 때, 텍스트 '트럼프 관세 폭탄에 한국 수출 비상' → 오늘 기사 반환; 8뉴스 후보 0건 → `null`; 관련 없는 텍스트 → `null`.
  - `nightLoad({ day: '2026-12-04', list: [{name:'가',kind:'new'},{name:'가',kind:'tense'},{name:'나',kind:'sketch'}] }, '2026-12-04')` → 가 `{n:2,tense:1,w:1.1}`, 나 `{n:1,tense:0,w:0.5}`; workday `'2026-12-05'` → 빈 Map.
- [ ] **Step 2:** `node --test tests/` → FAIL(함수 없음).
- [ ] **Step 3:** 다섯 함수 구현, `module.exports`에 추가.
- [ ] **Step 4:** `node --test tests/` → PASS.
- [ ] **Step 5:** 실제 데이터로 `ORIGIN_MIN` 확인 — `data/articles.json`에서 같은 날 8뉴스·나이트라인 쌍(재편집 표시 `re`)의 나이트라인 본문으로 `findOrigin8`을 돌려 맞게 찾는 비율과 오탐을 보고 기준을 정한다. 결과를 커밋 메시지에 적는다.
- [ ] **Step 6: Commit** `git add index.html tests && git commit -m "야근 배정: 순수 함수"`

### Task 2: 야근 순위

**Files:** Modify `index.html`(Task 1 함수 옆), `tests/night.test.mjs`

**Interfaces:**
- Consumes: Task 1 `nightLoad` 결과 Map.
- Produces: `nightRank(rows, crew, origin, kind, load) → rows'` — `rows`는 `recommend().rows`(각 `{ name, score, ... }`). `crew`에 없는 이름은 제외. 각 행에 `night = { n, tense }`, `adj = score − round(w × NIGHT_PENALTY)`(0 미만은 0), `orig = (origin && origin.v.editors 정규화에 name 포함)`. 정렬: `kind === 'tense' && orig`인 행 먼저, 그다음 `adj` 내림차순.

- [ ] **Step 1: 테스트** — crew `['가','나','다']`, rows 가 70·나 60·다 50, 원본 편집자 다, 부담 가 w=2 →
  - kind `'tense'`: 순서 다, 나(60), 가(50).
  - kind `'new'`: 원본 고정 없이 나 60, 가 50, 다 50 → 동점은 원래 score 순(가 먼저).
  - 원본 편집자 '라'(crew 아님) → 아무도 고정되지 않음, '라'는 결과에 없음.
- [ ] **Step 2:** FAIL 확인. **Step 3:** 구현. **Step 4:** PASS. **Step 5:** Commit.

### Task 3: 화면 — 야근 모드

**Files:** Modify `index.html`: `#tab-fit` 마크업, CSS, `startApp` 안 `renderFit()`·버튼 핸들러.

**Interfaces:** Consumes Task 1·2 전부, 기존 `recommend`, `shiftOf`, `roleOf`, `sched`, `items`, `index`, `LS`.

- [ ] **Step 1: 마크업** `#fitProgSeg` 위에 모드 전환 `#fitModeSeg`(버튼 "낮 배정"·"야근 배정"). 열 때 `isNightTime(Date.now())`로 기본값, 사용자가 누르면 그 탭이 열려 있는 동안 유지. 야근 모드에서는 프로그램 선택 줄을 숨긴다.
- [ ] **Step 2: `renderFit()` 야근 분기**
  - `workday = nightWorkday(now)`, `crew = nightCrew(sched, workday)`, `origin = findOrigin8(items, text, workday, index && index.idf)`.
  - 원본 카드: 있으면 "8뉴스 원본: [제목] · 편집자"(편집자가 crew 밖이면 "· 오늘 야근 아님"); 없고 지금이 21:15 이전이면 "8뉴스 크레딧이 아직 다 모이지 않았을 수 있어요", 그 외 "같은 기사를 오늘 8뉴스에서 찾지 못했어요".
  - 행: 이름, 막대·%(`adj`), "오늘 밤 N건 (시제 k)", 원본 편집자면 태그 "8뉴스에서 편집함", 버튼 `[배정 ▾]` → 작은 선택(새 리포트·시제 수정·밑그림, 기본값 = origin 있으면 시제 수정, 없으면 새 리포트). 고르면 `es_night`에 추가하고 다시 그림.
  - 근무표 없음/`crew` 비었음: 경고 문구 + 낮 모드 목록.
  - 아래에 "오늘 밤 배정 기록" 카드: 시간·이름·종류·제목 앞 30자, 각 줄 "되돌리기".
- [ ] **Step 3: 확인(puppeteer)** 375px·1366px에서: (a) 시계를 KST 22:00으로 고정(`evaluateOnNewDocument`로 `Date.now` 덮기)하면 야근 모드로 열림, (b) 야근자만 나옴, (c) 배정 → 건수 1, 되돌리기 → 0, (d) 페이지 텍스트에 "점"·"0.1"·"0.5" 없음(배정 추천 탭 범위), (e) 콘솔 오류 없음.
- [ ] **Step 4: Commit + push** (`git pull --rebase` 후).

### Task 4: 설명서 반영
- [ ] 팀원용 설명서 "배정 추천 탭" 섹션에 야근 모드 한 단락(켜지는 시간, 8뉴스 원본, 오늘 밤 건수, 배정 기록·되돌리기, 기록은 그 기기에만).
