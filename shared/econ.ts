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

// 지표마다 "이번에 볼 것". 숫자 예상이 없어도 발표 때 무엇을 봐야 하는지 알려 준다.
type WatchCtx = { last: (i: number) => number | null; fomc?: { upper: number | null; cut: number; hold: number; hike: number } | null; sep?: boolean; note?: string };
const p2 = (v: number | null) => (v == null ? '—' : `${v.toFixed(2)}%`);
export function watchPoints(kind: string, c: WatchCtx): string[] {
  switch (kind) {
    case 'FOMC': {
      const f = c.fomc;
      const top = f ? [['인하', f.cut], ['동결', f.hold], ['인상', f.hike]].sort((a, b) => (b[1] as number) - (a[1] as number))[0] : null;
      return [
        f?.upper != null ? `금리 결정: 지금 목표 범위 상단 ${f.upper}%. 시장은 ${top?.[0]}(약 ${Math.round((top?.[1] as number) * 100)}%)을 가장 크게 보고 있어요. 예상과 다른 결정이 나오면 크게 흔들려요.` : '금리 결정: 인하·동결·인상 중 무엇이 나오는지, 시장 예상과 같은지.',
        '성명서 문구: 지난번 성명과 바뀐 표현이 있는지 봐요. "추가 조정", "물가 위험" 같은 말이 더해지거나 빠지면 다음 방향의 힌트예요.',
        '의장 기자회견(발표 30분 뒤, 한국 시간 새벽 4시 30분쯤): 다음 회의에 대한 힌트, "데이터를 보고 결정" 같은 말이 얼마나 단호한지.',
        c.sep ? '점도표(경제전망): 위원들이 보는 내년 말 금리 중간값이 지금보다 몇 번 인하·인상을 뜻하는지, 물가·성장 전망이 올라갔는지.' : '점도표는 이번 회의에 없어요. 대신 회의록(3주 뒤)에서 위원들 생각을 확인해요.',
        '반대표: 반대 의견을 낸 위원이 있는지, 어느 쪽(더 내리자/올리자)인지. 반대가 늘면 방향이 바뀔 신호예요.',
        '채권 매입·축소(대차대조표) 속도 언급: 시중 유동성과 장기 금리에 영향을 줘요.',
      ];
    }
    case 'CPI': return [
      `근원 물가 전월대비가 0.3%를 넘는지 봐요 (최근 ${p2(c.last(2))}). 0.3%는 1년으로 치면 3.6%라 연준 목표 2%와 멀어요.`,
      '주거비(집세)와 주거 제외 서비스 물가: 연준이 특히 보는 끈적한 물가예요.',
      '예상치와의 차이: 0.1%p만 달라도 금리 기대와 주가가 크게 움직여요.',
      '발표는 미국 동부 오전 8시 30분, 한국 시간 밤 10시 30분(겨울)이에요.',
    ];
    case 'PCE': return [
      `근원 PCE 전년대비가 연준 목표 2%에서 얼마나 떨어져 있는지 (최근 ${p2(c.last(3))}).`,
      'CPI·PPI가 먼저 나와서 대부분 예측돼 있어요. 예상과 크게 다를 때만 시장이 반응해요.',
      '같이 나오는 개인소득·개인소비: 소비가 꺾이는지 봐요.',
    ];
    case 'PPI': return [
      '기업이 받는 가격이라 몇 달 뒤 소비자물가로 넘어갈 수 있어요.',
      '근원 PPI(식품·에너지 제외)와 서비스 마진 변화.',
      'PCE에 들어가는 항목(항공료, 의료비, 자산운용 수수료)이 많이 올랐는지 보면 다음 PCE를 짐작할 수 있어요.',
    ];
    case 'NFP': return [
      '비농업 고용 증가가 예상보다 많은지 적은지, 그리고 지난 두 달 수정치가 위로 고쳐졌는지 아래로 고쳐졌는지.',
      `실업률 (최근 ${p2(c.last(1))}): 0.2%p 넘게 오르면 경기 둔화 신호로 읽혀요.`,
      `시간당 임금 전월대비 (최근 ${p2(c.last(2))}): 0.3%를 넘으면 물가 부담이라 금리 인하 기대가 줄어요.`,
      '지금이 "고용이 좋으면 금리 걱정에 주가 하락" 국면인지, "경기 걱정" 국면인지에 따라 같은 숫자도 반응이 반대예요.',
    ];
    case 'GDP': return [
      '성장률 자체보다 개인소비가 얼마나 기여했는지가 중요해요.',
      '재고와 순수출은 한 번씩 튀는 항목이라 빼고 봐요 (최종 판매 기준).',
      '같이 나오는 분기 근원 PCE 물가도 확인해요.',
    ];
    case 'BOK': return [
      '금리 결정과 소수의견 수: 동결이어도 인하 소수의견이 나오면 다음 회의 인하 신호예요.',
      '총재 기자회견: 3개월 안에 인하(인상) 가능성을 열어 둔 위원이 몇 명인지 밝혀요. 가장 직접적인 다음 방향 힌트예요.',
      '원·달러 환율, 가계부채·집값 언급: 인하를 망설이게 하는 이유예요.',
      '미국 금리와의 차이: 차이가 크면 환율 부담 때문에 한국이 먼저 내리기 어려워요.',
    ];
    case 'KCPI': return [
      '전년대비가 한국은행 목표 2%보다 높은지 낮은지.',
      '근원 물가(농산물·석유류 제외): 일시적인 요인을 뺀 흐름이에요.',
      '국제유가와 원·달러 환율이 물가를 끌어올리고 있는지.',
    ];
    case 'KJOB': return [
      '취업자 증가 수(작년 같은 달 대비)와 실업률.',
      '청년층과 제조업 취업자: 경기에 민감한 부분이에요.',
    ];
    case 'KGDP': return [
      '전기대비 성장률이 한국은행 전망 경로보다 높은지 낮은지.',
      '수출·설비투자·민간소비 중 무엇이 성장을 이끌었는지 (기여도).',
      '낮게 나오면 금리 인하 기대가 커져요.',
    ];
    case 'EXPORT': return [
      '반도체 수출 증감률: 코스피 대형주가 바로 반응해요.',
      '중국·미국행 수출: 관세·경기 영향이 먼저 보이는 곳이에요.',
      '일평균 수출: 영업일 수 차이를 뺀 진짜 흐름이에요.',
    ];
    default: return [];
  }
}
export const NEWS_Q: Record<string, string> = {
  FOMC: '연준 FOMC 금리', CPI: '미국 소비자물가 CPI', PCE: '미국 PCE 물가', PPI: '미국 생산자물가 PPI', NFP: '미국 고용보고서 비농업', GDP: '미국 GDP 성장률',
  BOK: '한국은행 기준금리 금통위', KCPI: '소비자물가 통계청', KJOB: '고용동향 취업자', KGDP: '한국은행 GDP 성장률', EXPORT: '수출입동향 반도체 수출',
};
