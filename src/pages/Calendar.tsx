import { useMemo, useState } from 'react';
import EconDetail, { ECON_KINDS } from '../components/EconDetail';
import { useApi, useWatchlist, kDate } from '../lib';
import { EVENT_LABEL } from '../../shared/calendar';
import { KR_EVENT_LABEL } from '../../shared/calendar-kr';

type Mkt = 'US' | 'KR';
type Ev = { date: string; kind: string; title: string; note?: string; market: Mkt; importance?: number; url?: string };
const LABEL: Record<string, string> = { ...EVENT_LABEL, ...KR_EVENT_LABEL };
// 종류 묶음: 버튼 하나가 두 시장의 비슷한 일정을 같이 켜고 끈다
const GROUPS: { id: string; label: string; kinds: string[] }[] = [
  { id: 'rate', label: '금리 결정', kinds: ['FOMC', 'BOK'] },
  { id: 'price', label: '물가', kinds: ['CPI', 'PCE', 'PPI', 'KCPI'] },
  { id: 'growth', label: '고용·성장·수출', kinds: ['NFP', 'GDP', 'KJOB', 'KGDP', 'EXPORT'] },
  { id: 'earn', label: '실적·공시', kinds: ['EARN', 'KEARN', 'KFILE'] },
  { id: 'ipo', label: '상장·공모', kinds: ['IPO', 'KIPO'] },
];

export default function CalendarPage() {
  const wl = useWatchlist();
  const syms = wl.map((w) => w.symbol).join(',');
  const c = useApi<any>(`/api/calendar?symbols=${syms}`);
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [mkt, setMkt] = useState<'ALL' | Mkt>('ALL');
  const [groups, setGroups] = useState<Set<string>>(new Set(['rate', 'price', 'growth', 'earn', 'ipo']));
  const kinds = useMemo(() => new Set(GROUPS.filter((g) => groups.has(g.id)).flatMap((g) => g.kinds)), [groups]);
  const events: Ev[] = useMemo(() => {
    if (!c.data) return [];
    const names = new Map(wl.map((w) => [w.symbol, w.name]));
    return [
      ...c.data.macro,
      ...(c.data.kr ?? []),
      ...c.data.earnings.map((e: any) => e.market === 'KR'
        ? { date: e.date, kind: 'KEARN', market: 'KR', title: `${e.name ?? names.get(e.symbol) ?? e.symbol} ${e.estimated ? '보고서 기한' : '잠정실적'}`, note: e.note }
        : { date: e.date, kind: 'EARN', market: 'US', title: `${e.symbol} 실적${e.estimated ? ' (추정)' : ''}` }),
      ...(c.data.ipos ?? []).map((i: any) => ({ date: i.date, kind: i.market === 'KR' ? 'KIPO' : 'IPO', market: i.market, title: i.name, note: i.note, url: i.url })),
    ].filter((e) => kinds.has(e.kind) && (mkt === 'ALL' || e.market === mkt));
  }, [c.data, kinds, mkt, wl]);
  const byDay = useMemo(() => { const m = new Map<string, Ev[]>(); events.forEach((e) => m.set(e.date, [...(m.get(e.date) ?? []), e])); return m; }, [events]);
  const first = new Date(ym.y, ym.m, 1);
  const start = new Date(first); start.setDate(1 - first.getDay());
  const cells = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const todayKey = key(now);
  const move = (n: number) => setYm(({ y, m }) => { const d = new Date(y, m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const ipoRecent = events.filter((e) => e.kind === 'KIPO').sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
  const upcoming = events.filter((e) => e.date >= todayKey && e.kind !== 'KIPO').sort((a, b) => a.date.localeCompare(b.date) || (b.importance ?? 0) - (a.importance ?? 0)).slice(0, 16);
  const [sel, setSel] = useState(todayKey);
  const [open, setOpen] = useState<string | null>(null);
  const selList = (byDay.get(sel) ?? []).slice().sort((a, b) => (b.importance ?? 2) - (a.importance ?? 2));
  const evKey = (e: Ev) => `${e.date}|${e.kind}|${e.title}`;
  const pick = (e: Ev) => { setSel(e.date); setOpen(evKey(e)); };
  const toggle = (k: string) => setGroups((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });
  const cls = (e: Ev) => `ev ${e.market === 'KR' ? 'kr' : 'us'} ${(e.importance ?? 2) >= 3 ? 'hi' : (e.importance ?? 2) <= 1 ? 'lo' : ''}`;
  const short = (e: Ev) => (['EARN', 'KEARN', 'IPO', 'KIPO'].includes(e.kind) ? e.title : LABEL[e.kind] ?? e.kind);

  return (
    <section>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ fontSize: 30, letterSpacing: -1, margin: '0 0 6px', fontWeight: 850 }}>경제·실적 캘린더</h2>
          <p style={{ color: 'var(--ink-2)', margin: 0, maxWidth: 760 }}>글자색으로 시장을 나눠요: <b className="txt-kr">한국은 파랑</b>, <b className="txt-us">미국은 빨강</b>. 미국 일정은 미국 동부시간 날짜라 한국에선 보통 그날 밤이나 다음 날 새벽이에요. 실적은 워치리스트 종목만 나와요.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button className="btn sm" onClick={() => move(-1)} aria-label="이전 달">‹</button>
          <b style={{ minWidth: 100, textAlign: 'center', fontSize: 18 }}>{ym.y}년 {ym.m + 1}월</b>
          <button className="btn sm" onClick={() => move(1)} aria-label="다음 달">›</button>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', marginTop: 16 }}>
        <div className="mkt" role="group" aria-label="시장">
          <button className={mkt === 'ALL' ? 'on' : ''} style={mkt === 'ALL' ? { background: '#fff', color: 'var(--ink)', boxShadow: '0 1px 3px rgba(20,26,35,.12)' } : undefined} onClick={() => setMkt('ALL')}>통합</button>
          <button className={`kr ${mkt === 'KR' ? 'on' : ''}`} onClick={() => setMkt('KR')}><i />한국</button>
          <button className={`us ${mkt === 'US' ? 'on' : ''}`} onClick={() => setMkt('US')}><i />미국</button>
        </div>
        <div className="toggles" style={{ margin: 0 }}>
          {GROUPS.map((g) => <button key={g.id} className={`toggle ${groups.has(g.id) ? 'on' : ''}`} aria-pressed={groups.has(g.id)} onClick={() => toggle(g.id)}>{g.label}</button>)}
        </div>
      </div>
      <div className="grid cal-grid">
        <div className="panel tight">
          <div className="cal">
            {['일', '월', '화', '수', '목', '금', '토'].map((d) => <div className="dow" key={d}>{d}</div>)}
            {cells.map((d) => {
              const k = key(d);
              const all = byDay.get(k) ?? [];
              const ipo = all.filter((e) => e.kind === 'KIPO');
              const list = all.filter((e) => e.kind !== 'KIPO').sort((a, b) => (b.importance ?? 2) - (a.importance ?? 2));
              return (
                <div key={k} className={`day ${d.getMonth() !== ym.m ? 'out' : ''} ${k === todayKey ? 'today' : ''} ${k === sel ? 'sel' : ''}`} role="button" tabIndex={0} aria-label={`${d.getMonth() + 1}월 ${d.getDate()}일 일정 ${all.length}건`} onClick={() => { setSel(k); setOpen(null); }} onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); setSel(k); setOpen(null); } }}>
                  <span className="d">{d.getDate()}</span>
                  {list.slice(0, 3).map((e, i) => <span key={e.kind + e.title + i} className={cls(e)} title={`${e.market === 'KR' ? '[한국]' : '[미국]'} ${e.title}${e.note ? ` · ${e.note}` : ''}`}>{short(e)}</span>)}
                  {list.length > 3 && <span className="ev chip">+{list.length - 3}</span>}
                  {ipo.length > 0 && <span className="ev kr lo" title={ipo.map((e) => e.title).join(', ')}>공모 신고 {ipo.length}</span>}
                </div>
              );
            })}
          </div>
        </div>
        <div className="panel tight">
          <b>{kDate(sel)} 일정</b>
          <ul className="news day-list" style={{ marginTop: 6 }}>
            {selList.map((e) => {
              const can = ECON_KINDS.has(e.kind), k = evKey(e), on = open === k;
              const head = (
                <>
                  <span className={cls(e)} style={{ marginRight: 8 }}>{e.market === 'KR' ? '한국' : '미국'} {LABEL[e.kind]}</span>
                  <b style={{ fontSize: 14 }} className={e.market === 'KR' ? 'txt-kr' : 'txt-us'}>{e.title}</b>
                </>
              );
              return (
                <li key={k}>
                  {can ? <button className="ev-row" aria-expanded={on} onClick={() => setOpen(on ? null : k)}>{head}<span className="caret">{on ? '접기' : '예상·지난 값 보기'}</span></button>
                    : e.url ? <a href={e.url} target="_blank" rel="noreferrer">{head}</a> : <div>{head}</div>}
                  {e.note && <div className="meta">{e.note}</div>}
                  {on && <EconDetail kind={e.kind} date={e.date} />}
                </li>
              );
            })}
            {c.data && !selList.length && <li className="muted">이 날은 고른 조건에 맞는 일정이 없어요. 달력에서 다른 날을 눌러 보세요.</li>}
          </ul>
          <b style={{ display: 'block', marginTop: 18 }}>다가오는 일정</b>
          <ul className="news" style={{ marginTop: 6 }}>
            {upcoming.map((e) => (
              <li key={e.date + e.kind + e.title + e.note}>
                <span className={cls(e)} style={{ marginRight: 8 }}>{e.market === 'KR' ? '한국' : '미국'} {LABEL[e.kind]}</span>
                {e.url ? <a href={e.url} target="_blank" rel="noreferrer"><b style={{ fontSize: 14 }} className={e.market === 'KR' ? 'txt-kr' : 'txt-us'}>{e.title}</b></a> : <b style={{ fontSize: 14 }} className={e.market === 'KR' ? 'txt-kr' : 'txt-us'}>{e.title}</b>}
                {ECON_KINDS.has(e.kind) && <button className="linkish" onClick={() => pick(e)}>예상 보기</button>}
                <div className="meta">{kDate(e.date)}{e.note ? ` · ${e.note}` : ''}</div>
              </li>
            ))}
            {c.loading && <li className="muted">불러오는 중…</li>}
            {c.data && !upcoming.length && <li className="muted">고른 조건에 맞는 다가오는 일정이 없어요.</li>}
          </ul>
          {ipoRecent.length > 0 && (
            <>
              <b style={{ display: 'block', marginTop: 16 }}>최근 공모 준비 (증권신고서 제출)</b>
              <ul className="news" style={{ marginTop: 6 }}>
                {ipoRecent.map((e) => <li key={e.title + e.date}><a href={e.url} target="_blank" rel="noreferrer"><b style={{ fontSize: 14 }} className="txt-kr">{e.title}</b></a><div className="meta">{kDate(e.date)} 제출 · 청약·상장일은 공시 원문에서 확인</div></li>)}
              </ul>
            </>
          )}
          {c.data && (
            <p className="muted small" style={{ marginTop: 10 }}>
              상장 일정: 한국은 DART 증권신고서 제출(최근 60일) 기준{c.data.finnhub ? ', 미국은 Finnhub IPO 일정' : '. 미국 IPO 일정은 FINNHUB_API_KEY를 넣으면 나와요'}. 한국 물가·고용·GDP 날짜는 통상 공표 패턴으로 잡은 예상일이에요.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
