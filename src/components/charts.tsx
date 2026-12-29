import { useEffect, useMemo, useRef, useState } from 'react';
import { createChart, CandlestickSeries, LineSeries, HistogramSeries, createSeriesMarkers, LineStyle, type IChartApi, type UTCTimestamp } from 'lightweight-charts';
import type { PerBand } from '../../shared/fundamentals';
import type { Tech } from '../analysis';
import type { Bar, Num } from '../../shared/indicators';
import { isNum } from '../lib';

// ---------- 스파크라인 ----------
export function Spark({ data, w = 120, h = 34, color }: { data: number[]; w?: number; h?: number; color?: string }) {
  if (data.length < 2) return null;
  const lo = Math.min(...data), hi = Math.max(...data);
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * w},${h - 3 - ((v - lo) / (hi - lo || 1)) * (h - 6)}`).join(' ');
  const c = color ?? (data[data.length - 1] >= data[0] ? 'var(--up)' : 'var(--down)');
  return <svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden><polyline points={pts} fill="none" stroke={c} strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" /></svg>;
}

// ---------- 공포·탐욕 반원 게이지 ----------
export function FearGauge({ score, label }: { score: number | null; label: string }) {
  const s = score ?? 50;
  const a = Math.PI * (1 - s / 100);
  const R = 80, cx = 100, cy = 96;
  const arc = (from: number, to: number) => {
    const p = (v: number) => { const an = Math.PI * (1 - v / 100); return `${cx + R * Math.cos(an)} ${cy - R * Math.sin(an)}`; };
    return `M ${p(from)} A ${R} ${R} 0 0 1 ${p(to)}`;
  };
  const segs = [[0, 25, '#1f6fe0'], [25, 45, '#7aa7ec'], [45, 55, '#c4cad3'], [55, 75, '#f3a37a'], [75, 100, '#e5383b']] as const;
  return (
    <svg viewBox="0 0 200 112" width="100%" style={{ maxWidth: 260 }} role="img" aria-label={`공포탐욕 ${score ?? '-'}점 ${label}`}>
      {segs.map(([f, t, c]) => <path key={f} d={arc(f + 0.6, t - 0.6)} stroke={c} strokeWidth="14" fill="none" strokeLinecap="butt" />)}
      <line x1={cx} y1={cy} x2={cx + (R - 22) * Math.cos(a)} y2={cy - (R - 22) * Math.sin(a)} stroke="var(--ink)" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx={cx} cy={cy} r="6" fill="var(--ink)" />
      <text x="16" y="110" fontSize="10" fill="var(--ink-3)">공포</text>
      <text x="184" y="110" fontSize="10" fill="var(--ink-3)" textAnchor="end">탐욕</text>
    </svg>
  );
}

// ---------- 표준분포 곡선 (주식의 코드) ----------
export function BellCurve({ band, height = 190, won = false }: { band: PerBand; height?: number; won?: boolean }) {
  const W = 560, H = height, padB = 40, top = 22;
  const z = band.z;
  const x = (s: number) => ((s + 3.5) / 7) * W;
  const pdf = (s: number) => Math.exp(-0.5 * s * s);
  const yOf = (v: number) => H - padB - v * (H - padB - top);
  // 실제 월별 PER을 σ 단위로 바꾼 분포(막대) 위에 정규분포 곡선을 겹친다
  const hist = useMemo(() => {
    if (band.mean == null || !band.sd) return [];
    const bins = new Array(14).fill(0);
    for (const p of band.series) {
      if (p.per == null || p.per >= 150) continue;
      const s = (p.per - band.mean) / band.sd;
      const i = Math.floor((Math.max(-3.49, Math.min(3.49, s)) + 3.5) / 0.5);
      bins[i]++;
    }
    const mx = Math.max(...bins, 1);
    return bins.map((n, i) => ({ s0: -3.5 + i * 0.5, n, h: n / mx }));
  }, [band]);
  const curve = Array.from({ length: 141 }, (_, i) => -3.5 + i * 0.05).map((s) => `${x(s)},${yOf(pdf(s))}`).join(' ');
  const zc = z == null ? null : Math.max(-3.4, Math.min(3.4, z));
  const prices = new Map(band.bandPrices.map((b) => [b.k, b.price]));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`현재 PER은 과거 평균 대비 ${z?.toFixed(2)} 표준편차`}>
      <defs>
        <linearGradient id="bellg" x1="0" x2="1">
          <stop offset="0" stopColor="var(--cheap)" stopOpacity=".55" />
          <stop offset=".5" stopColor="#c9ced6" stopOpacity=".35" />
          <stop offset="1" stopColor="var(--rich)" stopOpacity=".55" />
        </linearGradient>
      </defs>
      {hist.map((b) => b.n > 0 && <rect key={b.s0} x={x(b.s0) + 1} width={x(0.5) - x(0) - 2} y={yOf(b.h * 0.92)} height={yOf(0) - yOf(b.h * 0.92)} rx="3" fill="var(--line)" />)}
      <polygon points={`${x(-3.5)},${yOf(0)} ${curve} ${x(3.5)},${yOf(0)}`} fill="url(#bellg)" />
      <polyline points={curve} fill="none" stroke="var(--ink-2)" strokeWidth="1.6" />
      <line x1="0" x2={W} y1={yOf(0)} y2={yOf(0)} stroke="var(--line)" />
      {[-2, -1, 0, 1, 2].map((k) => (
        <g key={k}>
          <line x1={x(k)} x2={x(k)} y1={yOf(0)} y2={yOf(0) + 5} stroke="var(--ink-3)" />
          <text x={x(k)} y={yOf(0) + 18} fontSize="12" textAnchor="middle" fill="var(--ink-2)" fontWeight="700">{k === 0 ? '평균' : `${k > 0 ? '+' : ''}${k}σ`}</text>
          {prices.has(k) && <text x={x(k)} y={yOf(0) + 33} fontSize="11" textAnchor="middle" fill="var(--ink-3)">{won ? `${Math.round(prices.get(k)!).toLocaleString('ko-KR')}원` : `$${prices.get(k)!.toFixed(0)}`}</text>}
        </g>
      ))}
      {zc != null && (
        <g>
          <line x1={x(zc)} x2={x(zc)} y1={top - 4} y2={yOf(0)} stroke="var(--ink)" strokeWidth="2.5" />
          <circle cx={x(zc)} cy={yOf(pdf(zc))} r="7" fill="var(--ink)" stroke="#fff" strokeWidth="2.5" />
          <rect x={Math.min(W - 64, Math.max(0, x(zc) - 32))} y="0" width="64" height="20" rx="10" fill="var(--ink)" />
          <text x={Math.min(W - 32, Math.max(32, x(zc)))} y="14" fontSize="11.5" fill="#fff" textAnchor="middle" fontWeight="700">지금</text>
        </g>
      )}
    </svg>
  );
}

// ---------- PER 밴드 차트 (주가 vs EPS × 평균±kσ) ----------
export function PerBandChart({ band, won = false }: { band: PerBand; won?: boolean }) {
  const cur = (v: number) => (won ? `${Math.round(v).toLocaleString('ko-KR')}원` : `$${v.toFixed(2)}`);
  const [hover, setHover] = useState<number | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  const s = band.series;
  if (band.mean == null || band.sd == null || s.length < 12) return null;
  const W = 760, H = 300, L = 8, R = 64, T = 14, B = 26;
  const ks = [-2, -1, 0, 1, 2];
  const colors: Record<number, string> = { [-2]: 'var(--cheap)', [-1]: '#5cc2ad', 0: 'var(--ink-3)', 1: '#f69c6f', 2: 'var(--rich)' };
  const lines = ks.map((k) => s.map((p) => (p.eps > 0 && band.mean! + k * band.sd! > 0 ? p.eps * (band.mean! + k * band.sd!) : null)));
  const all = [...s.map((p) => p.price), ...lines.flat().filter(isNum)];
  // 10년 동안 이익이 몇 배씩 늘어나는 종목이 많아서 로그 눈금으로 그린다
  const pos = all.filter((v) => v > 0);
  const hi = Math.log(Math.max(...pos) * 1.08), lo = Math.log(Math.min(...pos) * 0.92);
  const xi = (i: number) => L + (i / (s.length - 1)) * (W - L - R);
  const y = (v: number) => T + (1 - (Math.log(Math.max(v, 1e-6)) - lo) / (hi - lo)) * (H - T - B);
  const path = (vals: (number | null)[]) => { let d = '', on = false; vals.forEach((v, i) => { if (v == null) { on = false; return; } d += `${on ? 'L' : 'M'}${xi(i).toFixed(1)},${y(v).toFixed(1)}`; on = true; }); return d; };
  const years = s.map((p, i) => ({ i, y: new Date(p.t * 1000).getUTCFullYear(), m: new Date(p.t * 1000).getUTCMonth() })).filter((p) => p.m === 0);
  const onMove = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    setHover(Math.max(0, Math.min(s.length - 1, Math.round(((px - L) / (W - L - R)) * (s.length - 1)))));
  };
  const hp = hover != null ? s[hover] : null;
  return (
    <div style={{ position: 'relative' }}>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} width="100%" onPointerMove={onMove} onPointerLeave={() => setHover(null)} role="img" aria-label="PER 밴드 차트">
        {years.map((p) => <g key={p.i}><line x1={xi(p.i)} x2={xi(p.i)} y1={T} y2={H - B} stroke="var(--line-2)" /><text x={xi(p.i)} y={H - 8} fontSize="11" fill="var(--ink-3)" textAnchor="middle">{p.y}</text></g>)}
        {ks.map((k, j) => <path key={k} d={path(lines[j])} fill="none" stroke={colors[k]} strokeWidth={k === 0 ? 1.4 : 1.6} strokeDasharray={k === 0 ? '4 4' : undefined} />)}
        <path d={path(s.map((p) => p.price))} fill="none" stroke="var(--ink)" strokeWidth="2.2" strokeLinejoin="round" />
        {ks.map((k, j) => { const lv = lines[j][lines[j].length - 1]; return lv != null && <text key={k} x={W - R + 6} y={y(lv) + 4} fontSize="11.5" fontWeight="700" fill={colors[k]}>{k === 0 ? '평균' : `${k > 0 ? '+' : ''}${k}σ`}</text>; })}
        {hover != null && <g><line x1={xi(hover)} x2={xi(hover)} y1={T} y2={H - B} stroke="var(--ink-3)" strokeDasharray="3 3" /><circle cx={xi(hover)} cy={y(s[hover].price)} r="4.5" fill="var(--ink)" stroke="#fff" strokeWidth="2" /></g>}
      </svg>
      {hp && (
        <div style={{ position: 'absolute', top: 8, left: `${Math.min(70, (hover! / s.length) * 100)}%`, background: '#fff', border: '1px solid var(--line)', borderRadius: 10, padding: '8px 12px', fontSize: 13, boxShadow: '0 6px 20px rgba(20,26,35,.1)', pointerEvents: 'none' }}>
          <b>{new Date(hp.t * 1000).toISOString().slice(0, 7)}</b><br />
          주가 {cur(hp.price)} · EPS {cur(hp.eps)}<br />
          PER {hp.per ? `${hp.per.toFixed(1)}배 (${((hp.per - band.mean) / band.sd).toFixed(2)}σ)` : '적자'}
        </div>
      )}
    </div>
  );
}

// ---------- 점수 막대 ----------
export function ScoreBars({ list }: { list: { label: string; score: number | null; why: string; weight: number }[] }) {
  const col = (s: number) => (s >= 65 ? 'var(--good)' : s >= 45 ? '#8a94a3' : 'var(--rich)');
  return (
    <div className="scorebars">
      {list.map((s) => (
        <div className="scorebar" key={s.label}>
          <b>{s.label}<span className="muted small" style={{ fontWeight: 500 }}> {s.weight}%</span></b>
          <div className="track">{s.score != null && <i style={{ width: `${s.score}%`, background: col(s.score) }} />}</div>
          <b className="num" style={{ textAlign: 'right' }}>{s.score ?? '–'}</b>
          <div className="why">{s.why}</div>
        </div>
      ))}
    </div>
  );
}

// ---------- 메인 가격 차트 (lightweight-charts) ----------
export const OVERLAYS = [
  { id: 'sma20', label: '20일선', color: 'var(--s1)', hex: '#f47230', group: '기술적이론' },
  { id: 'sma50', label: '50일선', color: 'var(--s2)', hex: '#00b894', group: '기술적이론' },
  { id: 'sma200', label: '200일선', color: 'var(--s3)', hex: '#6a4ce2', group: '기술적이론' },
  { id: 'bb', label: '볼린저밴드', color: '#9aa3b0', hex: '#9aa3b0', group: '기술적이론' },
  { id: 'sr', label: '지지·저항', color: '#141a23', hex: '#141a23', group: '기술적이론' },
  { id: 'tl', label: '추세선', color: '#257de0', hex: '#257de0', group: '기술적이론' },
  { id: 'ema200', label: 'EMA200', color: '#b8269b', hex: '#b8269b', group: '퀀트 조합C' },
  { id: 'don', label: '돈치안 30', color: 'var(--s4)', hex: '#f2a600', group: '퀀트 조합C' },
  { id: 'trail', label: 'ATR 스탑 4.5', color: '#ec4647', hex: '#ec4647', group: '퀀트 조합C' },
  { id: 'st', label: '슈퍼트렌드', color: '#0aa5b8', hex: '#0aa5b8', group: '퀀트 참고' },
] as const;
export const PANES = [
  { id: 'rsi', label: 'RSI' }, { id: 'macd', label: 'MACD' }, { id: 'adx', label: 'ADX' }, { id: 'obv', label: 'OBV' },
] as const;
export type OverlayId = (typeof OVERLAYS)[number]['id'];
export type PaneId = (typeof PANES)[number]['id'];

export function PriceChart({ bars, tech, overlays, panes, range }: { bars: Bar[]; tech: Tech; overlays: Set<OverlayId>; panes: Set<PaneId>; range: number }) {
  const el = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  useEffect(() => {
    if (!el.current) return;
    const paneList = PANES.filter((p) => panes.has(p.id));
    const chart = createChart(el.current, {
      autoSize: true,
      height: 440 + paneList.length * 120,
      layout: { background: { color: '#ffffff' }, textColor: '#7b8594', fontFamily: 'Pretendard Variable, Pretendard, sans-serif', fontSize: 11.5, panes: { separatorColor: '#e4e8ee' } },
      grid: { vertLines: { color: '#f3f5f8' }, horzLines: { color: '#f3f5f8' } },
      rightPriceScale: { borderColor: '#e4e8ee' },
      timeScale: { borderColor: '#e4e8ee', timeVisible: false },
      crosshair: { mode: 0 },
      localization: { locale: 'ko-KR', priceFormatter: (p: number) => p.toFixed(2) },
    });
    chartRef.current = chart;
    const T = (i: number) => bars[i].t as UTCTimestamp;
    const line = (vals: Num[]) => vals.map((v, i) => (v == null ? null : { time: T(i), value: v })).filter(Boolean) as { time: UTCTimestamp; value: number }[];
    const candles = chart.addSeries(CandlestickSeries, { upColor: '#e5383b', downColor: '#1f6fe0', borderUpColor: '#e5383b', borderDownColor: '#1f6fe0', wickUpColor: '#e5383b', wickDownColor: '#1f6fe0' });
    candles.setData(bars.map((b) => ({ time: b.t as UTCTimestamp, open: b.o, high: b.h, low: b.l, close: b.c })));
    const vol = chart.addSeries(HistogramSeries, { priceScaleId: 'vol', priceFormat: { type: 'volume' }, lastValueVisible: false, priceLineVisible: false });
    vol.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    vol.setData(bars.map((b, i) => ({ time: b.t as UTCTimestamp, value: b.v, color: i > 0 && b.c >= bars[i - 1].c ? 'rgba(229,56,59,.22)' : 'rgba(31,111,224,.22)' })));
    const add = (vals: Num[], color: string, width = 1.6, style: LineStyle = LineStyle.Solid, pane = 0) => {
      const s = chart.addSeries(LineSeries, { color, lineWidth: width as 1, lineStyle: style, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }, pane);
      s.setData(line(vals));
      return s;
    };
    const S = tech.series;
    const hex = (id: OverlayId) => OVERLAYS.find((o) => o.id === id)!.hex;
    if (overlays.has('sma20')) add(S.s20, hex('sma20'));
    if (overlays.has('sma50')) add(S.s50, hex('sma50'));
    if (overlays.has('sma200')) add(S.s200, hex('sma200'), 2);
    if (overlays.has('ema200')) add(S.e200, hex('ema200'), 2, LineStyle.Dashed);
    if (overlays.has('bb')) { add(S.bb.upper, hex('bb'), 1); add(S.bb.lower, hex('bb'), 1); add(S.bb.mid, hex('bb'), 1, LineStyle.Dotted); }
    if (overlays.has('don')) { add(S.dc.upper, hex('don'), 1.6, LineStyle.Dashed); add(S.dc.lower, hex('don'), 1, LineStyle.Dotted); }
    if (overlays.has('trail')) add(S.trail.stop, hex('trail'), 1.8);
    if (overlays.has('st')) {
      const s = chart.addSeries(LineSeries, { lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
      s.setData(S.st.line.map((v, i) => (v == null ? null : { time: T(i), value: v, color: S.st.dir[i] === 1 ? '#0aa5b8' : '#d64a8a' })).filter(Boolean) as any);
    }
    if (overlays.has('sr')) for (const lv of nearestLevels(tech)) candles.createPriceLine({ price: lv.price, color: lv.kind === 'support' ? '#0f8a4a' : '#d23c3c', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: `${lv.kind === 'support' ? '지지' : '저항'} ${lv.touches}회` });
    if (overlays.has('tl') && tech.trendline) {
      const tl = tech.trendline;
      add(bars.map((_, i) => (i >= tl.from.i ? tl.valueAt(i) : null)), hex('tl'), 2);
    }
    // 돌파·크로스 표시
    const marks: any[] = [];
    if (overlays.has('don')) {
      for (let i = Math.max(1, bars.length - range); i < bars.length; i++) {
        const u = S.dc.upper[i], e = S.e200[i];
        if (u != null && bars[i].c > u && !(bars[i - 1].c > (S.dc.upper[i - 1] ?? Infinity)) && e != null && bars[i].c > e) marks.push({ time: T(i), position: 'belowBar', color: '#f2a600', shape: 'arrowUp', text: '돌파' });
      }
    }
    if (overlays.has('sma50') || overlays.has('sma200')) {
      for (let i = Math.max(1, bars.length - range); i < bars.length; i++) {
        const a1 = S.s50[i], b1 = S.s200[i], a0 = S.s50[i - 1], b0 = S.s200[i - 1];
        if (a1 == null || b1 == null || a0 == null || b0 == null) continue;
        if (a0 <= b0 && a1 > b1) marks.push({ time: T(i), position: 'aboveBar', color: '#0f8a4a', shape: 'circle', text: '골든' });
        if (a0 >= b0 && a1 < b1) marks.push({ time: T(i), position: 'aboveBar', color: '#d23c3c', shape: 'circle', text: '데드' });
      }
    }
    if (marks.length) createSeriesMarkers(candles, marks.sort((a, b) => a.time - b.time));
    // 아래 패널
    paneList.forEach((p, j) => {
      const pi = j + 1;
      if (p.id === 'rsi') { const s = add(S.r, '#6a4ce2', 1.6, LineStyle.Solid, pi); s.createPriceLine({ price: 70, color: '#e5383b', lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: false, title: '' }); s.createPriceLine({ price: 30, color: '#1f6fe0', lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: false, title: '' }); }
      if (p.id === 'macd') {
        const h = chart.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: false }, pi);
        h.setData(S.m.hist.map((v, i) => (v == null ? null : { time: T(i), value: v, color: v >= 0 ? 'rgba(229,56,59,.45)' : 'rgba(31,111,224,.45)' })).filter(Boolean) as any);
        add(S.m.line, '#141a23', 1.4, LineStyle.Solid, pi); add(S.m.signal, '#f47230', 1.4, LineStyle.Solid, pi);
      }
      if (p.id === 'adx') { const s = add(S.a.adx, '#141a23', 1.8, LineStyle.Solid, pi); add(S.a.pdi, '#e5383b', 1, LineStyle.Solid, pi); add(S.a.ndi, '#1f6fe0', 1, LineStyle.Solid, pi); s.createPriceLine({ price: 20, color: '#f2a600', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: '20' }); }
      if (p.id === 'obv') add(tech.flow.obv, '#00a888', 1.6, LineStyle.Solid, pi);
      chart.panes()[pi]?.setHeight(110);
    });
    const from = bars[Math.max(0, bars.length - range)].t as UTCTimestamp;
    chart.timeScale().setVisibleRange({ from, to: bars[bars.length - 1].t as UTCTimestamp });
    return () => { chart.remove(); chartRef.current = null; };
  }, [bars, tech, overlays, panes, range]);
  return <div ref={el} style={{ width: '100%' }} />;
}

// 현재가에서 가까운 지지 2개·저항 2개만 그린다 (너무 많으면 읽기 어려움)
export function nearestLevels(t: Tech) {
  const P = t.v.price;
  const sup = t.levels.filter((l) => l.price < P).sort((a, b) => b.price - a.price).slice(0, 2);
  const res = t.levels.filter((l) => l.price >= P).sort((a, b) => a.price - b.price).slice(0, 2);
  return [...sup, ...res];
}
