// 동종업계 비교용 데이터 만들기. 매일 GitHub Actions가 돌리고 public/data/universe.json을 갱신한다.
// 로컬 실행: npm run build:data
import { writeFileSync, mkdirSync } from 'node:fs';
import { ALL_TICKERS, THEMES } from '../shared/universe';
import { chart, companyFacts, submissions, pool } from '../server/sources';
import { analyzeFacts, attractiveness } from '../shared/fundamentals';
import { quoteSummary } from '../server/market';
import { annVol, betaCorr, maxDrawdown } from '../shared/indicators';
import { techFlags } from '../shared/flags';
import US_INDEX from '../shared/data/us-index.json' with { type: 'json' };

// S&P 500 + S&P 미드캡 400 + 테마 종목 (목록: github.com/datasets/s-and-p-500-companies, 미드캡은 공개 CSV. GICS 섹터 포함)
const IDX = US_INDEX as unknown as Record<string, [string, string, string, string]>;
const GICS_KO: Record<string, string> = {
  'Information Technology': '정보기술', 'Health Care': '헬스케어', Financials: '금융', 'Consumer Discretionary': '경기소비재',
  'Communication Services': '커뮤니케이션', Industrials: '산업재', 'Consumer Staples': '필수소비재', Energy: '에너지',
  Utilities: '유틸리티', 'Real Estate': '부동산', Materials: '소재',
};
const LIST = [...new Set([...ALL_TICKERS, ...Object.keys(IDX)])];

const spy = await chart('SPY', '2y', '1d');
let done = 0;
const rows = await pool(LIST, 5, async (sym) => {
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
  if (done % 20 === 0) console.log(`${done}/${LIST.length}`);
  return {
    symbol: sym, name: subs?.name ?? daily.name, sic: subs?.sic ?? null, sicDesc: subs?.sicDesc ?? null,
    themes: THEMES.filter((t) => t.tickers.includes(sym)).map((t) => t.id),
    sector: IDX[sym] ? GICS_KO[IDX[sym][1]] ?? IDX[sym][1] : null, industry: IDX[sym]?.[2] ?? subs?.sicDesc ?? null, index: IDX[sym]?.[3] ?? null,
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
console.log(`완료: ${Object.keys(stocks).length}/${LIST.length}개`, LIST.filter((s) => !stocks[s]).join(','));
