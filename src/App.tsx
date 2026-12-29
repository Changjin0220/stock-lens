import { useEffect, useRef, useState } from 'react';
import { GLOSSARY } from './glossary';
import { api, go, useHash, useMarket, setMarket, marketOf, type Market } from './lib';
import Home from './pages/Home';
import Sectors, { SectorPage } from './pages/Sector';
import StockPage from './pages/Stock';
import Watchlist from './pages/Watchlist';
import CalendarPage from './pages/Calendar';
import DartPage from './pages/Dart';
import Discover from './pages/Discover';

function Logo() {
  return (
    <a className="logo" href="#/">
      <svg viewBox="0 0 32 32" aria-hidden><rect width="32" height="32" rx="9" fill="#5531E0" /><path d="M6 23c4 0 5-13 10-13s6 13 10 13" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" /></svg>
      시그마렌즈
    </a>
  );
}

function MarketSwitch() {
  const m = useMarket();
  const pick = (x: Market) => { if (x === m) return; setMarket(x); const seg = location.hash.split('/')[1]; if (seg === 'stock' || seg === 'dart' || seg === 'sector') go('/'); };
  return (
    <div className="mkt" role="group" aria-label="시장 선택">
      <button className={m === 'US' ? 'on us' : 'us'} aria-pressed={m === 'US'} onClick={() => pick('US')}><i />미국</button>
      <button className={m === 'KR' ? 'on kr' : 'kr'} aria-pressed={m === 'KR'} onClick={() => pick('KR')}><i />한국</button>
    </div>
  );
}

function Search() {
  const mkt = useMarket();
  const [q, setQ] = useState('');
  const [res, setRes] = useState<{ symbol: string; name: string; exchange: string }[]>([]);
  const [sel, setSel] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (q.trim().length < 1) { setRes([]); return; }
    const t = setTimeout(() => api(`/api/search?q=${encodeURIComponent(q.trim())}${mkt === 'KR' ? '&m=KR' : ''}`).then(setRes, () => setRes([])), mkt === 'KR' ? 120 : 220);
    return () => clearTimeout(t);
  }, [q, mkt]);
  useEffect(() => {
    const f = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setRes([]); };
    document.addEventListener('click', f);
    return () => document.removeEventListener('click', f);
  }, []);
  const open = (s: string) => { go(`/stock/${s}`); setQ(''); setRes([]); };
  return (
    <div className="search" ref={box}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <input
        value={q} placeholder={mkt === 'KR' ? '종목명이나 코드 (예: 삼성전자, 005930)' : '종목 이름이나 티커 (예: NVDA)'} aria-label="종목 검색"
        onChange={(e) => { setQ(e.target.value); setSel(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') setSel((s) => Math.min(res.length - 1, s + 1));
          if (e.key === 'ArrowUp') setSel((s) => Math.max(0, s - 1));
          if (e.key === 'Enter' && (res[sel] || q.trim())) open(res[sel]?.symbol ?? q.trim().toUpperCase());
        }}
      />
      {res.length > 0 && (
        <ul role="listbox">
          {res.map((r, i) => (
            <li key={r.symbol}><button className={i === sel ? 'on' : ''} onClick={() => open(r.symbol)}><b>{r.symbol}</b><span>{r.name}</span><span className="muted small" style={{ marginLeft: 'auto' }}>{r.exchange}</span></button></li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Glossary({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState('');
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    box.current?.focus();
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [onClose]);
  const s = q.trim().toLowerCase();
  const groups = GLOSSARY.map((g) => ({ ...g, terms: g.terms.filter((t) => !s || t.join(' ').toLowerCase().includes(s)) })).filter((g) => g.terms.length);
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="용어 사전" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>용어 사전</h2>
          <input ref={box} className="gloss-q" placeholder="찾을 말 (예: PER, 금리차)" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn sm" onClick={onClose}>닫기</button>
        </div>
        <nav className="gloss-nav">{groups.map((g) => <a key={g.group} href={`#gl-${g.group}`} onClick={(e) => { e.preventDefault(); document.getElementById(`gl-${g.group}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>{g.group.split(' ')[0]}</a>)}</nav>
        <div className="modal-body">
          {groups.map((g) => (
            <section key={g.group} id={`gl-${g.group}`}>
              <h3>{g.group}</h3>
              <dl className="gloss">
                {g.terms.map(([t, f, how]) => (
                  <div key={t}><dt>{t}</dt><dd><span className="f">{f}</span><span>{how}</span></dd></div>
                ))}
              </dl>
            </section>
          ))}
          {!groups.length && <p className="muted">"{q}"에 맞는 용어가 없어요.</p>}
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const h = useHash();
  const [, seg, arg] = h.split('/');
  const cur = useMarket();
  const want = (seg === 'stock' || seg === 'dart') && arg ? marketOf(decodeURIComponent(arg)) : seg === 'sector' && arg ? (arg.startsWith('kr-') ? 'KR' : 'US') : null;
  useEffect(() => { if (want && want !== cur) setMarket(want); }, [want, cur]);
  const nav = [['', '시장'], ['sectors', '섹터'], ['discover', '종목 발굴'], ['watch', '워치리스트'], ['calendar', '캘린더']];
  const on = seg === 'sector' ? 'sectors' : seg === 'stock' || seg === 'dart' ? '' : seg ?? '';
  const [gloss, setGloss] = useState(false);
  let page;
  switch (seg) {
    case 'sectors': page = <Sectors />; break;
    case 'sector': page = <SectorPage id={arg} />; break;
    case 'stock': page = <StockPage key={arg} symbol={decodeURIComponent(arg ?? '').toUpperCase()} />; break;
    case 'watch': page = <Watchlist />; break;
    case 'dart': page = <DartPage key={arg} code={decodeURIComponent(arg ?? '')} />; break;
    case 'discover': page = <Discover />; break;
    case 'calendar': page = <CalendarPage />; break;
    default: page = <Home />;
  }
  return (
    <>
      <header className="top no-export">
        <div className="top-in">
          <Logo />
          <MarketSwitch />
          <nav className="nav">{nav.map(([p, l]) => <a key={p} href={`#/${p}`} className={seg !== 'stock' && seg !== 'dart' && on === p ? 'on' : ''}>{l}</a>)}</nav>
          <Search />
          <button className="btn sm gloss-btn" onClick={() => setGloss(true)} aria-haspopup="dialog">용어 사전</button>
        </div>
      </header>
      <main className="page">{page}</main>
      {gloss && <Glossary onClose={() => setGloss(false)} />}
    </>
  );
}
