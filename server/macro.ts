// 매크로 대시보드: 스마트머니 흐름(주식의 코드 8강) + 공포탐욕 근사 + 장세 판정
import { chart, cached, pool, fred, type Chart } from './sources';
import { sma, ret, lastNum } from '../shared/indicators';

const SYMS: { id: string; sym: string; name: string; unit: '%' | 'pt' | '$' | ''; hint: string }[] = [
  { id: 'spx', sym: '^GSPC', name: 'S&P 500', unit: 'pt', hint: '미국 대형주 전체 흐름' },
  { id: 'ndx', sym: '^IXIC', name: '나스닥', unit: 'pt', hint: '성장주·기술주 흐름' },
  { id: 'rut', sym: '^RUT', name: '러셀 2000', unit: 'pt', hint: '중소형주, 경기 기대의 바로미터' },
  { id: 'tnx', sym: '^TNX', name: '미국 10년물 금리', unit: '%', hint: '장기 성장·물가 기대. 오르면 성장주 멀티플 압박' },
  { id: 'fvx', sym: '^FVX', name: '미국 5년물 금리', unit: '%', hint: '중기 금리, 연준 경로 기대 반영' },
  { id: 'irx', sym: '^IRX', name: '3개월물 금리', unit: '%', hint: '현재 정책금리 수준. 10년물보다 높으면 역전' },
  { id: 'dxy', sym: 'DX-Y.NYB', name: '달러 인덱스', unit: 'pt', hint: '달러 강세는 위험자산에 부담' },
  { id: 'wti', sym: 'CL=F', name: 'WTI 원유', unit: '$', hint: '물가·에너지 섹터 방향' },
  { id: 'gold', sym: 'GC=F', name: '금', unit: '$', hint: '안전자산 수요·실질금리' },
  { id: 'copper', sym: 'HG=F', name: '구리', unit: '$', hint: '실물 경기 체감' },
  { id: 'vix', sym: '^VIX', name: 'VIX 변동성', unit: 'pt', hint: '옵션 시장의 공포. 높을수록 헤지 수요' },
  { id: 'btc', sym: 'BTC-USD', name: '비트코인', unit: '$', hint: '유동성·위험선호 민감' },
];
const AUX = ['SPY', 'QQQ', 'IWM', 'HYG', 'IEF', 'TLT', 'RSP'];

export type MacroTile = { id: string; name: string; unit: string; hint: string; value: number; chg1d: number | null; chg1m: number | null; spark: number[]; read?: string };

const clamp = (x: number, a = 0, b = 100) => Math.max(a, Math.min(b, x));
const lin = (x: number, x0: number, x1: number) => clamp(((x - x0) / (x1 - x0)) * 100);

export async function macro() {
  return cached('macro', 900, async () => {
    const all = [...SYMS.map((s) => s.sym), ...AUX];
    const charts = await pool(all, 6, (s) => chart(s, '2y', '1d'));
    const by = new Map<string, Chart>();
    charts.forEach((c, i) => c && by.set(all[i], c));
    const closes = (s: string) => by.get(s)?.bars.map((b) => b.c) ?? [];

    const tiles: MacroTile[] = [];
    for (const s of SYMS) {
      const c = closes(s.sym);
      if (c.length < 30) continue;
      const isRate = s.unit === '%';
      const v = c[c.length - 1];
      const d1 = c.length > 1 ? (isRate ? v - c[c.length - 2] : v / c[c.length - 2] - 1) : null;
      const m1 = c.length > 21 ? (isRate ? v - c[c.length - 22] : v / c[c.length - 22] - 1) : null;
      tiles.push({ id: s.id, name: s.name, unit: s.unit, hint: s.hint, value: v, chg1d: d1, chg1m: m1, spark: c.slice(-90) });
    }

    // 파생 지표
    const ratioTile = (id: string, name: string, a: number[], b: number[], hint: string): MacroTile | null => {
      const n = Math.min(a.length, b.length);
      if (n < 30) return null;
      const r = a.slice(-n).map((x, i) => x / b.slice(-n)[i]);
      const v = r[r.length - 1];
      return { id, name, unit: '', hint, value: v, chg1d: v / r[r.length - 2] - 1, chg1m: v / r[r.length - 22] - 1, spark: r.slice(-90) };
    };
    const tnx = closes('^TNX'), two = closes('^IRX');
    const n = Math.min(tnx.length, two.length);
    if (n > 30) {
      const sp = tnx.slice(-n).map((x, i) => x - two.slice(-n)[i]);
      const v = sp[sp.length - 1];
      tiles.push({ id: 'spread', name: '장단기 금리차 (10년-3개월)', unit: '%', hint: '뉴욕 연은이 침체 예측에 쓰는 금리차. 마이너스면 경고', value: v, chg1d: v - sp[sp.length - 2], chg1m: v - sp[sp.length - 22], spark: sp.slice(-90) });
    }
    const extra = [
      ratioTile('iwmqqq', '러셀/나스닥 상대강도', closes('IWM'), closes('QQQ'), '오르면 중소형·경기민감주로 돈이 퍼짐'),
      ratioTile('credit', '하이일드/국채 (신용)', closes('HYG'), closes('IEF'), '오르면 위험 채권 선호, 내리면 신용 경계'),
      ratioTile('cugold', '구리/금 비율', closes('HG=F'), closes('GC=F'), '오르면 경기 낙관, 내리면 안전 선호'),
    ].filter(Boolean) as MacroTile[];
    tiles.push(...extra);

    // FRED 키가 있으면 2년물·실질금리·하이일드 스프레드를 더한다 (주식의 코드 8강: 2년물은 연준 기대)
    const FRED = [
      { id: 'dgs2', s: 'DGS2', name: '미국 2년물 금리', hint: '연준 금리 경로 기대. 10년물보다 높으면 역전' },
      { id: 'real10', s: 'DFII10', name: '10년 실질금리 (TIPS)', hint: '오르면 성장주·금 가격에 부담' },
      { id: 't10y2y', s: 'T10Y2Y', name: '장단기 금리차 (10년-2년)', hint: '역전 후 다시 벌어질 때 침체가 오곤 했어요' },
      { id: 'hyoas', s: 'BAMLH0A0HYM2', name: '하이일드 스프레드', hint: '벌어지면 신용 경계, 좁으면 위험 선호' },
    ];
    const fr = await Promise.all(FRED.map((f) => fred(f.s)));
    FRED.forEach((f, i) => {
      const o = fr[i];
      if (!o || o.length < 25) return;
      const c = o.map((x) => x.v), v = c[c.length - 1];
      tiles.push({ id: f.id, name: f.name, unit: '%', hint: `${f.hint} (FRED)`, value: v, chg1d: v - c[c.length - 2], chg1m: v - c[c.length - 22], spark: c.slice(-90) });
    });

    // 공포·탐욕 근사 (CNN 지수의 구성 방식을 공개 시세로 재현, 0=극단 공포 100=극단 탐욕)
    const spy = closes('SPY'), vix = closes('^VIX'), tlt = closes('TLT'), hyg = closes('HYG'), ief = closes('IEF');
    const comps: { name: string; score: number; detail: string }[] = [];
    if (spy.length > 260) {
      const m125 = lastNum(sma(spy, 125))!;
      const mom = spy[spy.length - 1] / m125 - 1;
      comps.push({ name: '주가 모멘텀', score: lin(mom, -0.08, 0.08), detail: `S&P가 125일 평균보다 ${(mom * 100).toFixed(1)}%` });
      const hi = Math.max(...spy.slice(-252));
      const dd = spy[spy.length - 1] / hi - 1;
      comps.push({ name: '고점 근접도', score: lin(dd, -0.15, 0), detail: `52주 고점 대비 ${(dd * 100).toFixed(1)}%` });
    }
    if (vix.length > 60) {
      const r = vix[vix.length - 1] / lastNum(sma(vix, 50))!;
      comps.push({ name: '변동성', score: 100 - lin(r, 0.75, 1.35), detail: `VIX가 50일 평균의 ${(r * 100).toFixed(0)}%` });
    }
    if (spy.length > 21 && tlt.length > 21) {
      const d = ret(spy, 20)! - ret(tlt, 20)!;
      comps.push({ name: '안전자산 수요', score: lin(d, -0.08, 0.08), detail: `주식-장기채 20일 수익 차 ${(d * 100).toFixed(1)}%p` });
    }
    if (hyg.length > 21 && ief.length > 21) {
      const d = ret(hyg, 20)! - ret(ief, 20)!;
      comps.push({ name: '정크본드 수요', score: lin(d, -0.025, 0.025), detail: `하이일드-국채 20일 수익 차 ${(d * 100).toFixed(2)}%p` });
    }
    const fg = comps.length ? Math.round(comps.reduce((a, c) => a + c.score, 0) / comps.length) : null;
    const fgLabel = fg == null ? '-' : fg < 25 ? '극단적 공포' : fg < 45 ? '공포' : fg <= 55 ? '중립' : fg <= 75 ? '탐욕' : '극단적 탐욕';

    // VIX 저항(1년 범위 상단 10%) 도달 여부: 주식의 코드 7강 매수 타이밍 조건
    let vixPct: number | null = null;
    if (vix.length > 252) {
      const y = vix.slice(-252);
      const lo = Math.min(...y), hi = Math.max(...y);
      vixPct = (vix[vix.length - 1] - lo) / (hi - lo);
    }
    const buyTiming = {
      fearOk: fg != null && fg <= 30,
      vixOk: vixPct != null && (vixPct >= 0.85 || vix[vix.length - 1] >= 30),
      vixPct,
    };

    // 장세 판정
    const reasons: { text: string; sign: 1 | 0 | -1 }[] = [];
    let score = 0;
    if (spy.length > 220) {
      const m200 = sma(spy, 200);
      const up = spy[spy.length - 1] > lastNum(m200)!;
      const rising = lastNum(m200)! > (m200[m200.length - 21] as number);
      const s = up && rising ? 1 : !up && !rising ? -1 : 0;
      score += s;
      reasons.push({ sign: s as 1 | 0 | -1, text: up ? `S&P 500이 200일선 위${rising ? ', 200일선도 상승 중' : ', 다만 200일선은 꺾임'}` : `S&P 500이 200일선 아래${rising ? '' : ', 200일선도 하락 중'}` });
    }
    const credit = extra.find((t) => t.id === 'credit');
    if (credit) {
      const s = credit.chg1m! > 0.005 ? 1 : credit.chg1m! < -0.01 ? -1 : 0;
      score += s;
      reasons.push({ sign: s as 1 | 0 | -1, text: s > 0 ? '신용시장이 위험을 받아주는 중 (하이일드 강세)' : s < 0 ? '신용시장 경계 (하이일드 약세)' : '신용시장은 잠잠함' });
    }
    if (vix.length) {
      const v = vix[vix.length - 1];
      const s = v < 18 ? 1 : v > 26 ? -1 : 0;
      score += s;
      reasons.push({ sign: s as 1 | 0 | -1, text: `VIX ${v.toFixed(1)}: ${v < 18 ? '변동성 낮음' : v > 26 ? '변동성 높음, 헤지 수요 큼' : '보통 수준'}` });
    }
    const tnxT = tiles.find((t) => t.id === 'tnx');
    if (tnxT?.chg1m != null) {
      const s = tnxT.chg1m > 0.3 ? -1 : tnxT.chg1m < -0.25 ? 1 : 0;
      score += s;
      reasons.push({ sign: s as 1 | 0 | -1, text: `10년물 금리 한 달 ${tnxT.chg1m >= 0 ? '+' : ''}${(tnxT.chg1m * 100).toFixed(0)}bp ${s < 0 ? '급등, 성장주 부담' : s > 0 ? '하락, 멀티플에 우호적' : ''}`.trim() });
    }
    const dxyT = tiles.find((t) => t.id === 'dxy');
    if (dxyT?.chg1m != null) {
      const s = dxyT.chg1m > 0.02 ? -1 : dxyT.chg1m < -0.02 ? 1 : 0;
      score += s;
      reasons.push({ sign: s as 1 | 0 | -1, text: `달러 한 달 ${(dxyT.chg1m * 100).toFixed(1)}% ${s < 0 ? '강세, 위험자산 부담' : s > 0 ? '약세, 위험자산 우호' : ''}`.trim() });
    }
    const rs = extra.find((t) => t.id === 'iwmqqq');
    if (rs?.chg1m != null) {
      const s = rs.chg1m > 0.02 ? 1 : rs.chg1m < -0.03 ? -1 : 0;
      score += s;
      reasons.push({ sign: s as 1 | 0 | -1, text: s > 0 ? '중소형주가 나스닥보다 강함, 상승이 넓게 퍼짐' : s < 0 ? '중소형주 약세, 소수 대형주 쏠림' : '중소형·대형 비슷한 흐름' });
    }
    const regime = score >= 2 ? { key: 'risk-on', label: '위험 선호 장세' } : score <= -2 ? { key: 'risk-off', label: '위험 회피 장세' } : { key: 'neutral', label: '중립 장세' };

    return { at: new Date().toISOString(), market: 'US', fred: !!process.env.FRED_API_KEY, tiles, fearGreed: { score: fg, label: fgLabel, comps }, buyTiming, regime: { ...regime, score, reasons } };
  });
}
