import { useEffect, useMemo, useState } from 'react';
import { useApi, pct, num, mult, money, signClass, ago, kDate, isNum, watch, useWatchlist } from '../lib';
import { technicals, chartSignals, comboC, risk as riskOf, peers, peerStats, scores, aiPrompt, METRIC_ROWS, type StockData, type Universe } from '../analysis';
import { attractiveness } from '../../shared/fundamentals';
import { BellCurve, PerBandChart, PriceChart, ScoreBars, OVERLAYS, PANES, type OverlayId, type PaneId } from '../components/charts';
import { useMacro } from './Home';
import { exportNode } from '../export';
import AiPanel from '../components/AiPanel';

const RANGES = [['6개월', 126], ['1년', 252], ['3년', 756], ['5년', 1260]] as const;

export default function StockPage({ symbol }: { symbol: string }) {
  const s = useApi<StockData>(`/api/stock/${symbol}`);
  const u = useApi<Universe>('/data/universe.json');
  const macro = useMacro();
  const news = useApi<any[]>(`/api/news?q=${encodeURIComponent(`${symbol} stock`)}&days=14`);
  const wl = useWatchlist();
  const [overlays, setOverlays] = useState<Set<OverlayId>>(new Set(['sma20', 'sma50', 'sma200', 'sr']));
  const [panes, setPanes] = useState<Set<PaneId>>(new Set(['rsi']));
  const [range, setRange] = useState(252);

  const d = s.data;
  const tech = useMemo(() => (d && d.bars.length > 60 ? technicals(d.bars) : null), [d]);
  const rk = useMemo(() => (d && d.bars.length > 60 ? riskOf(d.bars, d.spyBars) : null), [d]);
  const pr = useMemo(() => peers(symbol, d?.sec?.sic, u.data), [symbol, d, u.data]);
  const sc = useMemo(() => (d && tech && rk ? scores(d, tech, rk, pr.list, macro.data, { instPct: d.detail?.instPct ?? null, shortPct: d.detail?.shortPctFloat ?? null }) : null), [d, tech, rk, pr, macro.data]);
  const band = d?.fundamentals?.band;
  const att = attractiveness(band?.z ?? null);

  useEffect(() => {
    if (sc && d) watch.remember(d.symbol, { grade: sc.grade, score: sc.total ?? 0, z: band?.z ?? null, at: new Date().toISOString() });
  }, [sc, d, band]);

  if (s.loading) return <div><div className="skeleton" style={{ height: 300 }} /><div className="skeleton" style={{ height: 480, marginTop: 14 }} /></div>;
  if (s.error || !d) return <div className="err">{symbol} 데이터를 불러오지 못했어요: {s.error}. 티커가 맞는지 확인해 주세요 (미국 상장 종목만 지원).</div>;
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
            <div><h1>{d.symbol}</h1><div className="co">{d.name}{d.sec?.sicDesc ? ` · ${d.sec.sicDesc}` : ''}</div></div>
            <button className={`btn ${watched ? 'dark' : ''} no-export`} onClick={() => watch.toggle({ symbol: d.symbol, name: d.name, addedPrice: d.price })} aria-pressed={watched}>{watched ? '★ 관심 종목' : '☆ 관심 추가'}</button>
          </div>
          <div className="price num">${num(d.price)}</div>
          <div className={`price-chg num ${signClass(chg)}`}>{pct(chg, 2)} 전일 대비</div>
          <div className="grade-box">
            <div className={`grade ${sc.grade}`}>{sc.grade}</div>
            <div>
              <b style={{ fontSize: 18 }}>종합 {sc.total}점</b>
              <div className="muted small">가치 25 · 수익성 20 · 성장 15 · 추세 10 · 수급 10 · 안정성 10 · 매크로 10</div>
            </div>
          </div>
          <div className="actions no-export">
            <button className="btn" onClick={() => exportNode('report', `${d.symbol}-리포트`, 'png')}>이미지로 저장</button>
            <button className="btn" onClick={() => exportNode('report', `${d.symbol}-리포트`, 'pdf')}>PDF로 저장</button>
            <a className="btn primary" href="#ai">AI 의견 받기</a>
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
          {band && band.mean != null ? <BellCurve band={band} /> : <div className="empty"><b>PER 밴드를 계산할 수 없어요</b>적자 기간이 길거나 흑자 이력이 1년보다 짧아요. 아래 PSR·성장률 비교를 참고해 주세요.</div>}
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
              {summaryLines(d, tech, rk, cc, macro.data).map((l) => <li key={l.text}><span className={`dot ${l.sign > 0 ? 'p' : l.sign < 0 ? 'n' : 'z'}`}>{l.sign > 0 ? '+' : l.sign < 0 ? '−' : '·'}</span>{l.text}</li>)}
            </ul>
          </div>
        </div>
      </section>

      <section className="section" id="value">
        <h2>가치평가: PER 밴드</h2>
        <p className="lead">주가 = EPS × PER. 검은 선이 실제 주가, 색 선은 그 시점 EPS에 과거 평균 PER ±1·2σ를 곱한 가격이에요. 아래쪽 초록 선에 가까울수록 싸요. 세로축은 로그 눈금이에요.</p>
        {band && band.mean != null ? (
          <div className="grid band-grid" style={{ alignItems: 'start' }}>
            <div className="panel"><PerBandChart band={band} /></div>
            <div className="panel">
              <b>밴드별 적정 주가</b>
              <div className="muted small">최근 4분기 EPS ${num(m?.eps)} 기준</div>
              <table className="t" style={{ marginTop: 10 }}>
                <tbody>
                  {band.bandPrices.slice().reverse().map((b) => (
                    <tr key={b.k}><td>{b.k === 0 ? '평균' : `${b.k > 0 ? '+' : ''}${b.k}σ`} <span className="muted small">{mult(band.mean! + b.k * band.sd!)}</span></td><td className="num"><b>${num(b.price, 0)}</b></td><td className={`num small ${signClass(b.price / d.price - 1)}`}>{pct(b.price / d.price - 1, 0)}</td></tr>
                  ))}
                </tbody>
              </table>
              <div className="stat"><span className="k">분기 연환산 PER</span><span className="v num">{mult(m?.perAnnualized)}</span><span className="d">고성장주는 다음 분기 연환산 EPS로 보는 게 맞아요 (6강)</span></div>
              {det?.forwardPE && <div className="stat"><span className="k">선행 PER (애널리스트 추정)</span><span className="v num">{mult(det.forwardPE)}</span></div>}
              <div className="stat" style={{ borderBottom: 0 }}><span className="k">주주환원율</span><span className="v num">{pct(m?.shareholderYield, 1, false)}</span><span className="d">배당 + 자사주 매입. 고금리기엔 성장 기대보다 이게 안전마진 (2강)</span></div>
            </div>
          </div>
        ) : <div className="panel empty"><b>PER 밴드를 그릴 수 없어요</b>흑자 이력이 짧거나 SEC 재무자료가 없는 종목이에요.</div>}
      </section>

      <section className="section" id="peer">
        <h2>기본 지표와 동종업계 비교</h2>
        <p className="lead">비교 대상: {pr.basis || '없음'} ({pr.list.length}개사). 중앙값은 극단값에 덜 흔들려서 기준으로 써요.</p>
        <div className="panel scroll-x" style={{ padding: '8px 12px' }}>
          <table className="t">
            <thead><tr><th>지표</th><th>{d.symbol}</th><th>업종 중앙값</th><th>업종 평균*</th><th>판단</th><th style={{ textAlign: 'left' }}>뜻</th></tr></thead>
            <tbody>
              {METRIC_ROWS.map((r) => {
                const v = m?.[r.key] as number | null | undefined;
                const st = peerStats(pr.list, r.key);
                const f = (x: number | null | undefined) => (r.fmt === '%' ? pct(x, 1, false) : mult(x, 1));
                let verdict: { t: string; c: string } = { t: '–', c: '' };
                if (isNum(v) && isNum(st.median)) {
                  const better = r.better === 'low' ? v < st.median : v > st.median;
                  verdict = r.better === 'low' ? { t: better ? '업종보다 쌈' : '업종보다 비쌈', c: better ? 'pill good' : 'pill warn' } : { t: better ? '업종보다 좋음' : '업종보다 낮음', c: better ? 'pill good' : 'pill warn' };
                }
                return <tr key={r.key}><td><b>{r.label}</b></td><td className="num"><b>{f(v)}</b></td><td className="num">{f(st.median)}</td><td className="num muted">{f(st.mean)}</td><td>{verdict.c ? <span className={verdict.c}>{verdict.t}</span> : '–'}</td><td className="muted small" style={{ textAlign: 'left', whiteSpace: 'normal', minWidth: 220 }}>{r.hint}</td></tr>;
              })}
            </tbody>
          </table>
          <p className="muted small" style={{ margin: '10px 2px 4px' }}>* 평균은 위아래 10%를 뺀 절사평균. 재무 기준일 {m?.asOf ?? '–'} (SEC 공시) · 시가총액 {money(m?.marketCap)} · 매출(4분기) {money(m?.revenueTTM)} · 순이익(4분기) {money(m?.netIncomeTTM)}</p>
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
            <div className="stat"><span className="k">ATR 트레일링 스탑 (ATR 14 × 4.5)</span><span className="v num">${num(cc.stop)}</span><span className="d">현재가보다 {pct(cc.riskPct, 1, false)} 아래. 오르면 따라 올리고 내리지 않아요</span></div>
            <div className="stat"><span className="k">2% 리스크 기준 최대 비중</span><span className="v num">{pct(cc.positionPct, 0, false)}</span><span className="d">스탑에 닿아도 계좌의 2%만 잃도록 맞춘 비중</span></div>
            <div className="stat" style={{ borderBottom: 0 }}><span className="k">12-1개월 모멘텀 · 6개월 S&P 대비</span><span className={`v num ${signClass(rk.mom12_1)}`}>{pct(rk.mom12_1, 0)} · {pct(rk.rs6m, 0)}p</span><span className="d">최근 1개월을 뺀 1년 수익. 학술적으로 가장 오래 검증된 퀀트 팩터</span></div>
          </div>
        </div>
      </section>

      <section className="section" id="flow">
        <h2>수급</h2>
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
      </section>

      <section className="section" id="risk">
        <h2>리스크</h2>
        <div className="grid g4">
          <Stat k="변동성 (60일, 연환산)" v={pct(rk.vol60, 0, false)} d={`20일 ${pct(rk.vol20, 0, false)}`} />
          <Stat k="베타 (S&P 대비 1년)" v={num(rk.beta)} d={rk.beta != null ? (rk.beta > 1.3 ? '시장보다 크게 출렁여요' : rk.beta < 0.8 ? '시장보다 덜 움직여요' : '시장과 비슷') : ''} />
          <Stat k="최대낙폭" v={pct(rk.mdd1y, 0)} d={`1년 · 3년 ${pct(rk.mdd3y, 0)}`} />
          <Stat k="일간 VaR 95%" v={pct(rk.var95, 1)} d="20번에 1번은 하루에 이보다 더 빠져요" />
          <Stat k="샤프 지수 (1년)" v={num(rk.sharpe)} d="위험 1단위당 초과수익. 1 이상이면 양호" />
          <Stat k="소르티노 (1년)" v={num(rk.sortino)} d="하락 변동성만 위험으로 본 샤프" />
          <Stat k="S&P와 상관계수" v={num(rk.corr)} d="1에 가까울수록 시장과 같이 움직여요" />
          <Stat k="1년 수익률" v={pct(rk.ret1y, 0)} d="" />
        </div>
      </section>

      <section className="section" id="earn">
        <h2>실적과 공시</h2>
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
        <p className="lead">위 데이터와 매크로 장세를 묶어 Claude·Codex에게 의견을 물어요. PC에서 연결 프로그램을 켜 두면 구독 한도 안에서 바로 받아와요.</p>
        <AiPanel symbol={d.symbol} prompt={aiPrompt(d, tech, rk, sc, pr.list, pr.basis, macro.data)} />
      </section>
      <p className="foot">데이터: 시세 야후 파이낸스, 재무·공시 SEC EDGAR, 뉴스 구글 뉴스. {new Date(d.at).toLocaleString('ko-KR')} 기준. 참고용 분석이며 투자 권유가 아니에요.</p>
    </div>
  );
}

function Stat({ k, v, d }: { k: string; v: string; d?: string }) {
  return <div className="tile"><span className="name">{k}</span><span className="val num">{v}</span>{d && <span className="hint" style={{ marginTop: 2 }}>{d}</span>}</div>;
}

function filingName(form: string, items?: string) {
  const map: Record<string, string> = { '10-K': '연간 보고서', '10-Q': '분기 보고서', '8-K': '수시 공시', 'DEF 14A': '주총 위임장', 'S-3': '증권 발행 등록', 'S-1': '상장 신고', 'SC 13G': '5% 이상 지분 보고', 'SC 13G/A': '5% 지분 변동', 'SC 13D': '경영 참여 목적 지분' };
  const it: Record<string, string> = { '2.02': '실적 발표', '5.02': '임원 변동', '1.01': '중요 계약', '7.01': 'IR 자료', '8.01': '기타 중요 사항', '5.07': '주총 결과', '2.01': '인수·매각 완료', '1.02': '계약 해지' };
  const extra = items ? items.split(',').map((x) => it[x.trim()]).filter(Boolean).join(', ') : '';
  return `${map[form] ?? form}${extra ? `: ${extra}` : ''}`;
}

function summaryLines(d: StockData, t: ReturnType<typeof technicals>, r: ReturnType<typeof riskOf>, cc: ReturnType<typeof comboC>, macro: any) {
  const out: { text: string; sign: number }[] = [];
  const b = d.fundamentals?.band, m = d.fundamentals?.metrics;
  if (b?.z != null) out.push({ sign: b.z <= -1 ? 1 : b.z >= 1.5 ? -1 : 0, text: `PER ${b.current!.toFixed(1)}배로 ${b.years}년 평균(${b.mean!.toFixed(1)}배) 대비 ${b.z.toFixed(2)}σ, ${attractiveness(b.z).label}` });
  if (m?.revGrowth != null) out.push({ sign: m.revGrowth > 0.1 ? 1 : m.revGrowth < 0 ? -1 : 0, text: `매출 1년 성장 ${(m.revGrowth * 100).toFixed(0)}%${m.epsGrowth != null ? `, EPS ${(m.epsGrowth * 100).toFixed(0)}%` : ''}` });
  out.push({ sign: t.trend.state === '상승 추세' ? 1 : t.trend.state === '하락 추세' ? -1 : 0, text: `차트는 ${t.trend.state}, ${t.v.sma200 && t.v.price > t.v.sma200 ? '200일선 위' : '200일선 아래'}` });
  out.push({ sign: cc.state === '진입 조건 충족' ? 1 : cc.state.startsWith('진입 금지') ? -1 : 0, text: `퀀트 조합C: ${cc.state}` });
  if (r.beta != null) out.push({ sign: r.beta > 1.5 ? -1 : 0, text: `베타 ${r.beta.toFixed(2)}, 1년 최대낙폭 ${(r.mdd1y * 100).toFixed(0)}%` });
  if (macro) out.push({ sign: macro.regime.key === 'risk-on' ? 1 : macro.regime.key === 'risk-off' ? -1 : 0, text: `시장은 ${macro.regime.label}, 공포탐욕 ${macro.fearGreed.score} (${macro.fearGreed.label})` });
  if (d.earnings.date) {
    const days = Math.round((Date.parse(d.earnings.date) - Date.now()) / 86400000);
    if (days >= 0 && days <= 21) out.push({ sign: 0, text: `실적 발표가 ${days}일 남았어요${d.earnings.estimated ? ' (추정일)' : ''}. 발표 전후 변동성에 주의` });
  }
  return out;
}
