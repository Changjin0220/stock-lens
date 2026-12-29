// 한국 종목 화면용: DART 보고서를 분기별로 받아 모으고, PER 밴드를 만든다.
import { useEffect, useMemo, useState } from 'react';
import { api } from './lib';
import { rk, epsRawFrom, epsQuarters, lastQuarters, type DReport, type ReportMap, type EpsRaw } from '../shared/dart';
import { perBand, ttmAt, type PerBand } from '../shared/fundamentals';

type Q = { y: number; q: 1 | 2 | 3 | 4 };

// 보고서 하나에 5~10초 걸려서, 브라우저가 분기별로 따로 동시에 요청한다 (서버·CDN이 분기별로 캐시)
export function useDartReports(code: string, quarters: Q[], enabled = true) {
  const keyList = quarters.map((x) => rk(x.y, x.q)).join(',');
  const [state, setState] = useState<{ map: ReportMap; done: number; total: number; errors: string[] }>({ map: new Map(), done: 0, total: quarters.length, errors: [] });
  useEffect(() => {
    if (!enabled || !code || !quarters.length) return;
    let alive = true;
    const map: ReportMap = new Map();
    let done = 0;
    const errors: string[] = [];
    setState({ map: new Map(), done: 0, total: quarters.length, errors: [] });
    const queue = [...quarters].reverse(); // 최근 분기부터
    const worker = async () => {
      while (queue.length && alive) {
        const x = queue.shift()!;
        const path = `/api/dart/${code}/${x.y}/${x.q}`;
        try {
          // DART가 느려 시간 초과가 나면 한 번 더 시도
          const r = await api<DReport | { missing: true }>(path).catch(() => api<DReport | { missing: true }>(path));
          if (!('missing' in r)) map.set(rk(x.y, x.q), r);
        } catch (e) { errors.push((e as Error).message); }
        done++;
        if (alive) setState({ map: new Map(map), done, total: quarters.length, errors: [...errors] });
      }
    };
    Promise.all(Array.from({ length: 8 }, worker));
    return () => { alive = false; };
  }, [code, keyList, enabled]);
  return state;
}

let epsCache: Promise<Record<string, EpsRaw>> | null = null;
const loadEpsCache = (): Promise<Record<string, EpsRaw>> => (epsCache ??= fetch("/data/kr-eps.json").then((r) => (r.ok ? r.json() : {})).catch(() => ({})));

// PER 밴드: 미리 만든 EPS 캐시가 있으면 바로, 없으면 DART에서 24개 분기를 받아 계산
export function useKrBand(code: string, monthly: { t: number; c: number }[] | undefined, price: number | undefined, splits: { date: number; ratio: number }[] = []) {
  const [cached, setCached] = useState<EpsRaw | null | undefined>(undefined);
  useEffect(() => { loadEpsCache().then((c) => setCached(c[code] && Object.keys(c[code]).length >= 8 ? c[code] : null)); }, [code]);
  const quarters = useMemo(() => lastQuarters(24), []);
  const live = useDartReports(code, quarters, cached === null && !!monthly);
  const raw: EpsRaw | null = cached ?? (live.done === live.total && live.total ? epsRawFrom([...live.map.values()]) : null);
  const band: PerBand | null = useMemo(() => {
    if (!raw || !monthly?.length || !price) return null;
    const eq = epsQuarters(raw, splits);
    if (eq.length < 4) return null;
    const ttm = ttmAt(eq, eq.length - 1);
    return perBand(eq, monthly, price, ttm);
  }, [raw, monthly, price, splits]);
  return { band, loading: cached === undefined || (cached === null && live.done < live.total), progress: cached ? 1 : live.total ? live.done / live.total : 0, source: cached ? '미리 받아 둔 DART EPS' : 'DART 분기보고서', ttmEps: band ? (band.current && price ? price / band.current : null) : null };
}
