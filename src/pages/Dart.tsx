// 공시지표보기: DART 분기보고서로 본 실적 (손익·재무상태·현금흐름, 분기 추이, 영업이익 증감 분해)
import { useMemo, useState } from 'react';
import { useApi, won, pct, signClass, isNum, ago, price as fmtPrice } from '../lib';
import { useDartReports } from '../kr';
import { lastQuarters, quarterSeries, quarterVal, prevYearVal, cumVal, statement, opBridge, rk, Q_LABEL, type KeyName } from '../../shared/dart';
import { exportNode } from '../export';

type Q = 1 | 2 | 3 | 4;
const METRICS: { id: KeyName | 'opMargin' | 'price'; label: string; kind: 'amt' | 'pct' | 'price' }[] = [
  { id: 'revenue', label: '매출', kind: 'amt' },
  { id: 'cogs', label: '매출원가', kind: 'amt' },
  { id: 'gross', label: '매출총이익', kind: 'amt' },
  { id: 'sga', label: '판관비', kind: 'amt' },
  { id: 'op', label: '영업이익', kind: 'amt' },
  { id: 'pretax', label: '세전이익', kind: 'amt' },
  { id: 'net', label: '순이익', kind: 'amt' },
  { id: 'opMargin', label: '영업이익률', kind: 'pct' },
  { id: 'inventory', label: '재고', kind: 'amt' },
  { id: 'cfo', label: '영업현금', kind: 'amt' },
  { id: 'price', label: '주가', kind: 'price' },
];
const fmtAmt = (v: number | null | undefined) => (isNum(v) ? won(v) : '–');
const yoy = (a: number | null | undefined, b: number | null | undefined) => (isNum(a) && isNum(b) && b !== 0 ? (b < 0 ? (a - b) / Math.abs(b) : a / b - 1) : null);

export default function DartPage({ code }: { code: string }) {
  const s = useApi<any>(`/api/stock/${code}`);
  const quarters = useMemo(() => lastQuarters(12), []);
  const reps = useDartReports(code, quarters);
  const avail = quarters.filter((x) => reps.map.has(rk(x.y, x.q)));
  const latest = avail[avail.length - 1];
  const [picked, setPicked] = useState<{ y: number; q: Q } | null>(null);
  const sel = picked ?? latest ?? null; // 직접 고르기 전엔 받은 것 중 가장 최근 분기
  const setSel = setPicked;
  const [metric, setMetric] = useState<(typeof METRICS)[number]['id']>('revenue');
  const [tab, setTab] = useState<'IS' | 'BS' | 'CF'>('IS');
  const [mode, setMode] = useState<'q' | 'cum'>('q');
  const name = s.data?.name ?? code;
  const brief = useApi<any[]>(s.data ? `/api/news?q=${encodeURIComponent(`${name} 실적`)}&days=30&lang=ko` : null);

  const series = useMemo(() => quarterSeries(reps.map), [reps.map]);
  const prices = useMemo(() => {
    const bars = s.data?.bars as { t: number; c: number }[] | undefined;
    if (!bars?.length) return new Map<string, number>();
    const m = new Map<string, number>();
    for (const p of series) { const end = Date.parse(`${p.end}T23:59:59Z`) / 1000; const b = [...bars].reverse().find((x) => x.t <= end); if (b) m.set(rk(p.y, p.q), b.c); }
    return m;
  }, [s.data, series]);

  const loadingAll = reps.done < reps.total;
  if (!s.data && s.loading) return <div className="skeleton" style={{ height: 420 }} />;
  if (s.data && s.data.kr && !s.data.kr.dart) return <div className="panel empty"><b>DART 키가 설정되지 않았어요</b>넷리파이 환경변수 DART_API_KEY에 OpenDART 인증키를 넣으면 이 화면이 채워져요.</div>;
  if (!sel || !reps.map.has(rk(sel.y, sel.q))) {
    return (
      <div className="panel" style={{ textAlign: 'center', padding: 40 }}>
        <b style={{ fontSize: 18 }}>{name} 분기보고서를 DART에서 받는 중이에요</b>
        <p className="muted">보고서 하나에 5~10초 걸려요. 최근 분기부터 차례로 채워져요 ({reps.done}/{reps.total})</p>
        <div className="heat-bar" style={{ maxWidth: 360, margin: '0 auto' }}><i style={{ width: `${(reps.done / reps.total) * 100}%` }} /></div>
        {reps.done === reps.total && !avail.length && <p className="err" style={{ marginTop: 16 }}>받은 보고서가 없어요. {reps.errors[0] ?? '종목코드를 확인해 주세요.'}</p>}
      </div>
    );
  }

  const r = reps.map.get(rk(sel.y, sel.q))!;
  const v = (k: KeyName) => (mode === 'cum' ? cumVal(reps.map, sel.y, sel.q, k) : quarterVal(reps.map, sel.y, sel.q, k));
  const pv = (k: KeyName) => (mode === 'cum' ? cumVal(reps.map, sel.y, sel.q, k, true) : prevYearVal(reps.map, sel.y, sel.q, k));

  const rev = v('revenue'), op = v('op'), net = v('net'), revP = pv('revenue'), opP = pv('op'), netP = pv('net');
  const opm = isNum(op) && isNum(rev) && rev ? op / rev : null, opmP = isNum(opP) && isNum(revP) && revP ? opP / revP : null;
  const bridge = isNum(rev) && isNum(revP) && isNum(op) && isNum(opP) ? opBridge({ revenue: rev, cogs: v('cogs'), sga: v('sga'), op }, { revenue: revP, cogs: pv('cogs'), sga: pv('sga'), op: opP }) : null;
  const years = [...new Set(avail.map((x) => x.y))];
  const label = `${sel.y}년 ${Q_LABEL[sel.q]}${mode === 'cum' ? ' 누적' : ''}`;
  const cur = s.data?.price;

  return (
    <div id="report">
      <section className="dart-head">
        <div>
          <a href={`#/stock/${code}`} className="muted small no-export">{name} 종합 분석으로</a>
          <h1>{name} <span className="muted" style={{ fontSize: 18, fontWeight: 600 }}>{code}</span></h1>
          <div className="dart-meta">
            <span>분기 실적 <b>{r.fs === 'CFS' ? '연결기준' : '별도기준'}</b></span>
            <span>공시일 <b>{r.filed}</b></span>
            <span>비교 <b>당기 {sel.y} / 전기 {sel.y - 1} 같은 분기</b></span>
            <a href={`https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${r.rcept}`} target="_blank" rel="noreferrer" className="no-export" style={{ color: 'var(--brand)', fontWeight: 600 }}>DART 원문</a>
          </div>
        </div>
        <div className="qsel no-export">
          <select value={sel.y} onChange={(e) => { const y = Number(e.target.value); const q = avail.filter((x) => x.y === y).map((x) => x.q).includes(sel.q) ? sel.q : avail.filter((x) => x.y === y).slice(-1)[0].q; setSel({ y, q }); }} aria-label="연도">{years.map((y) => <option key={y} value={y}>{y}년</option>)}</select>
          <div className="seg" role="group" aria-label="분기">{([1, 2, 3, 4] as Q[]).map((q) => <button key={q} disabled={!reps.map.has(rk(sel.y, q))} className={sel.q === q ? 'on' : ''} onClick={() => setSel({ y: sel.y, q })}>Q{q}</button>)}</div>
          <div className="seg" role="group" aria-label="기간">{([['q', '3개월'], ['cum', '누적']] as const).map(([k, l]) => <button key={k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>{l}</button>)}</div>
          <button className="btn sm" onClick={() => exportNode('report', `${name}-${sel.y}Q${sel.q}-공시지표`, 'png')}>이미지</button>
          <button className="btn sm" onClick={() => exportNode('report', `${name}-${sel.y}Q${sel.q}-공시지표`, 'pdf')}>PDF</button>
        </div>
      </section>
      {loadingAll && <div className="muted small no-export" style={{ marginTop: 8 }}>지난 분기 보고서를 받는 중 ({reps.done}/{reps.total}). 받는 대로 추이 차트가 채워져요.</div>}

      <section className="grid g4 kpis" style={{ marginTop: 18 }}>
        <Kpi k="매출" v={fmtAmt(rev)} y={yoy(rev, revP)} s={`전년 ${fmtAmt(revP)}`} />
        <Kpi k="영업이익" v={fmtAmt(op)} y={yoy(op, opP)} s={`전년 ${fmtAmt(opP)}`} />
        <Kpi k="순이익" v={fmtAmt(net)} y={yoy(net, netP)} s={`전년 ${fmtAmt(netP)}`} />
        <Kpi k="영업이익률" v={pct(opm, 1, false)} y={null} yText={isNum(opm) && isNum(opmP) ? `${opm - opmP >= 0 ? '+' : ''}${((opm - opmP) * 100).toFixed(1)}%p` : '–'} tone={isNum(opm) && isNum(opmP) ? opm - opmP : null} s={`전년 ${pct(opmP, 1, false)}`} />
      </section>

      <section className="section">
        <h2>지표별 분기 트렌드</h2>
        <p className="lead">왼쪽에서 지표를 고르면 최근 {series.length}개 분기 흐름이 나와요. 진한 막대가 고른 분기, 아래 선은 분기 말 주가예요.</p>
        <div className="panel trend-wrap">
          <div className="metric-list" role="tablist" aria-label="지표">
            {METRICS.map((m, i) => (
              <span key={m.id} style={{ display: 'contents' }}>
                {i === 7 || i === 10 ? <span className="sep" /> : null}
                <button role="tab" aria-selected={metric === m.id} className={metric === m.id ? 'on' : ''} onClick={() => setMetric(m.id)}>{m.label}</button>
              </span>
            ))}
          </div>
          <TrendChart series={series} metric={METRICS.find((m) => m.id === metric)!} prices={prices} sel={rk(sel.y, sel.q)} onPick={(y, q) => setSel({ y, q })} />
        </div>
      </section>

      <section className="grid g2 section" style={{ alignItems: 'start' }}>
        <div className="panel brief">
          <b style={{ fontSize: 17 }}>실적 브리핑 · {label}</b>
          <div style={{ marginTop: 10 }}>{briefing(name, rev, revP, op, opP, net, netP, opm, opmP, bridge, v('cfo'), cur)}</div>
          <div className="why">
            <b className="small">뉴스로 본 이유 (최근 30일)</b>
            <ul className="news" style={{ marginTop: 4 }}>
              {(brief.data ?? []).slice(0, 5).map((n) => <li key={n.link}><a href={n.link} target="_blank" rel="noreferrer">{n.title}</a><div className="meta">{n.source} · {ago(n.date)}</div></li>)}
              {brief.loading && <li className="muted">뉴스를 찾는 중…</li>}
              {brief.data && !brief.data.length && <li className="muted">관련 뉴스가 없어요.</li>}
            </ul>
          </div>
        </div>
        <div className="panel">
          <b style={{ fontSize: 17 }}>더 팔았나, 비용을 아꼈나</b>
          <p className="muted small" style={{ margin: '4px 0 10px' }}>전년 같은 분기 대비 영업이익이 바뀐 이유를 판매 규모, 원가율, 판관비율로 나눴어요. 영업이익 = 매출 × (1 − 원가율 − 판관비율)</p>
          {bridge ? <Waterfall b={bridge} /> : <div className="empty"><b>분해할 수 없어요</b>매출원가나 판관비를 따로 공시하지 않는 회사(금융사 등)예요.</div>}
        </div>
      </section>

      <section className="section">
        <div className="panel">
          <div className="tabs" role="tablist">
            {([['IS', '손익계산서'], ['BS', '재무상태표'], ['CF', '현금흐름표']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
            <span className="muted small" style={{ marginLeft: 'auto', alignSelf: 'center' }}>{tab === 'IS' ? `${label} vs 전년 같은 기간 · 비중은 매출 대비` : tab === 'BS' ? `${sel.y}년 ${Q_LABEL[sel.q]} 말 vs 전기 말 · 비중은 자산총계 대비` : `${sel.y}년 누적 vs 전년 누적`}</span>
          </div>
          <FinTable rows={statement(reps.map, sel.y, sel.q, tab, tab === 'IS' ? mode : 'q')} base={tab === 'IS' ? rev : tab === 'BS' ? quarterVal(reps.map, sel.y, sel.q, 'assets') : null} baseP={tab === 'IS' ? revP : tab === 'BS' ? statement(reps.map, sel.y, sel.q, 'BS').find((x) => x.id === 'ifrs-full_Assets')?.prev ?? null : null} />
        </div>
      </section>
      <p className="foot">출처: 금융감독원 DART 정기보고서({r.fs === 'CFS' ? '연결' : '별도'}재무제표 전체 계정). 4분기는 사업보고서 연간 값에서 3분기 누적을 빼서 만들었어요. 현금흐름은 누적만 공시돼서 분기 값은 누적 차이예요. 주가는 {s.data ? '야후 파이낸스' : '–'}. 현재가 {fmtPrice(cur, 'KR')}.</p>
    </div>
  );
}

function Kpi({ k, v, y, yText, s, tone }: { k: string; v: string; y: number | null; yText?: string; s: string; tone?: number | null }) {
  const t = tone ?? y;
  return (
    <div className="kpi">
      <span className="k">{k}</span>
      <span className="v num">{v}</span>
      <span className={`d num ${signClass(t)}`}>전년 대비 {yText ?? pct(y, 1)}</span>
      <span className="s num">{s}</span>
    </div>
  );
}

function TrendChart({ series, metric, prices, sel, onPick }: { series: ReturnType<typeof quarterSeries>; metric: (typeof METRICS)[number]; prices: Map<string, number>; sel: string; onPick: (y: number, q: Q) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 860, H = 300, padL = 64, padR = 16, top = 28, bot = 30, PH = 70;
  const get = (p: (typeof series)[number]) => (metric.id === 'price' ? prices.get(rk(p.y, p.q)) ?? null : (p as any)[metric.id] as number | null);
  const vals = series.map(get);
  const fin = vals.filter(isNum);
  if (!series.length) return <div className="empty">받은 분기가 아직 없어요.</div>;
  const maxV = Math.max(0, ...fin), minV = Math.min(0, ...fin);
  const span = maxV - minV || 1;
  const bw = (W - padL - padR) / series.length;
  const y = (v: number) => top + ((maxV - v) / span) * (H - top - bot);
  const fmt = (v: number | null) => (!isNum(v) ? '–' : metric.kind === 'pct' ? `${(v * 100).toFixed(1)}%` : metric.kind === 'price' ? `${Math.round(v).toLocaleString()}원` : won(v));
  const ticks = [maxV, (maxV + minV) / 2, minV].filter((v, i, a) => a.indexOf(v) === i);
  // 주가 줄 (지표가 주가일 땐 생략)
  const pv = series.map((p) => prices.get(rk(p.y, p.q)) ?? null);
  const pf = pv.filter(isNum);
  const pMax = Math.max(...pf), pMin = Math.min(...pf);
  const py = (v: number) => H + 18 + ((pMax - v) / (pMax - pMin || 1)) * (PH - 26);
  const showPrice = metric.id !== 'price' && pf.length > 1;
  const hi = hover != null ? series[hover] : null;
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', minHeight: 24 }}>
        <b>{metric.label}</b>
        <span className="small muted">{hi ? `${hi.y}년 ${Q_LABEL[hi.q]} · ${metric.label} ${fmt(vals[hover!])}${(() => { const prevIdx = series.findIndex((x) => x.y === hi.y - 1 && x.q === hi.q); const g = prevIdx >= 0 ? yoy(vals[hover!], vals[prevIdx]) : null; return g != null ? ` · 전년 대비 ${pct(g, 1)}` : ''; })()}${showPrice && isNum(pv[hover!]) ? ` · 분기 말 주가 ${Math.round(pv[hover!]!).toLocaleString()}원` : ''}` : '막대에 올리면 값이 보여요. 누르면 그 분기로 바뀌어요.'}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${showPrice ? H + PH : H}`} width="100%" role="img" aria-label={`${metric.label} 분기 추이`} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => <g key={t}><line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke="var(--line-2)" /><text x={padL - 8} y={y(t) + 4} fontSize="11.5" textAnchor="end" fill="var(--ink-3)">{fmt(t)}</text></g>)}
        <line x1={padL} x2={W - padR} y1={y(0)} y2={y(0)} stroke="var(--line)" />
        {series.map((p, i) => {
          const v = vals[i];
          const x0 = padL + i * bw, w = Math.min(46, bw - 10), cx = x0 + bw / 2;
          const on = rk(p.y, p.q) === sel;
          const h = isNum(v) ? Math.abs(y(v) - y(0)) : 0;
          return (
            <g key={rk(p.y, p.q)} onMouseEnter={() => setHover(i)} onClick={() => onPick(p.y, p.q)} style={{ cursor: 'pointer' }}>
              <rect x={x0} y={top - 20} width={bw} height={H - top + 20 + (showPrice ? PH : 0)} fill={hover === i ? 'var(--line-2)' : 'transparent'} />
              {isNum(v) && <rect x={cx - w / 2} y={v >= 0 ? y(v) : y(0)} width={w} height={Math.max(1.5, h)} rx={4} fill={on ? 'var(--brand)' : '#c9bdf7'} />}
              {on && isNum(v) && <text x={cx} y={(v >= 0 ? y(v) : y(v) + 14) - 6} fontSize="12" fontWeight="700" textAnchor="middle" fill="var(--ink)">{fmt(v)}</text>}
              <text x={cx} y={H - 10} fontSize="11.5" textAnchor="middle" fill={on ? 'var(--ink)' : 'var(--ink-3)'} fontWeight={on ? 700 : 500}>{p.label}</text>
            </g>
          );
        })}
        {showPrice && (
          <g pointerEvents="none">
            <text x={padL - 8} y={H + 22} fontSize="11" textAnchor="end" fill="var(--ink-3)">주가</text>
            <polyline fill="none" stroke="var(--ink-2)" strokeWidth="2" points={pv.map((v, i) => (isNum(v) ? `${padL + i * bw + bw / 2},${py(v)}` : '')).filter(Boolean).join(' ')} />
            {pv.map((v, i) => isNum(v) && <circle key={i} cx={padL + i * bw + bw / 2} cy={py(v)} r={rk(series[i].y, series[i].q) === sel ? 5 : 3.5} fill={rk(series[i].y, series[i].q) === sel ? 'var(--brand)' : 'var(--ink-2)'} stroke="#fff" strokeWidth="2" />)}
          </g>
        )}
      </svg>
    </div>
  );
}

function Waterfall({ b }: { b: NonNullable<ReturnType<typeof opBridge>> }) {
  const steps = [
    { k: '전년 영업이익', v: b.prevOp, total: true },
    { k: '판매 규모', v: b.volume, why: '매출이 늘거나 줄어든 효과 (전년 마진 기준)' },
    { k: '원가율', v: b.cost, why: `원가율 ${(b.c0 * 100).toFixed(1)}% → ${(b.c1 * 100).toFixed(1)}%` },
    { k: '판관비율', v: b.sga, why: `판관비율 ${(b.s0 * 100).toFixed(1)}% → ${(b.s1 * 100).toFixed(1)}%` },
    ...(Math.abs(b.other) > Math.abs(b.curOp - b.prevOp) * 0.03 ? [{ k: '기타 영업손익', v: b.other, why: '원가·판관비 외 영업 항목' }] : []),
    { k: '올해 영업이익', v: b.curOp, total: true },
  ];
  let run = 0;
  const bars = steps.map((s) => { const from = s.total ? 0 : run; const to = s.total ? s.v : run + s.v; run = s.total ? s.v : run + s.v; return { ...s, from, to }; });
  const all = bars.flatMap((x) => [x.from, x.to]);
  const max = Math.max(0, ...all), min = Math.min(0, ...all);
  const W = 520, rowH = 44, padL = 96, padR = 86;
  const x = (v: number) => padL + ((v - min) / (max - min || 1)) * (W - padL - padR);
  return (
    <svg viewBox={`0 0 ${W} ${bars.length * rowH + 8}`} width="100%" role="img" aria-label="영업이익 증감 분해">
      <line x1={x(0)} x2={x(0)} y1={0} y2={bars.length * rowH} stroke="var(--line)" />
      {bars.map((s, i) => {
        const y0 = i * rowH + 8, x1 = x(Math.min(s.from, s.to)), x2 = x(Math.max(s.from, s.to));
        const fill = s.total ? 'var(--ink-2)' : s.v >= 0 ? 'var(--up)' : 'var(--down)';
        return (
          <g key={s.k}>
            <title>{`${s.k}: ${s.v >= 0 ? '+' : ''}${won(s.v)}원${'why' in s && s.why ? ` (${s.why})` : ''}`}</title>
            <text x={padL - 10} y={y0 + 18} fontSize="13" textAnchor="end" fontWeight={s.total ? 700 : 600} fill="var(--ink)">{s.k}</text>
            {'why' in s && s.why && <text x={padL - 10} y={y0 + 32} fontSize="10.5" textAnchor="end" fill="var(--ink-3)">{s.why.length > 14 ? s.why.slice(0, 14) + '…' : s.why}</text>}
            <rect x={x1} y={y0 + 4} width={Math.max(2, x2 - x1)} height={22} rx={4} fill={fill} />
            {i < bars.length - 1 && <line x1={x(s.to)} x2={x(s.to)} y1={y0 + 26} y2={y0 + rowH + 4} stroke="var(--ink-3)" strokeDasharray="2 3" />}
            <text x={x2 + 6} y={y0 + 20} fontSize="12.5" fontWeight="700" fill={s.total ? 'var(--ink)' : s.v >= 0 ? 'var(--up)' : 'var(--down)'}>{s.total ? won(s.v) : `${s.v >= 0 ? '+' : ''}${won(s.v)}`}</text>
          </g>
        );
      })}
    </svg>
  );
}

function FinTable({ rows, base, baseP }: { rows: ReturnType<typeof statement>; base: number | null; baseP: number | null }) {
  if (!rows.length) return <div className="empty">이 보고서에는 해당 표가 없어요.</div>;
  const share = (v: number | null, b: number | null) => (isNum(v) && isNum(b) && b ? v / b : null);
  return (
    <div className="scroll-x">
      <table className="t fin">
        <thead><tr><th style={{ textAlign: 'left' }}>계정</th><th>당기</th><th>비중</th><th>전기</th><th>비중</th><th>증감</th><th>증감률</th></tr></thead>
        <tbody>
          {rows.map((x, i) => {
            const d = isNum(x.cur) && isNum(x.prev) ? x.cur - x.prev : null;
            const sh = share(x.cur, base);
            return (
              <tr key={x.id + x.nm + i} className={`${x.key ? 'key' : ''} d${x.depth}`}>
                <td className="nm">{x.nm}</td>
                <td>{fmtAmt(x.cur)}</td>
                <td className="muted">{isNum(sh) && Math.abs(sh) < 10 ? `${(sh * 100).toFixed(1)}%` : ''}</td>
                <td>{fmtAmt(x.prev)}</td>
                <td className="muted">{(() => { const v = share(x.prev, baseP); return isNum(v) && Math.abs(v) < 10 ? `${(v * 100).toFixed(1)}%` : ''; })()}</td>
                <td className={signClass(d)}>{isNum(d) ? `${d > 0 ? '+' : ''}${won(d)}` : '–'}</td>
                <td className={signClass(d)}>{pct(yoy(x.cur, x.prev), 1)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function briefing(name: string, rev: number | null, revP: number | null, op: number | null, opP: number | null, net: number | null, netP: number | null, opm: number | null, opmP: number | null, b: ReturnType<typeof opBridge>, cfo: number | null, _price?: number) {
  const ps: string[] = [];
  const g = yoy(rev, revP), go = yoy(op, opP);
  if (isNum(rev)) ps.push(`${name}의 매출은 ${won(rev)}원으로 전년 같은 분기보다 ${isNum(g) ? `${(g * 100).toFixed(1)}% ${g >= 0 ? '늘었어요' : '줄었어요'}` : '비교할 수 없어요'}.`);
  if (isNum(op)) ps.push(`영업이익은 ${won(op)}원${isNum(go) ? `(${go >= 0 ? '+' : ''}${(go * 100).toFixed(1)}%)` : ''}${isNum(opm) ? `, 영업이익률 ${(opm * 100).toFixed(1)}%${isNum(opmP) ? `로 전년 ${(opmP * 100).toFixed(1)}%에서 ${opm >= opmP ? '개선' : '악화'}됐어요` : '예요'}` : '이에요'}.`);
  if (b) {
    const parts = [{ k: '판매 규모', v: b.volume }, { k: '원가율', v: b.cost }, { k: '판관비율', v: b.sga }].sort((x, y) => Math.abs(y.v) - Math.abs(x.v));
    const main = parts[0];
    ps.push(`영업이익 변화 ${b.curOp - b.prevOp >= 0 ? '+' : ''}${won(b.curOp - b.prevOp)}원 중 가장 큰 몫은 ${main.k}(${main.v >= 0 ? '+' : ''}${won(main.v)}원)이에요. ${main.k === '판매 규모' ? (main.v >= 0 ? '더 많이 팔아서 번 이익이에요.' : '덜 팔아서 줄어든 이익이에요.') : main.k === '원가율' ? (main.v >= 0 ? '원가율이 낮아져(가격 인상·제품 구성 개선 등) 이익이 늘었어요.' : '원가율이 올라 이익을 갉아먹었어요.') : main.v >= 0 ? '판관비를 매출보다 덜 늘려 비용을 아꼈어요.' : '판관비가 매출보다 빨리 늘었어요.'}`);
  }
  if (isNum(net) && isNum(op) && op > 0) ps.push(`순이익은 ${won(net)}원${isNum(netP) ? `(전년 ${won(netP)}원)` : ''}으로 영업이익의 ${((net / op) * 100).toFixed(0)}% 수준이에요.${net / op > 1.1 ? ' 영업 외 이익(금융·지분법 등)이 컸어요.' : net / op < 0.6 ? ' 영업 외 비용이나 세금 부담이 컸어요.' : ''}`);
  if (isNum(cfo) && isNum(net) && net > 0) ps.push(`영업현금흐름은 ${won(cfo)}원으로 순이익 대비 ${((cfo / net) * 100).toFixed(0)}%예요. ${cfo / net >= 1 ? '이익이 현금으로 잘 들어오고 있어요.' : cfo / net < 0.5 ? '이익에 비해 현금 유입이 약해요. 재고·매출채권 증가를 확인해 보세요.' : ''}`);
  return ps.map((p) => <p key={p}>{p}</p>);
}
