# 이어서 작업하는 AI에게 (시그마렌즈 인수인계)

## 구조
- `server/` 넷리파이 함수가 쓰는 데이터 수집. `sources.ts`(야후·SEC·구글뉴스·Finnhub), `macro.ts`(장세·공포탐욕), `market.ts`(섹터 열기·종목 묶음·캘린더), `router.ts`(/api/* 경로)
- `shared/` 서버·화면 공용. `indicators.ts`(기술 지표), `fundamentals.ts`(SEC XBRL → 지표·PER 밴드·σ), `universe.ts`(21개 테마·종목), `calendar.ts`(2027 경제 일정)
- `src/` 화면(React). `analysis.ts`(신호·조합C·리스크·점수·AI 요청문), `pages/`(Home·Sector·Stock·Watchlist·Calendar), `components/charts.tsx`(곡선·밴드·가격 차트), `components/AiPanel.tsx`, `export.ts`(PNG·PDF)
- `scripts/build-universe.ts` 동종업계 데이터 생성 → `public/data/universe.json`
- `bridge/` PC용 Claude·Codex CLI 연결 프로그램

## 실행
`npm install` → `npm run dev` (http://localhost:5173). 타입 검사 `npx tsc --noEmit`.

## 다음에 손볼 후보
1. 키 연동: Finnhub(실적일·추정치), FRED(2년물 금리 DGS2, 실질금리) — `server/sources.ts`에 함수 추가, 키는 환경변수
2. 테마·종목 목록 다듬기 — `shared/universe.ts`
3. 점수 가중치 조정 — `src/analysis.ts`의 `scores()`
4. 2028년 경제 일정 추가 — `shared/calendar.ts`

## 지켜야 할 것
- 색: 상승 빨강 #e5383b, 하락 파랑 #1f6fe0, 저평가 #00a888, 고평가 #f47230, 브랜드 #5531e0 (`src/styles.css` 맨 위)
- 차트 점수는 과거 백테스트에서 수익 기여가 없어서 종합점수 비중 10%로 둠
- 조합C는 코인 4시간봉 검증 결과라 주식에는 "참고용" 표시 유지
