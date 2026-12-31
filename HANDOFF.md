# 이어서 작업하는 AI에게 (시그마렌즈 인수인계)

## 구조
- `server/` 넷리파이 함수가 쓰는 데이터 수집. `sources.ts`(야후·SEC·구글뉴스·Finnhub), `macro.ts`(장세·공포탐욕), `market.ts`(섹터 열기·종목 묶음·캘린더), `router.ts`(/api/* 경로)
- `shared/` 서버·화면 공용. `indicators.ts`(기술 지표), `fundamentals.ts`(SEC XBRL → 지표·PER 밴드·σ), `universe.ts`(21개 테마·종목), `calendar.ts`(2027 경제 일정)
- `src/` 화면(React). `analysis.ts`(신호·조합C·리스크·점수·AI 요청문), `pages/`(Home·Sector·Stock·Watchlist·Calendar), `components/charts.tsx`(곡선·밴드·가격 차트), `components/AiPanel.tsx`, `export.ts`(PNG·PDF)
- `scripts/build-universe.ts` 동종업계 데이터 생성 → `public/data/universe.json`
- `bridge/` PC용 Claude·Codex CLI 연결 프로그램
- 한국 (2026-12-29 추가)
  - `server/kr.ts`: 네이버 증권(지표·투자자별 매매·국고채), DART(재무제표 `fnlttSinglAcntAll`, 공시 목록), 한국 매크로·섹터·종목 묶음
  - `shared/dart.ts`: DART 행 정리, 3개월/누적 값, 4분기 = 연간 − 3분기 누적, 현금흐름은 누적 차이, 표 순서 재정렬, 영업이익 분해, PER 밴드용 EPS
  - `shared/kr-universe.ts`(14개 테마), `shared/calendar-kr.ts`(금통위 확정일 + 예상일), `shared/flags.ts`(발굴용 기술 신호), `shared/data/kr-corps.json`(종목코드 → DART 고유번호, 상장사 4,033개)
  - `src/kr.ts`(DART 보고서를 브라우저가 분기별로 동시에 받는 훅), `src/pages/Dart.tsx`(공시지표보기), `src/pages/Discover.tsx`(종목 발굴)
  - `/api/dart/:code/:year/:q` 분기 하나씩. DART가 한 건에 5~10초라 서버에서 묶지 않고 화면이 나눠 요청한다 (넷리파이 함수 10초 제한)
  - 시장 전환은 localStorage `sl.mkt`. 종목코드 6자리면 자동으로 한국 화면

- 2026-12-30 보완: 종목 범위 확대(`shared/data/us-index.json` S&P 500·GICS, 한국은 빌드 때 네이버 시총 순위 + `shared/data/kr-industry.json` 업종명), `leaders()`(섹터 시총 상위 10사 평균), 새 지표(fwdPer·opGrowth·fcfMargin·netCash·interestCoverage), `src/glossary.ts` 용어 사전, 발굴 추천 조합·발굴 기록(localStorage `sl.picks`), 시장 AI 의견(`marketPrompt`)
- 모의 매매: `shared/picks.ts`(규칙 US-A1·KR-B, 예전 KR-A2 기록은 따로 셈, 화면과 스크립트 공용), `scripts/paper.ts`(장 마감 뒤에만 신호 기록, 한국 가격은 네이버 일별 시세 — 야후 한국 일봉이 하루 늦는 날이 있음). 규칙은 미국 188개·한국 99개로 검증된 것이라 넓어진 범위에선 성적이 다를 수 있음

## 실행
`npm install` → `npm run dev` (http://localhost:5173). 타입 검사 `npx tsc --noEmit`.

## 다음에 손볼 후보
1. 키 넣기: Netlify에 `DART_API_KEY`·`FRED_API_KEY`·`FINNHUB_API_KEY`, GitHub Secrets에 `DART_API_KEY` (코드 연동은 끝남)
2. 테마·종목 목록 다듬기 — `shared/universe.ts`, `shared/kr-universe.ts` (바꾸면 `npm run build:kr`)
3. 한국 물가·고용·GDP 날짜는 예상일. 국가데이터처·한국은행 공식 일정으로 `shared/calendar-kr.ts` 고치기
4. 한국 상장(청약·상장일) 일정은 DART 증권신고서 제출만 보여 줌. 실제 청약일은 신고서 본문에 있어 파싱이 필요
5. 한국 섹터 첫 로딩이 6~7초(100종목 시세). 느리면 universe-kr.json 값으로 바꾸는 방법이 있음
6. 점수 가중치 조정 — `src/analysis.ts`의 `scores()`
7. 2028년 경제 일정 추가 — `shared/calendar.ts`

## 지켜야 할 것
- 매일 데이터는 `data` 브랜치로만 (main 커밋 = 넷리파이 배포 15크레딧). 화면은 `/api/data/파일` → 실패하면 `/data/파일`(배포 사본). 코드 푸시는 모아서 한 번에
- 색: 상승 빨강 #e5383b, 하락 파랑 #1f6fe0, 캘린더 글자색 미국 #d1293d·한국 #1d5fd8 (사용자 요청), 저평가 #00a888, 고평가 #f47230, 브랜드 #5531e0 (`src/styles.css` 맨 위)
- 차트 점수는 과거 백테스트에서 수익 기여가 없어서 종합점수 비중 10%로 둠
- 조합C는 코인 4시간봉 검증 결과라 주식에는 "참고용" 표시 유지
- DART 키는 저장소에 올리지 않는다 (`.env`는 gitignore). 넷리파이 환경변수와 GitHub Secrets로만

## 캘린더 지표 상세 (2026-12-31)
- 달력 날짜를 누르면 오른쪽에 그날 일정, 지표 일정을 누르면 `src/components/EconDetail.tsx`가 펼쳐진다.
- `/api/econ?kind=CPI&date=YYYY-MM-DD` (`server/econ.ts`): FRED 공개 CSV(키 없음)로 지난 발표값·전월/전년대비·최근 1년, Forex Factory 주간 피드로 시장 예상치, FOMC는 연방기금 선물(야후 ZQ*.CBT)로 인하·동결·인상 확률, 한은은 CD 3개월−콜금리 차이로 쏠림을 본다. 예상치가 없으면 최근 3번 vs 그전 3번 추세로 본다. 지표마다 "이번에 볼 것"(shared/econ.ts watchPoints)과 구글뉴스 최근 기사 5개도 붙는다.
- 예상치 피드는 이번 주 것만 준다 → `scripts/econ.ts`가 매일 data 브랜치 `econ-ff.json`에 쌓는다(120일). 피드는 요청이 잦으면 막히니 서버는 3시간 캐시.
- 한국 소비자물가는 무료 최신 데이터가 없어 통계청 링크만 둔다. 지표 종류와 FRED 시리즈는 `shared/econ.ts`.
