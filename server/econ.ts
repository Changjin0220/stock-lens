// /api/econ?kind=CPI&date=2027-01-13 → 그 지표의 지난 발표값, 시장 예상치, 어느 쪽으로 쏠렸는지
import { SERIES, watchPoints, NEWS_Q, ffKind, ffKo, ffNum, ffLocalDate, type FfEvent, type SeriesSpec } from '../shared/econ';
import { MACRO_EVENTS } from '../shared/calendar';
import { chart, news } from './sources';

const memo = new Map<string, { at: number; v: any }>();
async function cached<T>(k: string, ms: number, fn: () => Promise<T>): Promise<T> {
  const h = memo.get(k);
  if (h && Date.now() - h.at < ms) return h.v;
  const v = await fn();
  memo.set(k, { at: Date.now(), v });
  return v;
}

// FRED 공개 CSV (키 없이 받는 그래프 내려받기 주소)
async function fred(id: string): Promise<{ date: string; v: number }[]> {
  return cached(`fred:${id}`, 6 * 3600e3, async () => {
    const r = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}`, { headers: { 'User-Agent': 'stock-lens' } });
    if (!r.ok) return [];
    return (await r.text()).trim().split('\n').slice(1).map((l) => l.split(',')).filter(([, v]) => v && v !== '.' && !isNaN(Number(v))).map(([date, v]) => ({ date, v: Number(v) }));
  });
}

function transform(rows: { date: string; v: number }[], s: SeriesSpec) {
  const q = /Q/.test(s.id) && s.id.endsWith('S') && s.tf === 'yoy' ? 4 : 12;
  const out = rows.map((r, i) => {
    if (s.tf === 'level') return { date: r.date, v: r.v };
    if (s.tf === 'diff') return i ? { date: r.date, v: r.v - rows[i - 1].v } : null;
    if (s.tf === 'mom' || s.tf === 'qoq') return i ? { date: r.date, v: (r.v / rows[i - 1].v - 1) * 100 } : null;
    return i >= q ? { date: r.date, v: (r.v / rows[i - q].v - 1) * 100 } : null;
  }).filter(Boolean) as { date: string; v: number }[];
  return out.slice(-13).map((x) => ({ date: x.date, v: Math.round(x.v * 100) / 100 }));
}

let liveFf: FfEvent[] | null = null, liveAt = 0;
async function ffLive(): Promise<FfEvent[]> {
  if (liveFf && Date.now() - liveAt < 3 * 3600e3) return liveFf;
  const r = await fetch('https://nfs.faireconomy.media/ff_calendar_thisweek.xml', { headers: { 'User-Agent': 'Mozilla/5.0 stock-lens' } }).catch(() => null);
  if (!r?.ok) return liveFf ?? [];
  const xml = await r.text();
  const tag = (s: string, t: string) => (s.match(new RegExp(`<${t}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${t}>`))?.[1] ?? '').trim();
  liveFf = [...xml.matchAll(/<event>([\s\S]*?)<\/event>/g)].map(([, e]) => {
    const country = tag(e, 'country'), time = tag(e, 'time');
    return { date: ffLocalDate(tag(e, 'date'), time, country), time, country, title: tag(e, 'title'), impact: tag(e, 'impact'), forecast: tag(e, 'forecast'), previous: tag(e, 'previous') };
  }).filter((e) => e.country === 'USD' && e.impact !== 'Holiday');
  liveAt = Date.now();
  return liveFf;
}

const MCODE = 'FGHJKMNQUVXZ';
async function futures(y: number, m: number) { // m: 1~12, 연방기금 선물 → 그 달 평균 금리
  const c = await chart(`ZQ${MCODE[m - 1]}${String(y).slice(2)}.CBT`, '5d', '1d').catch(() => null);
  return c?.price ? 100 - c.price : null;
}

async function fomcOdds(date: string) {
  const [y, m, d] = date.split('-').map(Number);
  const effr = (await fred('EFFR')).at(-1)?.v ?? null;
  const upper = (await fred('DFEDTARU')).at(-1)?.v ?? null;
  if (effr == null) return null;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const nm = m === 12 ? { y: y + 1, m: 1 } : { y, m: m + 1 };
  const nextHasMeeting = MACRO_EVENTS.some((e) => e.kind === 'FOMC' && e.date.startsWith(`${nm.y}-${String(nm.m).padStart(2, '0')}`));
  let implied: number | null = null, how = '';
  if (d > 15 && !nextHasMeeting) { implied = await futures(nm.y, nm.m); how = `${nm.m}월물`; }
  if (implied == null) {
    const avg = await futures(y, m);
    if (avg == null) return null;
    implied = (avg * days - effr * (d - 1)) / (days - d + 1);
    how = `${m}월물`;
  }
  const change = implied - effr;
  const cut = Math.max(0, Math.min(1, -change / 0.25)), hike = Math.max(0, Math.min(1, change / 0.25));
  return { effr, upper, implied: Math.round(implied * 1000) / 1000, change: Math.round(change * 1000) / 1000, cut, hike, hold: Math.max(0, 1 - cut - hike), how };
}

const LEAN: Record<string, [string, string]> = {
  hot: ['물가가 지난번보다 높게 나올 거라는 예상이에요. 금리 인하 기대가 줄 수 있어 주식엔 부담 쪽이에요.', '물가가 지난번보다 낮아질 거라는 예상이에요. 금리 인하 기대 쪽이라 주식엔 우호적인 편이에요.'],
  strong: ['경기가 지난번보다 강하게 나올 거라는 예상이에요. 실적엔 좋지만 금리 인하는 늦어질 수 있어요.', '경기가 지난번보다 약해질 거라는 예상이에요. 금리 인하 기대는 커지지만 실적 걱정이 생길 수 있어요.'],
  weak: ['실업률이 오를 거라는 예상이에요. 고용이 식는 쪽이라 금리 인하 기대는 커지지만 경기 걱정도 같이 커져요.', '실업률이 내려갈 거라는 예상이에요. 고용이 탄탄한 쪽이라 경기엔 좋지만 금리 인하는 늦어질 수 있어요.'],
};

export async function econ(kind: string, date: string, archive: string | null) {
  const specs = SERIES[kind] ?? [];
  const series = await Promise.all(specs.map(async (s) => {
    const hist = transform(await fred(s.id), s);
    return { label: s.label, unit: s.unit, up: s.up, last: hist.at(-1) ?? null, prev: hist.at(-2) ?? null, hist };
  }));
  const arch: FfEvent[] = archive ? (JSON.parse(archive).events ?? []) : [];
  const live = await ffLive();
  const all = new Map([...arch, ...live].map((e) => [`${e.date}|${e.title}`, e]));
  const day = [...all.values()].filter((e) => e.date === date);
  const consensus = day.filter((e) => ffKind(e.title) === kind).map((e) => ({ ...e, ko: ffKo(e.title) }));
  const others = day.filter((e) => ffKind(e.title) !== kind && e.impact !== 'Low').map((e) => ({ ...e, ko: ffKo(e.title) }));

  let lean: { dir: -1 | 0 | 1; text: string; basis: string; axis?: string } | null = null;
  const fomc = kind === 'FOMC' ? await fomcOdds(date) : null;
  if (fomc) {
    const dir = fomc.cut >= 0.6 ? -1 : fomc.hike >= 0.6 ? 1 : 0;
    lean = { dir, axis: 'rate', basis: `연방기금 선물(${fomc.how})`, text: dir === -1 ? `시장은 인하 쪽으로 쏠려 있어요 (인하 확률 약 ${Math.round(fomc.cut * 100)}%).` : dir === 1 ? `시장은 인상 쪽으로 쏠려 있어요 (인상 확률 약 ${Math.round(fomc.hike * 100)}%).` : `시장은 동결 쪽으로 보고 있어요 (동결 확률 약 ${Math.round(fomc.hold * 100)}%).` };
  } else if (kind === 'BOK' && series[0]?.last && series[1]?.last) {
    const sp = series[1].last.v - series[0].last.v;
    const dir = sp < -0.15 ? -1 : sp > 0.45 ? 1 : 0;
    lean = { dir, axis: 'rate', basis: `CD 3개월 − 콜금리 = ${sp.toFixed(2)}%p (${series[1].last.date.slice(0, 7)} 기준)`, text: dir === -1 ? '3개월 금리가 기준금리보다 낮아요. 시장은 몇 달 안 인하 쪽에 무게를 두고 있어요.' : dir === 1 ? '3개월 금리가 기준금리보다 꽤 높아요. 시장은 인상 쪽 가능성도 보고 있어요.' : '3개월 금리가 기준금리와 비슷한 수준이라 시장은 대체로 동결 쪽으로 보고 있어요.' };
  } else {
    const main = consensus.find((e) => ffNum(e.forecast) != null && ffNum(e.previous) != null && /m\/m|Change|Rate|q\/q/.test(e.title));
    const spec = specs.find((s) => s.up);
    if (main && spec?.up) {
      const f = ffNum(main.forecast)!, p = ffNum(main.previous)!;
      const up = /Unemployment Rate/.test(main.title) ? 'weak' : spec.up;
      const dir = f > p ? 1 : f < p ? -1 : 0;
      lean = { dir, axis: up, basis: `${main.ko}: 예상 ${main.forecast} / 지난번 ${main.previous}`, text: dir === 0 ? '예상치가 지난번과 같아요. 결과가 예상에서 얼마나 벗어나는지가 관건이에요.' : LEAN[up][dir === 1 ? 0 : 1] };
    } else if (spec?.up && series[0]?.hist.length >= 6) {
      const h = series[0].hist.map((x) => x.v);
      const a = (h.at(-1)! + h.at(-2)! + h.at(-3)!) / 3, b = (h.at(-4)! + h.at(-5)! + h.at(-6)!) / 3;
      const dir = Math.abs(a - b) < 0.05 * Math.max(1, Math.abs(b)) ? 0 : a > b ? 1 : -1;
      lean = { dir, axis: spec.up, basis: `${series[0].label} 최근 3번 평균 ${a.toFixed(2)} vs 그전 3번 ${b.toFixed(2)} (예상치 없음, 추세로 판단)`, text: dir === 0 ? '최근 흐름이 비슷해요. 뚜렷하게 쏠린 쪽은 없어요.' : LEAN[spec.up][dir === 1 ? 0 : 1].replace('예상이에요', '흐름이에요').replace('나올 거라는', '나오는').replace('낮아질 거라는', '낮아지는').replace('약해질 거라는', '약해지는').replace('오를 거라는', '오르는').replace('내려갈 거라는', '내려가는') };
    }
  }
  const ev = MACRO_EVENTS.find((e) => e.kind === kind && e.date === date);
  const watch = watchPoints(kind, { last: (i) => series[i]?.last?.v ?? null, fomc, sep: /점도표/.test(ev?.note ?? '') });
  const headlines = NEWS_Q[kind] ? (await news(NEWS_Q[kind], 7, 6, 'ko').catch(() => [])).slice(0, 5) : [];
  return { kind, date, series, consensus, others, fomc, lean, watch, news: headlines, at: new Date().toISOString() };
}
