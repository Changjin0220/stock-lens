// SEC companyfacts(XBRL) → 재무 지표, PER 밴드(주식의 코드 6·7강 방식)
export type Split = { date: number; ratio: number }; // date: unix sec
type Fact = { start?: string; end: string; val: number; filed: string; form?: string; fp?: string; accn?: string };
type Facts = { facts: Record<string, Record<string, { units: Record<string, Fact[]> }>> };

const DAY = 86400000;
const ms = (s: string) => Date.parse(s + 'T00:00:00Z');

function splitFactor(filed: string, splits: Split[]) {
  // 공시일 이후에 일어난 분할만큼 나눠서 현재 주식 수 기준으로 맞춘다
  const f = ms(filed) / 1000;
  return splits.filter((s) => s.date > f).reduce((a, s) => a * s.ratio, 1);
}

function units(facts: Facts, tags: string[], unitPref: string[]): { tag: string; rows: Fact[] } | null {
  // 회사가 중간에 태그를 바꾸는 경우가 많아서, 후보 태그의 값을 모두 모아 기간별로 가장 최근 공시값을 쓴다
  for (const ns of ['us-gaap', 'ifrs-full']) {
    const g = facts.facts?.[ns];
    if (!g) continue;
    const merged = new Map<string, Fact>();
    let used = '';
    for (const tag of tags) {
      const u = g[tag]?.units;
      if (!u) continue;
      const up = unitPref.find((x) => u[x]?.length);
      if (!up) continue;
      used ||= tag;
      for (const r of u[up]) {
        const k = (r.start ?? '') + '|' + r.end + '|' + (r.filed ?? '');
        if (!merged.has(k)) merged.set(k, r);
      }
    }
    if (merged.size) return { tag: used, rows: [...merged.values()] };
  }
  return null;
}

export type Quarter = { start: number; end: number; val: number; avail: number; derived?: boolean };

// 3개월 값 + 연간 값에서 4분기를 역산해 분기 시계열을 만든다
export function quarterly(rows: Fact[], perShare: boolean, splits: Split[]): Quarter[] {
  const byPeriod = new Map<string, Fact>();
  for (const r of rows) {
    if (!r.start) continue;
    const k = r.start + '|' + r.end;
    const p = byPeriod.get(k);
    if (!p || r.filed > p.filed) byPeriod.set(k, r);
  }
  const adj = (r: Fact) => (perShare ? r.val / splitFactor(r.filed, splits) : r.val);
  const qs: Quarter[] = [], ys: Quarter[] = [];
  for (const r of byPeriod.values()) {
    const s = ms(r.start!), e = ms(r.end);
    const d = (e - s) / DAY;
    const q = { start: s, end: e, val: adj(r), avail: e + 40 * DAY };
    if (d >= 75 && d <= 105) qs.push(q);
    else if (d >= 340 && d <= 380) ys.push({ ...q, avail: e + 60 * DAY });
  }
  for (const y of ys) {
    const inside = qs.filter((q) => q.start >= y.start - 6 * DAY && q.end <= y.end + 6 * DAY);
    const hasLast = inside.some((q) => Math.abs(q.end - y.end) < 8 * DAY);
    if (!hasLast && inside.length === 3) {
      const lastQ = inside.reduce((a, b) => (a.end > b.end ? a : b));
      qs.push({ start: lastQ.end + DAY, end: y.end, val: y.val - inside.reduce((a, b) => a + b.val, 0), avail: y.avail, derived: true });
    }
  }
  qs.sort((a, b) => a.end - b.end);
  // 같은 분기가 겹치면 하나만 남긴다
  const out: Quarter[] = [];
  for (const q of qs) {
    const p = out[out.length - 1];
    if (p && Math.abs(p.end - q.end) < 20 * DAY) { if (!q.derived) out[out.length - 1] = q; continue; }
    out.push(q);
  }
  return out;
}

// 분기 i까지의 최근 4분기 합 (연속일 때만)
export function ttmAt(qs: Quarter[], i: number): number | null {
  if (i < 3) return null;
  for (let j = i - 2; j <= i; j++) {
    const gap = (qs[j].end - qs[j - 1].end) / DAY;
    if (gap < 70 || gap > 110) return null;
  }
  return qs[i].val + qs[i - 1].val + qs[i - 2].val + qs[i - 3].val;
}

function latestInstant(rows: Fact[] | undefined, before = Infinity): Fact | null {
  if (!rows) return null;
  let best: Fact | null = null;
  for (const r of rows) {
    if (r.start) continue;
    const e = ms(r.end);
    if (e > before) continue;
    if (!best || e > ms(best.end) || (e === ms(best.end) && r.filed > best.filed)) best = r;
  }
  return best;
}

const T = {
  eps: ['EarningsPerShareDiluted', 'EarningsPerShareBasicAndDiluted', 'EarningsPerShareBasic', 'DilutedEarningsLossPerShare', 'BasicEarningsLossPerShare'],
  revenue: ['Revenues', 'RevenueFromContractWithCustomerExcludingAssessedTax', 'SalesRevenueNet', 'RevenuesNetOfInterestExpense', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'Revenue'],
  netIncome: ['NetIncomeLoss', 'ProfitLossAttributableToOwnersOfParent', 'NetIncomeLossAvailableToCommonStockholdersBasic', 'ProfitLoss'],
  opIncome: ['OperatingIncomeLoss', 'ProfitLossFromOperatingActivities'],
  grossProfit: ['GrossProfit'],
  ocf: ['NetCashProvidedByUsedInOperatingActivities', 'CashFlowsFromUsedInOperatingActivities'],
  capex: ['PaymentsToAcquirePropertyPlantAndEquipment', 'PaymentsToAcquireProductiveAssets', 'PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities'],
  dividends: ['PaymentsOfDividends', 'PaymentsOfDividendsCommonStock', 'DividendsPaidClassifiedAsFinancingActivities'],
  buyback: ['PaymentsForRepurchaseOfCommonStock', 'PaymentsForRepurchaseOfEquity'],
  da: ['DepreciationDepletionAndAmortization', 'DepreciationAndAmortization', 'DepreciationAmortizationAndAccretionNet', 'Depreciation'],
  equity: ['StockholdersEquity', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest', 'EquityAttributableToOwnersOfParent', 'Equity'],
  assets: ['Assets'],
  liabilities: ['Liabilities'],
  curAssets: ['AssetsCurrent', 'CurrentAssets'],
  curLiab: ['LiabilitiesCurrent', 'CurrentLiabilities'],
  cash: ['CashAndCashEquivalentsAtCarryingValue', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents', 'CashAndCashEquivalents'],
  ltDebt: ['LongTermDebtNoncurrent', 'LongTermDebt', 'LongTermBorrowings'],
  stDebt: ['LongTermDebtCurrent', 'ShortTermBorrowings', 'DebtCurrent'],
  interest: ['InterestExpense', 'InterestExpenseNonoperating', 'InterestExpenseDebt', 'InterestPaidNet'],
};

function sharesOutstanding(facts: Facts, splits: Split[]): number | null {
  const rows = facts.facts?.dei?.EntityCommonStockSharesOutstanding?.units?.shares;
  if (!rows?.length) {
    const alt = latestInstant(facts.facts?.['us-gaap']?.CommonStockSharesOutstanding?.units?.shares);
    return alt ? alt.val / splitFactor(alt.filed, splits) : null;
  }
  // 여러 주식 종류(GOOGL 등)는 같은 공시의 값을 합친다
  const lastFiled = rows.reduce((a, r) => (r.filed > a ? r.filed : a), '');
  const latest = rows.filter((r) => r.filed === lastFiled);
  const lastEnd = latest.reduce((a, r) => (r.end > a ? r.end : a), '');
  const sum = latest.filter((r) => r.end === lastEnd).reduce((a, r) => a + r.val, 0);
  return sum / splitFactor(lastFiled, splits);
}

export type Metrics = {
  asOf: string | null;
  price: number;
  marketCap: number | null;
  eps: number | null;
  epsAnnualized: number | null; // 최근 분기 EPS × 4 (고성장주 선행 PER 대용)
  per: number | null;
  perAnnualized: number | null;
  pbr: number | null;
  psr: number | null;
  evEbitda: number | null;
  peg: number | null;
  roe: number | null;
  roa: number | null;
  grossMargin: number | null;
  opMargin: number | null;
  netMargin: number | null;
  debtToEquity: number | null;
  currentRatio: number | null;
  revGrowth: number | null;
  epsGrowth: number | null;
  fcfYield: number | null;
  divYield: number | null;
  shareholderYield: number | null; // (배당 + 자사주매입) ÷ 시총 = 주주환원율
  revenueTTM: number | null;
  netIncomeTTM: number | null;
  opGrowth?: number | null; // 영업이익 성장률 (1년)
  fcfMargin?: number | null; // 잉여현금흐름 ÷ 매출
  netCash?: number | null; // (현금 − 차입금) ÷ 시가총액
  interestCoverage?: number | null; // 영업이익 ÷ 이자비용
  fwdPer?: number | null; // 추정 PER (컨센서스)
};

export type PerPoint = { t: number; price: number; eps: number; per: number | null };
export type PerBand = {
  series: PerPoint[];
  mean: number | null;
  sd: number | null;
  z: number | null;
  current: number | null;
  years: number;
  bandPrices: { k: number; price: number }[]; // 현재 EPS × (평균 + kσ)
  outliers: number;
};

export type QuarterRow = { end: string; revenue: number | null; opIncome: number | null; netIncome: number | null; eps: number | null };

export function analyzeFacts(facts: Facts, price: number, monthly: { t: number; c: number }[], splits: Split[]) {
  const get = (k: keyof typeof T, perShare = false, unit = ['USD']) => {
    const u = units(facts, T[k], perShare ? ['USD/shares', 'USD/share'] : unit);
    return u ? quarterly(u.rows, perShare, splits) : [];
  };
  const inst = (k: keyof typeof T, before = Infinity) => {
    const u = units(facts, T[k], ['USD']);
    return u ? latestInstant(u.rows, before) : null;
  };
  const epsQ = get('eps', true), revQ = get('revenue'), niQ = get('netIncome'), opQ = get('opIncome'), gpQ = get('grossProfit'), intQ = get('interest');
  const ocfQ = cashflowQuarterly(facts, T.ocf), capQ = cashflowQuarterly(facts, T.capex);
  const divQ = cashflowQuarterly(facts, T.dividends), bbQ = cashflowQuarterly(facts, T.buyback), daQ = cashflowQuarterly(facts, T.da);

  const lastTTM = (qs: Quarter[], back = 0) => (qs.length - 1 - back >= 3 ? ttmAt(qs, qs.length - 1 - back) : null);
  const eps = lastTTM(epsQ), epsPrev = lastTTM(epsQ, 4);
  const rev = lastTTM(revQ), revPrev = lastTTM(revQ, 4);
  const ni = lastTTM(niQ), op = lastTTM(opQ), gp = lastTTM(gpQ), opPrev = lastTTM(opQ, 4), intr = lastTTM(intQ);
  const ocf = lastTTMgeneric(ocfQ), cap = lastTTMgeneric(capQ), div = lastTTMgeneric(divQ), bb = lastTTMgeneric(bbQ), da = lastTTMgeneric(daQ);

  const eq = inst('equity');
  const eqPrev = eq ? inst('equity', ms(eq.end) - 300 * DAY) : null;
  const assets = inst('assets'), liab = inst('liabilities'), ca = inst('curAssets'), cl = inst('curLiab');
  const cash = inst('cash'), ltd = inst('ltDebt'), std = inst('stDebt');
  const shares = sharesOutstanding(facts, splits);
  const mcap = shares ? shares * price : null;
  const avgEq = eq ? (eqPrev ? (eq.val + eqPrev.val) / 2 : eq.val) : null;
  const liabVal = liab?.val ?? (assets && eq ? assets.val - eq.val : null);
  const debt = (ltd?.val ?? 0) + (std?.val ?? 0);
  const ebitda = op != null ? op + (da ?? 0) : null;
  const ev = mcap != null ? mcap + debt - (cash?.val ?? 0) : null;
  const lastQEps = epsQ.length ? epsQ[epsQ.length - 1].val : null;
  const per = eps && eps > 0 ? price / eps : null;
  const epsGrowth = eps != null && epsPrev && epsPrev > 0 ? eps / epsPrev - 1 : null;

  const metrics: Metrics = {
    asOf: epsQ.length ? new Date(epsQ[epsQ.length - 1].end).toISOString().slice(0, 10) : null,
    price,
    marketCap: mcap,
    eps,
    epsAnnualized: lastQEps != null ? lastQEps * 4 : null,
    per,
    perAnnualized: lastQEps && lastQEps > 0 ? price / (lastQEps * 4) : null,
    pbr: mcap && eq && eq.val > 0 ? mcap / eq.val : null,
    psr: mcap && rev ? mcap / rev : null,
    evEbitda: ev && ebitda && ebitda > 0 ? ev / ebitda : null,
    peg: per && epsGrowth && epsGrowth > 0 ? per / (epsGrowth * 100) : null,
    roe: ni != null && avgEq && avgEq > 0 ? ni / avgEq : null,
    roa: ni != null && assets ? ni / assets.val : null,
    grossMargin: gp != null && rev ? gp / rev : null,
    opMargin: op != null && rev ? op / rev : null,
    netMargin: ni != null && rev ? ni / rev : null,
    debtToEquity: liabVal != null && eq && eq.val > 0 ? liabVal / eq.val : null,
    currentRatio: ca && cl && cl.val ? ca.val / cl.val : null,
    revGrowth: rev != null && revPrev ? rev / revPrev - 1 : null,
    epsGrowth,
    fcfYield: ocf != null && mcap ? (ocf - (cap ?? 0)) / mcap : null,
    divYield: div != null && mcap ? div / mcap : null,
    shareholderYield: mcap && (div != null || bb != null) ? ((div ?? 0) + (bb ?? 0)) / mcap : null,
    revenueTTM: rev,
    netIncomeTTM: ni,
    opGrowth: op != null && opPrev && opPrev > 0 ? op / opPrev - 1 : null,
    fcfMargin: ocf != null && rev ? (ocf - (cap ?? 0)) / rev : null,
    netCash: mcap && cash ? (cash.val - debt) / mcap : null,
    interestCoverage: op != null && intr && intr > 0 ? op / intr : null,
    fwdPer: null,
  };

  const band = perBand(epsQ, monthly, price, eps);

  const quarters: QuarterRow[] = [];
  const pick = (qs: Quarter[], end: number) => qs.find((q) => Math.abs(q.end - end) < 20 * DAY)?.val ?? null;
  const ends = (revQ.length ? revQ : epsQ).slice(-8).map((q) => q.end);
  for (const e of ends) quarters.push({ end: new Date(e).toISOString().slice(0, 10), revenue: pick(revQ, e), opIncome: pick(opQ, e), netIncome: pick(niQ, e), eps: pick(epsQ, e) });

  return { metrics, band, quarters };
}

// 현금흐름표 값은 연초부터 누적(YTD)으로 보고되는 경우가 많아 누적값 차이로 분기를 만든다
function cashflowQuarterly(facts: Facts, tags: string[]): Quarter[] {
  const u = units(facts, tags, ['USD']);
  if (!u) return [];
  const direct = quarterly(u.rows, false, []);
  if (direct.length >= 4 && ttmAt(direct, direct.length - 1) != null) return direct;
  // 누적값(3·6·9·12개월)에서 분기값을 뺀다
  const byStart = new Map<string, Fact[]>();
  for (const r of u.rows) {
    if (!r.start) continue;
    const arr = byStart.get(r.start) ?? [];
    arr.push(r);
    byStart.set(r.start, arr);
  }
  const qs: Quarter[] = [];
  for (const [, arr] of byStart) {
    const m = new Map<string, Fact>();
    for (const r of arr) { const p = m.get(r.end); if (!p || r.filed > p.filed) m.set(r.end, r); }
    const sorted = [...m.values()].sort((a, b) => ms(a.end) - ms(b.end));
    let prevVal = 0, prevEnd = ms(sorted[0]?.start ?? sorted[0]?.end);
    for (const r of sorted) {
      const e = ms(r.end);
      const d = (e - prevEnd) / DAY;
      if (d >= 75 && d <= 105) qs.push({ start: prevEnd, end: e, val: r.val - prevVal, avail: e + 40 * DAY });
      prevVal = r.val; prevEnd = e;
    }
  }
  qs.sort((a, b) => a.end - b.end);
  const out: Quarter[] = [];
  for (const q of qs) { const p = out[out.length - 1]; if (p && Math.abs(p.end - q.end) < 20 * DAY) continue; out.push(q); }
  return out;
}
function lastTTMgeneric(qs: Quarter[]) { return qs.length >= 4 ? ttmAt(qs, qs.length - 1) : null; }

export function perBand(epsQ: Quarter[], monthly: { t: number; c: number }[], price: number, curEps: number | null): PerBand {
  const series: PerPoint[] = [];
  const tenY = Date.now() - 10 * 365 * DAY;
  for (const m of monthly) {
    const tm = m.t * 1000;
    if (tm < tenY) continue;
    let idx = -1;
    for (let i = 0; i < epsQ.length; i++) if (epsQ[i].avail <= tm) idx = i;
    const e = idx >= 0 ? ttmAt(epsQ, idx) : null;
    if (e == null) continue;
    series.push({ t: m.t, price: m.c, eps: e, per: e > 0 ? m.c / e : null });
  }
  // 적자·초고평가 구간(PER 150배 초과)은 평균을 왜곡해서 뺀다
  const vals = series.map((p) => p.per).filter((v): v is number => v != null && v < 150);
  const outliers = series.filter((p) => p.per == null || p.per >= 150).length;
  const n = vals.length;
  const mean = n >= 12 ? vals.reduce((a, b) => a + b, 0) / n : null;
  const sd = mean != null ? Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : null;
  const current = curEps && curEps > 0 ? price / curEps : null;
  const z = current != null && mean != null && sd ? (current - mean) / sd : null;
  const bandPrices = mean != null && sd != null && curEps && curEps > 0
    ? [-2, -1, 0, 1, 2].map((k) => ({ k, price: Math.max(0, curEps * (mean + k * sd)) }))
    : [];
  const years = series.length ? (series[series.length - 1].t - series[0].t) / (365 * 86400) : 0;
  return { series, mean, sd, z, current, years: Math.round(years * 10) / 10, bandPrices, outliers };
}

// 표준편차 위치 → 매수 매력도 (주식의 코드 1·7강: -1σ 아래 적극, +2~3σ 과열)
export function attractiveness(z: number | null): { score: number | null; label: string } {
  if (z == null) return { score: null, label: '계산 불가' };
  const score = Math.max(0, Math.min(100, Math.round(55 - 22 * z)));
  const label = z <= -2 ? '매우 싸다 (-2σ 아래)' : z <= -1 ? '싸다 (-1σ 아래)' : z < 0 ? '평균보다 약간 쌈' : z < 1 ? '평균보다 약간 비쌈' : z < 2 ? '비싸다 (+1σ 위)' : '과열 (+2σ 위)';
  return { score, label };
}
