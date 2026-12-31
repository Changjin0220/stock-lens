# 시그마렌즈 (Sigma Lens)

미국·한국 주식 종합 분석 웹앱 (상단 버튼 하나로 시장 전환). 뉴스 기반 핫 섹터 → 대장주·숨은 알짜 → 기본 지표와 동종업계 비교 → 주식의 코드 PER 표준편차 밴드 → 기술적이론·퀀트(조합C) 차트 → 수급·리스크 → 실적·공시 → 매크로 장세 → Claude·Codex 의견까지 한 화면에서 봅니다.

## 화면
- **시장**: 날짜를 골라 지난 브리핑 다시 보기(매일 장 마감 뒤 `scripts/snapshot.ts`가 data 브랜치 `brief-*.json`에 저장, 2026-12-30부터), 장세 판정(위험 선호/중립/회피)과 근거, 전체 지표를 넘겨 Claude·Codex에게 "공격할 때인지 조심할 때인지" 묻는 AI 종합 의견, 공포·탐욕 근사 지수, 주식의 코드 7강 매수 타이밍 체크, 스마트머니 흐름(금리·달러·원유·금·구리·VIX·신용·러셀/나스닥 등 16개)
- **섹터**: 21개 테마 열기 순위(뉴스량·1/3개월 수익·거래량 급증), 섹터별 뉴스, 대장주 3 + 알짜 3, 비교표
- **종목**: 종합 등급, PER 표준분포 곡선과 밴드 차트·밴드별 적정 주가, 23개 기본 지표 vs 섹터 시총 상위 10사 평균·업종 중앙값, 캔들 차트(이평·볼린저·지지저항·추세선·EMA200·돈치안·ATR 스탑·슈퍼트렌드, RSI·MACD·ADX·OBV 패널), 조합C 체크와 2% 리스크 비중, 수급, 리스크, 분기 실적·SEC 공시, 뉴스, AI 의견
- **한국 모드**: 코스피·코스닥·환율·국고채·미국 반도체 매크로, 한국 14개 테마 열기, 종목은 네이버 증권 지표 + 외국인·기관 5/20일 순매수 + DART 공시 + DART 분기 EPS로 만든 PER 밴드
- **공시지표보기** (한국 종목): DART 분기보고서로 본 매출·영업이익·순이익 KPI, 지표별 분기 트렌드(주가 겹쳐 보기), 실적 브리핑, 손익계산서·재무상태표·현금흐름표(당기/비중/전기/비중/증감/증감률), 영업이익 증감 분해(판매 규모·원가율·판관비율)
- **종목 발굴**: 맨 위 **오늘의 1~3위** 카드(규칙 미국 US-A1·한국 KR-B 돌파, 매일 자동 모의 매매: 종가 매수 → 10거래일 뒤 종가 매도, −10% 정리, `scripts/paper.ts` → data 브랜치 `paper.json`)와 성적표. 미국 S&P 500 + 미드캡 400 + 테마 종목(약 930개), 한국 코스피 시총 상위 200 + 코스닥 상위 100 + 테마 종목(약 300개) 대상. 추천 조합 버튼, 섹터·업종 필터, 발굴 기록(저장한 날 가격 대비 지수와 수익 비교), 지표 스크리닝 / 기술적 시그널(200일선·신고가·모멘텀·돌파·눌림목) / 지식허브 이론(PER -1σ, 안전마진, 과열 경고) 필터를 섞어서 거르기
- **워치리스트**(미국·한국 같이), **캘린더**(한국/미국/통합 선택, 한국은 파랑 글자·미국은 빨강 글자: FOMC·금통위·물가·고용·GDP·수출입·정기보고서 마감·관심 종목 실적·공모 신고), 이미지·PDF 내보내기, 상단 **용어 사전** 버튼(지표 60여 개의 계산식과 보는 법)

## 데이터 (키 없이 동작)
| 무엇 | 출처 |
|---|---|
| 시세·차트 | 야후 파이낸스 차트 API |
| 재무제표·PER 밴드·공시 | SEC EDGAR (companyfacts, submissions) |
| 애널리스트·기관/공매도 비율 | 야후 상세 (서버 IP에 따라 안 될 수 있음, 없으면 해당 칸만 비움) |
| 뉴스 | 구글 뉴스 RSS |
| 경제 일정 | 연준·BLS·BEA 2027년 공식 일정 (`shared/calendar.ts`), 한국은행 2027 금통위 + 한국 지표 예상일 (`shared/calendar-kr.ts`) |
| 한국 시세·지표·수급 | 네이버 증권 모바일 API (m.stock.naver.com), 야후(.KS/.KQ 일봉) |
| 한국 재무제표·공시 | DART OpenAPI (키 필요) |

선택 환경변수 (Netlify > Site configuration > Environment variables)
- `SEC_USER_AGENT`: SEC가 요구하는 연락처. 예: `StockLens 본인이메일@example.com`
- `FINNHUB_API_KEY`: 있으면 미국 실적 발표일을 더 정확히, 미국 IPO 일정도 가져옴 (무료 키)
- `DART_API_KEY`: 한국 공시·재무제표·공시지표보기·PER 밴드에 필요 (opendart.fss.or.kr 무료 인증키). GitHub 저장소 Secrets에도 같은 이름으로 넣으면 매일 한국 EPS 캐시를 갱신
- `GITHUB_DATA_TOKEN`: 매일 갱신되는 비교 데이터를 저장소 `data` 브랜치에서 읽는 데 씀 (GitHub 세분화 토큰, stock-lens 저장소 Contents 읽기 전용). 없으면 마지막 배포 때의 데이터를 씀
- `FRED_API_KEY`: 있으면 미국 2년물·10년 실질금리·10년-2년 금리차·하이일드 스프레드 타일 추가

## 실행
```bash
npm install
npm run dev          # http://localhost:5173
npm run build:data   # 미국 비교 데이터(public/data/universe.json) 다시 만들기
npm run build:kr     # 한국 비교 데이터(universe-kr.json)와 DART EPS 캐시(kr-eps.json). DART_API_KEY 필요, 처음엔 20~30분
```
GitHub Actions(`.github/workflows/data.yml`)가 평일 한국시간 오전 7:30에 비교 데이터를 갱신해 `data` 브랜치에 올립니다. main에 커밋하지 않으니 넷리파이가 다시 배포하지 않고(배포 크레딧 절약), 사이트는 `/api/data/*`로 최신 파일을 읽습니다.

## 배포 (Netlify)
1. Netlify → Add new site → Import from Git → `stock-lens` 저장소 선택
2. 빌드 설정은 `netlify.toml`에 있어 그대로 두고 Deploy
3. 환경변수 `SEC_USER_AGENT` 추가 후 다시 배포

## AI 의견 (API 요금 없이)
PC에 Claude Code(`claude`), Codex CLI(`codex`), Grok Build(`grok`, SuperGrok·X Premium+ 구독으로 로그인) 중 하나 이상이 설치·로그인돼 있으면 됩니다. Grok 설치: PowerShell에서 `irm https://x.ai/cli/install.ps1 | iex` 후 `grok` 한 번 실행해 로그인.
1. `bridge/config.json`의 `allowedOrigins`에 배포된 사이트 주소(예: `https://xxx.netlify.app`)를 넣기
2. `bridge/start-ai-bridge.bat` 더블클릭 (창을 켜 둔 동안만 연결)
3. 같은 PC 브라우저에서 종목 화면 → AI 의견 → "Claude에게 묻기"

허용한 사이트만 연결 프로그램을 쓸 수 있고, 127.0.0.1에서만 열립니다. 아이폰에서는 "요청문 복사" 후 Claude 앱에 붙여넣으세요.

## 이론 출처
그록 지식허브의 주식의코드(PER 밴드 ±σ, 공포탐욕·VIX 타이밍, 스마트머니), 기술적이론(캔들·추세·지지저항·추세선·거래량·이평·볼린저·RSI), 퀀트학습이론(조합C: EMA200 필터 + 돈치안 돌파 + ATR 트레일링 + 2% 리스크, ADX≥20). 조합C는 코인 4시간봉 검증 결과라 주식 일봉에는 참고용으로 표시합니다.

참고용 분석 도구이며 투자 권유가 아닙니다.
