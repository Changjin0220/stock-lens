import { useEffect, useState, useSyncExternalStore } from 'react';

// ---------- 데이터 가져오기 ----------
const memo = new Map<string, Promise<any>>();
export function api<T = any>(path: string, fresh = false): Promise<T> {
  if (!fresh && memo.has(path)) return memo.get(path)!;
  // 매일 갱신되는 비교 데이터(/data/*.json)는 먼저 /api/data(저장소 data 브랜치)에서 받고, 안 되면 배포에 들어 있는 사본을 쓴다
  const get = path.startsWith('/data/')
    ? fetch('/api' + path).then((r) => (r.ok ? r : fetch(path)), () => fetch(path))
    : fetch(path);
  const p = get.then(async (r) => {
    const j = await r.json().catch(() => ({ error: `응답을 읽지 못했어요 (${r.status})` }));
    if (!r.ok || j?.error) throw new Error(j?.error || `요청 실패 (${r.status})`);
    return j as T;
  });
  memo.set(path, p);
  p.catch(() => memo.delete(path));
  return p;
}

export function useApi<T = any>(path: string | null) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: !!path });
  useEffect(() => {
    if (!path) return;
    let alive = true;
    setState({ data: null, error: null, loading: true });
    api<T>(path).then((d) => alive && setState({ data: d, error: null, loading: false }), (e) => alive && setState({ data: null, error: e.message, loading: false }));
    return () => { alive = false; };
  }, [path]);
  return state;
}

// ---------- 저장 (워치리스트·AI 의견) ----------
type Listener = () => void;
const listeners = new Set<Listener>();
const read = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? '') as T; } catch { return d; } };
const write = (k: string, v: unknown) => { localStorage.setItem(k, JSON.stringify(v)); snap.clear(); listeners.forEach((l) => l()); };
const snap = new Map<string, unknown>();
function useStored<T>(k: string, d: T): T {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => { if (!snap.has(k)) snap.set(k, read(k, d)); return snap.get(k) as T; },
  );
}

export type WatchItem = { symbol: string; name: string; addedAt: string; addedPrice: number; last?: { grade: string; verdict?: string; score: number; z: number | null; at: string } };
export const useWatchlist = () => useStored<WatchItem[]>('sl.watch', []);
export const watch = {
  has: (s: string) => read<WatchItem[]>('sl.watch', []).some((w) => w.symbol === s),
  toggle(item: Omit<WatchItem, 'addedAt'>) {
    const list = read<WatchItem[]>('sl.watch', []);
    write('sl.watch', list.some((w) => w.symbol === item.symbol) ? list.filter((w) => w.symbol !== item.symbol) : [...list, { ...item, addedAt: new Date().toISOString() }]);
  },
  remember(symbol: string, last: WatchItem['last']) {
    const list = read<WatchItem[]>('sl.watch', []);
    if (!list.some((w) => w.symbol === symbol)) return;
    write('sl.watch', list.map((w) => (w.symbol === symbol ? { ...w, last } : w)));
  },
};

export type AiNote = { engine: string; text: string; at: string };
export const useAiNotes = (sym: string) => useStored<AiNote[]>(`sl.ai.${sym}`, []);
export const saveAiNote = (sym: string, n: AiNote) => write(`sl.ai.${sym}`, [n, ...read<AiNote[]>(`sl.ai.${sym}`, [])].slice(0, 5));
export const bridgeUrl = () => localStorage.getItem('sl.bridge') || 'http://127.0.0.1:8787';

// ---------- 라우팅 (#/stock/NVDA) ----------
export function useHash() {
  const [h, setH] = useState(location.hash.slice(1) || '/');
  useEffect(() => {
    const f = () => { setH(location.hash.slice(1) || '/'); window.scrollTo(0, 0); };
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return h;
}
export const go = (path: string) => (location.hash = path);

// ---------- 숫자 표시 ----------
export const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export const pct = (v: number | null | undefined, d = 1, sign = true) => (isNum(v) ? `${sign && v > 0 ? '+' : ''}${(v * 100).toFixed(d)}%` : '–');
export const num = (v: number | null | undefined, d = 2) => (isNum(v) ? v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '–');
export const mult = (v: number | null | undefined, d = 1) => (isNum(v) ? `${v.toFixed(d)}배` : '–');
export function money(v: number | null | undefined) {
  if (!isNum(v)) return '–';
  const a = Math.abs(v);
  if (a >= 1e12) return `$${(v / 1e12).toFixed(2)}조`;
  if (a >= 1e9) return `$${(v / 1e9).toFixed(1)}B`;
  if (a >= 1e6) return `$${(v / 1e6).toFixed(0)}M`;
  return `$${v.toFixed(0)}`;
}
export const signClass = (v: number | null | undefined) => (isNum(v) ? (v > 0 ? 'up' : v < 0 ? 'down' : '') : '');
export const ago = (iso: string) => {
  const m = (Date.now() - Date.parse(iso)) / 60000;
  if (m < 60) return `${Math.max(1, Math.round(m))}분 전`;
  if (m < 1440) return `${Math.round(m / 60)}시간 전`;
  return `${Math.round(m / 1440)}일 전`;
};
export const kDate = (iso: string) => { const d = new Date(iso + (iso.length === 10 ? 'T12:00:00' : '')); return `${d.getMonth() + 1}월 ${d.getDate()}일`; };
export const median = (x: number[]) => { const s = x.filter(isNum).sort((a, b) => a - b); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// ---------- 시장 전환 (미국/한국) ----------
export type Market = 'US' | 'KR';
export const useMarket = () => useStored<Market>('sl.mkt', 'US');
export const setMarket = (m: Market) => write('sl.mkt', m);
export const isKrCode = (s: string) => /^\d{5}[0-9A-Z]$/.test(s);
export const marketOf = (s: string): Market => (isKrCode(s) ? 'KR' : 'US');

// 원화 금액: 1조 2,345억 / 3,456억 / 12만
export function won(v: number | null | undefined) {
  if (!isNum(v)) return '–';
  const a = Math.abs(v), s = v < 0 ? '-' : '';
  if (a >= 1e12) { const jo = Math.floor(a / 1e12), eok = Math.round((a % 1e12) / 1e8); return `${s}${jo.toLocaleString()}조${eok ? ` ${eok.toLocaleString()}억` : ''}`; }
  if (a >= 1e8) return `${s}${Math.round(a / 1e8).toLocaleString()}억`;
  if (a >= 1e4) return `${s}${Math.round(a / 1e4).toLocaleString()}만`;
  return `${s}${Math.round(a).toLocaleString()}`;
}
// 시장에 맞는 가격·금액 표시
export const price = (v: number | null | undefined, m: Market, d = 2) => (!isNum(v) ? '–' : m === 'KR' ? `${Math.round(v).toLocaleString('ko-KR')}원` : `$${num(v, d)}`);
export const amount = (v: number | null | undefined, m: Market) => (m === 'KR' ? (isNum(v) ? `${won(v)}원` : '–') : money(v));

// 발굴 기록: 발굴 화면에서 찾은 후보를 날짜·가격과 함께 저장하고, 나중에 지수 대비 수익을 본다 (이 기기에만 저장)
export type PickLog = { id: string; at: string; market: Market; rule: string; bench: { symbol: string; price: number | null }; picks: { symbol: string; name: string; price: number }[] };
export const usePickLogs = () => useStored<PickLog[]>('sl.picks', []);
export const pickLogs = {
  add(l: PickLog) { write('sl.picks', [l, ...read<PickLog[]>('sl.picks', [])].slice(0, 60)); },
  remove(id: string) { write('sl.picks', read<PickLog[]>('sl.picks', []).filter((x) => x.id !== id)); },
};

// 예전에는 시장 AI 의견을 날짜 없이 한 곳(sl.ai.MARKET-US)에 모았다. 받은 날짜별 칸으로 한 번 나눠 옮긴다.
export function splitMarketNotes() {
  for (const mk of ['US', 'KR']) {
    const k = `sl.ai.MARKET-${mk}`;
    const old = read<AiNote[]>(k, []);
    if (!old.length) continue;
    for (const n of old) {
      const d = new Date(n.at).toLocaleDateString('en-CA');
      const dk = `sl.ai.MARKET-${mk}-${d}`;
      const cur = read<AiNote[]>(dk, []);
      if (!cur.some((x) => x.at === n.at)) localStorage.setItem(dk, JSON.stringify([...cur, n].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5)));
    }
    localStorage.removeItem(k);
  }
}
