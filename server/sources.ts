// 외부 데이터 출처: 야후(시세), SEC(재무·공시), 구글 뉴스(RSS). 키 없이 동작한다.
import type { Bar } from '../shared/indicators';
import type { Split } from '../shared/fundamentals';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
// SEC는 연락처가 담긴 User-Agent를 요구한다. 배포할 때 환경변수 SEC_USER_AGENT에 본인 이메일을 넣어 주세요.
const SEC_UA = () => process.env.SEC_USER_AGENT || 'StockLens/1.0 personal research tool';

type Entry = { exp: number; val: unknown };
const mem = new Map<string, Entry>();
export async function cached<T>(key: string, ttlSec: number, fn: () => Promise<T>): Promise<T> {
  const e = mem.get(key);
  if (e && e.exp > Date.now()) return e.val as T;
  const val = await fn();
  mem.set(key, { exp: Date.now() + ttlSec * 1000, val });
  if (mem.size > 400) mem.delete(mem.keys().next().value as string);
  return val;
}

async function getJSON(url: string, headers: Record<string, string> = {}, timeout = 12000) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json', ...headers }, signal: AbortSignal.timeout(timeout) });
  if (!r.ok) throw new Error(`${new URL(url).host} ${r.status}`);
  return r.json();
}

// ---------- 야후 시세 ----------
export type Chart = { symbol: string; name: string; currency: string; price: number; prevClose: number; bars: Bar[]; splits: Split[] };
export async function chart(symbol: string, range = '2y', interval = '1d'): Promise<Chart> {
  return cached(`chart:${symbol}:${range}:${interval}`, interval === '1d' ? 300 : 3600, async () => {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}&events=split&includeAdjustedClose=false`;
    const j = await getJSON(url);
    const r = j?.chart?.result?.[0];
    if (!r) throw new Error(`시세 없음: ${symbol}`);
    const q = r.indicators?.quote?.[0] ?? {};
    const ts: number[] = r.timestamp ?? [];
    const bars: Bar[] = [];
    ts.forEach((t, i) => {
      const c = q.close?.[i];
      if (c == null || q.open?.[i] == null) return;
      bars.push({ t, o: q.open[i], h: q.high[i] ?? c, l: q.low[i] ?? c, c, v: q.volume?.[i] ?? 0 });
    });
    const splits: Split[] = Object.values(r.events?.splits ?? {}).map((s: any) => ({ date: s.date, ratio: s.numerator / s.denominator }));
    const m = r.meta ?? {};
    return {
      symbol: m.symbol ?? symbol,
      name: m.longName ?? m.shortName ?? symbol,
      currency: m.currency ?? 'USD',
      price: m.regularMarketPrice ?? bars[bars.length - 1]?.c,
      prevClose: interval === '1d' && bars.length > 1 ? bars[bars.length - 2].c : m.previousClose ?? m.chartPreviousClose,
      bars, splits,
    };
  });
}

export async function search(q: string) {
  return cached(`search:${q}`, 3600, async () => {
    const j = await getJSON(`https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&newsCount=0&lang=en-US`);
    return (j.quotes ?? [])
      .filter((x: any) => x.quoteType === 'EQUITY' && !String(x.symbol).includes('.'))
      .map((x: any) => ({ symbol: x.symbol, name: x.longname ?? x.shortname, exchange: x.exchDisp, sector: x.sector, industry: x.industry }));
  });
}

// 야후 상세(애널리스트 목표가·기관 보유율·공매도). 쿠키+crumb가 필요하고 서버 IP에 따라 막힐 수 있어 실패해도 넘어간다.
let crumbState: { cookie: string; crumb: string; exp: number } | null = null;
async function crumb() {
  if (crumbState && crumbState.exp > Date.now()) return crumbState;
  const r = await fetch('https://fc.yahoo.com/', { headers: { 'User-Agent': UA }, redirect: 'manual', signal: AbortSignal.timeout(5000) });
  const cookie = (r.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');
  const c = await fetch('https://query2.finance.yahoo.com/v1/test/getcrumb', { headers: { 'User-Agent': UA, Cookie: cookie }, signal: AbortSignal.timeout(5000) });
  const text = await c.text();
  if (!c.ok || !text || text.includes('<') || text.length > 30) throw new Error('crumb 실패');
  crumbState = { cookie, crumb: text, exp: Date.now() + 3600_000 };
  return crumbState;
}
export async function yahooDetail(symbol: string) {
  try {
    return await cached(`detail:${symbol}`, 3600, async () => {
      const { cookie, crumb: cr } = await crumb();
      const mods = 'financialData,defaultKeyStatistics,majorHoldersBreakdown,calendarEvents,earningsTrend,recommendationTrend,assetProfile,summaryDetail';
      const j = await getJSON(`https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(symbol)}?modules=${mods}&crumb=${encodeURIComponent(cr)}`, { Cookie: cookie }, 7000);
      const r = j?.quoteSummary?.result?.[0];
      if (!r) throw new Error('quoteSummary 없음');
      const raw = (o: any) => (o && typeof o === 'object' ? o.raw ?? null : o ?? null);
      const fd = r.financialData ?? {}, ks = r.defaultKeyStatistics ?? {}, mh = r.majorHoldersBreakdown ?? {}, sd = r.summaryDetail ?? {};
      const trend = (r.earningsTrend?.trend ?? []).map((t: any) => ({ period: t.period, growth: raw(t.growth), epsAvg: raw(t.earningsEstimate?.avg), up30: raw(t.epsRevisions?.upLast30days), down30: raw(t.epsRevisions?.downLast30days) }));
      const rec = r.recommendationTrend?.trend?.[0];
      const ed = r.calendarEvents?.earnings?.earningsDate?.[0];
      return {
        targetMean: raw(fd.targetMeanPrice), targetHigh: raw(fd.targetHighPrice), targetLow: raw(fd.targetLowPrice),
        analysts: raw(fd.numberOfAnalystOpinions), recKey: fd.recommendationKey ?? null,
        forwardPE: raw(sd.forwardPE) ?? raw(ks.forwardPE), forwardEps: raw(ks.forwardEps),
        instPct: raw(mh.institutionsPercentHeld), insiderPct: raw(mh.insidersPercentHeld),
        shortPctFloat: raw(ks.shortPercentOfFloat), shortRatio: raw(ks.shortRatio),
        nextEarnings: ed ? new Date(raw(ed) * 1000).toISOString().slice(0, 10) : null,
        trend, rec: rec ? { strongBuy: rec.strongBuy, buy: rec.buy, hold: rec.hold, sell: rec.sell, strongSell: rec.strongSell } : null,
        sector: r.assetProfile?.sector ?? null, industry: r.assetProfile?.industry ?? null, summary: r.assetProfile?.longBusinessSummary ?? null,
      };
    });
  } catch {
    crumbState = null; // 실패는 캐시하지 않고 다음 요청 때 다시 시도
    return null;
  }
}

// ---------- SEC ----------
let tickerMap: Promise<Map<string, { cik: number; title: string }>> | null = null;
export function cikMap() {
  if (!tickerMap) {
    tickerMap = getJSON('https://www.sec.gov/files/company_tickers.json', { 'User-Agent': SEC_UA() }).then((j) => {
      const m = new Map<string, { cik: number; title: string }>();
      for (const v of Object.values(j) as any[]) m.set(String(v.ticker).toUpperCase().replace('.', '-'), { cik: v.cik_str, title: v.title });
      return m;
    }).catch((e) => { tickerMap = null; throw e; });
  }
  return tickerMap;
}
const pad = (cik: number) => String(cik).padStart(10, '0');

export async function companyFacts(symbol: string) {
  const m = await cikMap();
  const c = m.get(symbol.toUpperCase());
  if (!c) return null;
  return cached(`facts:${c.cik}`, 6 * 3600, () => getJSON(`https://data.sec.gov/api/xbrl/companyfacts/CIK${pad(c.cik)}.json`, { 'User-Agent': SEC_UA() }, 20000));
}

export type Filing = { form: string; date: string; desc: string; url: string; items?: string };
export async function submissions(symbol: string) {
  const m = await cikMap();
  const c = m.get(symbol.toUpperCase());
  if (!c) return null;
  return cached(`subs:${c.cik}`, 3600, async () => {
    const j = await getJSON(`https://data.sec.gov/submissions/CIK${pad(c.cik)}.json`, { 'User-Agent': SEC_UA() });
    const r = j.filings?.recent ?? {};
    const all: Filing[] = (r.form ?? []).map((form: string, i: number) => ({
      form, date: r.filingDate[i],
      desc: r.primaryDocDescription?.[i] || form,
      items: r.items?.[i] || undefined,
      url: `https://www.sec.gov/Archives/edgar/data/${c.cik}/${String(r.accessionNumber[i]).replace(/-/g, '')}/${r.primaryDocument[i]}`,
    }));
    const ninety = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
    const form4 = all.filter((f) => f.form === '4' && f.date >= ninety).length;
    const periodic = all.filter((f) => f.form === '10-Q' || f.form === '10-K').slice(0, 4);
    // 다음 실적 발표 추정: 최근 10-Q/10-K 제출일 + 약 91일 (야후·Finnhub 일정이 없을 때만 사용)
    let nextEarningsEst: string | null = null;
    if (periodic[0]) {
      let d = Date.parse(periodic[0].date) + 91 * 86400000;
      while (d < Date.now()) d += 91 * 86400000;
      nextEarningsEst = new Date(d).toISOString().slice(0, 10);
    }
    const important = all.filter((f) => ['8-K', '10-Q', '10-K', 'S-1', 'S-3', 'DEF 14A', '13D', 'SC 13D', 'SC 13G', 'SC 13G/A', '6-K', '20-F'].includes(f.form)).slice(0, 15);
    return { name: j.name as string, sic: j.sic as string, sicDesc: j.sicDescription as string, filings: important, form4Count90d: form4, nextEarningsEst };
  });
}

// ---------- 뉴스 ----------
export type News = { title: string; link: string; source: string; date: string };
export async function news(query: string, days = 7, limit = 30, lang: 'en' | 'ko' = 'en'): Promise<News[]> {
  return cached(`news:${lang}:${query}:${days}`, 1800, async () => {
    const loc = lang === 'ko' ? 'hl=ko&gl=KR&ceid=KR:ko' : 'hl=en-US&gl=US&ceid=US:en';
    const url = `https://news.google.com/rss/search?q=${encodeURIComponent(`${query} when:${days}d`)}&${loc}`;
    let r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10000) });
    if (!r.ok) { await new Promise((ok) => setTimeout(ok, 1200)); r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10000) }); }
    if (!r.ok) throw new Error(`news ${r.status}`);
    const xml = await r.text();
    const items = xml.split('<item>').slice(1);
    const dec = (s: string) => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
    const tag = (s: string, t: string) => { const m = s.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)); return m ? dec(m[1]) : ''; };
    return items.slice(0, limit).map((it) => {
      const source = tag(it, 'source');
      let title = tag(it, 'title');
      if (source && title.endsWith(' - ' + source)) title = title.slice(0, -(source.length + 3));
      return { title, link: tag(it, 'link'), source, date: new Date(tag(it, 'pubDate')).toISOString() };
    }).filter((x, i, arr) => arr.findIndex((y) => y.title === x.title) === i).sort((a, b) => b.date.localeCompare(a.date));
  });
}

// ---------- 선택: Finnhub (키가 있으면 실적 발표 일정을 더 정확히) ----------
export async function finnhubEarnings(symbols: string[]) {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) return null;
  const from = new Date().toISOString().slice(0, 10);
  const to = new Date(Date.now() + 120 * 86400000).toISOString().slice(0, 10);
  return cached(`fh:${from}`, 6 * 3600, async () => {
    const j = await getJSON(`https://finnhub.io/api/v1/calendar/earnings?from=${from}&to=${to}&token=${key}`);
    return (j.earningsCalendar ?? []) as { symbol: string; date: string; hour: string; epsEstimate: number | null }[];
  }).then((rows) => rows.filter((r) => symbols.includes(r.symbol))).catch(() => null);
}

// 미국 상장 예정 (Finnhub 키가 있을 때만)
export async function finnhubIpos() {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) return null;
  const from = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const to = new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10);
  return cached(`fhipo:${from}`, 6 * 3600, async () => {
    const j = await getJSON(`https://finnhub.io/api/v1/calendar/ipo?from=${from}&to=${to}&token=${key}`);
    return (j.ipoCalendar ?? []) as { symbol: string; name: string; date: string; exchange: string; price: string; status: string }[];
  }).catch(() => null);
}

// FRED 시계열 (FRED_API_KEY가 있을 때만). 최근 관측치를 오래된 순으로.
export async function fred(series: string, limit = 400) {
  const key = process.env.FRED_API_KEY;
  if (!key) return null;
  return cached(`fred:${series}`, 6 * 3600, async () => {
    const j = await getJSON(`https://api.stlouisfed.org/fred/series/observations?series_id=${series}&api_key=${key}&file_type=json&sort_order=desc&limit=${limit}`);
    return (j.observations ?? []).map((o: any) => ({ date: o.date as string, v: Number(o.value) })).filter((o: any) => Number.isFinite(o.v)).reverse() as { date: string; v: number }[];
  }).catch(() => null);
}

export async function pool<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<(R | null)[]> {
  const out: (R | null)[] = new Array(items.length).fill(null);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) {
      const k = i++;
      try { out[k] = await fn(items[k]); } catch { out[k] = null; }
    }
  }));
  return out;
}
