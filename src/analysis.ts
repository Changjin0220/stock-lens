// 종목 데이터 → 기술적·퀀트·수급·리스크 판단과 종합 점수
import * as I from '../shared/indicators';
import type { Bar } from '../shared/indicators';
import { attractiveness, type Metrics, type PerBand, type QuarterRow } from '../shared/fundamentals';
import { THEMES } from '../shared/universe';
import { KR_THEMES } from '../shared/kr-universe';

// 화면에서 지금 보는 종목의 통화 (문장 속 가격 표시용)
let CUR: 'US' | 'KR' = 'US';
export const setCurrency = (m: 'US' | 'KR') => { CUR = m; };
const $ = (v: number, d = 2) => (CUR === 'KR' ? `${Math.round(v).toLocaleString('ko-KR')}원` : `$${v.toFixed(d)}`);
const BENCH = () => (CUR === 'KR' ? '코스피' : 'S&P');
const SRC = () => (CUR === 'KR' ? '네이버 증권·DART' : 'SEC 공시');
import { isNum, median } from './lib';

export type StockData = {
  symbol: string; name: string; price: number; prevClose: number; bars: Bar[]; spyBars: Bar[];
  fundamentals: { metrics: Metrics; band: PerBand; quarters: QuarterRow[] } | null;
  detail: null | {
    targetMean: number | null; targetHigh: number | null; targetLow: number | null; analysts: number | null; recKey: string | null;
    forwardPE: number | null; forwardEps: number | null; instPct: number | null; insiderPct: number | null; shortPctFloat: number | null; shortRatio: number | null;
    nextEarnings: string | null; trend: { period: string; growth: number | null; epsAvg: number | null; up30: number | null; down30: number | null }[];
    rec: { strongBuy: number; buy: number; hold: number; sell: number; strongSell: number } | null; sector: string | null; industry: string | null; summary: string | null;
  };
  sec: null | { sic: string; sicDesc: string; filings: { form: string; date: string; desc: string; url: string; items?: string }[]; form4Count90d: number };
  earnings: { date: string | null; estimated: boolean };
  at: string;
};
export type Universe = { builtAt: string; stocks: Record<string, UStock> };
export type UStock = {
  symbol: string; name: string; sic: string | null; sicDesc: string | null; themes: string[]; sector?: string | null; industry?: string | null; price: number; chg1d: number | null;
  ret1m: number | null; ret3m: number | null; ret6m: number | null; mom12_1: number | null; fromHigh: number | null; above200: boolean | null;
  vol60: number | null; beta: number | null; mdd1y: number | null; m: Metrics | null; band: { mean: number | null; sd: number | null; z: number | null; years: number } | null; attract: number | null;
};

export type Signal = { label: string; value: string; tone: 'good' | 'bad' | 'neutral'; why: string; source: string };

export function technicals(bars: Bar[]) {
  const c = bars.map((b) => b.c);
  const price = c[c.length - 1];
  const s20 = I.sma(c, 20), s50 = I.sma(c, 50), s200 = I.sma(c, 200), e200 = I.ema(c, 200);
  const bb = I.bollinger(c), r = I.rsi(c), m = I.macd(c), a = I.adx(bars), at = I.atr(bars);
  const dc = I.donchian(bars, 30), trail = I.atrTrailing(bars, 14, 4.5), st = I.supertrend(bars);
  const ob = I.obv(bars), mf = I.mfi(bars), cm = I.cmf(bars);
  const lv = I.srLevels(bars), tr = I.trendState(bars), tl = I.trendline(bars);
  const L = I.lastNum;
  const v = {
    price, sma20: L(s20), sma50: L(s50), sma200: L(s200), ema200: L(e200), rsi: L(r), macd: L(m.line), macdSig: L(m.signal), macdHist: L(m.hist),
    adx: L(a.adx), pdi: L(a.pdi), ndi: L(a.ndi), atr: L(at), bbPctB: L(bb.pctB), bbWidth: L(bb.width),
    donHi: L(dc.upper), donLo: L(dc.lower), trail: L(trail.stop), stDir: st.dir[st.dir.length - 1], stLine: L(st.line),
    mfi: L(mf), cmf: L(cm), hi52: Math.max(...bars.slice(-252).map((b) => b.h)), lo52: Math.min(...bars.slice(-252).map((b) => b.l)),
  };
  // 최근 60일 안의 골든·데드크로스
  let cross: { kind: 'golden' | 'dead'; daysAgo: number } | null = null;
  for (let i = c.length - 1; i > c.length - 61 && i > 0; i--) {
    const a1 = s50[i], b1 = s200[i], a0 = s50[i - 1], b0 = s200[i - 1];
    if (a1 == null || b1 == null || a0 == null || b0 == null) break;
    if (a0 <= b0 && a1 > b1) { cross = { kind: 'golden', daysAgo: c.length - 1 - i }; break; }
    if (a0 >= b0 && a1 < b1) { cross = { kind: 'dead', daysAgo: c.length - 1 - i }; break; }
  }
  // 볼린저 스퀴즈: 밴드 폭이 최근 1년 하위 15%
  const widths = bb.width.slice(-252).filter(isNum);
  const squeeze = v.bbWidth != null && widths.length > 50 && v.bbWidth <= [...widths].sort((x, y) => x - y)[Math.floor(widths.length * 0.15)];
  const support = [...lv].filter((x) => x.kind === 'support').pop() ?? null;
  const resistance = lv.find((x) => x.kind === 'resistance') ?? null;
  const vol20 = bars.slice(-20).reduce((s, b) => s + b.v, 0) / 20, vol60 = bars.slice(-60).reduce((s, b) => s + b.v, 0) / 60;
  const obvSlope = (n: number) => (ob.length > n ? ob[ob.length - 1] - ob[ob.length - 1 - n] : null);
  return {
    v, cross, squeeze, levels: lv, support, resistance, trend: tr, trendline: tl,
    series: { s20, s50, s200, e200, bb, r, m, a, dc, trail, st },
    flow: { ud5: I.upDownVolume(bars, 5), ud20: I.upDownVolume(bars, 20), obv5: obvSlope(5), obv20: obvSlope(20), volRatio: vol60 ? vol20 / vol60 : null, mfi: v.mfi, cmf: v.cmf, obv: ob },
  };
}
export type Tech = ReturnType<typeof technicals>;

export function chartSignals(t: Tech): Signal[] {
  const v = t.v, out: Signal[] = [];
  const P = v.price;
  out.push({ label: '추세 (고점·저점)', value: t.trend.state, tone: t.trend.state === '상승 추세' ? 'good' : t.trend.state === '하락 추세' ? 'bad' : 'neutral', why: t.trend.detail, source: '기술적이론 3강' });
  if (v.sma20 && v.sma50 && v.sma200) {
    const bull = P > v.sma20 && v.sma20 > v.sma50 && v.sma50 > v.sma200, bear = P < v.sma20 && v.sma20 < v.sma50 && v.sma50 < v.sma200;
    out.push({ label: '이동평균 배열', value: bull ? '정배열' : bear ? '역배열' : '혼조', tone: bull ? 'good' : bear ? 'bad' : 'neutral', why: `주가 ${P > v.sma200 ? '200일선 위' : '200일선 아래'}, 20·50·200일선 ${bull ? '위에서부터 차례로' : bear ? '아래에서부터 차례로' : '뒤섞여'} 놓여 있어요`, source: '기술적이론 7·8강' });
  }
  if (t.cross) out.push({ label: t.cross.kind === 'golden' ? '골든크로스' : '데드크로스', value: `${t.cross.daysAgo}일 전`, tone: t.cross.kind === 'golden' ? 'good' : 'bad', why: '50일선이 200일선을 ' + (t.cross.kind === 'golden' ? '위로' : '아래로') + ' 뚫었어요', source: '기술적이론 8강' });
  if (t.support || t.resistance) {
    const sd = t.support ? P / t.support.price - 1 : null, rd = t.resistance ? t.resistance.price / P - 1 : null;
    out.push({ label: '지지·저항 자리', value: `${t.support ? `지지 ${$(t.support.price, 1)}` : '지지 없음'} / ${t.resistance ? `저항 ${$(t.resistance.price, 1)}` : '신고가 구간'}`, tone: sd != null && sd < 0.03 ? 'good' : rd != null && rd < 0.02 ? 'bad' : 'neutral', why: sd != null && sd < 0.03 ? '지지선 바로 위라 손절 자리가 가까워 위험 대비 보상이 좋아요' : rd != null && rd < 0.02 ? '저항선 바로 아래라 돌파 확인 전엔 서두르지 않는 게 좋아요' : '지지·저항 사이 중간 자리예요', source: '기술적이론 4강' });
  }
  if (t.trendline) {
    const above = P >= t.trendline.valueNow;
    out.push({ label: t.trendline.kind === 'up' ? '상승 추세선' : '하락 추세선', value: `${$(t.trendline.valueNow, 1)} ${above ? '위' : '아래'}`, tone: t.trendline.kind === 'up' ? (above ? 'good' : 'bad') : above ? 'good' : 'bad', why: t.trendline.kind === 'up' ? (above ? '높아지는 저점을 이은 선 위에서 버티는 중' : '상승 추세선을 종가로 이탈, 되돌림에서 막히는지 확인') : above ? '하락 추세선을 위로 돌파' : '낮아지는 고점을 이은 선 아래', source: '기술적이론 5강' });
  }
  if (v.rsi != null) out.push({ label: 'RSI(14)', value: v.rsi.toFixed(0), tone: v.rsi < 30 ? 'good' : v.rsi > 70 ? 'neutral' : 'neutral', why: v.rsi > 70 ? '과매수 구간. 다만 강한 추세에선 오래 머물 수 있어 단독 매도 신호로 쓰지 않아요' : v.rsi < 30 ? '과매도 구간, 반등 후보' : '중립 구간', source: '기술적이론 11강 · 퀀트 7강' });
  if (v.bbPctB != null) out.push({ label: '볼린저밴드', value: t.squeeze ? '스퀴즈' : `%B ${(v.bbPctB * 100).toFixed(0)}`, tone: t.squeeze ? 'good' : 'neutral', why: t.squeeze ? '밴드 폭이 1년 중 가장 좁은 편. 스퀴즈 후 돌파는 조건부 유효로 검증됐어요' : v.bbPctB > 1 ? '상단 밴드 위. 횡보장 평균회귀(되팔기)는 검증에서 폐기됐어요' : v.bbPctB < 0 ? '하단 밴드 아래' : '밴드 안쪽', source: '기술적이론 10강 · 퀀트 1·6강' });
  if (v.macdHist != null) out.push({ label: 'MACD', value: v.macdHist > 0 ? '시그널 위' : '시그널 아래', tone: v.macdHist > 0 ? 'good' : 'bad', why: v.macdHist > 0 ? '단기 모멘텀이 살아 있어요' : '단기 모멘텀이 꺾였어요', source: '보조 지표' });
  const vr = t.flow.volRatio;
  if (vr != null) out.push({ label: '거래량', value: `평소의 ${(vr * 100).toFixed(0)}%`, tone: vr > 1.3 ? 'good' : vr < 0.7 ? 'neutral' : 'neutral', why: vr > 1.3 ? '최근 20일 거래량이 늘며 참여가 커졌어요' : vr < 0.7 ? '거래가 줄어 관심이 식은 상태' : '평소 수준', source: '기술적이론 6강' });
  out.push({ label: '52주 고점 거리', value: `${((P / v.hi52 - 1) * 100).toFixed(1)}%`, tone: P / v.hi52 > 0.95 ? 'good' : P / v.hi52 < 0.7 ? 'bad' : 'neutral', why: P / v.hi52 > 0.95 ? '신고가 5% 이내. 모멘텀 연구에선 신고가 근처 종목이 더 가는 경향' : '고점까지 거리가 있어요', source: '퀀트 모멘텀' });
  return out;
}

// 퀀트 현재 최선 전략 조합C 조건 (코인 4시간봉에서 검증, 주식 일봉엔 참고용)
export function comboC(t: Tech) {
  const v = t.v;
  const rows = [
    { name: 'EMA200 방향 필터', pass: v.ema200 != null && v.price > v.ema200, detail: v.ema200 ? `종가 ${$(v.price, 2)} vs EMA200 ${$(v.ema200, 2)}` : '데이터 부족', role: '거름망' },
    { name: '돈치안 30봉 상단 돌파', pass: v.donHi != null && v.price > v.donHi, detail: v.donHi ? `직전 30일 최고가 ${$(v.donHi, 2)} (${((v.price / v.donHi - 1) * 100).toFixed(1)}%)` : '데이터 부족', role: '진입 신호' },
    { name: 'ADX 20 이상 (추세장)', pass: v.adx != null && v.adx >= 20, detail: v.adx ? `ADX ${v.adx.toFixed(1)}, +DI ${v.pdi?.toFixed(0)} / -DI ${v.ndi?.toFixed(0)}` : '데이터 부족', role: '추세 강도' },
  ];
  const stop = v.trail, risk = stop ? v.price / stop - 1 : null;
  return {
    rows, stop, riskPct: risk,
    // 2% 리스크 사이징: 스탑까지 잃으면 계좌의 2%만 잃는 비중
    positionPct: risk && risk > 0 ? Math.min(1, 0.02 / risk) : null,
    state: rows.every((r) => r.pass) ? '진입 조건 충족' : rows[0].pass ? '방향은 맞음, 돌파 대기' : '진입 금지 (EMA200 아래)',
  };
}

export function risk(bars: Bar[], spy: Bar[]) {
  const c = bars.map((b) => b.c);
  const bc = I.betaCorr(bars, spy);
  const rs = I.riskStats(c);
  const spyC = spy.map((b) => b.c);
  return {
    vol20: I.annVol(c, 20), vol60: I.annVol(c, 60), beta: bc.beta, corr: bc.corr,
    mdd1y: I.maxDrawdown(c.slice(-252)), mdd3y: I.maxDrawdown(c.slice(-756)),
    var95: rs?.var95 ?? null, sharpe: rs?.sharpe ?? null, sortino: rs?.sortino ?? null, ret1y: rs?.annRet ?? null,
    rs3m: I.ret(c, 63) != null && I.ret(spyC, 63) != null ? I.ret(c, 63)! - I.ret(spyC, 63)! : null,
    rs6m: I.ret(c, 126) != null && I.ret(spyC, 126) != null ? I.ret(c, 126)! - I.ret(spyC, 126)! : null,
    mom12_1: c.length > 252 ? c[c.length - 22] / c[c.length - 253] - 1 : null,
  };
}
export type Risk = ReturnType<typeof risk>;

// 동종업계: 같은 테마 → 없으면 같은 SEC 업종 코드 앞 3자리
export function peers(sym: string, sic: string | null | undefined, uni: Universe | null, fallback?: { list: UStock[]; basis: string }) {
  if (!uni) return fallback ?? { list: [] as UStock[], basis: '' };
  const all = Object.values(uni.stocks);
  const me = uni.stocks[sym];
  const themes = [...THEMES, ...KR_THEMES].filter((t) => t.tickers.includes(sym));
  const pick = (list: UStock[], basis: string) => ({ list: list.filter((s) => s.symbol !== sym), basis });
  if (themes.length) {
    const set = new Set(themes.flatMap((t) => t.tickers));
    const list = [...set].map((s) => uni.stocks[s]).filter(Boolean);
    if (list.length > 4) return pick(list, themes.map((t) => t.name).join(', '));
  }
  if (me?.industry) { const l = all.filter((s) => s.industry === me.industry); if (l.length > 4) return pick(l, `업종: ${me.industry}`); }
  if (me?.sector) { const l = all.filter((s) => s.sector === me.sector); if (l.length > 4) return pick(l, `섹터: ${me.sector}`); }
  if (sic) {
    let list = all.filter((s) => s.sic && s.sic.slice(0, 3) === sic.slice(0, 3));
    if (list.length < 4) list = all.filter((s) => s.sic && s.sic.slice(0, 2) === sic.slice(0, 2));
    if (list.filter((s) => s.symbol !== sym).length >= 3 || !fallback?.list.length) return pick(list, `SEC 업종코드 ${sic.slice(0, 3)} 계열`);
  }
  if (fallback?.list.length) return fallback;
  return pick([], '');
}

// 같은 섹터 시가총액 상위 10개사 (대장주 묶음). 미국은 GICS 세부업종이 6개사 이상이면 세부업종, 아니면 섹터. 한국은 네이버 업종.
export function leaders(sym: string, uni: Universe | null, peerList: UStock[], n = 10) {
  const me = uni?.stocks[sym];
  const all = uni ? Object.values(uni.stocks) : [];
  let pool = peerList, basis = '비교 대상';
  if (me?.industry && all.filter((s) => s.industry === me.industry).length >= 6) { pool = all.filter((s) => s.industry === me.industry); basis = me.industry; }
  else if (me?.sector) { pool = all.filter((s) => s.sector === me.sector); basis = me.sector; }
  const list = pool.filter((s) => s.symbol !== sym && isNum(s.m?.marketCap)).sort((a, b) => b.m!.marketCap! - a.m!.marketCap!).slice(0, n);
  return { list, basis };
}
export function plainMean(list: UStock[], key: keyof Metrics) {
  // 5개사 이상이면 가장 높은 값과 낮은 값 하나씩 빼고 평균 (일회성 이익·자본잠식 같은 극단값 때문)
  let v = list.map((s) => s.m?.[key] as number | null).filter((x): x is number => isNum(x)).sort((a, b) => a - b);
  if (v.length >= 5) v = v.slice(1, -1);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

export const METRIC_ROWS: { key: keyof Metrics; label: string; fmt: 'x' | '%'; better: 'low' | 'high'; hint: string }[] = [
  { key: 'per', label: 'PER (최근 4분기)', fmt: 'x', better: 'low', hint: '주가 ÷ 주당순이익. 이익 대비 몇 배에 거래되나' },
  { key: 'perAnnualized', label: 'PER (최근 분기×4)', fmt: 'x', better: 'low', hint: '고성장주는 다음 분기 연환산 EPS로 본다 (주식의 코드 6강)' },
  { key: 'fwdPer', label: '추정 PER', fmt: 'x', better: 'low', hint: '증권사 예상 이익 기준 PER (한국은 네이버 컨센서스). 미래 이익으로 본 가격' },
  { key: 'pbr', label: 'PBR', fmt: 'x', better: 'low', hint: '시가총액 ÷ 자기자본' },
  { key: 'psr', label: 'PSR', fmt: 'x', better: 'low', hint: '시가총액 ÷ 매출. 적자 기업 비교에 유용' },
  { key: 'evEbitda', label: 'EV/EBITDA', fmt: 'x', better: 'low', hint: '부채까지 포함한 기업가치 ÷ 현금성 이익' },
  { key: 'peg', label: 'PEG', fmt: 'x', better: 'low', hint: 'PER ÷ EPS 성장률. 1 미만이면 성장 대비 저평가' },
  { key: 'roe', label: 'ROE', fmt: '%', better: 'high', hint: '자기자본으로 1년에 얼마를 버나' },
  { key: 'roa', label: 'ROA', fmt: '%', better: 'high', hint: '총자산 대비 순이익' },
  { key: 'grossMargin', label: '매출총이익률', fmt: '%', better: 'high', hint: '가격 결정력의 흔적' },
  { key: 'opMargin', label: '영업이익률', fmt: '%', better: 'high', hint: '본업에서 남기는 비율' },
  { key: 'netMargin', label: '순이익률', fmt: '%', better: 'high', hint: '' },
  { key: 'revGrowth', label: '매출 성장률 (1년)', fmt: '%', better: 'high', hint: '최근 4분기 합 vs 1년 전' },
  { key: 'opGrowth', label: '영업이익 성장률', fmt: '%', better: 'high', hint: '본업 이익이 1년 전보다 얼마나 늘었나 (한국은 최근 분기 전년 대비)' },
  { key: 'epsGrowth', label: 'EPS 성장률 (1년)', fmt: '%', better: 'high', hint: '' },
  { key: 'fcfYield', label: 'FCF 수익률', fmt: '%', better: 'high', hint: '잉여현금흐름 ÷ 시가총액' },
  { key: 'fcfMargin', label: 'FCF 마진', fmt: '%', better: 'high', hint: '매출 중 실제 현금으로 남는 비율. 이익의 질' },
  { key: 'shareholderYield', label: '주주환원율', fmt: '%', better: 'high', hint: '(배당 + 자사주 매입) ÷ 시가총액. 고금리기 안전마진 (주식의 코드 2강)' },
  { key: 'divYield', label: '배당수익률', fmt: '%', better: 'high', hint: '' },
  { key: 'debtToEquity', label: '부채비율', fmt: 'x', better: 'low', hint: '총부채 ÷ 자기자본 (금융사는 원래 높음)' },
  { key: 'netCash', label: '순현금 비율', fmt: '%', better: 'high', hint: '(현금 − 차입금) ÷ 시가총액. +면 빚보다 현금이 많음' },
  { key: 'interestCoverage', label: '이자보상배율', fmt: 'x', better: 'high', hint: '영업이익 ÷ 이자비용. 1 미만이면 번 돈으로 이자도 못 냄' },
  { key: 'currentRatio', label: '유동비율', fmt: 'x', better: 'high', hint: '1년 안 갚을 빚 대비 현금화 가능한 자산' },
];

export function peerStats(list: UStock[], key: keyof Metrics) {
  const vals = list.map((s) => s.m?.[key] as number | null).filter((v): v is number => isNum(v)).sort((a, b) => a - b);
  // 평균은 위아래 10%를 잘라낸 절사평균 (적자 전환 등 극단값 때문)
  const cut = Math.floor(vals.length * 0.1);
  const trimmed = vals.slice(cut, vals.length - cut);
  return { median: median(vals), mean: trimmed.length ? trimmed.reduce((a, b) => a + b, 0) / trimmed.length : null, n: vals.length };
}

// ---------- 종합 점수 ----------
const cl = (x: number) => Math.max(0, Math.min(100, x));
export type Score = { key: string; label: string; score: number | null; weight: number; why: string };
export function scores(d: StockData, t: Tech, r: Risk, peerList: UStock[], macro: any | null, flowExtra: { instPct: number | null; shortPct: number | null; foreign20?: number | null; organ20?: number | null }) {
  const m = d.fundamentals?.metrics, b = d.fundamentals?.band;
  const out: Score[] = [];
  // 가치: PER 밴드 위치 70% + 업종 중앙값 대비 30%
  const att = attractiveness(b?.z ?? null).score;
  const pm = peerStats(peerList, 'per').median;
  const rel = m?.per && pm ? cl(50 + (1 - m.per / pm) * 60) : null;
  const val = att != null ? (rel != null ? att * 0.7 + rel * 0.3 : att) : rel;
  out.push({ key: 'value', label: '가치', weight: 25, score: val != null ? Math.round(val) : null, why: att != null ? `PER 밴드 ${b!.z!.toFixed(2)}σ${rel != null ? `, 업종 PER 중앙값 ${pm!.toFixed(1)}배 대비 ${m!.per! < pm! ? '낮음' : '높음'}` : ''}` : 'PER 밴드를 계산할 수 없어요 (적자이거나 흑자 기간이 짧음)' });
  // 퀄리티
  if (m) {
    const parts = [m.roe != null ? cl(m.roe * 400) : null, m.opMargin != null ? cl(m.opMargin * 300) : null, m.debtToEquity != null ? cl(100 - m.debtToEquity * 25) : null, m.fcfYield != null ? cl(50 + m.fcfYield * 1000) : null].filter(isNum);
    out.push({ key: 'quality', label: '수익성·재무', weight: 20, score: parts.length ? Math.round(parts.reduce((a, b2) => a + b2, 0) / parts.length) : null, why: `ROE ${m.roe != null ? (m.roe * 100).toFixed(0) + '%' : '–'}, 영업이익률 ${m.opMargin != null ? (m.opMargin * 100).toFixed(0) + '%' : '–'}, 부채비율 ${m.debtToEquity?.toFixed(1) ?? '–'}배` });
    const g = [m.revGrowth != null ? cl(40 + m.revGrowth * 200) : null, m.epsGrowth != null ? cl(40 + m.epsGrowth * 120) : null].filter(isNum);
    out.push({ key: 'growth', label: '성장', weight: 15, score: g.length ? Math.round(g.reduce((a, b2) => a + b2, 0) / g.length) : null, why: `매출 ${m.revGrowth != null ? (m.revGrowth * 100).toFixed(0) + '%' : '–'}, EPS ${m.epsGrowth != null ? (m.epsGrowth * 100).toFixed(0) + '%' : '–'} (1년)` });
  } else {
    out.push({ key: 'quality', label: '수익성·재무', weight: 20, score: null, why: CUR === 'KR' ? '재무 지표를 받지 못했어요' : 'SEC 재무자료가 없어요 (해외 상장사 등)' });
    out.push({ key: 'growth', label: '성장', weight: 15, score: null, why: CUR === 'KR' ? '재무 지표를 받지 못했어요' : 'SEC 재무자료가 없어요' });
  }
  // 추세: 차트 점수는 과거 백테스트에서 수익 기여가 확인되지 않아 비중을 낮게 둔다
  const v = t.v;
  const trendParts = [v.sma200 ? (v.price > v.sma200 ? 70 : 25) : null, t.trend.state === '상승 추세' ? 80 : t.trend.state === '하락 추세' ? 20 : 50, cl(100 + (v.price / v.hi52 - 1) * 250), r.rs6m != null ? cl(50 + r.rs6m * 150) : null].filter(isNum);
  out.push({ key: 'trend', label: '추세·모멘텀', weight: 10, score: Math.round(trendParts.reduce((a, b2) => a + b2, 0) / trendParts.length), why: `${t.trend.state}, ${v.sma200 && v.price > v.sma200 ? '200일선 위' : '200일선 아래'}, 6개월 ${BENCH()} 대비 ${r.rs6m != null ? (r.rs6m * 100).toFixed(0) + '%p' : '–'}` });
  // 수급
  const f = t.flow;
  const flowParts = [f.ud20 != null ? cl(f.ud20 * 50) : null, f.cmf != null ? cl(50 + f.cmf * 250) : null, f.mfi, flowExtra.shortPct != null ? cl(80 - flowExtra.shortPct * 400) : null, flowExtra.foreign20 != null ? cl(50 + flowExtra.foreign20 * 400) : null, flowExtra.organ20 != null ? cl(50 + flowExtra.organ20 * 400) : null].filter(isNum);
  out.push({ key: 'flow', label: '수급', weight: 10, score: flowParts.length ? Math.round(flowParts.reduce((a, b2) => a + b2, 0) / flowParts.length) : null, why: `20일 상승/하락 거래량 ${f.ud20?.toFixed(2) ?? '–'}, CMF ${f.cmf?.toFixed(2) ?? '–'}${flowExtra.shortPct != null ? `, 공매도 ${(flowExtra.shortPct * 100).toFixed(1)}%` : ''}${flowExtra.foreign20 != null ? `, 외국인 20일 순매수 거래량의 ${(flowExtra.foreign20 * 100).toFixed(0)}%` : ''}${flowExtra.organ20 != null ? `, 기관 ${(flowExtra.organ20 * 100).toFixed(0)}%` : ''}` });
  // 리스크 (낮을수록 높은 점수)
  const riskParts = [r.vol60 != null ? cl(110 - r.vol60 * 150) : null, r.beta != null ? cl(110 - r.beta * 40) : null, cl(100 + r.mdd1y * 150)].filter(isNum);
  out.push({ key: 'risk', label: '안정성', weight: 10, score: Math.round(riskParts.reduce((a, b2) => a + b2, 0) / riskParts.length), why: `변동성 ${r.vol60 != null ? (r.vol60 * 100).toFixed(0) + '%' : '–'}, 베타 ${r.beta?.toFixed(2) ?? '–'}, 1년 최대낙폭 ${(r.mdd1y * 100).toFixed(0)}%` });
  // 매크로 적합도
  if (macro?.regime) {
    const theme = [...THEMES, ...KR_THEMES].find((x) => x.tickers.includes(d.symbol));
    const style = theme?.macro ?? (r.beta != null && r.beta > 1.2 ? 'growth' : 'defensive');
    const k = macro.regime.key;
    const table: Record<string, Record<string, number>> = {
      'risk-on': { growth: 80, cyclical: 75, commodity: 60, rate: 55, defensive: 40 },
      neutral: { growth: 55, cyclical: 55, commodity: 50, rate: 50, defensive: 55 },
      'risk-off': { growth: 25, cyclical: 30, commodity: 45, rate: 50, defensive: 80 },
    };
    const styleName: Record<string, string> = { growth: '성장주', cyclical: '경기민감주', commodity: '원자재주', rate: '금리민감주', defensive: '방어주' };
    out.push({ key: 'macro', label: '매크로 궁합', weight: 10, score: table[k]?.[style] ?? 50, why: `${macro.regime.label}에서 ${styleName[style]} 성격` });
  } else out.push({ key: 'macro', label: '매크로 궁합', weight: 10, score: null, why: '매크로 데이터를 불러오는 중이에요' });

  const valid = out.filter((s) => s.score != null);
  const wsum = valid.reduce((a, s) => a + s.weight, 0);
  const total = wsum ? Math.round(valid.reduce((a, s) => a + s.score! * s.weight, 0) / wsum) : null;
  const grade = total == null ? '–' : total >= 75 ? 'A' : total >= 62 ? 'B' : total >= 50 ? 'C' : total >= 38 ? 'D' : 'E';
  return { list: out, total, grade, verdict: verdictOf(total, b?.z ?? null) };
}

// 종합 점수 → 행동 구간. 점수 구간은 등급(A~E)과 같고, PER 밴드 +2σ 위(과열)면 점수가 높아도 신규 매수는 권하지 않는다.
// 이 구간은 아직 백테스트로 검증하지 않은 기준이라 화면에 "참고 기준"으로 표시한다.
export const VERDICTS = [
  { min: 85, key: 'strongBuy', label: '적극 매수', tone: 'good', color: '#0f8a5f', how: '거의 모든 항목이 좋아요. 계획한 비중까지 분할로 채워도 되는 구간. 손절 가격은 먼저 정해요' },
  { min: 75, key: 'buy', label: '매수 권장', tone: 'good', color: '#3fb27f', how: '분할로 신규 매수해도 되는 구간. 2% 리스크 비중과 손절 가격을 먼저 정해요' },
  { min: 62, key: 'add', label: '분할 매수', tone: 'good', color: '#9bd3b4', how: '좋은 편이지만 확신은 덜해요. 계획한 비중의 절반 이하로 나눠 사요' },
  { min: 50, key: 'hold', label: '보유', tone: '', color: '#c9ced8', how: '가진 것은 들고 가고, 새로 사지는 않아요' },
  { min: 38, key: 'watch', label: '관망', tone: 'warn', color: '#f3c27a', how: '새로 사지 않아요. 가지고 있다면 비중을 줄일지 검토해요' },
  { min: 25, key: 'sell', label: '매도 권장', tone: 'bad', color: '#f08a6c', how: '약점이 많아요. 가지고 있다면 나눠서 정리하는 걸 검토해요' },
  { min: -1, key: 'strongSell', label: '적극 매도', tone: 'bad', color: '#d8433a', how: '대부분 항목이 나빠요. 가지고 있다면 빠르게 정리하는 걸 검토해요' },
] as const;
export function verdictOf(total: number | null, z: number | null) {
  if (total == null) return null;
  let v: (typeof VERDICTS)[number] = VERDICTS.find((x) => total >= x.min)!;
  let note = '';
  if (isNum(z) && z >= 2 && (v.key === 'strongBuy' || v.key === 'buy' || v.key === 'add')) { v = VERDICTS[3]; note = 'PER 밴드 +2σ 위 과열이라 점수가 높아도 보유로 낮췄어요'; }
  return { ...v, note };
}

// ---------- AI 의견 요청문 ----------
export function aiPrompt(d: StockData, t: Tech, r: Risk, sc: ReturnType<typeof scores>, peerList: UStock[], peerBasis: string, macro: any | null) {
  const m = d.fundamentals?.metrics, b = d.fundamentals?.band;
  const f = (x: number | null | undefined, k = 2) => (isNum(x) ? x.toFixed(k) : '없음');
  const p = (x: number | null | undefined) => (isNum(x) ? (x * 100).toFixed(1) + '%' : '없음');
  const lines: string[] = [];
  lines.push(`당신은 ${CUR === 'KR' ? '한국' : '미국'} 주식 애널리스트입니다. 아래 데이터만 근거로 ${d.name} (${d.symbol})에 대한 의견을 한국어로 써 주세요.`);
  lines.push('형식: 1) 한 줄 결론(매수 매력도 상/중/하) 2) 가치평가(주식의 코드: PER 밴드 표준편차 기준) 3) 차트 자리 4) 매크로 장세와의 궁합 5) 리스크 3가지 6) 분할 매수·손절 가격 제안. 데이터에 없는 사실은 지어내지 말고 "데이터 없음"이라고 쓰세요.');
  lines.push(`\n[가격] 현재가 ${$(d.price)}, 52주 고점 ${$(t.v.hi52)} / 저점 ${$(t.v.lo52)}`);
  if (m) {
    lines.push(`[재무 (${SRC()}, 기준 ${m.asOf})] PER ${f(m.per, 1)}배, 분기 연환산 PER ${f(m.perAnnualized, 1)}배, PBR ${f(m.pbr, 1)}, PSR ${f(m.psr, 1)}, EV/EBITDA ${f(m.evEbitda, 1)}, PEG ${f(m.peg)}, ROE ${p(m.roe)}, 영업이익률 ${p(m.opMargin)}, 매출성장 ${p(m.revGrowth)}, EPS성장 ${p(m.epsGrowth)}, FCF수익률 ${p(m.fcfYield)}, 주주환원율 ${p(m.shareholderYield)}, 부채비율 ${f(m.debtToEquity)}`);
    const keys = ['per', 'pbr', 'roe', 'opMargin', 'revGrowth'] as const;
    lines.push(`[동종업계 중앙값: ${peerBasis}, ${peerList.length}개사] ` + keys.map((k) => `${k} ${f(peerStats(peerList, k).median)}`).join(', '));
  }
  if (b?.mean != null) lines.push(`[PER 밴드 ${b.years}년] 평균 ${f(b.mean, 1)}배, 표준편차 ${f(b.sd, 1)}, 현재 ${f(b.current, 1)}배 = ${f(b.z)}σ. 밴드 가격: ${b.bandPrices.map((x) => `${x.k > 0 ? '+' : ''}${x.k}σ ${$(x.price, 0)}`).join(', ')}`);
  if (d.detail) lines.push(`[애널리스트] 목표가 평균 $${f(d.detail.targetMean)} (${d.detail.analysts ?? '?'}명), 선행 PER ${f(d.detail.forwardPE, 1)}, 기관 보유 ${p(d.detail.instPct)}, 공매도 비율 ${p(d.detail.shortPctFloat)}`);
  lines.push(`[차트] ${chartSignals(t).map((s) => `${s.label}: ${s.value}`).join(' / ')}`);
  lines.push(`[지표] 20일선 ${f(t.v.sma20)}, 50일선 ${f(t.v.sma50)}, 200일선 ${f(t.v.sma200)}, RSI ${f(t.v.rsi, 0)}, ADX ${f(t.v.adx, 0)}, ATR ${f(t.v.atr)}, ATR 트레일링 스탑(4.5배) ${f(t.v.trail)}`);
  lines.push(`[수급] 20일 상승/하락 거래량 비 ${f(t.flow.ud20)}, 5일 ${f(t.flow.ud5)}, CMF ${f(t.flow.cmf)}, MFI ${f(t.flow.mfi, 0)}, ${CUR === 'KR' ? '' : `최근 90일 내부자 거래 공시 ${d.sec?.form4Count90d ?? '없음'}건`}`);
  const kr = (d as any).kr;
  if (kr?.investor?.length) { const last = kr.investor.slice(-20); const sum = (k: string) => last.reduce((a: number, x: any) => a + x[k], 0); lines.push(`[투자자별 20일 순매수 (주)] 외국인 ${sum('foreign').toLocaleString()}, 기관 ${sum('organ').toLocaleString()}, 개인 ${sum('individual').toLocaleString()}, 외국인 보유율 ${last[last.length - 1]?.foreignRatio ?? '–'}%`); }
  if (kr?.consensus?.target) lines.push(`[컨센서스] 목표주가 평균 ${$(kr.consensus.target)}, 투자의견 ${kr.consensus.recomm ?? '–'} (5점 만점, 높을수록 매수), 추정 PER ${f(kr.naver?.cnsPer, 1)}배`);
  if (kr?.major?.length) lines.push(`[최근 주요 공시] ${kr.major.slice(0, 6).map((x: any) => `${x.date} ${x.title}`).join(' / ')}`);
  lines.push(`[리스크] 60일 변동성 ${p(r.vol60)}, 베타 ${f(r.beta)}, 1년 최대낙폭 ${p(r.mdd1y)}, 일간 VaR95 ${p(r.var95)}, 샤프 ${f(r.sharpe)}`);
  if (macro) {
    lines.push(`[매크로] ${macro.regime.label} (${macro.regime.reasons.map((x: any) => x.text).join('; ')})`);
    lines.push(`공포탐욕 근사 ${macro.fearGreed.score} (${macro.fearGreed.label}), ` + macro.tiles.filter((x: any) => ['tnx', 'fvx', 'spread', 'dxy', 'wti', 'vix', 'iwmqqq', 'credit', 'dgs2', 'real10', 'hyoas', 'usdkrw', 'kr3y', 'kr10y', 'sox', 'krspread', 'kqks'].includes(x.id)).map((x: any) => `${x.name} ${x.value.toFixed(2)}${x.unit === '%' ? '%' : ''} (1개월 ${x.unit === '%' ? (x.chg1m * 100).toFixed(0) + 'bp' : (x.chg1m * 100).toFixed(1) + '%'})`).join(', '));
  }
  lines.push(`[다음 실적 발표] ${d.earnings.date ?? '없음'}${d.earnings.estimated ? ' (추정)' : ''}`);
  lines.push(`[이 도구의 종합 점수] ${sc.total}점 ${sc.grade}등급 (${sc.verdict?.label ?? '–'}): ` + sc.list.map((s) => `${s.label} ${s.score ?? '–'}`).join(', '));
  lines.push('\n참고 원칙: 주가 = EPS × PER. 과거 PER 평균 -1σ 아래는 매수 우위, +2σ 위는 과열. 매수 타이밍은 공포탐욕 30 이하와 VIX 저항 도달이 겹칠 때. 차트 점수는 과거 백테스트에서 수익 기여가 확인되지 않았으니 보조 근거로만 쓰세요.');
  return lines.join('\n');
}

// ---------- 시장 전체 AI 의견 요청문 ----------
export function marketPrompt(mk: 'US' | 'KR', macro: any, sectors: any[] | null, events: { date: string; label: string; title: string }[]) {
  const kr = mk === 'KR';
  const L: string[] = [];
  const v = (t: any) => (t.unit === '%' ? `${t.value.toFixed(2)}%` : t.value >= 1000 ? Math.round(t.value).toLocaleString() : t.value.toFixed(t.value < 0.1 ? 4 : 2));
  const c = (t: any, x: number | null) => (x == null ? '없음' : t.unit === '%' ? `${x > 0 ? '+' : ''}${Math.round(x * 100)}bp` : `${x > 0 ? '+' : ''}${(x * 100).toFixed(1)}%`);
  L.push(`당신은 ${kr ? '한국' : '미국'} 주식시장 매크로 전략가입니다. 아래 데이터만 근거로, 지금 ${kr ? '한국' : '미국'} 주식을 "공격적으로 볼 때"인지 "조심할 때"인지 한국어로 판단해 주세요.`);
  L.push('형식: 1) 한 줄 결론 (공격 / 중립 / 조심 중 하나와 주식 비중 제안 %) 2) 근거가 되는 지표 3~5개 (금리·달러·신용·변동성·시장 폭·수급) 3) 유리한 섹터와 피할 섹터 4) 판단을 바꿀 신호 (무엇이 어떻게 되면 반대로 볼지) 5) 다가오는 일정 중 주의할 것. 데이터에 없는 사실은 지어내지 말고 "데이터 없음"이라고 쓰세요. 개인 투자자가 읽기 쉬운 문장으로.');
  L.push(`\n[장세 판정 (규칙 기반)] ${macro.regime.label} (점수 ${macro.regime.score})`);
  for (const r of macro.regime.reasons) L.push(`- ${r.sign > 0 ? '+' : r.sign < 0 ? '−' : '·'} ${r.text}`);
  L.push(`[공포·탐욕 근사치] ${macro.fearGreed.score} (${macro.fearGreed.label}) — 구성: ${macro.fearGreed.comps.map((x: any) => `${x.name} ${Math.round(x.score)}`).join(', ')}`);
  L.push(`[매수 타이밍 체크 (주식의 코드 7강)] 공포탐욕 30 이하: ${macro.buyTiming.fearOk ? '충족' : '아님'}, VIX 1년 범위 상단: ${macro.buyTiming.vixOk ? '충족' : '아님'}`);
  L.push('[지표] 이름: 현재값 (오늘 / 1개월)');
  for (const t of macro.tiles) L.push(`- ${t.name}: ${v(t)} (${c(t, t.chg1d)} / ${c(t, t.chg1m)}) — ${t.hint}`);
  if (macro.investorToday) L.push(`[코스피 오늘 투자자별 순매수, 억원] 외국인 ${macro.investorToday.foreign}, 기관 ${macro.investorToday.institution}, 개인 ${macro.investorToday.individual}`);
  if (sectors?.length) L.push(`[섹터 열기 순위 (뉴스량·1/3개월 수익·거래량)] ` + sectors.slice(0, 10).map((s: any, i: number) => `${i + 1}.${s.name} ${s.heat}점(1개월 ${s.etfQuote?.ret1m != null ? (s.etfQuote.ret1m * 100).toFixed(1) + '%' : '–'})`).join(', '));
  if (events.length) L.push(`[다가오는 일정] ` + events.map((e) => `${e.date} ${e.label} ${e.title}`).join(' / '));
  return L.join('\n');
}
