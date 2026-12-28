// 기술적 지표 계산 모음. 서버(섹터 계산)와 화면(차트)에서 같이 쓴다.
export type Bar = { t: number; o: number; h: number; l: number; c: number; v: number };
export type Num = number | null;

export function sma(x: number[], n: number): Num[] {
  const out: Num[] = new Array(x.length).fill(null);
  let s = 0;
  for (let i = 0; i < x.length; i++) {
    s += x[i];
    if (i >= n) s -= x[i - n];
    if (i >= n - 1) out[i] = s / n;
  }
  return out;
}

export function ema(x: number[], n: number): Num[] {
  const out: Num[] = new Array(x.length).fill(null);
  if (x.length < n) return out;
  const k = 2 / (n + 1);
  let prev = x.slice(0, n).reduce((a, b) => a + b, 0) / n;
  out[n - 1] = prev;
  for (let i = n; i < x.length; i++) {
    prev = x[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

// 와일더 평활(RSI·ATR·ADX에 쓰는 방식)
function wilder(x: number[], n: number, start = 0): Num[] {
  const out: Num[] = new Array(x.length).fill(null);
  if (x.length < start + n) return out;
  let prev = 0;
  for (let i = start; i < start + n; i++) prev += x[i];
  prev /= n;
  out[start + n - 1] = prev;
  for (let i = start + n; i < x.length; i++) {
    prev = (prev * (n - 1) + x[i]) / n;
    out[i] = prev;
  }
  return out;
}

export function rsi(c: number[], n = 14): Num[] {
  const gains = [0], losses = [0];
  for (let i = 1; i < c.length; i++) {
    const d = c[i] - c[i - 1];
    gains.push(Math.max(d, 0));
    losses.push(Math.max(-d, 0));
  }
  const ag = wilder(gains, n, 1), al = wilder(losses, n, 1);
  return c.map((_, i) => {
    const g = ag[i], l = al[i];
    if (g == null || l == null) return null;
    if (l === 0) return 100;
    return 100 - 100 / (1 + g / l);
  });
}

export function macd(c: number[], f = 12, s = 26, sig = 9) {
  const ef = ema(c, f), es = ema(c, s);
  const line: Num[] = c.map((_, i) => (ef[i] != null && es[i] != null ? (ef[i] as number) - (es[i] as number) : null));
  const firstIdx = line.findIndex((v) => v != null);
  const signal: Num[] = new Array(c.length).fill(null);
  if (firstIdx >= 0) {
    const sub = ema(line.slice(firstIdx) as number[], sig);
    sub.forEach((v, j) => (signal[firstIdx + j] = v));
  }
  const hist: Num[] = line.map((v, i) => (v != null && signal[i] != null ? v - (signal[i] as number) : null));
  return { line, signal, hist };
}

export function bollinger(c: number[], n = 20, k = 2) {
  const mid = sma(c, n);
  const upper: Num[] = [], lower: Num[] = [], pctB: Num[] = [], width: Num[] = [];
  for (let i = 0; i < c.length; i++) {
    const m = mid[i];
    if (m == null) { upper.push(null); lower.push(null); pctB.push(null); width.push(null); continue; }
    let v = 0;
    for (let j = i - n + 1; j <= i; j++) v += (c[j] - m) ** 2;
    const sd = Math.sqrt(v / n);
    const u = m + k * sd, l = m - k * sd;
    upper.push(u); lower.push(l);
    pctB.push(u === l ? 0.5 : (c[i] - l) / (u - l));
    width.push(m ? (u - l) / m : null);
  }
  return { mid, upper, lower, pctB, width };
}

export function trueRange(b: Bar[]): number[] {
  return b.map((x, i) => (i === 0 ? x.h - x.l : Math.max(x.h - x.l, Math.abs(x.h - b[i - 1].c), Math.abs(x.l - b[i - 1].c))));
}

export function atr(b: Bar[], n = 14): Num[] {
  return wilder(trueRange(b), n);
}

export function adx(b: Bar[], n = 14) {
  const pdm = [0], ndm = [0];
  for (let i = 1; i < b.length; i++) {
    const up = b[i].h - b[i - 1].h, dn = b[i - 1].l - b[i].l;
    pdm.push(up > dn && up > 0 ? up : 0);
    ndm.push(dn > up && dn > 0 ? dn : 0);
  }
  const tr = trueRange(b);
  const atrS = wilder(tr, n, 1), pS = wilder(pdm, n, 1), nS = wilder(ndm, n, 1);
  const pdi: Num[] = [], ndi: Num[] = [], dx: number[] = [];
  for (let i = 0; i < b.length; i++) {
    const a = atrS[i];
    if (a == null || !a) { pdi.push(null); ndi.push(null); dx.push(0); continue; }
    const p = (100 * (pS[i] as number)) / a, m = (100 * (nS[i] as number)) / a;
    pdi.push(p); ndi.push(m);
    dx.push(p + m === 0 ? 0 : (100 * Math.abs(p - m)) / (p + m));
  }
  const firstIdx = pdi.findIndex((v) => v != null);
  const adxLine: Num[] = new Array(b.length).fill(null);
  if (firstIdx >= 0) {
    const sub = wilder(dx.slice(firstIdx), n);
    sub.forEach((v, j) => (adxLine[firstIdx + j] = v));
  }
  return { adx: adxLine, pdi, ndi };
}

// 돈치안 채널: 직전 n봉(오늘 제외)의 최고가·최저가
export function donchian(b: Bar[], n = 30) {
  const upper: Num[] = [], lower: Num[] = [];
  for (let i = 0; i < b.length; i++) {
    if (i < n) { upper.push(null); lower.push(null); continue; }
    let hi = -Infinity, lo = Infinity;
    for (let j = i - n; j < i; j++) { hi = Math.max(hi, b[j].h); lo = Math.min(lo, b[j].l); }
    upper.push(hi); lower.push(lo);
  }
  return { upper, lower };
}

// ATR 트레일링 스탑(샹들리에 방식). 오르면 따라 올리고 내려가지 않음. 종가가 깨지면 새로 시작.
export function atrTrailing(b: Bar[], n = 14, k = 4.5) {
  const a = atr(b, n);
  const stop: Num[] = new Array(b.length).fill(null);
  const broke: boolean[] = new Array(b.length).fill(false);
  let cur: number | null = null;
  for (let i = 0; i < b.length; i++) {
    const av = a[i];
    if (av == null) continue;
    const cand = b[i].c - k * av;
    if (cur == null) cur = cand;
    else if (b[i].c < cur) { broke[i] = true; cur = cand; }
    else cur = Math.max(cur, cand);
    stop[i] = cur;
  }
  return { stop, broke };
}

export function supertrend(b: Bar[], n = 10, mult = 3) {
  const a = atr(b, n);
  const line: Num[] = new Array(b.length).fill(null);
  const dir: (1 | -1 | 0)[] = new Array(b.length).fill(0);
  let fu = 0, fl = 0, d: 1 | -1 = 1;
  for (let i = 0; i < b.length; i++) {
    const av = a[i];
    if (av == null) continue;
    const hl2 = (b[i].h + b[i].l) / 2;
    const bu = hl2 + mult * av, bl = hl2 - mult * av;
    if (line[i - 1] == null) { fu = bu; fl = bl; d = b[i].c >= hl2 ? 1 : -1; }
    else {
      fu = bu < fu || b[i - 1].c > fu ? bu : fu;
      fl = bl > fl || b[i - 1].c < fl ? bl : fl;
      if (d === 1 && b[i].c < fl) d = -1;
      else if (d === -1 && b[i].c > fu) d = 1;
    }
    line[i] = d === 1 ? fl : fu;
    dir[i] = d;
  }
  return { line, dir };
}

export function obv(b: Bar[]): number[] {
  const out: number[] = [];
  let s = 0;
  b.forEach((x, i) => {
    if (i > 0) s += x.c > b[i - 1].c ? x.v : x.c < b[i - 1].c ? -x.v : 0;
    out.push(s);
  });
  return out;
}

export function mfi(b: Bar[], n = 14): Num[] {
  const tp = b.map((x) => (x.h + x.l + x.c) / 3);
  const out: Num[] = new Array(b.length).fill(null);
  for (let i = n; i < b.length; i++) {
    let pos = 0, neg = 0;
    for (let j = i - n + 1; j <= i; j++) {
      const mf = tp[j] * b[j].v;
      if (tp[j] > tp[j - 1]) pos += mf; else if (tp[j] < tp[j - 1]) neg += mf;
    }
    out[i] = neg === 0 ? 100 : 100 - 100 / (1 + pos / neg);
  }
  return out;
}

// 차이킨 자금흐름(CMF): +면 매집, -면 분산
export function cmf(b: Bar[], n = 20): Num[] {
  const mfv = b.map((x) => (x.h === x.l ? 0 : (((x.c - x.l) - (x.h - x.c)) / (x.h - x.l)) * x.v));
  const out: Num[] = new Array(b.length).fill(null);
  for (let i = n - 1; i < b.length; i++) {
    let s = 0, v = 0;
    for (let j = i - n + 1; j <= i; j++) { s += mfv[j]; v += b[j].v; }
    out[i] = v ? s / v : 0;
  }
  return out;
}

// 상승일 거래량 ÷ 하락일 거래량 (최근 n일)
export function upDownVolume(b: Bar[], n: number): number | null {
  if (b.length < n + 1) return null;
  let up = 0, dn = 0;
  for (let i = b.length - n; i < b.length; i++) {
    if (b[i].c > b[i - 1].c) up += b[i].v; else if (b[i].c < b[i - 1].c) dn += b[i].v;
  }
  return dn ? up / dn : null;
}

export type Pivot = { i: number; t: number; price: number; kind: 'H' | 'L' };
export function pivots(b: Bar[], w = 5): Pivot[] {
  const out: Pivot[] = [];
  for (let i = w; i < b.length - w; i++) {
    let isH = true, isL = true;
    for (let j = i - w; j <= i + w; j++) {
      if (j === i) continue;
      if (b[j].h >= b[i].h) isH = false;
      if (b[j].l <= b[i].l) isL = false;
    }
    if (isH) out.push({ i, t: b[i].t, price: b[i].h, kind: 'H' });
    if (isL) out.push({ i, t: b[i].t, price: b[i].l, kind: 'L' });
  }
  return out;
}

export type Level = { price: number; touches: number; kind: 'support' | 'resistance' };
// 피벗을 1.5% 안에서 묶어 지지·저항 구역을 만든다 (기술적이론 4강)
export function srLevels(b: Bar[], lookback = 250, tol = 0.015): Level[] {
  const sub = b.slice(-lookback);
  const pv = pivots(sub, 4);
  const clusters: { sum: number; n: number }[] = [];
  for (const p of pv) {
    const c = clusters.find((x) => Math.abs(x.sum / x.n - p.price) / p.price < tol);
    if (c) { c.sum += p.price; c.n++; } else clusters.push({ sum: p.price, n: 1 });
  }
  const last = b[b.length - 1].c;
  return clusters
    .filter((c) => c.n >= 2)
    .map((c) => ({ price: c.sum / c.n, touches: c.n, kind: (c.sum / c.n < last ? 'support' : 'resistance') as Level['kind'] }))
    .sort((a, b2) => a.price - b2.price);
}

// 고점·저점 흐름으로 추세 판정 (기술적이론 3강)
export function trendState(b: Bar[]) {
  const pv = pivots(b.slice(-180), 5);
  const hs = pv.filter((p) => p.kind === 'H').slice(-2);
  const ls = pv.filter((p) => p.kind === 'L').slice(-2);
  if (hs.length < 2 || ls.length < 2) return { state: '판단 보류' as const, detail: '최근 고점·저점이 부족해요' };
  const hh = hs[1].price > hs[0].price, hl = ls[1].price > ls[0].price;
  if (hh && hl) return { state: '상승 추세' as const, detail: '고점과 저점이 함께 높아지고 있어요' };
  if (!hh && !hl) return { state: '하락 추세' as const, detail: '고점과 저점이 함께 낮아지고 있어요' };
  return { state: '횡보' as const, detail: hh ? '고점은 높아졌지만 저점이 낮아졌어요' : '저점은 높아졌지만 고점이 낮아졌어요' };
}

// 최근 두 저점(상승) 또는 두 고점(하락)을 잇는 추세선 (기술적이론 5강)
export function trendline(b: Bar[]) {
  const pv = pivots(b.slice(-200), 5);
  const off = Math.max(0, b.length - 200);
  const ls = pv.filter((p) => p.kind === 'L').slice(-2);
  const hs = pv.filter((p) => p.kind === 'H').slice(-2);
  const make = (a: Pivot, c: Pivot, kind: 'up' | 'down') => {
    const slope = (c.price - a.price) / (c.i - a.i);
    const i0 = a.i + off;
    const valueAt = (i: number) => a.price + slope * (i - i0);
    const lastI = b.length - 1;
    return { kind, from: { i: i0, price: a.price }, slope, valueNow: valueAt(lastI), valueAt };
  };
  if (ls.length === 2 && ls[1].price > ls[0].price) return make(ls[0], ls[1], 'up');
  if (hs.length === 2 && hs[1].price < hs[0].price) return make(hs[0], hs[1], 'down');
  return null;
}

// ---- 수익·리스크 ----
export function dailyReturns(c: number[]): number[] {
  const r: number[] = [];
  for (let i = 1; i < c.length; i++) r.push(c[i] / c[i - 1] - 1);
  return r;
}
const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / (x.length || 1);
const stdev = (x: number[]) => { const m = mean(x); return Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, x.length - 1)); };

export function annVol(c: number[], n: number): number | null {
  if (c.length < n + 1) return null;
  return stdev(dailyReturns(c.slice(-n - 1))) * Math.sqrt(252);
}

export function maxDrawdown(c: number[]): number {
  let peak = -Infinity, mdd = 0;
  for (const x of c) { peak = Math.max(peak, x); mdd = Math.min(mdd, x / peak - 1); }
  return mdd;
}

// 날짜를 맞춘 뒤 베타·상관 계산
export function betaCorr(a: Bar[], m: Bar[], n = 252) {
  const mm = new Map(m.map((x) => [dayKey(x.t), x.c]));
  const pa: number[] = [], pm: number[] = [];
  for (const x of a) { const v = mm.get(dayKey(x.t)); if (v != null) { pa.push(x.c); pm.push(v); } }
  const ra = dailyReturns(pa.slice(-n - 1)), rm = dailyReturns(pm.slice(-n - 1));
  if (ra.length < 30) return { beta: null, corr: null };
  const ma = mean(ra), mb = mean(rm);
  let cov = 0, va = 0, vb = 0;
  for (let i = 0; i < ra.length; i++) { cov += (ra[i] - ma) * (rm[i] - mb); va += (ra[i] - ma) ** 2; vb += (rm[i] - mb) ** 2; }
  return { beta: vb ? cov / vb : null, corr: va && vb ? cov / Math.sqrt(va * vb) : null };
}

export function riskStats(c: number[], rf = 0.04) {
  const r = dailyReturns(c.slice(-253));
  if (r.length < 30) return null;
  const sorted = [...r].sort((a, b) => a - b);
  const var95 = sorted[Math.floor(sorted.length * 0.05)];
  const annRet = (c[c.length - 1] / c[Math.max(0, c.length - 253)]) - 1;
  const vol = stdev(r) * Math.sqrt(252);
  const downside = Math.sqrt(mean(r.map((x) => Math.min(0, x) ** 2))) * Math.sqrt(252);
  return {
    var95, annRet, vol,
    sharpe: vol ? (annRet - rf) / vol : null,
    sortino: downside ? (annRet - rf) / downside : null,
  };
}

export const ret = (c: number[], n: number) => (c.length > n ? c[c.length - 1] / c[c.length - 1 - n] - 1 : null);

export function dayKey(t: number) {
  const d = new Date(t * 1000);
  return `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;
}
export const last = <T,>(x: T[]): T | undefined => x[x.length - 1];
export const lastNum = (x: Num[]): number | null => { for (let i = x.length - 1; i >= 0; i--) if (x[i] != null) return x[i] as number; return null; };
