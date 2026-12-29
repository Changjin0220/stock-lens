// 종목 발굴용 기술 신호 묶음 (비교 데이터 생성 때 종목마다 한 번 계산해 저장)
import { sma, ema, rsi, adx, donchian, lastNum, type Bar } from './indicators';

export type Flags = {
  above200: boolean | null; ema200Up: boolean | null; golden60: boolean; near52h: boolean | null;
  donBreak10: boolean; adx: number | null; rsi: number | null; volSurge: number | null; pullback50: boolean | null;
  high20?: boolean; volVs50?: number | null; tv20?: number | null; t?: number; // 오늘 종가 = 최근 20일 최고 종가, 오늘 거래량 ÷ 최근 50일 평균, 20일 평균 거래대금, 마지막 봉 시각
};

export function techFlags(bars: Bar[]): Flags {
  const c = bars.map((b) => b.c), n = c.length;
  const s50 = sma(c, 50), s200 = sma(c, 200), e200 = ema(c, 200);
  const p = c[n - 1];
  let golden60 = false;
  for (let i = n - 1; i > n - 61 && i > 0; i--) {
    const a1 = s50[i], b1 = s200[i], a0 = s50[i - 1], b0 = s200[i - 1];
    if (a1 == null || b1 == null || a0 == null || b0 == null) break;
    if (a0 <= b0 && a1 > b1) { golden60 = true; break; }
  }
  // 최근 10거래일 안에 30일 돈치안 상단을 종가로 넘은 적이 있는지 (조합C 진입 신호)
  const dc = donchian(bars, 30);
  let donBreak10 = false;
  for (let i = n - 1; i > n - 11 && i > 0; i--) if (dc.upper[i] != null && c[i] > (dc.upper[i] as number)) { donBreak10 = true; break; }
  const hi52 = Math.max(...bars.slice(-252).map((b) => b.h));
  const v = bars.map((b) => b.v);
  const v5 = v.slice(-5).reduce((a, b) => a + b, 0) / 5, v60 = v.slice(-60).reduce((a, b) => a + b, 0) / Math.min(60, n);
  const m50 = lastNum(s50), m200 = lastNum(s200);
  return {
    above200: m200 != null ? p > m200 : null,
    ema200Up: lastNum(e200) != null ? p > (lastNum(e200) as number) : null,
    golden60, near52h: hi52 ? p / hi52 >= 0.95 : null, donBreak10,
    adx: lastNum(adx(bars).adx), rsi: lastNum(rsi(c)), volSurge: v60 ? v5 / v60 : null,
    // 200일선 위 상승 추세에서 50일선 근처(±3%)로 눌린 자리
    pullback50: m50 != null && m200 != null ? p > m200 && m50 > m200 && Math.abs(p / m50 - 1) <= 0.03 : null,
    high20: n >= 20 ? p >= Math.max(...c.slice(-20)) : false,
    volVs50: n >= 50 ? v[n - 1] / (v.slice(-50).reduce((a, b) => a + b, 0) / 50 || NaN) : null,
    tv20: n >= 20 ? bars.slice(-20).reduce((a, b) => a + b.c * b.v, 0) / 20 : null,
    t: bars[n - 1]?.t,
  };
}
