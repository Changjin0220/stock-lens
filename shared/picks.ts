// 오늘의 1~3위 (모의 매매용). 규칙은 "추천 3종목 매수·매도 전략" 연구 결과. 미국 US-A1은 188개로, 한국 KR-B는 300종목으로 검증 (2012~).
// 매수: 신호가 나온 날 종가. 매도: 10거래일 뒤 종가. 사고 방지용으로 종가가 −10% 이하면 그날 종가에 정리.
export const HOLD_DAYS = 10;
export const STOP = -0.1;
export const COST = { US: 0.001, KR: 0.003 }; // 왕복 수수료·세금 가정 (한국은 매도 거래세 포함)
export const RULE = {
  US: { id: 'US-A1', text: '200일선 위 + 52주 고점 10% 이내 종목 중 12-1개월 수익률 상위 3개' },
  KR: { id: 'KR-B', text: '돌파: 오늘 종가가 20일 최고 종가 + 52주 고점의 95% 이상 + 거래량이 50일 평균의 1.5배 초과 (거래대금 너무 작은 종목 제외). 거래량 배수 큰 순 3개, 신호 없는 날은 쉼' },
} as const;
// 예전 규칙 이름 (기록 구분용). KR-A2는 2026-12-29까지 쓰다가 KR-B로 바꿈 (한국 300종목 백테스트에서 B가 동일비중보다 앞섬)
export const RULE_NAME: Record<string, string> = { 'A-1': 'US-A1', 'A-2': 'KR-A2', 'US-A1': 'US-A1', 'KR-A2': 'KR-A2', 'KR-B': 'KR-B' };

type Row = {
  symbol: string; name: string; price: number; exchange?: string; mom12_1: number | null; fromHigh: number | null; vol60: number | null; above200: boolean | null;
  flags?: { above200: boolean | null; near52h: boolean | null; high20?: boolean; volVs50?: number | null; tv20?: number | null; t?: number } | null;
};
const ok = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

export function dailyPicks(market: 'US' | 'KR', stocks: Row[], n = 3) {
  const up = (s: Row) => (s.flags?.above200 ?? s.above200) === true && s.price > 0 && ok(s.mom12_1);
  if (market === 'US') {
    return stocks
      .filter((s) => up(s) && ok(s.fromHigh) && s.fromHigh >= -0.1)
      .sort((a, b) => b.mom12_1! - a.mom12_1!)
      .slice(0, n)
      .map((s) => ({ ...s, why: `12-1개월 수익 ${(s.mom12_1! * 100).toFixed(0)}%, 52주 고점 ${(s.fromHigh! * 100).toFixed(0)}%` }));
  }
  // KR-B 돌파: 20일 신고가 + 52주 고점 95% 이상 + 거래량 50일 평균 1.5배 초과, 20일 평균 거래대금이 전체 중앙값의 5% 미만이면 제외
  const tv = stocks.map((s) => s.flags?.tv20).filter(ok).sort((a, b) => a - b);
  const cut = tv.length ? tv[Math.floor(tv.length / 2)] * 0.05 : 0;
  return stocks
    .filter((s) => s.price > 0 && s.flags?.high20 && s.flags?.near52h && ok(s.flags?.volVs50) && s.flags.volVs50 > 1.5 && ok(s.flags?.tv20) && s.flags.tv20 >= cut)
    .sort((a, b) => b.flags!.volVs50! - a.flags!.volVs50!)
    .slice(0, n)
    .map((s) => ({ ...s, why: `20일 신고가 돌파, 거래량 ${s.flags!.volVs50!.toFixed(1)}배` }));
}

export type Trade = {
  id: string; market: 'US' | 'KR'; rule: string; signalDate: string; rank: number; symbol: string; name: string; yahoo: string;
  entry: number; entryT: number; universe: number; status: 'open' | 'closed'; held: number;
  exit?: number; exitDate?: string; reason?: '10거래일' | '−10% 정리';
  bench: { symbol: string; entry: number; exit?: number };
};
export type Paper = { startedAt: string; updatedAt: string; trades: Trade[] };

// 모의 매매 성적 (닫힌 거래만, 비용 차감)
export function paperStats(trades: Trade[], market: 'US' | 'KR', rule?: string) {
  const closed = trades.filter((t) => t.market === market && (!rule || RULE_NAME[t.rule] === rule) && t.status === 'closed' && ok(t.exit));
  const r = closed.map((t) => t.exit! / t.entry - 1 - COST[market]);
  const b = closed.map((t) => (ok(t.bench.exit) && t.bench.entry ? t.bench.exit / t.bench.entry - 1 : 0));
  const avg = (x: number[]) => (x.length ? x.reduce((a, c) => a + c, 0) / x.length : null);
  return {
    n: closed.length, avg: avg(r), bench: avg(b), win: closed.length ? r.filter((x) => x > 0).length / closed.length : null,
    beat: closed.length ? r.filter((x, i) => x > b[i]).length / closed.length : null,
    worst: r.length ? Math.min(...r) : null, best: r.length ? Math.max(...r) : null,
    stops: closed.filter((t) => t.reason === '−10% 정리').length,
  };
}
