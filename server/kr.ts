// 한국 시장: 네이버 증권(시세 요약·투자지표·수급), DART(공시·재무제표), 야후(일봉).
// DART는 환경변수 DART_API_KEY가 있어야 한다. 없으면 공시·재무 부분만 비어서 나온다.
import corps from '../shared/data/kr-corps.json';
import { cached, chart, pool, news, type Chart } from './sources';
import { quoteSummary } from './market';
import { KR_THEMES, KR_TICKERS } from '../shared/kr-universe';
import { trimRows, REPRT, filingDeadline, latestAvailable, type DReport } from '../shared/dart';
import { sma, ret, lastNum } from '../shared/indicators';
import type { Metrics } from '../shared/fundamentals';
import type { MacroTile } from './macro';

const CORPS = corps as unknown as Record<string, [string, string]>;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const dartKey = () => process.env.DART_API_KEY || '';

async function naver(path: string, ttl = 300): Promise<any> {
  return cached(`nv:${path}`, ttl, async () => {
    const r = await fetch(`https://m.stock.naver.com/${path}`, { headers: { 'User-Agent': UA, Accept: 'application/json', Referer: 'https://m.stock.naver.com/' }, signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error(`naver ${r.status}`);
    return r.json();
  });
}

// "1,054조 6,687억" "5.67배" "-2,039,941" "45.54%" → 숫자
export function krNum(s: unknown): number | null {
  if (s == null) return null;
  const t = String(s).trim();
  if (!t || t === '-' || t === 'N/A') return null;
  if (/[조억]/.test(t)) {
    const jo = t.match(/([\d,.]+)\s*조/), eok = t.match(/([\d,.]+)\s*억/);
    const v = (jo ? Number(jo[1].replace(/,/g, '')) * 1e12 : 0) + (eok ? Number(eok[1].replace(/,/g, '')) * 1e8 : 0);
    return t.startsWith('-') ? -v : v;
  }
  const v = Number(t.replace(/[,%배원+\s]/g, ''));
  return Number.isFinite(v) ? v : null;
}

export const corpOf = (code: string) => CORPS[code] ?? null;

export function krSearch(q: string) {
  const s = q.trim().toLowerCase();
  if (!s) return [];
  const out: { symbol: string; name: string; exchange: string }[] = [];
  for (const [code, [, name]] of Object.entries(CORPS)) {
    const nm = name.toLowerCase();
    if (code.startsWith(s) || nm.includes(s)) out.push({ symbol: code, name, exchange: '' });
  }
  const rank = (x: { symbol: string; name: string }) => (x.name.toLowerCase() === s || x.symbol === s ? 0 : KR_TICKERS.includes(x.symbol) ? 1 : x.name.toLowerCase().startsWith(s) ? 2 : 3);
  return out.sort((a, b) => rank(a) - rank(b) || a.name.length - b.name.length).slice(0, 10);
}

// ---------- 네이버 ----------
export async function krBasic(code: string) {
  const j = await naver(`api/stock/${code}/basic`, 120);
  const ex = j.stockExchangeType?.code === 'KQ' ? 'KQ' : 'KS';
  return { code, name: j.stockName as string, exchange: ex as 'KS' | 'KQ', market: ex === 'KQ' ? '코스닥' : '코스피', yahoo: `${code}.${ex}`, price: krNum(j.closePrice), chgPct: krNum(j.fluctuationsRatio), status: j.marketStatus as string };
}
const yahooSym = async (code: string) => cached(`ysym:${code}`, 86400 * 7, async () => (await krBasic(code)).yahoo);

export async function krIntegration(code: string) {
  const j = await naver(`api/stock/${code}/integration`, 600);
  const info: Record<string, number | null> = {};
  for (const x of j.totalInfos ?? []) info[x.code] = krNum(x.value);
  return {
    info,
    industryCode: j.industryCode ?? null,
    peers: (j.industryCompareInfo ?? []).map((x: any) => ({ code: x.itemCode as string, name: x.stockName as string })).filter((x: any) => x.code !== code),
    consensus: j.consensusInfo ? { target: krNum(j.consensusInfo.priceTargetMean), recomm: krNum(j.consensusInfo.recommMean), at: j.consensusInfo.createDate } : null,
  };
}

type FinRow = { key: string; title: string; consensus: boolean; vals: Record<string, number | null> };
export async function krFinance(code: string, period: 'annual' | 'quarter') {
  const j = await naver(`api/stock/${code}/finance/${period}`, 3600 * 6);
  const titles = (j.financeInfo?.trTitleList ?? []) as { key: string; title: string; isConsensus: string }[];
  const rows: Record<string, FinRow> = {};
  for (const r of j.financeInfo?.rowList ?? []) {
    const vals: Record<string, number | null> = {};
    for (const t of titles) vals[t.key] = krNum(r.columns?.[t.key]?.value);
    rows[r.title] = { key: r.title, title: r.title, consensus: false, vals };
  }
  return { periods: titles.map((t) => ({ key: t.key, title: t.title, consensus: t.isConsensus === 'Y' })), rows };
}

export async function krInvestor(code: string, days = 60) {
  const j = await naver(`api/stock/${code}/trend?pageSize=${days}`, 600);
  return (j as any[]).map((x) => ({
    date: `${x.bizdate.slice(0, 4)}-${x.bizdate.slice(4, 6)}-${x.bizdate.slice(6, 8)}`,
    foreign: krNum(x.foreignerPureBuyQuant) ?? 0, organ: krNum(x.organPureBuyQuant) ?? 0, individual: krNum(x.individualPureBuyQuant) ?? 0,
    foreignRatio: krNum(x.foreignerHoldRatio), close: krNum(x.closePrice) ?? 0,
  })).reverse();
}

// 네이버 지표 → 미국과 같은 Metrics 모양 (비교표를 같이 쓰려고)
export async function krMetrics(code: string, price?: number): Promise<{ metrics: Metrics; consensus: any; naver: Record<string, number | null>; peers: { code: string; name: string }[]; annual: Awaited<ReturnType<typeof krFinance>> | null; quarter: Awaited<ReturnType<typeof krFinance>> | null }> {
  const [ig, an, qt] = await Promise.all([krIntegration(code), krFinance(code, 'annual').catch(() => null), krFinance(code, 'quarter').catch(() => null)]);
  const i = ig.info;
  const p = price ?? (i.lastClosePrice as number);
  const actualQ = qt ? qt.periods.filter((x) => !x.consensus).map((x) => x.key) : [];
  const actualA = an ? an.periods.filter((x) => !x.consensus).map((x) => x.key) : [];
  const qv = (t: string, k?: string): number | null => (k ? qt?.rows[t]?.vals[k] ?? null : null);
  const av = (t: string, k?: string): number | null => (k ? an?.rows[t]?.vals[k] ?? null : null);
  const last4 = actualQ.slice(-4);
  const sum4 = (t: string) => (last4.length === 4 && last4.every((k) => qv(t, k) != null) ? last4.reduce((a, k) => a + (qv(t, k) as number), 0) * 1e8 : null);
  const revTTM = sum4('매출액'), opTTM = sum4('영업이익'), niTTM = sum4('당기순이익');
  const lq = actualQ[actualQ.length - 1], yq = actualQ.length >= 5 ? actualQ[actualQ.length - 5] : undefined;
  const la = actualA[actualA.length - 1];
  const yoy = (t: string) => { const a = qv(t, lq), b = qv(t, yq); return a != null && b != null && b > 0 ? a / b - 1 : null; };
  const lastQEps = qv('EPS', lq);
  const mcap = i.marketValue ?? null;
  const per = i.per ?? null;
  const epsGrowth = yoy('EPS') ?? yoy('당기순이익');
  const m: Metrics = {
    asOf: lq ? `${lq.slice(0, 4)}-${lq.slice(4, 6)}` : null,
    price: p, marketCap: mcap, eps: i.eps ?? null,
    epsAnnualized: lastQEps != null ? lastQEps * 4 : null,
    per, perAnnualized: lastQEps && lastQEps > 0 ? p / (lastQEps * 4) : null,
    pbr: i.pbr ?? null, psr: mcap && revTTM ? mcap / revTTM : null, evEbitda: null,
    peg: per && epsGrowth && epsGrowth > 0 ? per / (epsGrowth * 100) : null,
    roe: (qv('ROE', lq) ?? av('ROE', la)) != null ? (qv('ROE', lq) ?? av('ROE', la))! / 100 : null,
    roa: null, grossMargin: null,
    opMargin: opTTM != null && revTTM ? opTTM / revTTM : (av('영업이익률', la) != null ? av('영업이익률', la)! / 100 : null),
    netMargin: niTTM != null && revTTM ? niTTM / revTTM : (av('순이익률', la) != null ? av('순이익률', la)! / 100 : null),
    debtToEquity: (qv('부채비율', lq) ?? av('부채비율', la)) != null ? (qv('부채비율', lq) ?? av('부채비율', la))! / 100 : null,
    currentRatio: (qv('당좌비율', lq) ?? av('당좌비율', la)) != null ? (qv('당좌비율', lq) ?? av('당좌비율', la))! / 100 : null,
    revGrowth: yoy('매출액'), epsGrowth,
    fcfYield: null, divYield: i.dividendYieldRatio != null ? i.dividendYieldRatio / 100 : null,
    shareholderYield: i.dividendYieldRatio != null ? i.dividendYieldRatio / 100 : null,
    revenueTTM: revTTM, netIncomeTTM: niTTM,
    opGrowth: yoy('영업이익'), fcfMargin: null, netCash: null, interestCoverage: null,
    fwdPer: i.cnsPer != null && i.cnsPer > 0 ? i.cnsPer : null,
  };
  return { metrics: m, consensus: ig.consensus, naver: i, peers: ig.peers, annual: an, quarter: qt };
}

// ---------- DART ----------
async function dartJSON(path: string, timeout = 25000) {
  const key = dartKey();
  if (!key) throw new Error('DART_API_KEY가 설정되지 않았어요');
  const r = await fetch(`https://opendart.fss.or.kr/api/${path}${path.includes('?') ? '&' : '?'}crtfc_key=${key}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(timeout) });
  if (!r.ok) throw new Error(`DART ${r.status}`);
  return r.json();
}

// 재무제표 한 건 (연결 우선, 없으면 별도). 없으면 null.
export async function dartReport(code: string, year: number, q: 1 | 2 | 3 | 4): Promise<DReport | null> {
  const c = corpOf(code);
  if (!c) throw new Error('DART 고유번호를 찾지 못했어요');
  return cached(`dart:${code}:${year}:${q}`, 86400, async () => {
    for (const fs of ['CFS', 'OFS'] as const) {
      const j = await dartJSON(`fnlttSinglAcntAll.json?corp_code=${c[0]}&bsns_year=${year}&reprt_code=${REPRT[q]}&fs_div=${fs}`);
      if (j.status === '000' && j.list?.length) {
        const rcept = String(j.list[0].rcept_no);
        return { code, corp: c[0], year, q, fs, rcept, filed: `${rcept.slice(0, 4)}-${rcept.slice(4, 6)}-${rcept.slice(6, 8)}`, rows: trimRows(j.list, q) };
      }
      if (j.status !== '013') throw new Error(`DART ${j.status} ${j.message}`);
    }
    return null;
  });
}

export type KrFiling = { date: string; title: string; filer: string; url: string; kind: string };
export async function dartList(corp: string | null, days = 120, detail?: string, type?: string): Promise<KrFiling[]> {
  if (!dartKey()) return [];
  const bgn = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10).replace(/-/g, '');
  const q = `list.json?bgn_de=${bgn}&page_count=100${corp ? `&corp_code=${corp}` : ''}${detail ? `&pblntf_detail_ty=${detail}` : ''}${type ? `&pblntf_ty=${type}` : ''}`;
  return cached(`dlist:${q}`, 1800, async () => {
    const j = await dartJSON(q, 15000);
    if (j.status !== '000') return [];
    return (j.list ?? []).map((x: any) => ({
      date: `${x.rcept_dt.slice(0, 4)}-${x.rcept_dt.slice(4, 6)}-${x.rcept_dt.slice(6, 8)}`,
      title: String(x.report_nm).trim(), filer: x.flr_nm, kind: x.corp_cls, corp: x.corp_name, stock: x.stock_code,
      url: `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${x.rcept_no}`,
    }));
  });
}

// ---------- 종목 상세 ----------
export async function krStock(code: string) {
  return cached(`krstock:${code}`, 600, async () => {
    const b = await krBasic(code);
    const idx = b.exchange === 'KQ' ? '^KQ11' : '^KS11';
    const [daily, monthly, bench, mt, inv, filings] = await Promise.all([
      chart(b.yahoo, '5y', '1d'),
      chart(b.yahoo, '10y', '1mo').catch(() => null),
      chart(idx, '5y', '1d').catch(() => null),
      krMetrics(code),
      krInvestor(code, 60).catch(() => []),
      dartList(corpOf(code)?.[0] ?? null, 180).catch(() => []),
    ]);
    // 정기공시·주요사항·거래소공시만 따로 (임원 지분 보고가 많은 대형주는 목록이 그걸로 채워져서)
    const major = (await Promise.all(['A', 'B', 'I'].map((t) => dartList(corpOf(code)?.[0] ?? null, 365, undefined, t).catch(() => [])))).flat().sort((a, b) => b.date.localeCompare(a.date));
    const price = b.price ?? daily.price;
    mt.metrics.price = price;
    const peerRows = await pool(mt.peers.slice(0, 8), 4, async (p) => ({ symbol: p.code, name: p.name, m: (await krMetrics(p.code)).metrics }));
    const last = latestAvailable();
    const periodic = major.find((f) => /분기보고서|반기보고서|사업보고서/.test(f.title));
    return {
      market: 'KR' as const, symbol: code, name: b.name, price, prevClose: daily.prevClose,
      bars: daily.bars, spyBars: bench?.bars ?? [], monthly: (monthly?.bars ?? []).map((x) => ({ t: x.t, c: x.c })), splits: monthly?.splits?.length ? monthly.splits : daily.splits, benchName: b.exchange === 'KQ' ? '코스닥' : '코스피',
      fundamentals: { metrics: mt.metrics, band: null, quarters: [] },
      detail: null, sec: null,
      kr: {
        exchange: b.exchange, marketName: b.market, corp: corpOf(code)?.[0] ?? null, naver: mt.naver, consensus: mt.consensus,
        investor: inv, filings: filings.slice(0, 30), major: major.slice(0, 30), peers: peerRows.filter(Boolean),
        annual: mt.annual, quarter: mt.quarter, dart: !!dartKey(),
      },
      earnings: { date: nextKrEarnings(last, periodic?.date), estimated: true },
      at: new Date().toISOString(),
    };
  });
}

function nextKrEarnings(last: { y: number; q: number }, lastFiled?: string) {
  // 다음 정기보고서 법정 기한. 잠정실적은 보통 이보다 2~4주 먼저 나온다.
  const nq = last.q === 4 ? { y: last.y + 1, q: 1 } : { y: last.y, q: last.q + 1 };
  void lastFiled;
  return filingDeadline(nq.y, nq.q);
}

export async function krQuotes(codes: string[], max = 40) {
  const res = await pool(codes.slice(0, max), 8, async (c) => {
    const ys = await yahooSym(c);
    const q = quoteSummary(await chart(ys, '2y', '1d'));
    return { ...q, symbol: c, name: CORPS[c]?.[1] ?? q.name };
  });
  return res.filter(Boolean);
}

// ---------- 섹터 ----------
const avg = (x: (number | null | undefined)[]) => { const v = x.filter((n): n is number => typeof n === 'number' && Number.isFinite(n)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const pctRank = (vals: number[]) => { const s = [...vals].sort((a, b) => a - b); return vals.map((v) => (s.length > 1 ? (s.indexOf(v) / (s.length - 1)) * 100 : 50)); };

function eqIndex(members: { spark?: number[] }[], bars: Chart[]) {
  // 구성 종목을 시작점 100으로 맞춰 평균 (동일가중 지수)
  const n = Math.min(...bars.map((b) => b.bars.length));
  if (!Number.isFinite(n) || n < 30) return [];
  const out: { t: number; c: number }[] = [];
  const base = bars.map((b) => b.bars[b.bars.length - n].c);
  for (let i = 0; i < n; i++) {
    let s = 0;
    bars.forEach((b, j) => { s += (b.bars[b.bars.length - n + i].c / base[j]) * 100; });
    out.push({ t: bars[0].bars[bars[0].bars.length - n + i].t, c: s / bars.length });
  }
  void members;
  return out;
}

export async function krSectors() {
  return cached('krsectors', 3600, async () => {
    const qs = await krQuotes([...new Set(KR_THEMES.flatMap((t) => t.tickers))], 500);
    const by = new Map(qs.map((q: any) => [q.symbol, q]));
    const nws = await pool(KR_THEMES, 5, (t) => news(t.keywords[0], 7, 100, 'ko'));
    const now = Date.now();
    const rows = KR_THEMES.map((t, i) => {
      const ms = t.tickers.map((c) => by.get(c)).filter(Boolean) as any[];
      const n = nws[i] ?? [];
      const q = { ret1m: avg(ms.map((m) => m.ret1m)), ret3m: avg(ms.map((m) => m.ret3m)), volSurge: avg(ms.map((m) => m.volSurge)), chg1d: avg(ms.map((m) => m.chg1d)) };
      return { t, q, n, recent: n.filter((x) => now - Date.parse(x.date) < 3 * 86400000).length, total: n.length };
    });
    const kospi = await chart('^KS11', '1y', '1d').then(quoteSummary).catch(() => null);
    const newsR = pctRank(rows.map((r) => r.recent + r.total * 0.2));
    const r1m = pctRank(rows.map((r) => r.q.ret1m ?? -1));
    const r3m = pctRank(rows.map((r) => r.q.ret3m ?? -1));
    const vol = pctRank(rows.map((r) => r.q.volSurge ?? 0));
    return rows.map((r, i) => ({
      id: r.t.id, name: r.t.name, etf: `${r.t.tickers.length}종목 동일가중`, macro: r.t.macro,
      heat: Math.round(newsR[i] * 0.35 + r1m[i] * 0.25 + r3m[i] * 0.15 + vol[i] * 0.25),
      parts: { news: Math.round(newsR[i]), mom1m: Math.round(r1m[i]), mom3m: Math.round(r3m[i]), volume: Math.round(vol[i]) },
      newsCount3d: r.recent, newsCount7d: r.total, etfQuote: r.q,
      relToSpy1m: r.q.ret1m != null && kospi?.ret1m != null ? r.q.ret1m - kospi.ret1m : null,
      headlines: r.n.slice(0, 3),
    })).sort((a, b) => b.heat - a.heat);
  });
}

export async function krSectorDetail(id: string) {
  const t = KR_THEMES.find((x) => x.id === id);
  if (!t) throw new Error('없는 섹터');
  const [n1, n2, members, charts] = await Promise.all([
    news(t.keywords[0], 7, 30, 'ko').catch(() => []),
    t.keywords[1] ? news(t.keywords[1], 7, 30, 'ko').catch(() => []) : Promise.resolve([]),
    krQuotes(t.tickers),
    pool(t.tickers, 6, async (c) => chart(await yahooSym(c), '1y', '1d')),
  ]);
  const seen = new Set<string>();
  const merged = [...n1, ...n2].filter((x) => (seen.has(x.title) ? false : (seen.add(x.title), true))).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40);
  const idx = eqIndex(members as any, charts.filter(Boolean) as Chart[]);
  const cl = idx.map((b) => b.c);
  return {
    theme: t, news: merged, members,
    etf: idx.length ? { symbol: '동일가중', ret1m: ret(cl, 21), ret3m: ret(cl, 63), bars: idx } : null,
  };
}

// ---------- 한국 매크로 ----------
const KR_SYMS: { id: string; sym: string; name: string; unit: '%' | 'pt' | '$' | '원' | ''; hint: string }[] = [
  { id: 'kospi', sym: '^KS11', name: '코스피', unit: 'pt', hint: '대형주 중심 한국 시장' },
  { id: 'kosdaq', sym: '^KQ11', name: '코스닥', unit: 'pt', hint: '성장주·중소형주 흐름' },
  { id: 'usdkrw', sym: 'KRW=X', name: '원/달러 환율', unit: '원', hint: '오르면(원화 약세) 외국인 매도 압력' },
  { id: 'sox', sym: '^SOX', name: '필라델피아 반도체', unit: 'pt', hint: '삼성전자·SK하이닉스 방향의 선행 지표' },
  { id: 'spx', sym: '^GSPC', name: 'S&P 500', unit: 'pt', hint: '미국 시장 위험선호' },
  { id: 'tnx', sym: '^TNX', name: '미국 10년물 금리', unit: '%', hint: '글로벌 할인율. 급등하면 성장주 부담' },
  { id: 'vix', sym: '^VIX', name: 'VIX 변동성', unit: 'pt', hint: '글로벌 공포 지표' },
  { id: 'wti', sym: 'CL=F', name: 'WTI 원유', unit: '$', hint: '수입물가·무역수지 부담' },
  { id: 'cny', sym: 'CNY=X', name: '위안/달러', unit: '', hint: '중국 경기·수출 경쟁력' },
];
const KR_BONDS = [
  { id: 'kr3y', code: 'KR3YT=RR', name: '국고채 3년', hint: '한국은행 기준금리 기대를 반영' },
  { id: 'kr10y', code: 'KR10YT=RR', name: '국고채 10년', hint: '장기 성장·물가 기대' },
];

async function bondSeries(code: string) {
  const pages = await Promise.all([1, 2].map((p) => naver(`front-api/marketIndex/prices?category=bond&reutersCode=${encodeURIComponent(code)}&page=${p}&pageSize=60`, 1800).catch(() => null)));
  return pages.flatMap((p) => p?.result ?? []).map((x: any) => krNum(x.closePrice)).filter((v): v is number => v != null).reverse();
}

const clamp = (x: number, a = 0, b = 100) => Math.max(a, Math.min(b, x));
const lin = (x: number, x0: number, x1: number) => clamp(((x - x0) / (x1 - x0)) * 100);

export async function krMacro() {
  return cached('krmacro', 900, async () => {
    const charts = await pool(KR_SYMS, 6, (s) => chart(s.sym, '2y', '1d'));
    const by = new Map<string, number[]>();
    charts.forEach((c, i) => c && by.set(KR_SYMS[i].id, c.bars.map((b) => b.c)));
    const tiles: MacroTile[] = [];
    for (const s of KR_SYMS) {
      const c = by.get(s.id) ?? [];
      if (c.length < 30) continue;
      const isRate = s.unit === '%';
      const v = c[c.length - 1];
      tiles.push({ id: s.id, name: s.name, unit: s.unit === '원' ? 'pt' : s.unit, hint: s.hint, value: v, chg1d: isRate ? v - c[c.length - 2] : v / c[c.length - 2] - 1, chg1m: isRate ? v - c[c.length - 22] : v / c[c.length - 22] - 1, spark: c.slice(-90) });
    }
    const bonds = await pool(KR_BONDS, 2, async (b) => ({ b, c: await bondSeries(b.code) }));
    for (const x of bonds) {
      if (!x || x.c.length < 25) continue;
      const c = x.c, v = c[c.length - 1];
      tiles.splice(3 + bonds.indexOf(x), 0, { id: x.b.id, name: x.b.name, unit: '%', hint: x.b.hint, value: v, chg1d: v - c[c.length - 2], chg1m: v - c[c.length - 22], spark: c.slice(-90) });
    }
    const k3 = bonds.find((x) => x?.b.id === 'kr3y')?.c, k10 = bonds.find((x) => x?.b.id === 'kr10y')?.c;
    if (k3 && k10 && k3.length > 25 && k10.length > 25) {
      const n = Math.min(k3.length, k10.length);
      const sp = k10.slice(-n).map((x, i) => x - k3.slice(-n)[i]);
      const v = sp[sp.length - 1];
      tiles.push({ id: 'krspread', name: '한국 장단기 금리차 (10년-3년)', unit: '%', hint: '좁아지거나 역전되면 경기 둔화 신호', value: v, chg1d: v - sp[sp.length - 2], chg1m: v - sp[sp.length - 22], spark: sp.slice(-90) });
    }
    const ks = by.get('kospi') ?? [], kq = by.get('kosdaq') ?? [], fx = by.get('usdkrw') ?? [], vix = by.get('vix') ?? [], sox = by.get('sox') ?? [];
    if (kq.length > 30 && ks.length > 30) {
      const n = Math.min(kq.length, ks.length);
      const r = kq.slice(-n).map((x, i) => x / ks.slice(-n)[i]);
      const v = r[r.length - 1];
      tiles.push({ id: 'kqks', name: '코스닥/코스피 상대강도', unit: '', hint: '오르면 개인·성장주 위험선호 확대', value: v, chg1d: v / r[r.length - 2] - 1, chg1m: v / r[r.length - 22] - 1, spark: r.slice(-90) });
    }

    // 공포·탐욕 근사 (한국판): 코스피 모멘텀, 고점 근접도, VIX, 환율, 코스닥 상대강도
    const comps: { name: string; score: number; detail: string }[] = [];
    if (ks.length > 260) {
      const mom = ks[ks.length - 1] / lastNum(sma(ks, 125))! - 1;
      comps.push({ name: '주가 모멘텀', score: lin(mom, -0.1, 0.1), detail: `코스피가 125일 평균보다 ${(mom * 100).toFixed(1)}%` });
      const dd = ks[ks.length - 1] / Math.max(...ks.slice(-252)) - 1;
      comps.push({ name: '고점 근접도', score: lin(dd, -0.2, 0), detail: `52주 고점 대비 ${(dd * 100).toFixed(1)}%` });
    }
    if (vix.length > 60) {
      const r = vix[vix.length - 1] / lastNum(sma(vix, 50))!;
      comps.push({ name: '글로벌 변동성', score: 100 - lin(r, 0.75, 1.35), detail: `VIX가 50일 평균의 ${(r * 100).toFixed(0)}%` });
    }
    if (fx.length > 21) {
      const d = ret(fx, 20)!;
      comps.push({ name: '원화 흐름', score: 100 - lin(d, -0.03, 0.03), detail: `원/달러 20일 ${(d * 100).toFixed(1)}% (원화 ${d > 0 ? '약세' : '강세'})` });
    }
    if (kq.length > 21 && ks.length > 21) {
      const d = ret(kq, 20)! - ret(ks, 20)!;
      comps.push({ name: '위험선호 (코스닥)', score: lin(d, -0.06, 0.06), detail: `코스닥-코스피 20일 수익 차 ${(d * 100).toFixed(1)}%p` });
    }
    const fg = comps.length ? Math.round(comps.reduce((a, c) => a + c.score, 0) / comps.length) : null;
    const fgLabel = fg == null ? '-' : fg < 25 ? '극단적 공포' : fg < 45 ? '공포' : fg <= 55 ? '중립' : fg <= 75 ? '탐욕' : '극단적 탐욕';
    let vixPct: number | null = null;
    if (vix.length > 252) { const y = vix.slice(-252); const lo = Math.min(...y), hi = Math.max(...y); vixPct = (vix[vix.length - 1] - lo) / (hi - lo); }
    const buyTiming = { fearOk: fg != null && fg <= 30, vixOk: vixPct != null && (vixPct >= 0.85 || vix[vix.length - 1] >= 30), vixPct };

    const reasons: { text: string; sign: 1 | 0 | -1 }[] = [];
    let score = 0;
    const push = (s: number, text: string) => { score += s; reasons.push({ sign: s as 1 | 0 | -1, text }); };
    if (ks.length > 220) {
      const m200 = sma(ks, 200), up = ks[ks.length - 1] > lastNum(m200)!, rising = lastNum(m200)! > (m200[m200.length - 21] as number);
      push(up && rising ? 1 : !up && !rising ? -1 : 0, up ? `코스피가 200일선 위${rising ? ', 200일선도 상승 중' : ', 다만 200일선은 꺾임'}` : `코스피가 200일선 아래${rising ? '' : ', 200일선도 하락 중'}`);
    }
    if (fx.length > 22) { const d = fx[fx.length - 1] / fx[fx.length - 22] - 1; push(d > 0.02 ? -1 : d < -0.02 ? 1 : 0, `원/달러 한 달 ${(d * 100).toFixed(1)}% ${d > 0.02 ? '원화 약세, 외국인 이탈 위험' : d < -0.02 ? '원화 강세, 외국인 유입에 우호' : '안정'}`); }
    if (vix.length) { const v = vix[vix.length - 1]; push(v < 18 ? 1 : v > 26 ? -1 : 0, `VIX ${v.toFixed(1)}: ${v < 18 ? '글로벌 변동성 낮음' : v > 26 ? '글로벌 변동성 높음' : '보통 수준'}`); }
    if (sox.length > 22) { const d = sox[sox.length - 1] / sox[sox.length - 22] - 1; push(d > 0.05 ? 1 : d < -0.07 ? -1 : 0, `미국 반도체지수 한 달 ${(d * 100).toFixed(1)}% ${d > 0.05 ? '강세, 한국 반도체 수출주에 우호' : d < -0.07 ? '약세, 대형 반도체주 부담' : ''}`.trim()); }
    const kqT = tiles.find((t) => t.id === 'kqks');
    if (kqT?.chg1m != null) push(kqT.chg1m > 0.03 ? 1 : kqT.chg1m < -0.04 ? -1 : 0, kqT.chg1m > 0.03 ? '코스닥이 코스피보다 강함, 위험선호 확산' : kqT.chg1m < -0.04 ? '코스닥 약세, 대형주 쏠림' : '코스닥·코스피 비슷한 흐름');
    const flow = await naver('api/index/KOSPI/trend', 600).catch(() => null);
    const regime = score >= 2 ? { key: 'risk-on', label: '위험 선호 장세' } : score <= -2 ? { key: 'risk-off', label: '위험 회피 장세' } : { key: 'neutral', label: '중립 장세' };
    return {
      at: new Date().toISOString(), market: 'KR', tiles, fearGreed: { score: fg, label: fgLabel, comps }, buyTiming, regime: { ...regime, score, reasons },
      investorToday: flow ? { date: flow.bizdate, individual: krNum(flow.personalValue), foreign: krNum(flow.foreignValue), institution: krNum(flow.institutionalValue), unit: '억원' } : null,
    };
  });
}

// 공모 준비 중인 회사 (증권신고서 지분증권)
export async function krIpos() {
  const rows = await dartList(null, 60, 'C001').catch(() => []);
  return rows.filter((r) => /증권신고서|투자설명서/.test(r.title) && !/철회/.test(r.title));
}
