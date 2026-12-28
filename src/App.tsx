import { useEffect, useRef, useState } from 'react';
import { api, go, useHash } from './lib';
import Home from './pages/Home';
import Sectors, { SectorPage } from './pages/Sector';
import StockPage from './pages/Stock';
import Watchlist from './pages/Watchlist';
import CalendarPage from './pages/Calendar';

function Logo() {
  return (
    <a className="logo" href="#/">
      <svg viewBox="0 0 32 32" aria-hidden><rect width="32" height="32" rx="9" fill="#5531E0" /><path d="M6 23c4 0 5-13 10-13s6 13 10 13" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" /></svg>
      시그마렌즈
    </a>
  );
}

function Search() {
  const [q, setQ] = useState('');
  const [res, setRes] = useState<{ symbol: string; name: string; exchange: string }[]>([]);
  const [sel, setSel] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (q.trim().length < 1) { setRes([]); return; }
    const t = setTimeout(() => api(`/api/search?q=${encodeURIComponent(q.trim())}`).then(setRes, () => setRes([])), 220);
    return () => clearTimeout(t);
  }, [q]);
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
        value={q} placeholder="종목 이름이나 티커 (예: NVDA)" aria-label="종목 검색"
        onChange={(e) => { setQ(e.target.value); setSel(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') setSel((s) => Math.min(res.length - 1, s + 1));
          if (e.key === 'ArrowUp') setSel((s) => Math.max(0, s - 1));
          if (e.key === 'Enter') open(res[sel]?.symbol ?? q.trim().toUpperCase());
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

export default function App() {
  const h = useHash();
  const [, seg, arg] = h.split('/');
  const nav = [['', '시장'], ['sectors', '섹터'], ['watch', '워치리스트'], ['calendar', '캘린더']];
  const on = seg === 'sector' ? 'sectors' : seg === 'stock' ? '' : seg ?? '';
  let page;
  switch (seg) {
    case 'sectors': page = <Sectors />; break;
    case 'sector': page = <SectorPage id={arg} />; break;
    case 'stock': page = <StockPage key={arg} symbol={decodeURIComponent(arg ?? '').toUpperCase()} />; break;
    case 'watch': page = <Watchlist />; break;
    case 'calendar': page = <CalendarPage />; break;
    default: page = <Home />;
  }
  return (
    <>
      <header className="top no-export">
        <div className="top-in">
          <Logo />
          <nav className="nav">{nav.map(([p, l]) => <a key={p} href={`#/${p}`} className={seg !== 'stock' && on === p ? 'on' : ''}>{l}</a>)}</nav>
          <Search />
        </div>
      </header>
      <main className="page">{page}</main>
    </>
  );
}
