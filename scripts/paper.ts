// 모의 매매 기록: 매일 비교 데이터를 만든 뒤 돌린다 (GitHub Actions). public/data/paper.json을 이어 쓴다.
// 1) 오늘 신호로 1~3위를 종가에 "샀다"고 적고 2) 열린 거래는 10거래일이 지나거나 −10%면 그날 종가에 "판다".
// 로컬 실행: npx tsx scripts/paper.ts
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { chart, pool } from '../server/sources';
import { dailyPicks, RULE, RULE_NAME, HOLD_DAYS, STOP, type Paper, type Trade } from '../shared/picks';

const FILE = 'public/data/paper.json';
const paper: Paper = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : { startedAt: new Date().toISOString(), updatedAt: '', trades: [] };
for (const t of paper.trades) t.rule = RULE_NAME[t.rule] ?? t.rule; // 예전 이름(A-1, A-2)을 시장이 붙은 이름으로
const TZ = { US: 'America/New_York', KR: 'Asia/Seoul' } as const;
const day = (t: number, m: 'US' | 'KR') => new Date(t * 1000).toLocaleDateString('en-CA', { timeZone: TZ[m] });
const BENCH = { US: 'SPY', KR: '^KS11' } as const;
// 일별 종가 [{d, c}]. 한국은 야후 일봉이 하루 늦게 들어오는 날이 있어 네이버 일별 시세를 쓴다
type DC = { d: string; c: number };
const num = (x: string) => Number(String(x).replace(/,/g, ''));
async function closesOf(m: 'US' | 'KR', yahoo: string, code: string, isIndex = false): Promise<DC[]> {
  if (m === 'US') return (await chart(yahoo, '6mo', '1d')).bars.map((b) => ({ d: day(b.t, m), c: b.c }));
  const r = await fetch(`https://m.stock.naver.com/api/${isIndex ? 'index/KOSPI' : `stock/${code}`}/price?pageSize=60&page=1`, { headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://m.stock.naver.com/' } });
  const j: any[] = await r.json();
  return j.map((x) => ({ d: x.localTradedAt, c: num(x.closePrice) })).filter((x) => x.c > 0).reverse();
}
// 장 마감 뒤에만 그날 신호를 적는다 (장중 값으로 "종가 매수"를 적지 않게). 미국 16:00 ET, 한국 15:30 KST
const closedFor = (sig: string, m: 'US' | 'KR') => {
  const now = new Date();
  const d = now.toLocaleDateString('en-CA', { timeZone: TZ[m] });
  const hm = Number(now.toLocaleTimeString('en-GB', { timeZone: TZ[m], hour: '2-digit', minute: '2-digit' }).replace(':', ''));
  return d > sig || hm >= (m === 'US' ? 1615 : 1545);
};

for (const m of ['US', 'KR'] as const) {
  const uni = JSON.parse(readFileSync(m === 'US' ? 'public/data/universe.json' : 'public/data/universe-kr.json', 'utf8'));
  const stocks = Object.values(uni.stocks) as any[];
  const bench = await chart(BENCH[m], '6mo', '1d');
  const last = bench.bars[bench.bars.length - 1];
  const sig = day(last.t, m); // 비교 데이터(야후 일봉)의 마지막 날 = 신호일
  const benchC = await closesOf(m, BENCH[m], '', true);
  // 오늘 신호 (같은 날 두 번 적지 않음, 마지막 봉 날짜가 지수와 같은 종목만)
  if (!closedFor(sig, m)) console.log(`${m} ${sig} 장이 아직 안 끝나서 신호를 적지 않아요`);
  else if (!paper.trades.some((t) => t.market === m && t.signalDate === sig && RULE_NAME[t.rule] === RULE[m].id)) {
    const fresh = stocks.filter((s) => s.flags?.t && day(s.flags.t, m) === sig);
    const picks = dailyPicks(m, fresh);
    // 매수가 = 신호일 일봉 종가 (네이버 현재가와 야후 일봉 날짜가 어긋나는 날이 있어 일봉 기준으로 통일)
    const yh = (s: any) => (m === 'KR' ? `${s.symbol}.${s.exchange === 'KQ' ? 'KQ' : 'KS'}` : s.symbol);
    const closes = await Promise.all(picks.map((s) => closesOf(m, yh(s), s.symbol).then((c) => c.find((b) => b.d === sig)?.c ?? null).catch(() => null)));
    const bEntry = benchC.find((b) => b.d === sig)?.c ?? last.c;
    picks.forEach((s, i) => closes[i] != null && paper.trades.push({
      id: `${RULE[m].id}-${sig}-${s.symbol}`, market: m, rule: RULE[m].id, signalDate: sig, rank: i + 1, symbol: s.symbol, name: s.name,
      yahoo: yh(s),
      entry: closes[i]!, entryT: s.flags!.t!, universe: stocks.length, status: 'open', held: 0,
      bench: { symbol: BENCH[m], entry: bEntry },
    } satisfies Trade));
    console.log(`${m} ${sig} ${RULE[m].id} 신호: ${picks.map((p) => p.symbol).join(', ') || '없음 (쉼)'} (대상 ${fresh.length}/${stocks.length})`);
  }
  // 열린 거래 정리
  const open = paper.trades.filter((t) => t.market === m && t.status === 'open');
  await pool(open, 6, async (t) => {
    const after = (await closesOf(m, t.yahoo, t.symbol)).filter((b) => b.d > t.signalDate);
    t.held = Math.min(after.length, HOLD_DAYS);
    for (let i = 0; i < after.length && i < HOLD_DAYS; i++) {
      const b = after[i];
      const hitStop = b.c / t.entry - 1 <= STOP;
      if (hitStop || i === HOLD_DAYS - 1) {
        const d = b.d;
        t.status = 'closed'; t.exit = b.c; t.exitDate = d; t.reason = hitStop ? '−10% 정리' : '10거래일';
        t.bench.exit = benchC.find((x) => x.d === d)?.c ?? benchC[benchC.length - 1].c;
        break;
      }
    }
  });
}
paper.updatedAt = new Date().toISOString();
writeFileSync(FILE, JSON.stringify(paper));
const st = (m: string) => paper.trades.filter((t) => t.market === m);
console.log(`모의 매매: 미국 ${st('US').length}건(열림 ${st('US').filter((t) => t.status === 'open').length}), 한국 ${st('KR').length}건(열림 ${st('KR').filter((t) => t.status === 'open').length})`);
