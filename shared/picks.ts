// 오늘의 1~3위 (모의 매매용). 규칙은 "추천 3종목 매수·매도 전략" 연구 결과 (2007~2026 백테스트, 미국 188개·한국 99개로 검증).
// 매수: 신호가 나온 날 종가. 매도: 10거래일 뒤 종가. 사고 방지용으로 종가가 −10% 이하면 그날 종가에 정리.
export const HOLD_DAYS = 10;
export const STOP = -0.1;
export const COST = { US: 0.001, KR: 0.003 }; // 왕복 수수료·세금 가정 (한국은 매도 거래세 포함)
export const RULE = {
  US: { id: 'A-1', text: '200일선 위 + 52주 고점 10% 이내 종목 중 12-1개월 수익률 상위 3개' },
  KR: { id: 'A-2', text: '200일선 위 종목 중 12-1개월 수익률 ÷ 60일 변동성 상위 3개. 그날 20일 신고가·52주 고점 5% 이내·거래량 50일 평균 1.5배인 종목이 있으면 먼저' },
} as const;

type Row = {
  symbol: string; name: string; price: number; exchange?: string; mom12_1: number | null; fromHigh: number | null; vol60: number | null; above200: boolean | null;
  flags?: { above200: boolean | null; near52h: boolean | null; high20?: boolean; volVs50?: number | null; t?: number } | null;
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
  const score = (s: Row) => s.mom12_1! / s.vol60!;
  const elig = stocks.filter((s) => up(s) && ok(s.vol60) && s.vol60 > 0).sort((a, b) => score(b) - score(a));
  const brk = elig.filter((s) => s.flags?.high20 && s.flags?.near52h && ok(s.flags?.volVs50) && s.flags.volVs50 >= 1.5);
  const out = [...brk, ...elig.filter((s) => !brk.includes(s))].slice(0, n);
  return out.map((s) => ({ ...s, why: `${brk.includes(s) ? '돌파(20일 신고가·거래량 급증) · ' : ''}위험 대비 모멘텀 ${score(s).toFixed(2)}` }));
}

export type Trade = {
  id: string; market: 'US' | 'KR'; rule: string; signalDate: string; rank: number; symbol: string; name: string; yahoo: string;
  entry: number; entryT: number; universe: number; status: 'open' | 'closed'; held: number;
  exit?: number; exitDate?: string; reason?: '10거래일' | '−10% 정리';
  bench: { symbol: string; entry: number; exit?: number };
};
export type Paper = { startedAt: string; updatedAt: string; trades: Trade[] };

// 모의 매매 성적 (닫힌 거래만, 비용 차감)
export function paperStats(trades: Trade[], market: 'US' | 'KR') {
  const closed = trades.filter((t) => t.market === market && t.status === 'closed' && ok(t.exit));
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
