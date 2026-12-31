import { useEffect, useMemo, useState } from 'react';
import { useApi, pct, num, mult, money, signClass, ago, kDate, isNum, watch, useWatchlist, price as fmtPrice, amount, marketOf, won } from '../lib';
import { VERDICTS } from '../analysis';
import { technicals, chartSignals, comboC, risk as riskOf, peers, peerStats, leaders, plainMean, scores, aiPrompt, METRIC_ROWS, setCurrency, type StockData, type Universe, type UStock } from '../analysis';
import { useKrBand } from '../kr';
import { attractiveness } from '../../shared/fundamentals';
import { BellCurve, PerBandChart, PriceChart, ScoreBars, OVERLAYS, PANES, type OverlayId, type PaneId } from '../components/charts';
import { useMacro } from './Home';
import { exportNode } from '../export';
import AiPanel from '../components/AiPanel';

const RANGES = [['6개월', 126], ['1년', 252], ['3년', 756], ['5년', 1260]] as const;

export default function StockPage({ symbol }: { symbol: string }) {
  const mk = marketOf(symbol);
  const kr = mk === 'KR';
  setCurrency(mk);
  const s = useApi<StockData & { kr?: any; monthly?: { t: number; c: number }[]; splits?: any[]; benchName?: string }>(`/api/stock/${symbol}`);
  const u = useApi<Universe>(kr ? '/data/universe-kr.json' : '/data/universe.json');
  const macro = useMacro(mk);
  const news = useApi<any[]>(kr ? (s.data ? `/api/news?q=${encodeURIComponent(s.data.name)}&days=14&lang=ko` : null) : `/api/news?q=${encodeURIComponent(`${symbol} stock`)}&days=14`);
  const krb = useKrBand(kr ? symbol : '', kr ? s.data?.monthly : undefined, s.data?.price, s.data?.splits);
  const P = (v: number | null | undefined, dd = 2) => fmtPrice(v, mk, dd);
  const wl = useWatchlist();
  const [overlays, setOverlays] = useState<Set<OverlayId>>(new Set(['sma20', 'sma50', 'sma200', 'sr']));
  const [panes, setPanes] = useState<Set<PaneId>>(new Set(['rsi']));
  const [range, setRange] = useState(252);

  const raw = s.data;
  const d = useMemo(() => (raw && kr && raw.fundamentals ? { ...raw, fundamentals: { ...raw.fundamentals, band: krb.band as NonNullable<StockData['fundamentals']>['band'] } } : raw), [raw, kr, krb.band]);
  const tech = useMemo(() => (d && d.bars.length > 60 ? technicals(d.bars) : null), [d]);
  const rk = useMemo(() => (d && d.bars.length > 60 ? riskOf(d.bars, d.spyBars) : null), [d]);
  const krPeers = useMemo(() => (d?.kr?.peers?.length ? { list: d.kr.peers.map((p: any) => ({ symbol: p.symbol, name: p.name, m: p.m, themes: [] }) as unknown as UStock), basis: '네이버 업종 비교 종목' } : undefined), [d]);
  const pr = useMemo(() => peers(symbol, d?.sec?.sic, u.data, krPeers), [symbol, d, u.data, krPeers]);
  const top = useMemo(() => leaders(symbol, u.data, pr.list), [symbol, u.data, pr]);
  const krFlow = useMemo(() => {
    const inv = d?.kr?.investor as { date: string; foreign: number; organ: number; individual: number; close: number; foreignRatio: number | null }[] | undefined;
    if (!inv?.length || !d) return null;
    const vol20 = d.bars.slice(-20).reduce((a, b) => a + b.v, 0);
    const sum = (k: 'foreign' | 'organ' | 'individual', n: number) => inv.slice(-n).reduce((a, x) => a + x[k], 0);
    const val = (k: 'foreign' | 'organ' | 'individual', n: number) => inv.slice(-n).reduce((a, x) => a + x[k] * x.close, 0);
    const fr = inv.map((x) => x.foreignRatio).filter(isNum);
    return { inv, f5: sum('foreign', 5), f20: sum('foreign', 20), o5: sum('organ', 5), o20: sum('organ', 20), i20: sum('individual', 20), fv5: val('foreign', 5), fv20: val('foreign', 20), ov5: val('organ', 5), ov20: val('organ', 20), vol20, ratio: fr[fr.length - 1] ?? null, ratioChg: fr.length > 20 ? fr[fr.length - 1] - fr[fr.length - 21] : null };
  }, [d]);
  const sc = useMemo(() => (d && tech && rk ? scores(d, tech, rk, pr.list, macro.data, { instPct: d.detail?.instPct ?? null, shortPct: d.detail?.shortPctFloat ?? null, foreign20: krFlow && krFlow.vol20 ? krFlow.f20 / krFlow.vol20 : null, organ20: krFlow && krFlow.vol20 ? krFlow.o20 / krFlow.vol20 : null }) : null), [d, tech, rk, pr, macro.data, krFlow]);
  const band = d?.fundamentals?.band;
  const att = attractiveness(band?.z ?? null);

  useEffect(() => {
    if (sc && d) watch.remember(d.symbol, { grade: sc.grade, verdict: sc.verdict?.label, score: sc.total ?? 0, z: band?.z ?? null, at: new Date().toISOString() });
  }, [sc, d, band]);

  if (s.loading) return <div><div className="skeleton" style={{ height: 300 }} /><div className="skeleton" style={{ height: 480, marginTop: 14 }} /></div>;
  if (s.error || !d) return <div className="err">{symbol} 데이터를 불러오지 못했어요: {s.error}. {kr ? '종목코드 6자리가 맞는지 확인해 주세요.' : '티커가 맞는지 확인해 주세요.'}</div>;
  if (!tech || !rk || !sc) return <div className="err">{symbol}은 거래 기록이 너무 짧아 분석할 수 없어요.</div>;

  const m = d.fundamentals?.metrics;
  const chg = d.prevClose ? d.price / d.prevClose - 1 : null;
  const watched = wl.some((w) => w.symbol === d.symbol);
  const signals = chartSignals(tech);
  const cc = comboC(tech);
  const toggle = <T,>(set: Set<T>, v: T, f: (s: Set<T>) => void) => { const n = new Set(set); n.has(v) ? n.delete(v) : n.add(v); f(n); };
  const zTone = band?.z == null ? 'var(--ink)' : band.z <= -1 ? 'var(--cheap)' : band.z >= 1 ? 'var(--rich)' : 'var(--ink)';
  const det = d.detail;

  return (
    <div id="report">
      <section className="hero">
        <div className="panel hero-id">
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
            <div><h1>{kr ? d.name : d.symbol}</h1><div className="co">{kr ? `${d.symbol} · ${d.kr?.marketName ?? ''}` : d.name}{d.sec?.sicDesc ? ` · ${d.sec.sicDesc}` : ''}</div></div>
            <button className={`btn ${watched ? 'dark' : ''} no-export`} onClick={() => watch.toggle({ symbol: d.symbol, name: d.name, addedPrice: d.price })} aria-pressed={watched}>{watched ? '★ 관심 종목' : '☆ 관심 추가'}</button>
          </div>
          <div className="price num">{P(d.price)}</div>
          <div className={`price-chg num ${signClass(chg)}`}>{pct(chg, 2)} 전일 대비</div>
          <div className="grade-box">
            <div className={`grade ${sc.grade}`}>{sc.grade}</div>
            <div>
              <b style={{ fontSize: 18 }}>종합 {sc.total}점 {sc.verdict && <span className={`pill ${sc.verdict.tone}`} style={{ marginLeft: 6, fontSize: 14 }}>{sc.verdict.label}</span>}</b>
              <div className="muted small">가치 25 · 수익성 20 · 성장 15 · 추세 10 · 수급 10 · 안정성 10 · 매크로 10</div>
            </div>
          </div>
          {isNum(sc.total) && <ScoreBar score={sc.total} />}
          {sc.verdict && <p className="small" style={{ margin: '10px 0 0' }}>{sc.verdict.how}{sc.verdict.note ? `. ${sc.verdict.note}` : ''}</p>}
          <details className="no-export" style={{ marginTop: 8 }}>
            <summary className="small" style={{ cursor: 'pointer', fontWeight: 600 }}>점수 구간 기준 보기</summary>
            <table className="t" style={{ marginTop: 6 }}>
              <tbody>{VERDICTS.map((v, i) => <tr key={v.key}><td style={{ textAlign: 'left' }}><span className={`pill ${v.tone}`}>{v.label}</span></td><td>{i === 0 ? `${v.min}점 이상` : v.min < 0 ? `${VERDICTS[i - 1].min}점 미만` : `${v.min}~${VERDICTS[i - 1].min - 1}점`}</td><td className="muted small" style={{ textAlign: 'left', whiteSpace: 'normal' }}>{v.how}</td></tr>)}</tbody>
            </table>
            <p className="muted small" style={{ margin: '6px 0 0' }}>PER 밴드 +2σ 위(과열)면 점수가 높아도 보유로 낮춰요. 아직 과거 데이터로 검증하지 않은 참고 기준이에요.</p>
          </details>
          <div className="actions no-export">
            <button className="btn" onClick={() => exportNode('report', `${d.symbol}-리포트`, 'png')}>이미지로 저장</button>
            <button className="btn" onClick={() => exportNode('report', `${d.symbol}-리포트`, 'pdf')}>PDF로 저장</button>
            {kr && <a className="btn primary" href={`#/dart/${d.symbol}`}>공시지표보기</a>}
            <a className={`btn ${kr ? '' : 'primary'}`} href="#ai" onClick={(e) => { e.preventDefault(); document.getElementById('ai')?.scrollIntoView({ behavior: 'smooth' }); }}>AI 의견 받기</a>
          </div>
        </div>
        <div className="panel">
          <div className="sigma-head">
            <div>
              <b>주식의 코드 · PER 표준분포</b>
              <div className="muted small">과거 {band?.years ?? 0}년 월별 PER의 평균과 표준편차 기준</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="sigma-z num" style={{ color: zTone }}>{isNum(band?.z) ? `${band!.z! > 0 ? '+' : ''}${band!.z!.toFixed(2)}σ` : '–'}</div>
              <div className="sigma-label">{att.label}</div>
            </div>
          </div>
          {band && band.mean != null ? <BellCurve band={band} won={kr} /> : kr && krb.loading ? <div className="empty"><b>DART에서 분기 EPS를 받는 중이에요 ({Math.round(krb.progress * 100)}%)</b>보고서 하나에 몇 초씩 걸려요. 한 번 받으면 저장돼서 다음엔 빨라요.</div> : <div className="empty"><b>PER 밴드를 계산할 수 없어요</b>{kr && !d.kr?.dart ? 'DART 키가 설정되지 않았어요.' : '적자 기간이 길거나 흑자 이력이 1년보다 짧아요.'} 아래 PSR·성장률 비교를 참고해 주세요.</div>}
          {att.score != null && (
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 6 }}>
              <span className="pill brand">매수 매력도 {att.score}/100</span>
              <span className="pill">현재 PER {mult(band!.current)}</span>
              <span className="pill">평균 {mult(band!.mean)} · σ {num(band!.sd, 1)}</span>
            </div>
          )}
        </div>
      </section>

      <nav className="subnav no-export">
        {[['summary', '종합'], ['value', '가치평가'], ['peer', '지표 비교'], ['chart', '차트'], ['quant', '퀀트'], ['flow', '수급'], ['risk', '리스크'], ['earn', '실적·공시'], ['news', '뉴스'], ['ai', 'AI 의견']].map(([id, l]) => <a key={id} href={`#${id}`} onClick={(e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>{l}</a>)}
      </nav>

      <section className="section" id="summary">
        <h2>종합 판단</h2>
        <p className="lead">항목별 0~100점. 차트 점수는 지난 백테스트에서 수익 기여가 확인되지 않아 비중을 10%로 낮췄어요.</p>
        <div className="grid g2">
          <div className="panel"><ScoreBars list={sc.list} /></div>
          <div className="panel">
            <b>한눈에 보기</b>
            <ul className="reasons" style={{ marginTop: 12 }}>
              {summaryLines(d, tech, rk, cc, macro.data, krFlow).map((l) => <li key={l.text}><span className={`dot ${l.sign > 0 ? 'p' : l.sign < 0 ? 'n' : 'z'}`}>{l.sign > 0 ? '+' : l.sign < 0 ? '−' : '·'}</span>{l.text}</li>)}
            </ul>
          </div>
        </div>
      </section>

      <section className="section" id="value">
        <h2>가치평가: PER 밴드</h2>
        <p className="lead">주가 = EPS × PER. 검은 선이 실제 주가, 색 선은 그 시점 EPS에 과거 평균 PER ±1·2σ를 곱한 가격이에요. 아래쪽 초록 선에 가까울수록 싸요. 세로축은 로그 눈금이에요.</p>
        {band && band.mean != null ? (
          <div className="grid band-grid" style={{ alignItems: 'start' }}>
            <div className="panel"><PerBandChart band={band} won={kr} /></div>
            <div className="panel">
              <b>밴드별 적정 주가</b>
              <div className="muted small">최근 4분기 EPS {kr ? P(krb.ttmEps) : `$${num(m?.eps)}`} 기준{kr ? ` · ${krb.source}` : ''}</div>
              <table className="t" style={{ marginTop: 10 }}>
                <tbody>
                  {band.bandPrices.slice().reverse().map((b) => (
                    <tr key={b.k}><td>{b.k === 0 ? '평균' : `${b.k > 0 ? '+' : ''}${b.k}σ`} <span className="muted small">{mult(band.mean! + b.k * band.sd!)}</span></td><td className="num"><b>{P(b.price, 0)}</b></td><td className={`num small ${signClass(b.price / d.price - 1)}`}>{pct(b.price / d.price - 1, 0)}</td></tr>
                  ))}
                </tbody>
              </table>
              <div className="stat"><span className="k">분기 연환산 PER</span><span className="v num">{mult(m?.perAnnualized)}</span><span className="d">고성장주는 다음 분기 연환산 EPS로 보는 게 맞아요 (6강)</span></div>
              {det?.forwardPE && <div className="stat"><span className="k">선행 PER (애널리스트 추정)</span><span className="v num">{mult(det.forwardPE)}</span></div>}
              {kr && isNum(d.kr?.naver?.cnsPer) && <div className="stat"><span className="k">추정 PER (증권사 컨센서스)</span><span className="v num">{mult(d.kr.naver.cnsPer)}</span><span className="d">추정 EPS {P(d.kr.naver.cnsEps)} 기준</span></div>}
              <div className="stat" style={{ borderBottom: 0 }}><span className="k">{kr ? '배당수익률' : '주주환원율'}</span><span className="v num">{pct(m?.shareholderYield, 1, false)}</span><span className="d">{kr ? '자사주 매입·소각은 공시 목록에서 확인하세요. 밸류업 기업은 이게 안전마진 (2강)' : '배당 + 자사주 매입. 고금리기엔 성장 기대보다 이게 안전마진 (2강)'}</span></div>
            </div>
          </div>
        ) : <div className="panel empty"><b>PER 밴드를 그릴 수 없어요</b>{kr ? (krb.loading ? `DART 분기 EPS를 받는 중이에요 (${Math.round(krb.progress * 100)}%).` : '흑자 이력이 짧거나 DART 재무자료가 없는 종목이에요.') : '흑자 이력이 짧거나 SEC 재무자료가 없는 종목이에요.'}</div>}
      </section>

      <section className="section" id="peer">
        <h2>기본 지표와 동종업계 비교</h2>
        <p className="lead">업종 비교: {pr.basis || '없음'} ({pr.list.length}개사). 상위 평균: {top.basis} 시가총액 상위 {top.list.length}개사{top.list.length ? ` (${top.list.slice(0, 5).map((s) => kr ? s.name : s.symbol).join(', ')}${top.list.length > 5 ? ' 등' : ''})` : ''}. 판단은 상위 평균과 비교해요.</p>
        <div className="panel scroll-x" style={{ padding: '8px 12px' }}>
          <table className="t">
            <thead><tr><th>지표</th><th>{kr ? d.name : d.symbol}</th><th>섹터 상위 {top.list.length} 평균</th><th>업종 중앙값</th><th>업종 평균*</th><th>판단</th><th style={{ textAlign: 'left' }}>뜻</th></tr></thead>
            <tbody>
              {METRIC_ROWS.map((r) => {
                const v = m?.[r.key] as number | null | undefined;
                const st = peerStats(pr.list, r.key);
                const tm = plainMean(top.list, r.key);
                const ref = isNum(tm) ? tm : st.median;
                if (!isNum(v) && !isNum(tm) && !isNum(st.median)) return null; // 이 시장에서 못 구하는 지표는 숨김
                const who = isNum(tm) ? '상위사' : '업종';
                const f = (x: number | null | undefined) => (r.fmt === '%' ? pct(x, 1, false) : mult(x, 1));
                let verdict: { t: string; c: string } = { t: '–', c: '' };
                if (isNum(v) && isNum(ref)) {
                  const better = r.better === 'low' ? v < ref : v > ref;
                  verdict = r.better === 'low' ? { t: better ? `${who}보다 쌈` : `${who}보다 비쌈`, c: better ? 'pill good' : 'pill warn' } : { t: better ? `${who}보다 좋음` : `${who}보다 낮음`, c: better ? 'pill good' : 'pill warn' };
                }
                return <tr key={r.key}><td><b>{r.label}</b></td><td className="num"><b>{f(v)}</b></td><td className="num"><b>{f(tm)}</b></td><td className="num">{f(st.median)}</td><td className="num muted">{f(st.mean)}</td><td>{verdict.c ? <span className={verdict.c}>{verdict.t}</span> : '–'}</td><td className="muted small" style={{ textAlign: 'left', whiteSpace: 'normal', minWidth: 220 }}>{r.hint}</td></tr>;
              })}
            </tbody>
          </table>
          <p className="muted small" style={{ margin: '10px 2px 4px' }}>* 업종 평균은 위아래 10%를 뺀 절사평균, 상위 평균은 최고·최저 하나씩 뺀 평균. 재무 기준일 {m?.asOf ?? '–'} ({kr ? '네이버 증권, 유동비율 자리는 당좌비율' : 'SEC 공시'}) · 시가총액 {amount(m?.marketCap, mk)} · 매출(4분기) {amount(m?.revenueTTM, mk)} · 순이익(4분기) {amount(m?.netIncomeTTM, mk)}</p>
        </div>
      </section>

      <section className="section" id="chart">
        <h2>차트 자리</h2>
        <p className="lead">버튼으로 지표를 켜고 끌 수 있어요. 기술적이론 강의 지표와 퀀트 조합C 지표를 구분해 두었어요.</p>
        <div className="panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
            <div className="seg" role="group" aria-label="기간">{RANGES.map(([l, n]) => <button key={l} className={range === n ? 'on' : ''} onClick={() => setRange(n)}>{l}</button>)}</div>
            <div className="toggles" style={{ margin: 0 }}>{PANES.map((p) => <button key={p.id} className={`toggle ${panes.has(p.id) ? 'on' : ''}`} onClick={() => toggle(panes, p.id, setPanes)}>{p.label} 패널</button>)}</div>
          </div>
          {['기술적이론', '퀀트 조합C', '퀀트 참고'].map((g) => (
            <div className="toggles" key={g}>
              <span className="muted small" style={{ alignSelf: 'center', minWidth: 72 }}>{g}</span>
              {OVERLAYS.filter((o) => o.group === g).map((o) => <button key={o.id} className={`toggle ${overlays.has(o.id) ? 'on' : ''}`} onClick={() => toggle(overlays, o.id, setOverlays)} aria-pressed={overlays.has(o.id)}><i style={{ background: o.color }} />{o.label}</button>)}
            </div>
          ))}
          <PriceChart bars={d.bars} tech={tech} overlays={overlays} panes={panes} range={range} />
        </div>
        <div className="signals" style={{ marginTop: 14 }}>
          {signals.map((x) => (
            <div className="sig" key={x.label}>
              <div className="sig-top"><b>{x.label}</b><span className={`pill ${x.tone}`}>{x.value}</span></div>
              <p>{x.why}</p>
              <div className="src">{x.source}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="section" id="quant">
        <h2>퀀트 체크: 조합C</h2>
        <p className="lead">지식허브 현재 최선 전략. EMA200 위에서만, 돈치안 상단 돌파에 들어가고, ATR 트레일링 스탑과 2% 리스크로 나와요. 코인 4시간봉에서 검증된 규칙이라 주식 일봉에는 참고용이에요.</p>
        <div className="grid g2">
          <div className="panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><b>진입 조건</b><span className={`pill ${cc.state === '진입 조건 충족' ? 'good' : cc.state.startsWith('방향') ? 'warn' : 'bad'}`}>{cc.state}</span></div>
            {cc.rows.map((r) => <div className="check" key={r.name}><span className={`mark ${r.pass ? 'y' : 'n'}`}>{r.pass ? '✓' : '–'}</span><div><b>{r.name}</b> <span className="muted small">{r.role}</span><div className="small muted">{r.detail}</div></div></div>)}
          </div>
          <div className="panel">
            <b>손절과 비중</b>
            <div className="stat"><span className="k">ATR 트레일링 스탑 (ATR 14 × 4.5)</span><span className="v num">{P(cc.stop)}</span><span className="d">현재가보다 {pct(cc.riskPct, 1, false)} 아래. 오르면 따라 올리고 내리지 않아요</span></div>
            <div className="stat"><span className="k">2% 리스크 기준 최대 비중</span><span className="v num">{pct(cc.positionPct, 0, false)}</span><span className="d">스탑에 닿아도 계좌의 2%만 잃도록 맞춘 비중</span></div>
            <div className="stat" style={{ borderBottom: 0 }}><span className="k">12-1개월 모멘텀 · 6개월 {kr ? d.benchName ?? '코스피' : 'S&P'} 대비</span><span className={`v num ${signClass(rk.mom12_1)}`}>{pct(rk.mom12_1, 0)} · {pct(rk.rs6m, 0)}p</span><span className="d">최근 1개월을 뺀 1년 수익. 학술적으로 가장 오래 검증된 퀀트 팩터</span></div>
          </div>
        </div>
      </section>

      <section className="section" id="flow">
        <h2>수급</h2>
        {kr ? (
          <>
            <p className="lead">한국은 투자자별 순매수가 매일 공개돼요. 외국인·기관이 5일·20일 동안 산 만큼(주식 수 × 그날 종가로 추정한 금액)과 외국인 보유율 변화를 봐요.</p>
            {krFlow ? (
              <>
                <div className="grid g4">
                  <Stat k="외국인 순매수 (5일)" v={`${won(krFlow.fv5)}원`} d={`${krFlow.f5.toLocaleString()}주`} tone={krFlow.f5} />
                  <Stat k="외국인 순매수 (20일)" v={`${won(krFlow.fv20)}원`} d={`20일 거래량의 ${krFlow.vol20 ? ((krFlow.f20 / krFlow.vol20) * 100).toFixed(1) : '–'}%`} tone={krFlow.f20} />
                  <Stat k="기관 순매수 (5일)" v={`${won(krFlow.ov5)}원`} d={`${krFlow.o5.toLocaleString()}주`} tone={krFlow.o5} />
                  <Stat k="기관 순매수 (20일)" v={`${won(krFlow.ov20)}원`} d={`20일 거래량의 ${krFlow.vol20 ? ((krFlow.o20 / krFlow.vol20) * 100).toFixed(1) : '–'}%`} tone={krFlow.o20} />
                  <Stat k="외국인 보유율" v={isNum(krFlow.ratio) ? `${krFlow.ratio.toFixed(2)}%` : '–'} d={isNum(krFlow.ratioChg) ? `20일 ${krFlow.ratioChg > 0 ? '+' : ''}${krFlow.ratioChg.toFixed(2)}%p` : ''} />
                  <Stat k="개인 순매수 (20일)" v={`${krFlow.i20.toLocaleString()}주`} d={krFlow.f20 < 0 && krFlow.i20 > 0 ? '외국인이 판 물량을 개인이 받는 중' : krFlow.f20 > 0 && krFlow.o20 > 0 ? '외국인·기관 쌍끌이 매수' : ''} />
                  <Stat k="자금흐름 CMF (20일)" v={num(tech.flow.cmf)} d={tech.flow.cmf != null ? (tech.flow.cmf > 0.05 ? '종가가 고가 쪽, 돈이 들어옴' : tech.flow.cmf < -0.05 ? '종가가 저가 쪽, 돈이 빠짐' : '중립') : ''} />
                  <Stat k="상승일/하락일 거래량 (20일)" v={num(tech.flow.ud20)} d={tech.flow.ud20 != null ? (tech.flow.ud20 > 1.2 ? '매집 우위' : tech.flow.ud20 < 0.8 ? '분산 우위' : '균형') : ''} />
                </div>
                <div className="panel" style={{ marginTop: 14 }}><FlowBars inv={krFlow.inv.slice(-20)} /></div>
              </>
            ) : <div className="panel empty"><b>투자자별 매매 동향을 받지 못했어요</b>네이버 증권 응답이 없어요. 잠시 뒤 다시 열어 보세요.</div>}
          </>
        ) : (
          <>
        <p className="lead">미국은 한국처럼 외국인·기관 일별 순매수가 공개되지 않아요. 대신 보유 비율, 공매도, 내부자 거래, 거래량으로 본 매집·분산을 봐요.</p>
        <div className="grid g4">
          <Stat k="상승일/하락일 거래량 (5일)" v={num(tech.flow.ud5)} d={tech.flow.ud5 != null ? (tech.flow.ud5 > 1.2 ? '오른 날 거래가 많음, 매집 우위' : tech.flow.ud5 < 0.8 ? '내린 날 거래가 많음, 분산 우위' : '균형') : ''} />
          <Stat k="상승일/하락일 거래량 (20일)" v={num(tech.flow.ud20)} d={tech.flow.ud20 != null ? (tech.flow.ud20 > 1.2 ? '매집 우위' : tech.flow.ud20 < 0.8 ? '분산 우위' : '균형') : ''} />
          <Stat k="자금흐름 CMF (20일)" v={num(tech.flow.cmf)} d={tech.flow.cmf != null ? (tech.flow.cmf > 0.05 ? '종가가 고가 쪽, 돈이 들어옴' : tech.flow.cmf < -0.05 ? '종가가 저가 쪽, 돈이 빠짐' : '중립') : ''} />
          <Stat k="MFI (14일)" v={num(tech.flow.mfi, 0)} d="거래량을 실은 RSI. 80 위 과열, 20 아래 침체" />
          <Stat k="기관 보유 비율" v={pct(det?.instPct, 1, false)} d={det ? '13F 공시 기준' : '야후 상세 데이터를 못 받았어요'} />
          <Stat k="내부자 보유 비율" v={pct(det?.insiderPct, 1, false)} d="" />
          <Stat k="공매도 비율 (유통주식 대비)" v={pct(det?.shortPctFloat, 1, false)} d={det?.shortRatio ? `숏커버까지 ${det.shortRatio.toFixed(1)}일` : ''} />
          <Stat k="최근 90일 내부자 거래 공시" v={d.sec ? `${d.sec.form4Count90d}건` : '–'} d="SEC Form 4. 건수가 많으면 공시 원문에서 매수/매도 확인" />
        </div>
          </>
        )}
      </section>

      <section className="section" id="risk">
        <h2>리스크</h2>
        <div className="grid g4">
          <Stat k="변동성 (60일, 연환산)" v={pct(rk.vol60, 0, false)} d={`20일 ${pct(rk.vol20, 0, false)}`} />
          <Stat k={`베타 (${kr ? d.benchName ?? '코스피' : 'S&P'} 대비 1년)`} v={num(rk.beta)} d={rk.beta != null ? (rk.beta > 1.3 ? '시장보다 크게 출렁여요' : rk.beta < 0.8 ? '시장보다 덜 움직여요' : '시장과 비슷') : ''} />
          <Stat k="최대낙폭" v={pct(rk.mdd1y, 0)} d={`1년 · 3년 ${pct(rk.mdd3y, 0)}`} />
          <Stat k="일간 VaR 95%" v={pct(rk.var95, 1)} d="20번에 1번은 하루에 이보다 더 빠져요" />
          <Stat k="샤프 지수 (1년)" v={num(rk.sharpe)} d="위험 1단위당 초과수익. 1 이상이면 양호" />
          <Stat k="소르티노 (1년)" v={num(rk.sortino)} d="하락 변동성만 위험으로 본 샤프" />
          <Stat k={`${kr ? d.benchName ?? '코스피' : 'S&P'}와 상관계수`} v={num(rk.corr)} d="1에 가까울수록 시장과 같이 움직여요" />
          <Stat k="1년 수익률" v={pct(rk.ret1y, 0)} d="" />
        </div>
      </section>

      <section className="section" id="earn">
        <h2>실적과 공시</h2>
        {kr ? (
          <div className="grid g2" style={{ alignItems: 'start' }}>
            <div className="panel">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
                <b>분기 실적 (네이버 증권, 억원)</b>
                <span className="pill brand">다음 정기보고서 기한 {d.earnings.date ? kDate(d.earnings.date) : '미정'}</span>
              </div>
              <KrQuarterTable fin={d.kr?.quarter} />
              {d.kr?.consensus?.target && <div className="small" style={{ marginTop: 12 }}>증권사 목표주가 평균 <b>{P(d.kr.consensus.target)}</b> ({pct(d.kr.consensus.target / d.price - 1, 0)}) · 투자의견 {d.kr.consensus.recomm ?? '–'}/5 · {d.kr.consensus.at} 기준</div>}
              <a className="btn primary" style={{ marginTop: 14 }} href={`#/dart/${d.symbol}`}>공시지표보기: 손익·재무상태·현금흐름 자세히</a>
            </div>
            <div className="panel">
              <b>최근 주요 공시 (DART)</b>
              <ul className="news">
                {(d.kr?.major?.length ? d.kr.major : d.kr?.filings ?? []).slice(0, 10).map((f: any) => <li key={f.url}><a href={f.url} target="_blank" rel="noreferrer">{f.title}</a><div className="meta">{f.date} · {f.filer}</div></li>)}
                {!d.kr?.dart && <li className="muted">DART 키(DART_API_KEY)가 설정되지 않아 공시를 불러오지 않았어요.</li>}
              </ul>
            </div>
          </div>
        ) : (
        <div className="grid g2" style={{ alignItems: 'start' }}>
          <div className="panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <b>분기 실적 (SEC)</b>
              <span className="pill brand">다음 실적 {d.earnings.date ? kDate(d.earnings.date) : '미정'}{d.earnings.estimated ? ' (추정)' : ''}</span>
            </div>
            <div className="scroll-x">
              <table className="t" style={{ marginTop: 8 }}>
                <thead><tr><th>분기 말</th><th>매출</th><th>영업이익</th><th>순이익</th><th>EPS</th></tr></thead>
                <tbody>{(d.fundamentals?.quarters ?? []).slice().reverse().map((q) => <tr key={q.end}><td>{q.end}</td><td>{money(q.revenue)}</td><td>{money(q.opIncome)}</td><td>{money(q.netIncome)}</td><td>{isNum(q.eps) ? `$${q.eps.toFixed(2)}` : '–'}</td></tr>)}</tbody>
              </table>
            </div>
            {det?.targetMean && (
              <div style={{ marginTop: 14 }}>
                <b>애널리스트</b>
                <div className="small" style={{ marginTop: 6 }}>목표가 평균 <b>${num(det.targetMean)}</b> ({pct(det.targetMean / d.price - 1, 0)}) · 범위 ${num(det.targetLow, 0)}~${num(det.targetHigh, 0)} · {det.analysts}명 · 의견 {det.recKey}</div>
                {det.trend?.filter((t) => t.up30 != null).slice(0, 2).map((t) => <div key={t.period} className="small muted">{t.period} EPS 추정 30일 상향 {t.up30} / 하향 {t.down30}</div>)}
              </div>
            )}
          </div>
          <div className="panel">
            <b>최근 주요 공시</b>
            <ul className="news">
              {(d.sec?.filings ?? []).slice(0, 8).map((f) => <li key={f.url}><a href={f.url} target="_blank" rel="noreferrer"><span className="pill" style={{ marginRight: 8 }}>{f.form}</span>{filingName(f.form, f.items)}</a><div className="meta">{f.date}</div></li>)}
              {!d.sec && <li className="muted">SEC 공시를 찾지 못했어요 (해외 상장사일 수 있어요).</li>}
            </ul>
          </div>
        </div>
        )}
      </section>

      <section className="section" id="news">
        <h2>종목 뉴스</h2>
        <div className="panel">
          <ul className="news">
            {(news.data ?? []).slice(0, 12).map((n) => <li key={n.link}><a href={n.link} target="_blank" rel="noreferrer">{n.title}</a><div className="meta">{n.source} · {ago(n.date)}</div></li>)}
            {news.loading && <li className="muted">뉴스를 불러오는 중…</li>}
            {news.data && !news.data.length && <li className="muted">최근 2주 뉴스가 없어요.</li>}
          </ul>
        </div>
      </section>

      <section className="section" id="ai">
        <h2>AI 의견</h2>
        <p className="lead">위 데이터와 매크로 장세를 묶어 Claude·Codex·Grok에게 의견을 물어요. "모두 묻기"를 누르면 한 번에 받아 나란히 볼 수 있어요. PC에서 연결 프로그램을 켜 두면 구독 한도 안에서 바로 받아와요.</p>
        <AiPanel symbol={d.symbol} prompt={aiPrompt(d, tech, rk, sc, pr.list, pr.basis, macro.data)} />
      </section>
      <p className="foot">데이터: {kr ? '시세 야후 파이낸스·네이버 증권, 투자지표·수급 네이버 증권, 재무·공시 DART, 뉴스 구글 뉴스.' : '시세 야후 파이낸스, 재무·공시 SEC EDGAR, 뉴스 구글 뉴스.'} {new Date(d.at).toLocaleString('ko-KR')} 기준. 참고용 분석이며 투자 권유가 아니에요.</p>
    </div>
  );
}

function Stat({ k, v, d, tone }: { k: string; v: string; d?: string; tone?: number }) {
  return <div className="tile"><span className="name">{k}</span><span className={`val num ${tone != null ? signClass(tone) : ''}`}>{v}</span>{d && <span className="hint" style={{ marginTop: 2 }}>{d}</span>}</div>;
}

// 외국인·기관 일별 순매수 (주) 막대
function FlowBars({ inv }: { inv: { date: string; foreign: number; organ: number }[] }) {
  const W = 1100, H = 220, pad = 26, mid = H / 2;
  const max = Math.max(1, ...inv.flatMap((x) => [Math.abs(x.foreign), Math.abs(x.organ)]));
  const bw = (W - pad * 2) / inv.length;
  const [hover, setHover] = useState<number | null>(null);
  const h = hover != null ? inv[hover] : null;
  return (
    <div>
      <div style={{ display: 'flex', gap: 14, fontSize: 13, marginBottom: 6, flexWrap: 'wrap' }}><b>최근 20일 순매수 (주)</b><span><i style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 3, background: 'var(--s6)', marginRight: 5 }} />외국인</span><span><i style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 3, background: 'var(--s1)', marginRight: 5 }} />기관</span>{h && <span className="muted">{h.date} · 외국인 {h.foreign.toLocaleString()} · 기관 {h.organ.toLocaleString()}</span>}</div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="외국인 기관 일별 순매수" onMouseLeave={() => setHover(null)}>
        <line x1={pad} x2={W - pad} y1={mid} y2={mid} stroke="var(--line)" />
        {inv.map((x, i) => {
          const x0 = pad + i * bw, half = Math.max(2, bw / 2 - 2);
          const fh = (Math.abs(x.foreign) / max) * (mid - 14), oh = (Math.abs(x.organ) / max) * (mid - 14);
          return (
            <g key={x.date} onMouseEnter={() => setHover(i)}>
              <rect x={x0} y={0} width={bw} height={H} fill={hover === i ? 'var(--line-2)' : 'transparent'} />
              <rect x={x0 + 1} y={x.foreign >= 0 ? mid - fh : mid} width={half} height={Math.max(1, fh)} rx={2} fill="var(--s6)" />
              <rect x={x0 + 1 + half + 2} y={x.organ >= 0 ? mid - oh : mid} width={half} height={Math.max(1, oh)} rx={2} fill="var(--s1)" />
            </g>
          );
        })}
        <text x={pad} y={H - 2} fontSize="11" fill="var(--ink-3)">{inv[0]?.date.slice(5)}</text>
        <text x={W - pad} y={H - 2} fontSize="11" fill="var(--ink-3)" textAnchor="end">{inv[inv.length - 1]?.date.slice(5)}</text>
        <text x={W - pad} y={12} fontSize="11" fill="var(--ink-3)" textAnchor="end">순매수 ↑</text>
        <text x={W - pad} y={H - 16} fontSize="11" fill="var(--ink-3)" textAnchor="end">순매도 ↓</text>
      </svg>
    </div>
  );
}

function KrQuarterTable({ fin }: { fin: any }) {
  if (!fin) return <p className="muted small">분기 실적을 받지 못했어요.</p>;
  const cols = fin.periods as { key: string; title: string; consensus: boolean }[];
  const rows = ['매출액', '영업이익', '당기순이익', '영업이익률', 'EPS', 'ROE'];
  return (
    <div className="scroll-x">
      <table className="t" style={{ marginTop: 8 }}>
        <thead><tr><th style={{ textAlign: 'left' }}>항목</th>{cols.map((c) => <th key={c.key}>{c.title.replace(/\.$/, '')}{c.consensus ? <div className="muted small">추정</div> : null}</th>)}</tr></thead>
        <tbody>{rows.filter((r) => fin.rows[r]).map((r) => <tr key={r}><td style={{ textAlign: 'left' }}><b>{r}</b></td>{cols.map((c) => { const v = fin.rows[r].vals[c.key]; return <td key={c.key} className={c.consensus ? 'muted' : ''}>{v == null ? '–' : /률|ROE/.test(r) ? `${v.toFixed(1)}%` : v.toLocaleString()}</td>; })}</tr>)}</tbody>
      </table>
    </div>
  );
}


function filingName(form: string, items?: string) {
  const map: Record<string, string> = { '10-K': '연간 보고서', '10-Q': '분기 보고서', '8-K': '수시 공시', 'DEF 14A': '주총 위임장', 'S-3': '증권 발행 등록', 'S-1': '상장 신고', 'SC 13G': '5% 이상 지분 보고', 'SC 13G/A': '5% 지분 변동', 'SC 13D': '경영 참여 목적 지분' };
  const it: Record<string, string> = { '2.02': '실적 발표', '5.02': '임원 변동', '1.01': '중요 계약', '7.01': 'IR 자료', '8.01': '기타 중요 사항', '5.07': '주총 결과', '2.01': '인수·매각 완료', '1.02': '계약 해지' };
  const extra = items ? items.split(',').map((x) => it[x.trim()]).filter(Boolean).join(', ') : '';
  return `${map[form] ?? form}${extra ? `: ${extra}` : ''}`;
}

function summaryLines(d: StockData, t: ReturnType<typeof technicals>, r: ReturnType<typeof riskOf>, cc: ReturnType<typeof comboC>, macro: any, krFlow?: { f20: number; o20: number; fv20: number; ov20: number } | null) {
  const out: { text: string; sign: number }[] = [];
  if (krFlow) out.push({ sign: krFlow.f20 + krFlow.o20 > 0 ? 1 : krFlow.f20 < 0 && krFlow.o20 < 0 ? -1 : 0, text: `20일 외국인 ${won(krFlow.fv20)}원, 기관 ${won(krFlow.ov20)}원 순매수(추정)` });
  const b = d.fundamentals?.band, m = d.fundamentals?.metrics;
  if (b?.z != null) out.push({ sign: b.z <= -1 ? 1 : b.z >= 1.5 ? -1 : 0, text: `PER ${b.current!.toFixed(1)}배로 ${b.years}년 평균(${b.mean!.toFixed(1)}배) 대비 ${b.z.toFixed(2)}σ, ${attractiveness(b.z).label}` });
  if (m?.revGrowth != null) out.push({ sign: m.revGrowth > 0.1 ? 1 : m.revGrowth < 0 ? -1 : 0, text: `매출 1년 성장 ${(m.revGrowth * 100).toFixed(0)}%${m.epsGrowth != null ? `, EPS ${(m.epsGrowth * 100).toFixed(0)}%` : ''}` });
  out.push({ sign: t.trend.state === '상승 추세' ? 1 : t.trend.state === '하락 추세' ? -1 : 0, text: `차트는 ${t.trend.state}, ${t.v.sma200 && t.v.price > t.v.sma200 ? '200일선 위' : '200일선 아래'}` });
  out.push({ sign: cc.state === '진입 조건 충족' ? 1 : cc.state.startsWith('진입 금지') ? -1 : 0, text: `퀀트 조합C: ${cc.state}` });
  if (r.beta != null) out.push({ sign: r.beta > 1.5 ? -1 : 0, text: `베타 ${r.beta.toFixed(2)}, 1년 최대낙폭 ${(r.mdd1y * 100).toFixed(0)}%` });
  if (macro) out.push({ sign: macro.regime.key === 'risk-on' ? 1 : macro.regime.key === 'risk-off' ? -1 : 0, text: `시장은 ${macro.regime.label}, 공포탐욕 ${macro.fearGreed.score} (${macro.fearGreed.label})` });
  if (d.earnings.date) {
    const days = Math.round((Date.parse(d.earnings.date) - Date.now()) / 86400000);
    if (days >= 0 && days <= 21) out.push({ sign: 0, text: `${(d as any).kr ? '정기보고서 기한' : '실적 발표'}까지 ${days}일 남았어요${d.earnings.estimated ? ' (추정일)' : ''}. 발표 전후 변동성에 주의` });
  }
  return out;
}

// 점수 막대: 0~100을 행동 구간으로 칠하고 지금 점수 위치를 표시
function ScoreBar({ score }: { score: number }) {
  const segs = [...VERDICTS].reverse().map((v, i, a) => ({ ...v, from: Math.max(0, v.min), to: i < a.length - 1 ? a[i + 1].min : 100 }));
  const x = Math.max(0, Math.min(100, score));
  return (
    <div className="vbar" role="img" aria-label={`종합 ${score}점, 100점 만점`}>
      <div className="track">
        {segs.map((s) => <i key={s.key} style={{ left: `${s.from}%`, width: `${s.to - s.from}%`, background: s.color }} title={`${s.label} ${s.from}~${s.to}점`} />)}
        <b className="mark" style={{ left: `${x}%` }}><span>{score}</span></b>
      </div>
      <div className="labels">{segs.map((s) => <span key={s.key} style={{ left: `${(s.from + s.to) / 2}%` }}>{s.label}</span>)}</div>
    </div>
  );
}
