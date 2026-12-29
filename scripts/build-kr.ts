// 한국 비교 데이터 만들기: public/data/universe-kr.json (+ PER 밴드용 EPS 캐시 public/data/kr-eps.json)
// 네이버 지표는 매번 새로 받고, DART 보고서는 바뀌지 않으니 캐시에 없는 분기만 받는다.
// DART_API_KEY가 없으면 EPS 캐시를 그대로 쓰고 밴드만 다시 계산한다. 로컬 실행: npm run build:kr
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { KR_THEMES, KR_TICKERS } from '../shared/kr-universe';
import { chart, pool } from '../server/sources';
import { quoteSummary } from '../server/market';
import { krBasic, krMetrics, krIntegration, dartReport, corpOf } from '../server/kr';
import KR_IND from '../shared/data/kr-industry.json' with { type: 'json' };
import { annVol, betaCorr, maxDrawdown } from '../shared/indicators';
import { perBand, attractiveness, ttmAt } from '../shared/fundamentals';
import { epsQuarters, lastQuarters, rk, type EpsRaw } from '../shared/dart';
import { techFlags } from '../shared/flags';

const EPS_FILE = 'public/data/kr-eps.json';
const cache: Record<string, EpsRaw> = existsSync(EPS_FILE) ? JSON.parse(readFileSync(EPS_FILE, 'utf8')) : {};
const QUARTERS = lastQuarters(Number(process.env.KR_EPS_QUARTERS || 24)); // 6년치 (TTM 계산에 3분기를 쓰니 밴드는 약 5년)
const hasKey = !!process.env.DART_API_KEY;
const only = process.argv.slice(2);
// 종목: 테마 종목 + 코스피 시총 상위 200 + 코스닥 시총 상위 100 (네이버 순위, 우선주·ETF 제외)
async function topByCap(market: 'KOSPI' | 'KOSDAQ', n: number) {
  const out: string[] = [];
  for (let page = 1; out.length < n && page <= 5; page++) {
    const r = await fetch(`https://m.stock.naver.com/api/stocks/marketValue/${market}?page=${page}&pageSize=100`, { headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://m.stock.naver.com/' } });
    if (!r.ok) break;
    const j: any = await r.json();
    for (const x of j.stocks ?? []) if (x.stockEndType === 'stock' && /^\d{5}0$/.test(x.itemCode) && !/KODEX|TIGER|스팩|리츠$/.test(x.stockName)) out.push(x.itemCode);
  }
  return out.slice(0, n);
}
const list = only.length ? only : [...new Set([...KR_TICKERS, ...(await topByCap('KOSPI', 200).catch(() => [])), ...(await topByCap('KOSDAQ', 100).catch(() => []))])];
console.log(`대상 ${list.length}개`);

const kospi = await chart('^KS11', '2y', '1d');
const kosdaq = await chart('^KQ11', '2y', '1d');
let done = 0, dartCalls = 0;
const rows = await pool(list, 3, async (code) => {
  const b = await krBasic(code);
  const [daily, monthly, mt, ig] = await Promise.all([chart(b.yahoo, '2y', '1d'), chart(b.yahoo, '10y', '1mo').catch(() => null), krMetrics(code), krIntegration(code).catch(() => null)]);
  // DART EPS: 캐시에 없는 분기만 (최근 2개 분기는 정정공시가 있을 수 있어 비어 있으면 다시 시도)
  const raw: EpsRaw = cache[code] ?? {};
  if (hasKey && corpOf(code)) {
    const missing = QUARTERS.filter(({ y, q }) => !(rk(y, q) in raw) || (raw[rk(y, q)] == null && QUARTERS.slice(-2).some((x) => x.y === y && x.q === q)));
    const got = await pool(missing, 6, async ({ y, q }) => ({ k: rk(y, q), r: await dartReport(code, y, q) }));
    dartCalls += missing.length;
    for (const g of got) {
      if (!g) continue;
      const row = g.r?.rows.find((x) => x.id === 'ifrs-full_BasicEarningsLossPerShare') ?? g.r?.rows.find((x) => /기본주당/.test(x.nm));
      raw[g.k] = g.r ? { cur: row?.cur ?? null, cum: row?.cum ?? null, filed: g.r.filed } : null;
    }
    cache[code] = raw;
  }
  const splits = monthly?.splits?.length ? monthly.splits : daily.splits;
  const eq = epsQuarters(raw, splits);
  const ttm = eq.length >= 4 ? ttmAt(eq, eq.length - 1) : null;
  const band = eq.length >= 4 ? perBand(eq, (monthly?.bars ?? []).map((x) => ({ t: x.t, c: x.c })), b.price ?? daily.price, ttm) : null;
  const q = quoteSummary(daily);
  const cl = daily.bars.map((x) => x.c);
  const bc = betaCorr(daily.bars, (b.exchange === 'KQ' ? kosdaq : kospi).bars);
  done++;
  if (done % 10 === 0) console.log(`${done}/${list.length} (DART ${dartCalls}건)`);
  return {
    symbol: code, name: b.name, market: 'KR', exchange: b.exchange, sic: null, sicDesc: null,
    themes: KR_THEMES.filter((t) => t.tickers.includes(code)).map((t) => t.id),
    sector: ig?.industryCode ? (KR_IND as Record<string, string>)[ig.industryCode] ?? null : null, industry: ig?.industryCode ? (KR_IND as Record<string, string>)[ig.industryCode] ?? null : null,
    price: b.price ?? q.price, chg1d: q.chg1d, ret1m: q.ret1m, ret3m: q.ret3m, ret6m: q.ret6m, mom12_1: q.mom12_1, fromHigh: q.fromHigh, above200: q.above200,
    vol60: annVol(cl, 60), beta: bc.beta, mdd1y: maxDrawdown(cl.slice(-252)),
    m: mt.metrics,
    band: band ? { mean: band.mean, sd: band.sd, z: band.z, years: band.years, current: band.current } : null,
    attract: attractiveness(band?.z ?? null).score,
    flags: techFlags(daily.bars),
    consensus: mt.consensus,
  };
});
mkdirSync('public/data', { recursive: true });
const prev = only.length && existsSync('public/data/universe-kr.json') ? JSON.parse(readFileSync('public/data/universe-kr.json', 'utf8')).stocks : {};
const stocks = { ...prev, ...Object.fromEntries(rows.filter(Boolean).map((r) => [r!.symbol, r])) };
writeFileSync('public/data/universe-kr.json', JSON.stringify({ builtAt: new Date().toISOString(), market: 'KR', stocks }));
writeFileSync(EPS_FILE, JSON.stringify(cache));
console.log(`완료: ${rows.filter(Boolean).length}/${list.length}개, DART ${dartCalls}건`, list.filter((s, i) => !rows[i]).join(','));
