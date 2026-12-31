// 캘린더에서 지표 일정을 누르면 펼쳐지는 상세: 쏠림, 시장 예상치, 지난 발표값과 최근 흐름
import { useApi } from '../lib';

export const ECON_KINDS = new Set(['FOMC', 'CPI', 'PCE', 'PPI', 'NFP', 'GDP', 'BOK', 'KCPI', 'KJOB', 'KGDP', 'EXPORT']);
const AXIS: Record<string, [string, string, string]> = {
  hot: ['물가 둔화', '비슷', '물가 가속'],
  strong: ['경기 둔화', '비슷', '경기 강세'],
  weak: ['실업률 하락', '비슷', '실업률 상승'],
  rate: ['인하 쪽', '동결 쪽', '인상 쪽'],
};
const ym = (d: string) => `${d.slice(2, 4)}.${d.slice(5, 7)}`;
const fmt = (v: number, unit: string) => `${unit === '천 명' ? Math.round(v).toLocaleString() : v.toFixed(2)}${unit === '%' ? '%' : unit === '천 명' ? '천 명' : ''}`;

function Spark({ hist }: { hist: { date: string; v: number }[] }) {
  const vs = hist.map((h) => h.v), lo = Math.min(0, ...vs), hi = Math.max(0, ...vs), span = hi - lo || 1;
  return (
    <span className="spark" aria-hidden>
      {hist.map((h) => <i key={h.date} title={`${h.date.slice(0, 7)}: ${h.v}`} style={{ height: `${Math.max(2, (Math.abs(h.v) / span) * 28)}px`, bottom: `${((Math.min(h.v, 0) - lo) / span) * 28}px`, background: h.v < 0 ? '#f08a6c' : 'var(--brand)' }} />)}
    </span>
  );
}

export default function EconDetail({ kind, date }: { kind: string; date: string }) {
  const r = useApi<any>(`/api/econ?kind=${kind}&date=${date}`);
  if (r.loading) return <div className="econ muted small">지표 불러오는 중…</div>;
  const d = r.data;
  if (!d || d.error) return <div className="econ muted small">지표를 불러오지 못했어요. 잠시 뒤 다시 눌러 보세요.</div>;
  const lean = d.lean, ax = lean?.axis ? AXIS[lean.axis] : null;
  const today = new Date().toLocaleDateString('en-CA');
  return (
    <div className="econ">
      {d.fomc && (
        <div className="econ-block">
          <b>시장이 보는 이번 회의 결과</b>
          <div className="prob" role="img" aria-label={`인하 ${Math.round(d.fomc.cut * 100)}%, 동결 ${Math.round(d.fomc.hold * 100)}%, 인상 ${Math.round(d.fomc.hike * 100)}%`}>
            {d.fomc.cut > 0.005 && <i style={{ width: `${d.fomc.cut * 100}%`, background: '#3fb27f' }}>인하 {Math.round(d.fomc.cut * 100)}%</i>}
            {d.fomc.hold > 0.005 && <i style={{ width: `${d.fomc.hold * 100}%`, background: '#c9ced8', color: 'var(--ink)' }}>동결 {Math.round(d.fomc.hold * 100)}%</i>}
            {d.fomc.hike > 0.005 && <i style={{ width: `${d.fomc.hike * 100}%`, background: '#f08a6c' }}>인상 {Math.round(d.fomc.hike * 100)}%</i>}
          </div>
          <p className="small muted">지금 실효 금리 {d.fomc.effr}% (목표 상단 {d.fomc.upper}%), 선물이 보는 회의 뒤 금리 {d.fomc.implied}%. 0.25%p 한 번을 기준으로 나눈 대략의 확률이에요.</p>
        </div>
      )}
      {d.watch?.length > 0 && (
        <div className="econ-block">
          <b>이번에 볼 것</b>
          <ul className="watch">{d.watch.map((w: string) => <li key={w}>{w}</li>)}</ul>
        </div>
      )}
      {lean && (
        <div className="econ-block">
          <b>어느 쪽으로 쏠렸나</b>
          {ax && !d.fomc && (
            <div className="lean" role="img" aria-label={ax[lean.dir + 1]}>
              <div className="lean-track"><b style={{ left: `${(lean.dir + 1) * 50}%` }} /></div>
              <div className="lean-labels">{ax.map((l, i) => <span key={l} className={i === lean.dir + 1 ? 'on' : ''}>{l}</span>)}</div>
            </div>
          )}
          <p style={{ margin: '6px 0 2px' }}>{lean.text}</p>
          <p className="small muted" style={{ margin: 0 }}>근거: {lean.basis}</p>
        </div>
      )}
      {d.consensus.length > 0 && (
        <div className="econ-block">
          <b>시장 예상치</b>
          <table className="econ-t"><thead><tr><th>항목</th><th>예상</th><th>지난번</th></tr></thead>
            <tbody>{d.consensus.map((e: any) => <tr key={e.title}><td>{e.ko}</td><td><b>{e.forecast || '—'}</b></td><td>{e.previous || '—'}</td></tr>)}</tbody>
          </table>
        </div>
      )}
      {!d.consensus.length && !d.fomc && (
        <p className="small muted econ-block">{kind.startsWith('K') || kind === 'BOK' || kind === 'EXPORT' ? '한국 지표는 무료로 받을 수 있는 시장 예상치가 없어서, 최근 흐름으로 쏠림을 봐요.' : date >= today ? '시장 예상치는 발표 주가 되면 나와요 (보통 그 주 월요일부터). 지금은 최근 흐름으로 쏠림을 봐요.' : '이 날의 예상치 기록이 없어요.'}</p>
      )}
      {d.series.length > 0 && (
        <div className="econ-block">
          <b>지난 발표값</b>
          <table className="econ-t"><thead><tr><th>항목</th><th>최근</th><th>그 전</th><th>최근 1년</th></tr></thead>
            <tbody>{d.series.map((s: any) => s.last && (
              <tr key={s.label}><td>{s.label}</td><td><b>{fmt(s.last.v, s.unit)}</b> <span className="muted">{ym(s.last.date)}</span></td><td>{s.prev ? fmt(s.prev.v, s.unit) : '—'}</td><td><Spark hist={s.hist.slice(-12)} /></td></tr>
            ))}</tbody>
          </table>
          <p className="small muted" style={{ margin: '4px 0 0' }}>출처: 미국 연준 FRED. 날짜는 기준 월(분기)이에요.{['BOK', 'KJOB', 'KGDP', 'EXPORT'].includes(kind) ? ' 한국 값은 OECD 집계라 한두 달 늦어요.' : ''}</p>
        </div>
      )}
      {kind === 'KCPI' && <p className="small muted econ-block">한국 소비자물가는 무료로 바로 받을 수 있는 최신 데이터가 없어요. 발표 당일 <a href="https://kostat.go.kr" target="_blank" rel="noreferrer">통계청</a>에서 확인해 주세요.</p>}
      {d.others.length > 0 && (
        <div className="econ-block">
          <b>같은 날 다른 미국 지표</b>
          <table className="econ-t"><thead><tr><th>항목</th><th>예상</th><th>지난번</th></tr></thead>
            <tbody>{d.others.map((e: any) => <tr key={e.title}><td>{e.ko}</td><td>{e.forecast || '—'}</td><td>{e.previous || '—'}</td></tr>)}</tbody>
          </table>
        </div>
      )}
      {d.news?.length > 0 && (
        <div className="econ-block">
          <b>최근 관련 뉴스</b>
          <ul className="watch">{d.news.map((n: any) => <li key={n.link}><a href={n.link} target="_blank" rel="noreferrer">{n.title}</a> <span className="muted small">{n.source}</span></li>)}</ul>
        </div>
      )}
    </div>
  );
}
