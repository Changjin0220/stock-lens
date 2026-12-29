// DART 재무제표(전체 계정) 해석. 서버(보고서 받기)와 화면(분기 계산)이 같이 쓴다.
// 분기보고서의 손익은 3개월(cur)과 누적(cum)을 둘 다 주고, 현금흐름은 누적만 준다.
// 4분기는 따로 보고서가 없어서 사업보고서(연간) - 3분기 누적으로 만든다.

export type DRow = { sj: 'BS' | 'IS' | 'CIS' | 'CF' | 'SCE'; id: string; nm: string; cur: number | null; cum: number | null; prev: number | null; prevCum: number | null; ord: number };
export type DReport = { code: string; corp: string; year: number; q: 1 | 2 | 3 | 4; fs: 'CFS' | 'OFS'; rcept: string; filed: string; rows: DRow[] };

export const REPRT: Record<1 | 2 | 3 | 4, string> = { 1: '11013', 2: '11012', 3: '11014', 4: '11011' };
export const Q_LABEL: Record<1 | 2 | 3 | 4, string> = { 1: '1분기', 2: '2분기', 3: '3분기', 4: '4분기' };

const n = (s: unknown): number | null => {
  if (s == null || s === '' || s === '-') return null;
  const v = Number(String(s).replace(/,/g, ''));
  return Number.isFinite(v) ? v : null;
};

// DART 원본 list → 가벼운 행
export function trimRows(list: any[], q: 1 | 2 | 3 | 4): DRow[] {
  return list.map((x) => {
    const sj = x.sj_div as DRow['sj'];
    const flow = sj === 'IS' || sj === 'CIS';
    return {
      sj, id: x.account_id, nm: String(x.account_nm).trim(), ord: Number(x.ord) || 0,
      cur: n(x.thstrm_amount),
      cum: flow ? n(x.thstrm_add_amount) ?? n(x.thstrm_amount) : n(x.thstrm_amount),
      prev: flow && q !== 4 ? n(x.frmtrm_q_amount) ?? n(x.frmtrm_amount) : n(x.frmtrm_amount),
      prevCum: flow && q !== 4 ? n(x.frmtrm_add_amount) ?? n(x.frmtrm_amount) : n(x.frmtrm_amount),
    };
  }).sort((a, b) => a.ord - b.ord);
}

// 계정 찾기: account_id가 우선, 없으면 이름 패턴
type Key = { sj: DRow['sj'][]; ids: string[]; nm?: RegExp };
export const KEYS = {
  revenue: { sj: ['IS', 'CIS'], ids: ['ifrs-full_Revenue'], nm: /^(매출액|영업수익|수익\(매출액\)|매출|매출 및 지분법손익)$/ },
  cogs: { sj: ['IS', 'CIS'], ids: ['ifrs-full_CostOfSales'], nm: /^매출원가$/ },
  gross: { sj: ['IS', 'CIS'], ids: ['ifrs-full_GrossProfit'], nm: /^매출총이익/ },
  sga: { sj: ['IS', 'CIS'], ids: ['dart_TotalSellingGeneralAdministrativeExpenses'], nm: /^판매비와\s*관리비/ },
  op: { sj: ['IS', 'CIS'], ids: ['dart_OperatingIncomeLoss', 'ifrs-full_ProfitLossFromOperatingActivities'], nm: /^영업이익/ },
  pretax: { sj: ['IS', 'CIS'], ids: ['ifrs-full_ProfitLossBeforeTax'], nm: /법인세.*차감전/ },
  net: { sj: ['IS', 'CIS'], ids: ['ifrs-full_ProfitLoss'], nm: /^(당기|분기|반기)?순이익/ },
  netOwner: { sj: ['IS', 'CIS'], ids: ['ifrs-full_ProfitLossAttributableToOwnersOfParent'], nm: /지배기업.*(소유주|주주)/ },
  eps: { sj: ['IS', 'CIS'], ids: ['ifrs-full_BasicEarningsLossPerShare'], nm: /기본주당/ },
  assets: { sj: ['BS'], ids: ['ifrs-full_Assets'], nm: /^자산총계/ },
  liab: { sj: ['BS'], ids: ['ifrs-full_Liabilities'], nm: /^부채총계/ },
  equity: { sj: ['BS'], ids: ['ifrs-full_Equity'], nm: /^자본총계/ },
  curAssets: { sj: ['BS'], ids: ['ifrs-full_CurrentAssets'], nm: /^유동자산/ },
  curLiab: { sj: ['BS'], ids: ['ifrs-full_CurrentLiabilities'], nm: /^유동부채/ },
  inventory: { sj: ['BS'], ids: ['ifrs-full_Inventories'], nm: /^재고자산/ },
  cash: { sj: ['BS'], ids: ['ifrs-full_CashAndCashEquivalents'], nm: /^현금및현금성자산/ },
  cfo: { sj: ['CF'], ids: ['ifrs-full_CashFlowsFromUsedInOperatingActivities'], nm: /영업활동.*현금흐름/ },
  cfi: { sj: ['CF'], ids: ['ifrs-full_CashFlowsFromUsedInInvestingActivities'], nm: /투자활동.*현금흐름/ },
  cff: { sj: ['CF'], ids: ['ifrs-full_CashFlowsFromUsedInFinancingActivities'], nm: /재무활동.*현금흐름/ },
} satisfies Record<string, Key>;
export type KeyName = keyof typeof KEYS;

export function findRow(r: DReport | undefined, k: KeyName): DRow | undefined {
  if (!r) return undefined;
  const key = KEYS[k] as Key;
  for (const sj of key.sj) {
    const rows = r.rows.filter((x) => x.sj === sj);
    const byId = rows.find((x) => key.ids.includes(x.id));
    if (byId) return byId;
    const byNm = key.nm ? rows.find((x) => key.nm!.test(x.nm.replace(/\s+/g, ' '))) : undefined;
    if (byNm) return byNm;
  }
  return undefined;
}

export type ReportMap = Map<string, DReport>; // key `${year}-${q}`
export const rk = (y: number, q: number) => `${y}-${q}`;

const flowKind = (k: KeyName) => (KEYS[k].sj[0] === 'CF' ? 'cf' : KEYS[k].sj[0] === 'BS' ? 'bs' : 'is');

// 3개월 값 (손익·현금흐름), 시점 값 (재무상태)
export function quarterVal(m: ReportMap, y: number, q: 1 | 2 | 3 | 4, k: KeyName): number | null {
  const kind = flowKind(k);
  const r = m.get(rk(y, q));
  const row = findRow(r, k);
  if (kind === 'bs') return row?.cur ?? null;
  if (kind === 'is') {
    if (q !== 4) return row?.cur ?? null;
    const q3 = findRow(m.get(rk(y, 3)), k);
    return row?.cur != null && q3?.cum != null ? row.cur - q3.cum : null;
  }
  // 현금흐름: 누적 차이
  if (row?.cur == null) return null;
  if (q === 1) return row.cur;
  const before = findRow(m.get(rk(y, (q - 1) as 1 | 2 | 3)), k);
  return before?.cur != null ? row.cur - before.cur : null;
}

// 같은 보고서 안의 전년 동기 값 (보고서 하나만 있어도 YoY가 나온다)
export function prevYearVal(m: ReportMap, y: number, q: 1 | 2 | 3 | 4, k: KeyName): number | null {
  const kind = flowKind(k);
  const row = findRow(m.get(rk(y, q)), k);
  if (kind === 'bs') return quarterVal(m, y - 1, q, k) ?? null;
  if (kind === 'is') {
    if (q !== 4) return row?.prev ?? quarterVal(m, y - 1, q, k);
    const q3 = findRow(m.get(rk(y, 3)), k);
    return row?.prev != null && q3?.prevCum != null ? row.prev - q3.prevCum : quarterVal(m, y - 1, 4, k);
  }
  return quarterVal(m, y - 1, q, k);
}

// 표: 손익(3개월 또는 누적) / 재무상태(당기말·전기말) / 현금흐름(누적·전년 누적)
export type TableRow = { nm: string; id: string; cur: number | null; prev: number | null; depth: number; key: boolean };
const KEY_IDS = new Set(Object.values(KEYS).flatMap((k) => k.ids));
export function statement(m: ReportMap, y: number, q: 1 | 2 | 3 | 4, sj: 'IS' | 'BS' | 'CF', mode: 'q' | 'cum' = 'q'): TableRow[] {
  const r = m.get(rk(y, q));
  if (!r) return [];
  let rows = r.rows.filter((x) => x.sj === sj);
  if (sj === 'IS' && !rows.length) rows = r.rows.filter((x) => x.sj === 'CIS');
  const q3 = m.get(rk(y, 3));
  rows = orderRows(rows, sj);
  return rows.map((x) => {
    let cur = x.cur, prev = x.prev;
    if (sj === 'IS') {
      if (mode === 'cum') { cur = x.cum; prev = x.prevCum; }
      else if (q === 4) {
        const b = q3?.rows.find((z) => z.sj === x.sj && z.id === x.id && z.nm === x.nm);
        cur = x.cur != null && b?.cum != null ? x.cur - b.cum : null;
        prev = x.prev != null && b?.prevCum != null ? x.prev - b.prevCum : null;
      }
    }
    const top = HEADER[sj].some((h) => h.test(x.nm)) || (sj === 'IS' && /^영업이익|^매출액|순이익|^매출총이익|차감전/.test(x.nm));
    return { nm: x.nm, id: x.id, cur, prev, depth: top ? 0 : 1, key: KEY_IDS.has(x.id) || top };
  });
}

// DART의 ord는 묶음 안에서 계정코드 순이라 표 순서로 다시 정렬한다
const IS_ORDER: RegExp[] = [/^(매출액|영업수익|수익\(매출액\)|매출)$/, /매출원가|영업비용/, /매출총이익/, /판매비와\s*관리비/, /^영업이익/, /^기타수익/, /^기타비용/, /지분법/, /^금융수익/, /^금융비용/, /.*/, /차감전/, /^법인세비용$/, /^(당기|분기|반기)?순이익/, /지배/, /비지배/, /기본주당/, /희석주당/];
const HEADER: Record<'IS' | 'BS' | 'CF', RegExp[]> = {
  IS: [],
  BS: [/^자산총계/, /^유동자산/, /^비유동자산/, /^부채총계/, /^유동부채/, /^비유동부채/, /^자본총계/, /^부채와자본총계|^부채및자본총계/],
  CF: [/영업활동.*현금흐름$/, /투자활동.*현금흐름$/, /재무활동.*현금흐름$/, /현금및현금성자산의.*(증가|감소)|기말.*현금/],
};
function orderRows(rows: DRow[], sj: 'IS' | 'BS' | 'CF'): DRow[] {
  if (sj === 'IS') {
    const rank = (x: DRow) => { const nm = x.nm.replace(/\s+/g, ' '); const i = IS_ORDER.findIndex((r, k) => k !== 10 && r.test(nm)); return i < 0 ? 10 : i; };
    return [...rows].sort((a, b) => rank(a) - rank(b) || a.ord - b.ord);
  }
  // 머리 계정(자산총계·유동자산…)마다 그 뒤 ord의 계정을 자식으로 묶은 다음, 머리 순서대로 놓는다
  const heads = HEADER[sj];
  const sorted = [...rows].sort((a, b) => a.ord - b.ord);
  const groups = new Map<number, DRow[]>();
  let cur = -1;
  for (const x of sorted) {
    const h = heads.findIndex((r) => r.test(x.nm.replace(/\s+/g, '')) || r.test(x.nm));
    if (h >= 0) cur = h;
    groups.set(cur, [...(groups.get(cur) ?? []), x]);
  }
  return [...groups.keys()].sort((a, b) => (a < 0 ? 99 : a) - (b < 0 ? 99 : b)).flatMap((k) => groups.get(k)!);
}

// 분기 시계열 (차트·PER 밴드용)
export type QPoint = { y: number; q: 1 | 2 | 3 | 4; label: string; end: string; filed: string | null } & Partial<Record<KeyName | 'opMargin' | 'netMargin' | 'grossMargin', number | null>>;
export function quarterSeries(m: ReportMap, keys: KeyName[] = Object.keys(KEYS) as KeyName[]): QPoint[] {
  const ys = [...m.values()].map((r) => r.year);
  if (!ys.length) return [];
  const out: QPoint[] = [];
  for (let y = Math.min(...ys); y <= Math.max(...ys); y++) {
    for (const q of [1, 2, 3, 4] as const) {
      const r = m.get(rk(y, q));
      if (!r) continue;
      const p: QPoint = { y, q, label: `${String(y).slice(2)}.${q}Q`, end: quarterEnd(y, q), filed: r.filed };
      for (const k of keys) p[k] = quarterVal(m, y, q, k);
      if (p.revenue) {
        p.opMargin = p.op != null ? p.op / p.revenue : null;
        p.netMargin = p.net != null ? p.net / p.revenue : null;
        p.grossMargin = p.gross != null ? p.gross / p.revenue : null;
      }
      out.push(p);
    }
  }
  return out;
}

export const quarterEnd = (y: number, q: number) => `${y}-${['03-31', '06-30', '09-30', '12-31'][q - 1]}`;
// 법정 제출기한: 분기·반기 45일, 사업보고서 90일
export const filingDeadline = (y: number, q: number) => {
  const d = new Date(`${quarterEnd(y, q)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + (q === 4 ? 90 : 45));
  return d.toISOString().slice(0, 10);
};

// 지금 시점에 나와 있을 법한 가장 최근 보고서
export function latestAvailable(today = new Date()): { y: number; q: 1 | 2 | 3 | 4 } {
  const t = today.toISOString().slice(0, 10);
  let y = today.getFullYear(), q = 4 as 1 | 2 | 3 | 4;
  for (let i = 0; i < 8; i++) {
    if (filingDeadline(y, q) <= t) return { y, q };
    q = (q === 1 ? 4 : q - 1) as 1 | 2 | 3 | 4;
    if (q === 4) y--;
  }
  return { y: today.getFullYear() - 1, q: 4 };
}
export function lastQuarters(count: number, from = latestAvailable()) {
  const out: { y: number; q: 1 | 2 | 3 | 4 }[] = [];
  let { y, q } = from;
  for (let i = 0; i < count; i++) {
    out.unshift({ y, q });
    q = (q === 1 ? 4 : q - 1) as 1 | 2 | 3 | 4;
    if (q === 4) y--;
  }
  return out;
}

// 영업이익 증감 분해: 영업이익 = 매출 × (1 - 원가율 - 판관비율)
export function opBridge(cur: { revenue: number; cogs: number | null; sga: number | null; op: number }, prev: { revenue: number; cogs: number | null; sga: number | null; op: number }) {
  if (cur.cogs == null || prev.cogs == null || cur.sga == null || prev.sga == null) return null;
  const c0 = prev.cogs / prev.revenue, s0 = prev.sga / prev.revenue;
  const c1 = cur.cogs / cur.revenue, s1 = cur.sga / cur.revenue;
  const volume = (cur.revenue - prev.revenue) * (1 - c0 - s0);
  const cost = -cur.revenue * (c1 - c0);
  const sga = -cur.revenue * (s1 - s0);
  const other = cur.op - prev.op - volume - cost - sga;
  return { prevOp: prev.op, volume, cost, sga, other, curOp: cur.op, c0, c1, s0, s1 };
}

// ---------- PER 밴드용 EPS ----------
// 보고서별 기본주당이익 원자료만 모아 둔 캐시 (public/data/kr-eps.json, 화면에서 받은 보고서도 같은 모양으로 바꿔 쓴다)
export type EpsRaw = Record<string, { cur: number | null; cum: number | null; filed: string } | null>; // key `${y}-${q}`, null = 보고서 없음
export function epsRawFrom(reports: (DReport | null | undefined)[]): EpsRaw {
  const out: EpsRaw = {};
  for (const r of reports) {
    if (!r) continue;
    const row = findRow(r, 'eps');
    out[rk(r.year, r.q)] = { cur: row?.cur ?? null, cum: row?.cum ?? null, filed: r.filed };
  }
  return out;
}
export function epsQuarters(raw: EpsRaw, splits: { date: number; ratio: number }[] = []): { start: number; end: number; val: number; avail: number; derived?: boolean }[] {
  const out: { start: number; end: number; val: number; avail: number; derived?: boolean }[] = [];
  const keys = Object.keys(raw).map((k) => k.split('-').map(Number) as [number, number]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (const [y, q] of keys) {
    const r = raw[rk(y, q)];
    if (!r || r.cur == null) continue;
    let v: number | null = r.cur;
    if (q === 4) { const q3 = raw[rk(y, 3)]; v = q3?.cum != null ? r.cur - q3.cum : null; }
    if (v == null) continue;
    const filedMs = Date.parse(`${r.filed}T12:00:00Z`);
    const factor = splits.filter((s) => s.date * 1000 > filedMs).reduce((a, s) => a * s.ratio, 1);
    const end = Date.parse(`${quarterEnd(y, q)}T00:00:00Z`);
    out.push({ start: end - 90 * 86400000, end, val: v / factor, avail: filedMs, derived: q === 4 });
  }
  return out;
}

// 누적(연초부터) 값과 전년 누적 값
export function cumVal(m: ReportMap, y: number, q: 1 | 2 | 3 | 4, k: KeyName, prev = false): number | null {
  const kind = flowKind(k);
  const row = findRow(m.get(rk(y, q)), k);
  if (!row) return null;
  if (kind === 'bs') return prev ? prevYearVal(m, y, q, k) : row.cur;
  if (kind === 'cf') return prev ? row.prev : row.cur;
  if (q === 4) return prev ? row.prev : row.cur;
  return prev ? row.prevCum : row.cum;
}
