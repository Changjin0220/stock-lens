// 한국 주요 경제 일정 (한국시간). 금통위는 한국은행이 확정 발표한 2027년 일정.
// 물가·고용·GDP는 통상 공표 패턴으로 잡은 예상일이라 note에 표시한다. 공식 일정이 나오면 여기만 고치면 된다.
import { filingDeadline } from './dart';

export type KrEventKind = 'BOK' | 'KCPI' | 'EXPORT' | 'KJOB' | 'KGDP' | 'KFILE';
export type KrEvent = { date: string; kind: KrEventKind; title: string; note?: string; importance: 1 | 2 | 3 };

const bok2027 = ['01-14', '02-25', '04-09', '05-27', '07-15', '08-26', '10-15', '11-25'];
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const nth = (y: number, m: number, dow: number, k: number) => { // m: 0-11, dow: 0=일
  const d = new Date(Date.UTC(y, m, 1, 12));
  while (d.getUTCDay() !== dow) d.setUTCDate(d.getUTCDate() + 1);
  d.setUTCDate(d.getUTCDate() + 7 * (k - 1));
  return ymd(d);
};
const nextBiz = (s: string) => { const d = new Date(`${s}T12:00:00Z`); while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() + 1); return ymd(d); };

function build(y: number): KrEvent[] {
  const out: KrEvent[] = [];
  if (y === 2027) bok2027.forEach((d) => out.push({ date: `2027-${d}`, kind: 'BOK', importance: 3, title: '한국은행 금통위 기준금리 결정' }));
  for (let m = 0; m < 12; m++) {
    const mm = String(m + 1).padStart(2, '0');
    out.push({ date: `${y}-${mm}-01`, kind: 'EXPORT', importance: 2, title: `${m === 0 ? `${y - 1}년 연간·12월` : `${m}월`} 수출입동향`, note: '산업통상자원부, 매월 1일 오전 9시' });
    out.push({ date: nth(y, m, 2, 1) <= `${y}-${mm}-01` ? nth(y, m, 2, 2) : nth(y, m, 2, 1), kind: 'KCPI', importance: 3, title: `${m === 0 ? 12 : m}월 소비자물가동향`, note: '예상일 (통상 월초 화요일 전후)' });
    out.push({ date: nth(y, m, 3, 2), kind: 'KJOB', importance: 2, title: `${m === 0 ? 12 : m}월 고용동향`, note: '예상일 (통상 둘째 주 수요일)' });
  }
  [0, 3, 6, 9].forEach((m) => out.push({ date: nth(y, m, 4, 4), kind: 'KGDP', importance: 2, title: `${m === 0 ? 4 : m / 3}분기 GDP 속보치`, note: '한국은행, 예상일 (분기 다음 달 넷째 주 목요일 전후)' }));
  ([[y - 1, 4, '사업보고서'], [y, 1, '1분기 보고서'], [y, 2, '반기 보고서'], [y, 3, '3분기 보고서']] as const).forEach(([yy, q, nm]) =>
    out.push({ date: nextBiz(filingDeadline(yy, q)), kind: 'KFILE', importance: 1, title: `${yy}년 ${nm} 제출 마감`, note: '상장사 정기보고서 법정 기한. 잠정실적은 보통 2~4주 먼저 나와요' }));
  return out;
}

export const KR_EVENTS: KrEvent[] = [...build(2027), { date: '2026-11-25', kind: 'BOK' as const, importance: 3 as const, title: '한국은행 금통위 기준금리 결정' }].sort((a, b) => a.date.localeCompare(b.date));

export const KR_EVENT_LABEL: Record<KrEventKind | 'KEARN' | 'KIPO', string> = {
  BOK: '금통위', KCPI: '물가', EXPORT: '수출입', KJOB: '고용', KGDP: 'GDP', KFILE: '보고서 마감', KEARN: '실적', KIPO: '공모',
};
