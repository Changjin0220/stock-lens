// 섹터 열기(뉴스+가격+거래량), 종목 시세 요약, 종목 상세 묶음
import { chart, cached, pool, news, companyFacts, submissions, yahooDetail, finnhubEarnings, finnhubIpos, type Chart } from './sources';
import { KR_EVENTS } from '../shared/calendar-kr';
import { isKr } from '../shared/kr-universe';
import { krIpos, dartList, corpOf } from './kr';
import { filingDeadline, latestAvailable } from '../shared/dart';
import { THEMES } from '../shared/universe';
import { sma, ret, lastNum } from '../shared/indicators';
import { analyzeFacts } from '../shared/fundamentals';
import { MACRO_EVENTS } from '../shared/calendar';

const pctRank = (vals: number[]) => {
  const sorted = [...vals].sort((a, b) => a - b);
  return vals.map((v) => (sorted.length > 1 ? (sorted.indexOf(v) / (sorted.length - 1)) * 100 : 50));
};

export function quoteSummary(c: Chart) {
  const cl = c.bars.map((b) => b.c);
  const v = c.bars.map((b) => b.v);
  const hi52 = Math.max(...c.bars.slice(-252).map((b) => b.h));
  const m200 = lastNum(sma(cl, 200));
  const avgV5 = v.slice(-5).reduce((a, b) => a + b, 0) / 5;
  const avgV60 = v.slice(-60).reduce((a, b) => a + b, 0) / Math.min(60, v.length);
  return {
    symbol: c.symbol, name: c.name, price: c.price,
    chg1d: c.prevClose ? c.price / c.prevClose - 1 : null,
    ret1w: ret(cl, 5), ret1m: ret(cl, 21), ret3m: ret(cl, 63), ret6m: ret(cl, 126),
    mom12_1: cl.length > 252 ? cl[cl.length - 22] / cl[cl.length - 253] - 1 : null,
    fromHigh: hi52 ? c.price / hi52 - 1 : null,
    above200: m200 != null ? c.price > m200 : null,
    volSurge: avgV60 ? avgV5 / avgV60 : null,
    spark: cl.slice(-60),
  };
}

export async function quotes(symbols: string[]) {
  const res = await pool(symbols.slice(0, 60), 8, (s) => chart(s, '2y', '1d').then(quoteSummary));
  return res.filter(Boolean);
}

export async function sectors() {
  return cached('sectors', 3600, async () => {
    const etfs = await pool(THEMES, 6, (t) => chart(t.etf, '1y', '1d').then(quoteSummary));
    const spy = await chart('SPY', '1y', '1d').then(quoteSummary).catch(() => null);
    const nws = await pool(THEMES, 5, (t) => news(t.keywords[0], 7, 100));
    const now = Date.now();
    const rows = THEMES.map((t, i) => {
      const n = nws[i] ?? [];
      const recent = n.filter((x) => now - Date.parse(x.date) < 3 * 86400000).length;
      const q = etfs[i];
      return { t, q, n, recent, total: n.length };
    });
    const newsR = pctRank(rows.map((r) => r.recent + r.total * 0.2));
    const r1m = pctRank(rows.map((r) => r.q?.ret1m ?? -1));
    const r3m = pctRank(rows.map((r) => r.q?.ret3m ?? -1));
    const vol = pctRank(rows.map((r) => r.q?.volSurge ?? 0));
    return rows.map((r, i) => ({
      id: r.t.id, name: r.t.name, etf: r.t.etf, macro: r.t.macro,
      heat: Math.round(newsR[i] * 0.35 + r1m[i] * 0.25 + r3m[i] * 0.15 + vol[i] * 0.25),
      parts: { news: Math.round(newsR[i]), mom1m: Math.round(r1m[i]), mom3m: Math.round(r3m[i]), volume: Math.round(vol[i]) },
      newsCount3d: r.recent, newsCount7d: r.total,
      etfQuote: r.q, relToSpy1m: r.q?.ret1m != null && spy?.ret1m != null ? r.q.ret1m - spy.ret1m : null,
      headlines: r.n.slice(0, 3),
    })).sort((a, b) => b.heat - a.heat);
  });
}

export async function sectorDetail(id: string) {
  const t = THEMES.find((x) => x.id === id);
  if (!t) throw new Error('없는 섹터');
  const [n1, n2, etf, members] = await Promise.all([
    news(t.keywords[0], 7, 30).catch(() => []),
    t.keywords[1] ? news(t.keywords[1], 7, 30).catch(() => []) : Promise.resolve([]),
    chart(t.etf, '1y', '1d').catch(() => null),
    quotes(t.tickers),
  ]);
  const seen = new Set<string>();
  const merged = [...n1, ...n2].filter((x) => (seen.has(x.title) ? false : (seen.add(x.title), true))).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40);
  return { theme: t, news: merged, etf: etf ? { ...quoteSummary(etf), bars: etf.bars.map((b) => ({ t: b.t, c: b.c })) } : null, members };
}

export async function stock(sym: string) {
  sym = sym.toUpperCase();
  return cached(`stock:${sym}`, 600, async () => {
    const [daily, monthly, spy, facts, subs, detail] = await Promise.all([
      chart(sym, '5y', '1d'),
      chart(sym, '10y', '1mo').catch(() => null),
      chart('SPY', '5y', '1d').catch(() => null),
      companyFacts(sym).catch(() => null),
      submissions(sym).catch(() => null),
      yahooDetail(sym),
    ]);
    const splits = monthly?.splits?.length ? monthly.splits : daily.splits;
    const fund = facts ? analyzeFacts(facts, daily.price, (monthly?.bars ?? []).map((b) => ({ t: b.t, c: b.c })), splits) : null;
    const fh = await finnhubEarnings([sym]);
    const nextEarnings = fh?.[0]?.date ?? detail?.nextEarnings ?? null;
    return {
      symbol: sym, name: subs?.name ?? daily.name, price: daily.price, prevClose: daily.prevClose,
      bars: daily.bars, spyBars: spy?.bars ?? [],
      fundamentals: fund, detail,
      sec: subs ? { sic: subs.sic, sicDesc: subs.sicDesc, filings: subs.filings, form4Count90d: subs.form4Count90d } : null,
      earnings: { date: nextEarnings ?? subs?.nextEarningsEst ?? null, estimated: !nextEarnings },
      at: new Date().toISOString(),
    };
  });
}

export async function calendar(all: string[]) {
  const today = new Date().toISOString().slice(0, 10);
  const since = new Date(Date.now() - 45 * 86400000).toISOString().slice(0, 10);
  const symbols = all.filter((s) => !isKr(s)), codes = all.filter(isKr);
  const macro = MACRO_EVENTS.filter((e) => e.date >= since).map((e) => ({ ...e, market: 'US' }));
  const kr = KR_EVENTS.filter((e) => e.date >= since).map((e) => ({ ...e, market: 'KR' }));
  const fh = await finnhubEarnings(symbols);
  const [earn, krEarn, krIpo, usIpo] = await Promise.all([
    pool(symbols.slice(0, 30), 4, async (s) => {
      const f = fh?.find((x) => x.symbol === s);
      if (f) return { symbol: s, date: f.date, estimated: false, market: 'US' };
      const d = await yahooDetail(s);
      if (d?.nextEarnings) return { symbol: s, date: d.nextEarnings, estimated: false, market: 'US' };
      const sub = await submissions(s);
      return sub?.nextEarningsEst ? { symbol: s, date: sub.nextEarningsEst, estimated: true, market: 'US' } : null;
    }),
    // 한국: 최근 '잠정실적' 공시가 있으면 그 날짜(지난 일정), 다음 정기보고서 기한(예정)
    pool(codes.slice(0, 30), 4, async (c) => {
      const corp = corpOf(c);
      const list = corp ? await dartList(corp[0], 100, undefined, 'I').catch(() => []) : [];
      const prelim = list.find((f) => /잠정|영업\(잠정\)실적/.test(f.title));
      const last = latestAvailable();
      const nq = last.q === 4 ? { y: last.y + 1, q: 1 } : { y: last.y, q: last.q + 1 };
      const out = [{ symbol: c, name: corp?.[1] ?? c, date: filingDeadline(nq.y, nq.q), estimated: true, market: 'KR', note: '정기보고서 기한. 잠정실적은 보통 더 빨라요' }];
      if (prelim) out.push({ symbol: c, name: corp?.[1] ?? c, date: prelim.date, estimated: false, market: 'KR', note: prelim.title });
      return out;
    }),
    krIpos().catch(() => []),
    finnhubIpos(),
  ]);
  const ipos = [
    ...krIpo.filter((r: any, i: number, a: any[]) => a.findIndex((x) => x.corp === r.corp) === i).map((r: any) => ({ date: r.date, name: r.corp, market: 'KR', note: `${r.title} 제출 (DART)`, url: r.url })),
    ...(usIpo ?? []).map((r) => ({ date: r.date, name: `${r.name}${r.symbol ? ` (${r.symbol})` : ''}`, market: 'US', note: `${r.exchange ?? ''} ${r.price ? `공모가 ${r.price}` : ''} ${r.status ?? ''}`.trim(), url: '' })),
  ];
  return { today, macro, kr, earnings: [...earn.filter(Boolean), ...krEarn.filter(Boolean).flat()], ipos, finnhub: !!process.env.FINNHUB_API_KEY, dart: !!process.env.DART_API_KEY };
}
