// 경제지표 상세: 지난 발표값(FRED)과 시장 예상치(주간 경제 캘린더)를 캘린더 일정 종류에 잇는다.
export type Tf = 'mom' | 'yoy' | 'level' | 'diff' | 'qoq';
export type SeriesSpec = { id: string; label: string; tf: Tf; unit: string; up?: 'hot' | 'strong' | 'weak' }; // 값이 오르면 무슨 뜻인지
export type FfEvent = { date: string; time: string; country: string; title: string; impact: string; forecast: string; previous: string };

// up: hot=물가가 뜨겁다(금리 인하 기대 약화), strong=경기가 강하다, weak=경기가 약하다(실업률처럼)
export const SERIES: Record<string, SeriesSpec[]> = {
  CPI: [
    { id: 'CPIAUCSL', label: '전체 물가 전월대비', tf: 'mom', unit: '%', up: 'hot' },
    { id: 'CPIAUCSL', label: '전체 물가 전년대비', tf: 'yoy', unit: '%', up: 'hot' },
    { id: 'CPILFESL', label: '근원 물가 전월대비', tf: 'mom', unit: '%', up: 'hot' },
    { id: 'CPILFESL', label: '근원 물가 전년대비', tf: 'yoy', unit: '%', up: 'hot' },
  ],
  PCE: [
    { id: 'PCEPI', label: 'PCE 물가 전월대비', tf: 'mom', unit: '%', up: 'hot' },
    { id: 'PCEPI', label: 'PCE 물가 전년대비', tf: 'yoy', unit: '%', up: 'hot' },
    { id: 'PCEPILFE', label: '근원 PCE 전월대비', tf: 'mom', unit: '%', up: 'hot' },
    { id: 'PCEPILFE', label: '근원 PCE 전년대비', tf: 'yoy', unit: '%', up: 'hot' },
  ],
  PPI: [
    { id: 'PPIFIS', label: '생산자물가 전월대비', tf: 'mom', unit: '%', up: 'hot' },
    { id: 'PPIFIS', label: '생산자물가 전년대비', tf: 'yoy', unit: '%', up: 'hot' },
  ],
  NFP: [
    { id: 'PAYEMS', label: '비농업 고용 증가', tf: 'diff', unit: '천 명', up: 'strong' },
    { id: 'UNRATE', label: '실업률', tf: 'level', unit: '%', up: 'weak' },
    { id: 'CES0500000003', label: '시간당 임금 전월대비', tf: 'mom', unit: '%', up: 'hot' },
  ],
  GDP: [{ id: 'A191RL1Q225SBEA', label: '실질 GDP 전기대비 연율', tf: 'level', unit: '%', up: 'strong' }],
  FOMC: [{ id: 'DFEDTARU', label: '기준금리 상단', tf: 'level', unit: '%' }],
  BOK: [
    { id: 'IRSTCI01KRM156N', label: '콜금리 (기준금리와 거의 같음)', tf: 'level', unit: '%' },
    { id: 'IR3TIB01KRM156N', label: 'CD 3개월 금리', tf: 'level', unit: '%' },
  ],
  KJOB: [{ id: 'LRHUTTTTKRM156S', label: '실업률 (계절조정)', tf: 'level', unit: '%', up: 'weak' }],
  KGDP: [{ id: 'NAEXKP01KRQ657S', label: '실질 GDP 전기대비', tf: 'level', unit: '%', up: 'strong' }],
  EXPORT: [
    { id: 'XTEXVA01KRM667S', label: '수출 전년대비 (계절조정)', tf: 'yoy', unit: '%', up: 'strong' },
    { id: 'XTIMVA01KRM667S', label: '수입 전년대비 (계절조정)', tf: 'yoy', unit: '%' },
  ],
  KCPI: [],
};

// 주간 경제 캘린더의 영문 지표명 → 우리 일정 종류
export const FF_MATCH: [RegExp, string][] = [
  [/^(Core )?CPI (m\/m|y\/y)/, 'CPI'],
  [/PCE Price Index/, 'PCE'],
  [/^(Core )?PPI (m\/m|y\/y)/, 'PPI'],
  [/Non-Farm Employment Change|^Unemployment Rate|Average Hourly Earnings/, 'NFP'],
  [/GDP q\/q/, 'GDP'],
  [/Federal Funds Rate|FOMC Statement/, 'FOMC'],
];
export const FF_KO: [RegExp, string][] = [
  [/^Core CPI m\/m/, '근원 CPI 전월대비'], [/^Core CPI y\/y/, '근원 CPI 전년대비'], [/^CPI m\/m/, 'CPI 전월대비'], [/^CPI y\/y/, 'CPI 전년대비'],
  [/^Core PCE Price Index m\/m/, '근원 PCE 전월대비'], [/^Core PCE Price Index y\/y/, '근원 PCE 전년대비'], [/^PCE Price Index m\/m/, 'PCE 전월대비'], [/^PCE Price Index y\/y/, 'PCE 전년대비'],
  [/^Core PPI m\/m/, '근원 PPI 전월대비'], [/^PPI m\/m/, 'PPI 전월대비'], [/^PPI y\/y/, 'PPI 전년대비'],
  [/Non-Farm Employment Change/, '비농업 고용 증가'], [/^Unemployment Rate/, '실업률'], [/Average Hourly Earnings m\/m/, '시간당 임금 전월대비'],
  [/Advance GDP q\/q/, 'GDP 속보치 (연율)'], [/Prelim GDP q\/q/, 'GDP 잠정치 (연율)'], [/Final GDP q\/q/, 'GDP 확정치 (연율)'],
  [/Federal Funds Rate/, '기준금리'], [/Unemployment Claims/, '신규 실업수당 청구'], [/ISM Manufacturing PMI/, 'ISM 제조업'], [/ISM Services PMI/, 'ISM 서비스업'],
  [/Retail Sales m\/m/, '소매판매 전월대비'], [/Core Retail Sales m\/m/, '근원 소매판매'], [/JOLTS Job Openings/, '구인 건수(JOLTS)'], [/ADP Non-Farm/, 'ADP 민간고용'],
  [/CB Consumer Confidence/, '소비자신뢰지수'], [/Prelim UoM Consumer Sentiment/, '미시간 소비심리(예비)'], [/Crude Oil Inventories/, '원유 재고'],
];
export const ffKo = (t: string) => FF_KO.find(([r]) => r.test(t))?.[1] ?? t;
export const ffKind = (t: string) => FF_MATCH.find(([r]) => r.test(t))?.[1];

// '0.3%' '188K' '-145.7B' → 숫자
export function ffNum(s: string): number | null {
  const m = s?.replace(/,/g, '').match(/^(-?[\d.]+)\s*([KMBT%]?)/);
  if (!m) return null;
  const k = { K: 1e3, M: 1e6, B: 1e9, T: 1e12, '%': 1, '': 1 }[m[2] as 'K'] ?? 1;
  return Number(m[1]) * k;
}

// GMT 기준 'MM-DD-YYYY' + '1:30pm' → 그 나라 현지 날짜
export function ffLocalDate(date: string, time: string, country: string) {
  const [mm, dd, yy] = date.split('-').map(Number);
  const t = time.match(/(\d+):(\d+)(am|pm)/);
  const h = t ? (Number(t[1]) % 12) + (t[3] === 'pm' ? 12 : 0) : 12;
  const d = new Date(Date.UTC(yy, mm - 1, dd, h, t ? Number(t[2]) : 0));
  const tz = country === 'USD' ? 'America/New_York' : country === 'KRW' ? 'Asia/Seoul' : 'UTC';
  return d.toLocaleDateString('en-CA', { timeZone: tz });
}
