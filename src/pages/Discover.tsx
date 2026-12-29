// 종목 발굴: 지표 스크리닝 / 기술적 시그널 / 지식허브 이론 필터. 비교 데이터(유니버스)를 매일 만든 값으로 거른다.
import { useMemo, useState } from 'react';
import { useApi, useMarket, pct, mult, signClass, go, isNum, median, price as fmtPrice, amount } from '../lib';
import type { Universe, UStock } from '../analysis';
import type { Flags } from '../../shared/flags';
import { THEMES } from '../../shared/universe';
import { KR_THEMES } from '../../shared/kr-universe';

type S = UStock & { flags?: Flags; market?: string; band: (UStock['band'] & { current?: number | null }) | null };
type Ctx = { medPer: Record<string, number | null>; momCut: number | null };
type F = { id: string; label: string; hint: string; test: (s: S, c: Ctx) => boolean };

const VALUE: F[] = [
  { id: 'per', label: 'PER 15배 이하', hint: '흑자이면서 이익 대비 싼 종목', test: (s) => isNum(s.m?.per) && s.m!.per! > 0 && s.m!.per! <= 15 },
  { id: 'perPeer', label: 'PER 업종 중앙값보다 낮음', hint: '같은 테마 안에서 상대적으로 싼 종목', test: (s, c) => { const t = s.themes[0]; const md = t ? c.medPer[t] : null; return isNum(s.m?.per) && s.m!.per! > 0 && isNum(md) && s.m!.per! < md; } },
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
  { id: 'comboC', label: '조합C 진입 신호', hint: 'EMA200 위 + 최근 10일 돈치안 30일 돌파 + ADX 20 이상', test: (s) => !!s.flags?.ema200Up && !!s.flags?.donBreak10 && (s.flags?.adx ?? 0) >= 20 },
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
  { id: 'tech', label: '기술적 시그널', desc: '추세·신고가·모멘텀·조합C 신호로 거르기', list: TECH },
  { id: 'theory', label: '지식허브 이론', desc: '주식의 코드 PER 밴드와 강의 원칙으로 거르기', list: THEORY },
] as const;
const ALL = [...VALUE, ...TECH, ...THEORY];

export default function Discover() {
  const mk = useMarket();
  const kr = mk === 'KR';
  const u = useApi<Universe>(kr ? '/data/universe-kr.json' : '/data/universe.json');
  const [route, setRoute] = useState<(typeof ROUTES)[number]['id']>('theory');
  const [on, setOn] = useState<Set<string>>(new Set(['code1']));
  const [theme, setTheme] = useState('');
  const [sort, setSort] = useState<'hits' | 'z' | 'mom' | 'roe'>('hits');
  const themes = kr ? KR_THEMES : THEMES;

  const stocks = useMemo(() => Object.values(u.data?.stocks ?? {}) as S[], [u.data]);
  const ctx: Ctx = useMemo(() => {
    const medPer: Record<string, number | null> = {};
    for (const t of themes) medPer[t.id] = median(stocks.filter((s) => s.themes.includes(t.id)).map((s) => s.m?.per).filter((v): v is number => isNum(v) && v > 0 && v < 300));
    const moms = stocks.map((s) => s.mom12_1).filter(isNum).sort((a, b) => a - b);
    return { medPer, momCut: moms.length ? moms[Math.floor(moms.length * 0.8)] : null };
  }, [stocks, themes]);

  const active = ALL.filter((f) => on.has(f.id));
  const rows = useMemo(() => {
    const base = stocks.filter((s) => !theme || s.themes.includes(theme));
    return base
      .map((s) => ({ s, hits: ALL.filter((f) => f.test(s, ctx)) }))
      .filter((r) => active.every((f) => r.hits.includes(f)))
      .sort((a, b) => sort === 'hits' ? b.hits.length - a.hits.length || (a.s.band?.z ?? 9) - (b.s.band?.z ?? 9) : sort === 'z' ? (a.s.band?.z ?? 9) - (b.s.band?.z ?? 9) : sort === 'mom' ? (b.s.mom12_1 ?? -9) - (a.s.mom12_1 ?? -9) : (b.s.m?.roe ?? -9) - (a.s.m?.roe ?? -9));
  }, [stocks, theme, ctx, active, sort]);
  const toggle = (id: string) => setOn((x) => { const n = new Set(x); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const cur = ROUTES.find((r) => r.id === route)!;
  const countOf = (f: F) => stocks.filter((s) => (!theme || s.themes.includes(theme)) && f.test(s, ctx)).length;

  return (
    <section>
      <h2 style={{ fontSize: 30, letterSpacing: -1, margin: '0 0 6px', fontWeight: 850 }}>종목 발굴 <span className={kr ? 'txt-kr' : 'txt-us'} style={{ fontSize: 18, fontWeight: 700 }}>{kr ? '한국' : '미국'}</span></h2>
      <p style={{ color: 'var(--ink-2)', margin: '0 0 18px' }}>세 갈래로 후보를 찾아요. 조건은 여러 갈래를 섞어 켤 수 있고, 켠 조건을 모두 만족하는 종목만 남아요. {kr ? '한국 14개 테마' : '미국 21개 테마'} {stocks.length}개 종목 대상{u.data ? `, ${new Date(u.data.builtAt).toLocaleDateString('ko-KR')} 데이터` : ''}.</p>
      <div className="route-tabs" role="tablist">
        {ROUTES.map((r) => <button key={r.id} role="tab" aria-selected={route === r.id} className={route === r.id ? 'on' : ''} onClick={() => setRoute(r.id)}><b>{r.label}</b><span>{r.desc}</span></button>)}
      </div>
      <div className="panel tight">
        <div className="filters">
          {cur.list.map((f) => <button key={f.id} className={`filter ${on.has(f.id) ? 'on' : ''}`} aria-pressed={on.has(f.id)} title={f.hint} onClick={() => toggle(f.id)}>{f.label}<small>{u.data ? countOf(f) : ''}</small></button>)}
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginTop: 14 }}>
          <select className="btn sm" value={theme} onChange={(e) => setTheme(e.target.value)} aria-label="테마">
            <option value="">전체 테마</option>
            {themes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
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
          <div className="muted small" style={{ padding: '6px 4px' }}><b style={{ color: 'var(--ink)' }}>{rows.length}개</b> 종목이 남았어요. 행을 누르면 종합 분석으로 가요.</div>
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
      <p className="foot">비교 데이터는 평일마다 자동으로 다시 만들어요. 기술 신호는 일봉 종가 기준, PER 밴드는 {kr ? 'DART 분기 EPS로 약 5년' : 'SEC 분기 EPS로 최대 10년'} 월별 PER 분포예요. 후보 찾기용이며 매수 권유가 아니에요.</p>
    </section>
  );
}
