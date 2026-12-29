// 종목 발굴: 지표 스크리닝 / 기술적 시그널 / 지식허브 이론 필터. 비교 데이터(유니버스)를 매일 만든 값으로 거른다.
import { useMemo, useState } from 'react';
import { useApi, useMarket, pct, mult, signClass, go, isNum, median, price as fmtPrice, amount, api, usePickLogs, pickLogs, kDate } from '../lib';
import type { Universe, UStock } from '../analysis';
import type { Flags } from '../../shared/flags';
import { dailyPicks, paperStats, RULE, RULE_NAME, COST, HOLD_DAYS, type Paper } from '../../shared/picks';
import { THEMES } from '../../shared/universe';
import { KR_THEMES } from '../../shared/kr-universe';

type S = UStock & { flags?: Flags; market?: string; band: (UStock['band'] & { current?: number | null }) | null };
type Ctx = { medPer: Record<string, number | null>; leadPer: Record<string, number | null>; momCut: number | null };
type F = { id: string; label: string; hint: string; test: (s: S, c: Ctx) => boolean };

const VALUE: F[] = [
  { id: 'per', label: 'PER 15배 이하', hint: '흑자이면서 이익 대비 싼 종목', test: (s) => isNum(s.m?.per) && s.m!.per! > 0 && s.m!.per! <= 15 },
  { id: 'perPeer', label: 'PER 업종 중앙값보다 낮음', hint: '같은 테마 안에서 상대적으로 싼 종목', test: (s, c) => { const t = s.themes[0]; const md = t ? c.medPer[t] : null; return isNum(s.m?.per) && s.m!.per! > 0 && isNum(md) && s.m!.per! < md; } },
  { id: 'perLead', label: 'PER 섹터 상위 10사 평균보다 낮음', hint: '같은 섹터 시가총액 상위 10개사(대장주) 평균 PER보다 싼 종목', test: (s, c) => { const md = s.sector ? c.leadPer[s.sector] : null; return isNum(s.m?.per) && s.m!.per! > 0 && isNum(md) && s.m!.per! < md; } },
  { id: 'fwd', label: '추정 PER < 현재 PER', hint: '증권사가 이익이 늘 거라고 보는 종목 (한국 컨센서스)', test: (s) => isNum(s.m?.fwdPer) && isNum(s.m?.per) && s.m!.per! > 0 && s.m!.fwdPer! < s.m!.per! },
  { id: 'fcf', label: 'FCF 수익률 5% 이상', hint: '주가 대비 현금을 많이 버는 회사', test: (s) => isNum(s.m?.fcfYield) && s.m!.fcfYield! >= 0.05 },
  { id: 'opg', label: '영업이익 성장 20% 이상', hint: '본업 이익이 빠르게 늘어요', test: (s) => isNum(s.m?.opGrowth) && s.m!.opGrowth! >= 0.2 },
  { id: 'pbr', label: 'PBR 1.5배 이하', hint: '자산가치 대비 싼 종목', test: (s) => isNum(s.m?.pbr) && s.m!.pbr! > 0 && s.m!.pbr! <= 1.5 },
  { id: 'roe', label: 'ROE 15% 이상', hint: '자본을 효율적으로 굴리는 회사', test: (s) => isNum(s.m?.roe) && s.m!.roe! >= 0.15 },
  { id: 'opm', label: '영업이익률 15% 이상', hint: '본업 마진이 두꺼운 회사', test: (s) => isNum(s.m?.opMargin) && s.m!.opMargin! >= 0.15 },
  { id: 'growth', label: '매출 성장 15% 이상', hint: '1년 전보다 매출이 크게 늘었어요', test: (s) => isNum(s.m?.revGrowth) && s.m!.revGrowth! >= 0.15 },
  { id: 'epsg', label: 'EPS 성장 20% 이상', hint: '주당이익이 빠르게 늘어요', test: (s) => isNum(s.m?.epsGrowth) && s.m!.epsGrowth! >= 0.2 },
  { id: 'debt', label: '부채비율 100% 이하', hint: '부채가 자본보다 적은 회사', test: (s) => isNum(s.m?.debtToEquity) && s.m!.debtToEquity! <= 1 },
  { id: 'div', label: '배당·주주환원 3% 이상', hint: '현금으로 돌려주는 비율', test: (s) => isNum(s.m?.shareholderYield) && s.m!.shareholderYield! >= 0.03 },
  { id: 'peg', label: 'PEG 1 이하', hint: '성장률 대비 PER이 낮아요', test: (s) => isNum(s.m?.peg) && s.m!.peg! > 0 && s.m!.peg! <= 1 },
];
const TECH: F[] = [
  { id: 'a200', label: '200일선 위', hint: '장기 상승 추세 안에 있어요', test: (s) => s.flags?.above200 ?? s.above200 ?? false },
  { id: 'high', label: '52주 신고가 5% 이내', hint: '신고가 근처 종목이 더 가는 경향 (모멘텀)', test: (s) => s.flags?.near52h ?? (isNum(s.fromHigh) && s.fromHigh >= -0.05) },
  { id: 'mom', label: '12-1개월 모멘텀 상위 20%', hint: '최근 1개월을 뺀 1년 수익이 상위권', test: (s, c) => isNum(s.mom12_1) && isNum(c.momCut) && s.mom12_1 >= c.momCut },
  { id: 'golden', label: '최근 60일 골든크로스', hint: '50일선이 200일선을 위로 뚫었어요', test: (s) => !!s.flags?.golden60 },
  { id: 'break', label: '최근 10일 30일 고점 돌파', hint: '박스권 위로 올라선 종목 (돌파)', test: (s) => !!s.flags?.donBreak10 },
  { id: 'pull', label: '50일선 눌림목', hint: '상승 추세(200일선 위)에서 50일선 ±3%로 내려온 자리', test: (s) => !!s.flags?.pullback50 },
  { id: 'vol', label: '거래량 급증 (5일/60일 1.5배)', hint: '돈이 몰리기 시작한 종목', test: (s) => (s.flags?.volSurge ?? 0) >= 1.5 },
  { id: 'oversold', label: 'RSI 30 이하', hint: '단기 과매도. 추세 확인과 같이 보세요', test: (s) => isNum(s.flags?.rsi) && s.flags!.rsi! <= 30 },
];
const THEORY: F[] = [
  { id: 'code1', label: '주식의 코드: PER -1σ 아래 + 흑자', hint: '과거 PER 평균보다 1표준편차 이상 싼 매수 우위 구간', test: (s) => isNum(s.band?.z) && s.band!.z! <= -1 && isNum(s.m?.per) && s.m!.per! > 0 },
  { id: 'code2', label: '주식의 코드: 밴드 하단 + 실적 성장', hint: 'PER -0.5σ 아래인데 EPS가 늘고 있어요 (EPS 성장이 밴드 상승을 이끔)', test: (s) => isNum(s.band?.z) && s.band!.z! <= -0.5 && isNum(s.m?.epsGrowth) && s.m!.epsGrowth! > 0 },
  { id: 'margin', label: '안전마진: 주주환원 3% + 밴드 평균 이하', hint: '고금리기엔 성장 기대보다 주주환원이 안전마진 (2강)', test: (s) => isNum(s.m?.shareholderYield) && s.m!.shareholderYield! >= 0.03 && isNum(s.band?.z) && s.band!.z! <= 0 },
  { id: 'hot', label: '과열 경고: PER +2σ 위', hint: '보유 중이면 분할 매도를 검토할 구간', test: (s) => isNum(s.band?.z) && s.band!.z! >= 2 },
  { id: 'trendValue', label: '추세 + 가치: 200일선 위 + 밴드 평균 이하', hint: '싸면서 추세가 살아 있는 종목 (기술적이론 7강 + 주식의 코드)', test: (s) => !!(s.flags?.above200 ?? s.above200) && isNum(s.band?.z) && s.band!.z! <= 0 },
  { id: 'quality', label: '퀄리티: ROE 15% + 부채비율 100% 이하', hint: '돈 잘 벌고 빚 적은 회사 (하락장 방어)', test: (s) => isNum(s.m?.roe) && s.m!.roe! >= 0.15 && isNum(s.m?.debtToEquity) && s.m!.debtToEquity! <= 1 },
];
const ROUTES = [
  { id: 'value', label: '지표 스크리닝', desc: 'PER·ROE·성장률 같은 기본 지표로 거르기', list: VALUE },
  { id: 'tech', label: '기술적 시그널', desc: '추세·신고가·모멘텀·돌파로 거르기. 사는 시점을 고를 때 참고', list: TECH },
  { id: 'theory', label: '지식허브 이론', desc: '주식의 코드 PER 밴드와 강의 원칙으로 거르기', list: THEORY },
] as const;
const ALL = [...VALUE, ...TECH, ...THEORY];
// 자주 쓰는 조합 (버튼 하나로 켜기)
const PRESETS = [
  { id: 'cheapQuality', label: '싸고 튼튼한 종목', on: ['code1', 'quality'], why: 'PER 밴드 −1σ 아래 흑자 + ROE 15%·부채비율 100% 이하' },
  { id: 'trendValue', label: '싼데 추세도 산 종목', on: ['trendValue', 'epsg'], why: '200일선 위 + PER 밴드 평균 이하 + EPS 성장 20%' },
  { id: 'leaderDiscount', label: '대장주보다 싼 우량주', on: ['perLead', 'roe', 'opg'], why: '섹터 상위 10사 평균 PER보다 낮고 ROE 15%, 영업이익 성장 20%' },
  { id: 'growthMomentum', label: '성장 + 모멘텀', on: ['growth', 'opm', 'mom'], why: '매출 성장 15%·영업이익률 15% + 12-1 모멘텀 상위 20%' },
  { id: 'safety', label: '안전마진 (배당·현금)', on: ['margin', 'debt'], why: '주주환원 3% + 밴드 평균 이하 + 부채 적음' },
];

export default function Discover() {
  const mk = useMarket();
  const kr = mk === 'KR';
  const u = useApi<Universe>(kr ? '/data/universe-kr.json' : '/data/universe.json');
  const [route, setRoute] = useState<(typeof ROUTES)[number]['id']>('theory');
  const [on, setOn] = useState<Set<string>>(new Set(['code1']));
  const [theme, setTheme] = useState('');
  const logs = usePickLogs().filter((l) => l.market === mk);
  const [saved, setSaved] = useState(false);
  const [sort, setSort] = useState<'hits' | 'z' | 'mom' | 'roe'>('hits');
  const themes = kr ? KR_THEMES : THEMES;

  const stocks = useMemo(() => Object.values(u.data?.stocks ?? {}) as S[], [u.data]);
  const ctx: Ctx = useMemo(() => {
    const medPer: Record<string, number | null> = {};
    for (const t of themes) medPer[t.id] = median(stocks.filter((s) => s.themes.includes(t.id)).map((s) => s.m?.per).filter((v): v is number => isNum(v) && v > 0 && v < 300));
    const leadPer: Record<string, number | null> = {};
    for (const sec of new Set(stocks.map((s) => s.sector).filter(Boolean) as string[])) {
      const top = stocks.filter((s) => s.sector === sec && isNum(s.m?.marketCap)).sort((a, b) => b.m!.marketCap! - a.m!.marketCap!).slice(0, 10);
      const v = top.map((s) => s.m?.per).filter((x): x is number => isNum(x) && x > 0 && x < 300);
      leadPer[sec] = v.length >= 3 ? v.reduce((a, b) => a + b, 0) / v.length : null;
    }
    const moms = stocks.map((s) => s.mom12_1).filter(isNum).sort((a, b) => a - b);
    return { medPer, leadPer, momCut: moms.length ? moms[Math.floor(moms.length * 0.8)] : null };
  }, [stocks, themes]);

  const active = ALL.filter((f) => on.has(f.id));
  const rows = useMemo(() => {
    const inGroup = (s: S) => !theme || (theme.startsWith('sec:') ? s.sector === theme.slice(4) : s.themes.includes(theme));
    const base = stocks.filter(inGroup);
    return base
      .map((s) => ({ s, hits: ALL.filter((f) => f.test(s, ctx)) }))
      .filter((r) => active.every((f) => r.hits.includes(f)))
      .sort((a, b) => sort === 'hits' ? b.hits.length - a.hits.length || (a.s.band?.z ?? 9) - (b.s.band?.z ?? 9) : sort === 'z' ? (a.s.band?.z ?? 9) - (b.s.band?.z ?? 9) : sort === 'mom' ? (b.s.mom12_1 ?? -9) - (a.s.mom12_1 ?? -9) : (b.s.m?.roe ?? -9) - (a.s.m?.roe ?? -9));
  }, [stocks, theme, ctx, active, sort]);
  const toggle = (id: string) => setOn((x) => { const n = new Set(x); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const cur = ROUTES.find((r) => r.id === route)!;
  const inGroup = (s: S) => !theme || (theme.startsWith('sec:') ? s.sector === theme.slice(4) : s.themes.includes(theme));
  const countOf = (f: F) => stocks.filter((s) => inGroup(s) && f.test(s, ctx)).length;
  const sectorsList = useMemo(() => [...new Set(stocks.map((s) => s.sector).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, 'ko')), [stocks]);
  const save = async () => {
    const top = rows.slice(0, 10).map(({ s }) => ({ symbol: s.symbol, name: s.name, price: s.price }));
    if (!top.length) return;
    const bs = kr ? '^KS11' : 'SPY';
    const bq = await api<any[]>(`/api/quotes?symbols=${encodeURIComponent(bs)}`, true).catch(() => []);
    pickLogs.add({ id: String(Date.now()), at: new Date().toISOString(), market: mk, rule: active.map((f) => f.label).join(' + ') || '조건 없음', bench: { symbol: bs, price: bq[0]?.price ?? null }, picks: top });
    setSaved(true); setTimeout(() => setSaved(false), 2000);
  };

  return (
    <section>
      <h2 style={{ fontSize: 30, letterSpacing: -1, margin: '0 0 6px', fontWeight: 850 }}>종목 발굴 <span className={kr ? 'txt-kr' : 'txt-us'} style={{ fontSize: 18, fontWeight: 700 }}>{kr ? '한국' : '미국'}</span></h2>
      <p style={{ color: 'var(--ink-2)', margin: '0 0 18px' }}>세 갈래로 후보를 찾아요. 조건은 여러 갈래를 섞어 켤 수 있고, 켠 조건을 모두 만족하는 종목만 남아요. {kr ? '코스피 시총 상위 200 + 코스닥 상위 100 + 테마 종목' : 'S&P 500 + 미드캡 400 + 테마 종목'} {stocks.length}개 대상{u.data ? `, ${new Date(u.data.builtAt).toLocaleDateString('ko-KR')} 데이터` : ''}.</p>
      {u.data && <TodayPicks kr={kr} stocks={stocks} />}
      <div className="presets">
        <span className="muted small">추천 조합</span>
        {PRESETS.map((p) => { const act = p.on.length === on.size && p.on.every((x) => on.has(x)); return <button key={p.id} className={`filter ${act ? 'on' : ''}`} title={p.why} aria-pressed={act} onClick={() => setOn(new Set(p.on))}>{p.label}</button>; })}
      </div>
      <div className="route-tabs" role="tablist">
        {ROUTES.map((r) => <button key={r.id} role="tab" aria-selected={route === r.id} className={route === r.id ? 'on' : ''} onClick={() => setRoute(r.id)}><b>{r.label}</b><span>{r.desc}</span></button>)}
      </div>
      <div className="panel tight">
        <div className="filters">
          {cur.list.map((f) => <button key={f.id} className={`filter ${on.has(f.id) ? 'on' : ''}`} aria-pressed={on.has(f.id)} title={f.hint} onClick={() => toggle(f.id)}>{f.label}<small>{u.data ? countOf(f) : ''}</small></button>)}
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginTop: 14 }}>
          <select className="btn sm" value={theme} onChange={(e) => setTheme(e.target.value)} aria-label="테마">
            <option value="">전체 종목</option>
            <optgroup label="테마">{themes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>
            {sectorsList.length > 0 && <optgroup label={kr ? '업종 (네이버)' : '섹터 (GICS)'}>{sectorsList.map((x) => <option key={x} value={`sec:${x}`}>{x}</option>)}</optgroup>}
          </select>
          <div className="seg" role="group" aria-label="정렬">{([['hits', '조건 많이 맞는 순'], ['z', 'PER 밴드 낮은 순'], ['mom', '모멘텀 순'], ['roe', 'ROE 순']] as const).map(([k, l]) => <button key={k} className={sort === k ? 'on' : ''} onClick={() => setSort(k)}>{l}</button>)}</div>
          {active.length > 0 && <span className="muted small">켠 조건: {active.map((f) => f.label).join(' + ')}</span>}
          {active.length > 0 && <button className="btn sm" onClick={() => setOn(new Set())}>조건 모두 끄기</button>}
        </div>
      </div>

      {u.loading && <div className="skeleton" style={{ height: 300, marginTop: 14 }} />}
      {u.error && <div className="err" style={{ marginTop: 14 }}>{kr ? '한국 비교 데이터(universe-kr.json)가 아직 없어요. npm run build:kr 로 만들 수 있어요.' : `비교 데이터를 불러오지 못했어요: ${u.error}`}</div>}
      {u.data && (
        <div className="panel scroll-x" style={{ padding: '8px 12px', marginTop: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '6px 4px', flexWrap: 'wrap' }}>
            <span className="muted small"><b style={{ color: 'var(--ink)' }}>{rows.length}개</b> 종목이 남았어요. 행을 누르면 종합 분석으로 가요.</span>
            <button className="btn sm primary" disabled={!rows.length} onClick={save}>{saved ? '기록했어요' : '상위 10개 발굴 기록에 저장'}</button>
          </div>
          <table className="t">
            <thead><tr><th>종목</th><th>현재가</th><th>시총</th><th>PER</th><th>PER 밴드</th><th>ROE</th><th>매출성장</th><th>1개월</th><th>52주 고점</th><th style={{ textAlign: 'left' }}>맞은 조건</th></tr></thead>
            <tbody>
              {rows.slice(0, 80).map(({ s, hits }) => (
                <tr key={s.symbol} className="click" onClick={() => go(`/stock/${s.symbol}`)}>
                  <td className="sym">{kr ? s.name : s.symbol}<small>{kr ? s.symbol : s.name}</small></td>
                  <td>{fmtPrice(s.price, mk)}</td>
                  <td>{amount(s.m?.marketCap, mk)}</td>
                  <td>{mult(s.m?.per)}</td>
                  <td style={{ color: isNum(s.band?.z) ? (s.band!.z! <= -1 ? 'var(--cheap)' : s.band!.z! >= 1 ? 'var(--rich)' : undefined) : undefined, fontWeight: 700 }}>{isNum(s.band?.z) ? `${s.band!.z! > 0 ? '+' : ''}${s.band!.z!.toFixed(2)}σ` : '–'}</td>
                  <td>{pct(s.m?.roe, 0, false)}</td>
                  <td className={signClass(s.m?.revGrowth)}>{pct(s.m?.revGrowth, 0)}</td>
                  <td className={signClass(s.ret1m)}>{pct(s.ret1m)}</td>
                  <td>{pct(s.fromHigh, 0)}</td>
                  <td style={{ textAlign: 'left' }}><div className="hits">{hits.slice(0, 6).map((h) => <span key={h.id} title={h.hint}>{h.label.replace(/^주식의 코드: |^안전마진: |^과열 경고: |^추세 \+ 가치: |^퀄리티: /, '')}</span>)}{hits.length > 6 && <span>+{hits.length - 6}</span>}</div></td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={10} className="muted" style={{ textAlign: 'center', padding: 30 }}>조건을 모두 만족하는 종목이 없어요. 조건을 하나 꺼 보세요.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      <PickLogs logs={logs} kr={kr} />
      <p className="foot">비교 데이터는 평일마다 자동으로 다시 만들어요. 기술 신호는 일봉 종가 기준, PER 밴드는 {kr ? 'DART 분기 EPS로 약 5년' : 'SEC 분기 EPS로 최대 10년'} 월별 PER 분포예요. 후보 찾기용이며 매수 권유가 아니에요.</p>
    </section>
  );
}

// 발굴 기록: 저장한 날 가격 대비 지금 수익을 지수와 비교. 어떤 조건이 실제로 맞는지 쌓여요.
function PickLogs({ logs, kr }: { logs: ReturnType<typeof usePickLogs>; kr: boolean }) {
  const syms = [...new Set(logs.flatMap((l) => [l.bench.symbol, ...l.picks.map((p) => p.symbol)]))];
  const q = useApi<any[]>(syms.length ? `/api/quotes?symbols=${encodeURIComponent(syms.slice(0, 120).join(','))}` : null);
  const now = new Map<string, number>((q.data ?? []).map((x: any) => [x.symbol, x.price]));
  if (!logs.length) return (
    <div className="panel tight" style={{ marginTop: 18 }}>
      <b>발굴 기록</b>
      <p className="muted small" style={{ margin: '6px 0 0' }}>조건으로 거른 뒤 "상위 10개 발굴 기록에 저장"을 누르면 그날 가격이 저장돼요. 1개월, 3개월 뒤에 다시 보면 어떤 조합이 지수보다 잘 맞았는지 알 수 있어요. 기록은 이 기기에만 남아요.</p>
    </div>
  );
  return (
    <section className="section" style={{ marginTop: 26 }}>
      <h2>발굴 기록</h2>
      <p className="lead">저장한 날 가격으로 똑같이 나눠 샀다고 치고 지금까지 수익을 {kr ? '코스피' : 'S&P 500(SPY)'}와 비교해요. 한 달 이상 지난 기록부터 의미가 있어요.</p>
      <div className="panel scroll-x" style={{ padding: '8px 12px' }}>
        <table className="t">
          <thead><tr><th style={{ textAlign: 'left' }}>저장일</th><th style={{ textAlign: 'left' }}>조건</th><th>경과</th><th>종목 평균</th><th>지수</th><th>차이</th><th>지수보다 나은 종목</th><th></th></tr></thead>
          <tbody>
            {logs.map((l) => {
              const rs = l.picks.map((p) => { const n = now.get(p.symbol); return isNum(n) && p.price ? n / p.price - 1 : null; }).filter(isNum);
              const avg = rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : null;
              const bn = now.get(l.bench.symbol);
              const br = isNum(bn) && l.bench.price ? bn / l.bench.price - 1 : null;
              const days = Math.floor((Date.now() - new Date(l.at).getTime()) / 864e5);
              const beat = isNum(br) ? rs.filter((r) => r > br).length : null;
              return (
                <tr key={l.id}>
                  <td style={{ textAlign: 'left' }}>{kDate(l.at.slice(0, 10))}</td>
                  <td style={{ textAlign: 'left', whiteSpace: 'normal', minWidth: 220 }}><span className="small">{l.rule}</span><div className="muted small">{l.picks.map((p) => (kr ? p.name : p.symbol)).join(', ')}</div></td>
                  <td>{days}일</td>
                  <td className={signClass(avg)}><b>{pct(avg)}</b></td>
                  <td className={signClass(br)}>{pct(br)}</td>
                  <td className={signClass(isNum(avg) && isNum(br) ? avg - br : null)}><b>{isNum(avg) && isNum(br) ? `${avg - br > 0 ? '+' : ''}${((avg - br) * 100).toFixed(1)}%p` : '–'}</b></td>
                  <td>{beat != null ? `${beat}/${rs.length}` : '–'}</td>
                  <td><button className="btn sm" onClick={() => pickLogs.remove(l.id)}>지우기</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// 오늘의 1~3위와 모의 매매 성적. 기록은 매일 아침 자동으로 쌓여요 (GitHub Actions → data 브랜치 paper.json).
function TodayPicks({ kr, stocks }: { kr: boolean; stocks: S[] }) {
  const mk = kr ? 'KR' : 'US';
  const picks = useMemo(() => dailyPicks(mk, stocks as any), [mk, stocks]);
  const p = useApi<Paper>('/data/paper.json');
  const all = (p.data?.trades ?? []).filter((t) => t.market === mk);
  const rid = RULE[mk].id;
  const trades = all.filter((t) => RULE_NAME[t.rule] === rid);
  const st = paperStats(all, mk, rid);
  const olds = [...new Set(all.map((t) => RULE_NAME[t.rule] ?? t.rule).filter((r) => r !== rid))].map((r) => ({ r, st: paperStats(all, mk, r), open: all.filter((t) => RULE_NAME[t.rule] === r && t.status === 'open').length }));
  const open = all.filter((t) => t.status === 'open');
  const cur = (sym: string) => (stocks.find((s) => s.symbol === sym)?.price ?? null);
  const since = trades.length ? trades.reduce((a, t) => (t.signalDate < a ? t.signalDate : a), trades[0].signalDate) : null;
  return (
    <div className="panel today" style={{ marginBottom: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'baseline' }}>
        <b style={{ fontSize: 18 }}>오늘의 1~3위 <span className="pill">모의 매매 기록 중</span>{picks[0]?.flags?.t && <span className="muted small" style={{ fontWeight: 500, marginLeft: 8 }}>{new Date(picks[0].flags.t * 1000).toLocaleDateString('ko-KR', { timeZone: kr ? 'Asia/Seoul' : 'America/New_York', month: 'long', day: 'numeric' })} 종가 기준 신호</span>}</b>
        <span className="muted small">규칙 {rid}: {RULE[mk].text}</span>
      </div>
      <div className="grid g3" style={{ marginTop: 12 }}>
        {picks.map((s, i) => (
          <button key={s.symbol} className="tile click" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => go(`/stock/${s.symbol}`)}>
            <span className="name">{i + 1}위</span>
            <span style={{ fontWeight: 800, fontSize: 18 }}>{kr ? s.name : s.symbol} <span className="muted small" style={{ fontWeight: 500 }}>{kr ? s.symbol : s.name}</span></span>
            <span className="num">{fmtPrice(s.price, mk)}</span>
            <span className="hint">{s.why}</span>
          </button>
        ))}
        {!picks.length && <p className="muted">오늘은 신호가 없어요. {kr ? '이 규칙은 신호가 없는 날 억지로 채우지 않고 현금으로 쉬어요.' : ''}</p>}
      </div>
      <p className="small" style={{ margin: '12px 0 0', lineHeight: 1.7 }}>
        <b>매매 방법 (모의)</b>: 신호가 나온 날 <b>종가에 매수</b>, <b>{HOLD_DAYS}거래일 뒤 종가에 매도</b>. 중간 익절·손절은 하지 않고 종가가 −10% 이하일 때만 정리해요. 비용은 왕복 {(COST[mk] * 100).toFixed(1)}%로 빼서 계산해요.
      </p>
      <div className="grid g4" style={{ marginTop: 14 }}>
        <div className="stat"><span className="k">끝난 거래</span><span className="v num">{st.n}건</span><span className="d">{since ? `${kDate(since)}부터 기록` : '내일 아침부터 쌓여요'}{open.length ? `, 진행 중 ${open.length}건` : ''}</span></div>
        <div className="stat"><span className="k">거래당 평균 (비용 뺌)</span><span className={`v num ${signClass(st.avg)}`}>{pct(st.avg)}</span><span className="d">같은 기간 {kr ? '코스피' : 'S&P 500'} {pct(st.bench)}</span></div>
        <div className="stat"><span className="k">이긴 비율</span><span className="v num">{pct(st.win, 0, false)}</span><span className="d">지수보다 나은 거래 {pct(st.beat, 0, false)}</span></div>
        <div className="stat"><span className="k">최악 / 최고</span><span className="v num">{pct(st.worst, 0)} / {pct(st.best, 0)}</span><span className="d">−10% 정리 {st.stops}건</span></div>
      </div>
      {open.length > 0 && (
        <details style={{ marginTop: 12 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>진행 중인 모의 거래 {open.length}건</summary>
          <table className="t" style={{ marginTop: 8 }}>
            <thead><tr><th style={{ textAlign: 'left' }}>매수일</th><th style={{ textAlign: 'left' }}>종목</th><th>매수가</th><th>지금</th><th>수익</th><th>보유</th></tr></thead>
            <tbody>{open.map((t) => { const c = cur(t.symbol); const r = isNum(c) ? c / t.entry - 1 : null; return <tr key={t.id}><td style={{ textAlign: 'left' }}>{kDate(t.signalDate)}</td><td style={{ textAlign: 'left' }}>{t.rank}위 {kr ? t.name : t.symbol} <span className="muted small">{RULE_NAME[t.rule] ?? t.rule}</span></td><td>{fmtPrice(t.entry, mk)}</td><td>{fmtPrice(c, mk)}</td><td className={signClass(r)}>{pct(r)}</td><td>{t.held}/{HOLD_DAYS}일</td></tr>; })}</tbody>
          </table>
        </details>
      )}
      {olds.map((o) => <p key={o.r} className="muted small" style={{ margin: '10px 0 0' }}>예전 규칙 {o.r} 기록 (따로 셈): 끝난 거래 {o.st.n}건, 거래당 평균 {pct(o.st.avg)}, 진행 중 {o.open}건. 2026년 12월 29일 {rid}로 바꿨어요.</p>)}
      <p className="muted small" style={{ margin: '10px 0 0' }}>성적표는 지금 규칙 {rid} 기록만 세요. 이 규칙은 {kr ? '한국 300종목' : '미국 188개 종목'}으로 검증했고, 지금은 {stocks.length}개에서 고르고 있어요. 범위가 달라 과거 성적과 다르게 나올 수 있으니 4주 이상 쌓인 뒤 판단하세요. 실제 주문은 하지 않아요.</p>
    </div>
  );
}
