import { useMemo, useState } from 'react';
import { useApi, useWatchlist, kDate } from '../lib';
import { EVENT_LABEL } from '../../shared/calendar';

type Ev = { date: string; kind: string; title: string; note?: string };

export default function CalendarPage() {
  const wl = useWatchlist();
  const syms = wl.map((w) => w.symbol).join(',');
  const c = useApi<any>(`/api/calendar?symbols=${syms}`);
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [kinds, setKinds] = useState<Set<string>>(new Set(['FOMC', 'CPI', 'PCE', 'NFP', 'PPI', 'GDP', 'EARN']));
  const events: Ev[] = useMemo(() => {
    if (!c.data) return [];
    return [
      ...c.data.macro,
      ...c.data.earnings.map((e: any) => ({ date: e.date, kind: 'EARN', title: `${e.symbol} 실적${e.estimated ? ' (추정)' : ''}` })),
    ].filter((e) => kinds.has(e.kind));
  }, [c.data, kinds]);
  const byDay = useMemo(() => { const m = new Map<string, Ev[]>(); events.forEach((e) => m.set(e.date, [...(m.get(e.date) ?? []), e])); return m; }, [events]);
  const first = new Date(ym.y, ym.m, 1);
  const start = new Date(first); start.setDate(1 - first.getDay());
  const cells = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const todayKey = key(now);
  const move = (n: number) => setYm(({ y, m }) => { const d = new Date(y, m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const upcoming = events.filter((e) => e.date >= todayKey).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 14);
  const toggle = (k: string) => setKinds((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });

  return (
    <section>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ fontSize: 30, letterSpacing: -1, margin: '0 0 6px', fontWeight: 850 }}>경제·실적 캘린더</h2>
          <p style={{ color: 'var(--ink-2)', margin: 0 }}>미국 동부시간 날짜예요. 지표 발표는 보통 오전 8:30(한국 밤 10:30, 서머타임엔 9:30), FOMC는 오후 2시(한국 새벽 4시)예요. 실적은 워치리스트 종목만 표시해요.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button className="btn sm" onClick={() => move(-1)} aria-label="이전 달">‹</button>
          <b style={{ minWidth: 100, textAlign: 'center', fontSize: 18 }}>{ym.y}년 {ym.m + 1}월</b>
          <button className="btn sm" onClick={() => move(1)} aria-label="다음 달">›</button>
        </div>
      </div>
      <div className="toggles" style={{ marginTop: 16 }}>
        {Object.entries(EVENT_LABEL).map(([k, l]) => <button key={k} className={`toggle ${kinds.has(k) ? 'on' : ''}`} onClick={() => toggle(k)}><span className={`ev ${k}`} style={{ padding: '0 6px' }}>{l}</span></button>)}
      </div>
      <div className="grid" style={{ gridTemplateColumns: 'minmax(0,2.4fr) minmax(0,1fr)', alignItems: 'start' }}>
        <div className="panel tight">
          <div className="cal">
            {['일', '월', '화', '수', '목', '금', '토'].map((d) => <div className="dow" key={d}>{d}</div>)}
            {cells.map((d) => {
              const k = key(d);
              return (
                <div key={k} className={`day ${d.getMonth() !== ym.m ? 'out' : ''} ${k === todayKey ? 'today' : ''}`}>
                  <span className="d">{d.getDate()}</span>
                  {(byDay.get(k) ?? []).map((e) => <span key={e.title} className={`ev ${e.kind}`} title={`${e.title}${e.note ? ` · ${e.note}` : ''}`}>{e.kind === 'EARN' ? e.title : EVENT_LABEL[e.kind as keyof typeof EVENT_LABEL]}</span>)}
                </div>
              );
            })}
          </div>
        </div>
        <div className="panel tight">
          <b>다가오는 일정</b>
          <ul className="news" style={{ marginTop: 6 }}>
            {upcoming.map((e) => <li key={e.date + e.title}><span className={`ev ${e.kind}`} style={{ marginRight: 8 }}>{EVENT_LABEL[e.kind as keyof typeof EVENT_LABEL]}</span><b style={{ fontSize: 14 }}>{e.title}</b><div className="meta">{kDate(e.date)}{e.note ? ` · ${e.note}` : ''}</div></li>)}
            {c.loading && <li className="muted">불러오는 중…</li>}
          </ul>
        </div>
      </div>
    </section>
  );
}
