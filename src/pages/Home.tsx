import { useApi, pct, num, signClass, kDate, isNum } from '../lib';
import { FearGauge, Spark } from '../components/charts';
import { HeatList } from './Sector';
import { MACRO_EVENTS, EVENT_LABEL } from '../../shared/calendar';

export function useMacro() { return useApi<any>('/api/macro'); }

function fmtVal(t: any) {
  if (t.unit === '%') return `${t.value.toFixed(2)}%`;
  if (t.unit === '') return t.value.toFixed(t.value < 0.1 ? 4 : 3);
  if (t.value > 1000) return num(t.value, 0);
  return num(t.value, 2);
}
function fmtChg(t: any, v: number | null) {
  if (v == null) return '–';
  if (t.unit === '%') return `${v > 0 ? '+' : ''}${(v * 100).toFixed(0)}bp`;
  return pct(v, 1);
}

export function MacroTiles({ tiles }: { tiles: any[] }) {
  return (
    <div className="grid g4">
      {tiles.map((t) => (
        <div className="tile" key={t.id} title={t.hint}>
          <span className="name">{t.name}</span>
          <span className="val num">{fmtVal(t)}</span>
          <span className="chg num"><span className={signClass(t.chg1d)}>오늘 {fmtChg(t, t.chg1d)}</span><span className={signClass(t.chg1m)}>1개월 {fmtChg(t, t.chg1m)}</span></span>
          <Spark data={t.spark} />
          <span className="hint">{t.hint}</span>
        </div>
      ))}
    </div>
  );
}

export default function Home() {
  const m = useMacro();
  const today = new Date().toISOString().slice(0, 10);
  const soon = MACRO_EVENTS.filter((e) => e.date >= today).slice(0, 6);
  const d = m.data;
  return (
    <>
      <section className="regime">
        <div className="panel">
          {m.loading && <div className="skeleton" style={{ height: 220 }} />}
          {m.error && <div className="err">매크로 데이터를 불러오지 못했어요: {m.error}</div>}
          {d && (
            <>
              <h1><small>오늘의 미국 시장 · {new Date(d.at).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })} 기준</small>{d.regime.label}</h1>
              <ul className="reasons">
                {d.regime.reasons.map((r: any) => (
                  <li key={r.text}><span className={`dot ${r.sign > 0 ? 'p' : r.sign < 0 ? 'n' : 'z'}`}>{r.sign > 0 ? '+' : r.sign < 0 ? '−' : '·'}</span>{r.text}</li>
                ))}
              </ul>
            </>
          )}
        </div>
        <div className="panel">
          {d && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <b>공포·탐욕 지수</b>
                <span className="muted small">공개 시세로 계산한 근사치</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginTop: 8 }}>
                <div style={{ flex: '1 1 auto' }}><FearGauge score={d.fearGreed.score} label={d.fearGreed.label} /></div>
                <div style={{ minWidth: 92 }}>
                  <div style={{ fontSize: 44, fontWeight: 900, letterSpacing: -1.5, lineHeight: 1 }}>{d.fearGreed.score ?? '–'}</div>
                  <div style={{ fontWeight: 700, marginTop: 4 }}>{d.fearGreed.label}</div>
                </div>
              </div>
              <div style={{ marginTop: 14, padding: 14, borderRadius: 12, background: d.buyTiming.fearOk && d.buyTiming.vixOk ? '#e6f6ee' : 'var(--canvas)' }}>
                <b style={{ fontSize: 14 }}>매수 타이밍 체크 (주식의 코드 7강)</b>
                <div className="small" style={{ marginTop: 6, display: 'grid', gap: 4 }}>
                  <span>{d.buyTiming.fearOk ? '✓' : '○'} 공포탐욕 30 이하 <span className="muted">(지금 {d.fearGreed.score})</span></span>
                  <span>{d.buyTiming.vixOk ? '✓' : '○'} VIX가 1년 범위 상단(저항) 도달 <span className="muted">(지금 범위의 {isNum(d.buyTiming.vixPct) ? Math.round(d.buyTiming.vixPct * 100) : '–'}% 위치)</span></span>
                  <span className="muted">{d.buyTiming.fearOk && d.buyTiming.vixOk ? '두 조건이 겹쳤어요. 분할 매수를 고려할 구간이에요.' : '두 조건이 겹칠 때가 적극 매수 구간이에요.'}</span>
                </div>
              </div>
            </>
          )}
        </div>
      </section>

      <section className="section">
        <h2>스마트머니 흐름</h2>
        <p className="lead">주식·채권·달러·원자재 가격을 함께 읽어요. 금리가 오르면 성장주가, 달러가 오르면 위험자산이 부담을 받아요.</p>
        {d ? <MacroTiles tiles={d.tiles} /> : <div className="grid g4">{Array.from({ length: 8 }, (_, i) => <div key={i} className="skeleton" style={{ height: 150 }} />)}</div>}
        {d && (
          <details className="panel tight" style={{ marginTop: 14 }}>
            <summary style={{ cursor: 'pointer', fontWeight: 700 }}>공포·탐욕 지수 구성 보기</summary>
            <div className="grid g3" style={{ marginTop: 12 }}>
              {d.fearGreed.comps.map((c: any) => <div key={c.name} className="stat"><span className="k">{c.name}</span><span className="v num">{Math.round(c.score)}</span><span className="d">{c.detail}</span></div>)}
            </div>
          </details>
        )}
      </section>

      <section className="section">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
          <h2 style={{ fontSize: 22, letterSpacing: -0.5, margin: 0, fontWeight: 800 }}>지금 뜨거운 섹터</h2>
          <a className="btn sm" href="#/sectors">전체 섹터 보기</a>
        </div>
        <p className="lead" style={{ margin: '4px 0 18px', color: 'var(--ink-2)' }}>최근 7일 뉴스량, 1·3개월 가격 흐름, 거래량 급증을 합친 열기 점수예요.</p>
        <HeatList limit={6} />
      </section>

      <section className="section">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
          <h2 style={{ fontSize: 22, letterSpacing: -0.5, margin: 0, fontWeight: 800 }}>다가오는 경제 일정</h2>
          <a className="btn sm" href="#/calendar">캘린더 열기</a>
        </div>
        <div className="grid g3" style={{ marginTop: 16 }}>
          {soon.map((e) => (
            <div className="tile" key={e.date + e.kind}>
              <span className="name">{kDate(e.date)} · 미국 동부시간</span>
              <span style={{ fontWeight: 800, fontSize: 17, marginTop: 4 }}><span className={`ev ${e.kind}`} style={{ marginRight: 8 }}>{EVENT_LABEL[e.kind]}</span>{e.title}</span>
              {e.note && <span className="hint">{e.note}</span>}
            </div>
          ))}
        </div>
      </section>
      <p className="foot">시세는 야후 파이낸스, 재무는 SEC 공시(XBRL), 뉴스는 구글 뉴스에서 가져와요. 투자 판단의 참고용이며 매수·매도 권유가 아니에요.</p>
    </>
  );
}
