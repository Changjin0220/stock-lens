// 미국 주요 경제 일정 (미국 동부시간 기준 날짜). 출처: 연준, BLS, BEA 2027년 공식 일정.
// 해가 바뀌면 다음 해 일정을 여기에 추가하면 된다.
export type MacroEvent = { date: string; kind: 'FOMC' | 'CPI' | 'PCE' | 'NFP' | 'PPI' | 'GDP'; title: string; note?: string; importance: 3 | 2 | 1 };

const fomc2027 = ['01-27', '03-17', '04-28', '06-09', '07-28', '09-15', '10-27', '11-17'];
const sep2027 = new Set(['03-17', '06-09', '09-15', '11-17']); // 3·6·9·12월(이번엔 11월) 회의는 점도표 발표가 관례
const cpi2027 = ['01-13', '02-11', '03-10', '04-13', '05-12', '06-10', '07-14', '08-11', '09-14', '10-14', '11-10', '12-10'];
const pce2027 = ['01-28', '02-25', '03-31', '04-29', '05-27', '06-25', '07-29', '08-25', '09-30', '10-28', '11-24', '12-22'];
const nfp2027 = ['01-08', '02-05', '03-05', '04-02', '05-07', '06-04', '07-02', '08-06', '09-03', '10-08', '11-05', '12-03'];
const ppi2027 = ['01-14', '02-12', '03-12', '04-14', '05-13', '06-11', '07-15', '08-10', '09-10', '10-15', '11-12', '12-15'];
const gdpAdv2027 = ['01-28', '04-29', '07-29', '10-28'];

export const MACRO_EVENTS: MacroEvent[] = [
  ...fomc2027.map((d) => ({
    date: `2027-${d}`, kind: 'FOMC' as const, importance: 3 as const,
    title: 'FOMC 금리 결정',
    note: d === '10-27' ? '이번 회의는 정책 전략 논의용, 금리 결정 발표 없음' : sep2027.has(d) ? '경제전망(점도표) 함께 발표 예상' : undefined,
  })),
  ...cpi2027.map((d) => ({ date: `2027-${d}`, kind: 'CPI' as const, importance: 3 as const, title: '소비자물가(CPI)' })),
  ...pce2027.map((d) => ({ date: `2027-${d}`, kind: 'PCE' as const, importance: 3 as const, title: '개인소비지출 물가(PCE)', note: '연준이 가장 중시하는 물가 지표' })),
  ...nfp2027.map((d) => ({ date: `2027-${d}`, kind: 'NFP' as const, importance: 3 as const, title: '고용보고서(비농업 고용)' })),
  ...ppi2027.map((d) => ({ date: `2027-${d}`, kind: 'PPI' as const, importance: 2 as const, title: '생산자물가(PPI)' })),
  ...gdpAdv2027.map((d) => ({ date: `2027-${d}`, kind: 'GDP' as const, importance: 2 as const, title: 'GDP 속보치' })),
  { date: '2028-01-26', kind: 'FOMC' as const, importance: 3 as const, title: 'FOMC 금리 결정' },
].sort((a, b) => a.date.localeCompare(b.date));

export const EVENT_LABEL: Record<MacroEvent['kind'] | 'EARN' | 'IPO', string> = {
  FOMC: 'FOMC', CPI: 'CPI', PCE: 'PCE', NFP: '고용', PPI: 'PPI', GDP: 'GDP', EARN: '실적', IPO: '상장',
};
