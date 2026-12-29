// 동종업계 비교용 데이터 만들기. 매일 GitHub Actions가 돌리고 public/data/universe.json을 갱신한다.
// 로컬 실행: npm run build:data
import { writeFileSync, mkdirSync } from 'node:fs';
import { ALL_TICKERS, THEMES } from '../shared/universe';
import { chart, companyFacts, submissions, pool } from '../server/sources';
import { analyzeFacts, attractiveness } from '../shared/fundamentals';
import { quoteSummary } from '../server/market';
import { annVol, betaCorr, maxDrawdown } from '../shared/indicators';
import { techFlags } from '../shared/flags';

const spy = await chart('SPY', '2y', '1d');
let done = 0;
const rows = await pool(ALL_TICKERS, 4, async (sym) => {
  const [daily, monthly, facts, subs] = await Promise.all([
    chart(sym, '2y', '1d'),
    chart(sym, '10y', '1mo').catch(() => null),
    companyFacts(sym).catch(() => null),
    submissions(sym).catch(() => null),
  ]);
  const q = quoteSummary(daily);
  const f = facts ? analyzeFacts(facts, daily.price, (monthly?.bars ?? []).map((b) => ({ t: b.t, c: b.c })), monthly?.splits ?? daily.splits) : null;
  const cl = daily.bars.map((b) => b.c);
  const bc = betaCorr(daily.bars, spy.bars);
  done++;
  if (done % 20 === 0) console.log(`${done}/${ALL_TICKERS.length}`);
  return {
    symbol: sym, name: subs?.name ?? daily.name, sic: subs?.sic ?? null, sicDesc: subs?.sicDesc ?? null,
    themes: THEMES.filter((t) => t.tickers.includes(sym)).map((t) => t.id),
    price: q.price, chg1d: q.chg1d, ret1m: q.ret1m, ret3m: q.ret3m, ret6m: q.ret6m, mom12_1: q.mom12_1, fromHigh: q.fromHigh, above200: q.above200,
    vol60: annVol(cl, 60), beta: bc.beta, mdd1y: maxDrawdown(cl.slice(-252)),
    m: f?.metrics ?? null,
    band: f ? { mean: f.band.mean, sd: f.band.sd, z: f.band.z, years: f.band.years, current: f.band.current } : null,
    attract: attractiveness(f?.band.z ?? null).score,
    flags: techFlags(daily.bars),
  };
});
const stocks = Object.fromEntries(rows.filter(Boolean).map((r) => [r!.symbol, r]));
mkdirSync('public/data', { recursive: true });
writeFileSync('public/data/universe.json', JSON.stringify({ builtAt: new Date().toISOString(), stocks }));
console.log(`완료: ${Object.keys(stocks).length}/${ALL_TICKERS.length}개`, ALL_TICKERS.filter((s) => !stocks[s]).join(','));
