import { useMemo, useState } from 'react';
import { useApi, pct, mult, amount, signClass, go, ago, median, isNum, useMarket, type Market } from '../lib';
import { Spark } from '../components/charts';
import type { Universe, UStock } from '../analysis';
import { exportNode } from '../export';

export function HeatList({ limit, market = 'US', rows: given }: { limit?: number; market?: Market; rows?: any[] }) {
  const live = useApi<any[]>(given ? null : market === 'KR' ? '/api/sectors?m=KR' : '/api/sectors');
  const s = given ? { loading: false, error: null, data: given } : live;
  if (s.loading) return <div className="panel">{Array.from({ length: limit ?? 8 }, (_, i) => <div key={i} className="skeleton" style={{ height: 48, marginBottom: 8 }} />)}</div>;
  if (s.error) return <div className="err">섹터 데이터를 불러오지 못했어요: {s.error}</div>;
  const rows = (s.data ?? []).slice(0, limit);
  return (
    <div className="panel" style={{ padding: '10px 14px' }}>
      {rows.map((r, i) => (
        <a key={r.id} href={`#/sector/${r.id}`} className="heat-row">
          <span className={`rank ${i < 3 ? 'hot' : ''}`}>{i + 1}</span>
          <span><b style={{ fontSize: 16 }}>{r.name}</b><br /><span className="muted small">{r.etf} · 뉴스 3일 {r.newsCount3d}건</span></span>
          <span className="hide-m">
            <div className="heat-bar"><i style={{ width: `${r.heat}%` }} /></div>
            <div className="heat-parts"><span>뉴스 {r.parts.news}</span><span>1개월 {r.parts.mom1m}</span><span>3개월 {r.parts.mom3m}</span><span>거래량 {r.parts.volume}</span></div>
          </span>
          <span style={{ textAlign: 'right' }}><b className="num" style={{ fontSize: 20 }}>{r.heat}</b><br /><span className={`small num ${signClass(r.etfQuote?.ret1m)}`}>1개월 {pct(r.etfQuote?.ret1m)}</span></span>
          <span className="headline hide-m">{r.headlines[0]?.title}</span>
        </a>
      ))}
    </div>
  );
}

export default function Sectors() {
  const mk = useMarket();
  return (
    <>
      <section>
        <h2 style={{ fontSize: 30, letterSpacing: -1, margin: '0 0 6px', fontWeight: 850 }}>섹터 열기 순위</h2>
        <p className="lead" style={{ color: 'var(--ink-2)', margin: '0 0 18px' }}>열기 = 뉴스량 35% + 1개월 수익 25% + 3개월 수익 15% + 거래량 급증 25%. {mk === 'KR' ? '한국 14개 테마(테마별 구성 종목 동일가중)' : '미국 21개 테마'}를 서로 비교한 순위 점수예요.</p>
        <HeatList market={mk} />
      </section>
    </>
  );
}

// 숨은 알짜: 시총 상위 3개를 뺀 나머지 중 수익성·성장은 좋고 PER은 자기 역사·업종보다 낮은 종목
function gemScore(s: UStock, medPer: number | null) {
  const m = s.m;
  if (!m) return null;
  let sc = 0, n = 0;
  const add = (v: number | null) => { if (v != null) { sc += Math.max(0, Math.min(100, v)); n++; } };
  add(m.roe != null ? m.roe * 400 : null);
  add(m.opMargin != null ? m.opMargin * 300 : null);
  add(m.revGrowth != null ? 40 + m.revGrowth * 200 : null);
  add(s.attract);
  add(m.per && medPer ? 50 + (1 - m.per / medPer) * 60 : null);
  add(s.fromHigh != null ? 100 + s.fromHigh * 200 : null);
  return n >= 3 ? Math.round(sc / n) : null;
}

export function SectorPage({ id }: { id: string }) {
  const kr = id.startsWith('kr-');
  const mk: Market = kr ? 'KR' : 'US';
  const d = useApi<any>(`/api/sector/${id}`);
  const u = useApi<Universe>(kr ? '/data/universe-kr.json' : '/data/universe.json');
  const [sort, setSort] = useState<{ k: string; dir: 1 | -1 }>({ k: 'mcap', dir: -1 });
  const rows = useMemo(() => {
    if (!d.data || !u.data) return [];
    return d.data.theme.tickers.map((s: string) => {
      const us = u.data!.stocks[s];
      const live = d.data.members.find((x: any) => x.symbol === s);
      return { s, us, live, mcap: us?.m?.marketCap ?? null };
    });
  }, [d.data, u.data]);
  const medPer = median(rows.map((r: any) => r.us?.m?.per).filter((v: any) => isNum(v) && v < 300));
  const withGem = rows.map((r: any) => ({ ...r, gem: r.us ? gemScore(r.us, medPer) : null }));
  const byCap = [...withGem].sort((a, b) => (b.mcap ?? 0) - (a.mcap ?? 0));
  const leaders = byCap.slice(0, 3);
  const gems = byCap.slice(3).filter((r) => r.gem != null).sort((a, b) => b.gem - a.gem).slice(0, 3);
  const key = (r: any): number => {
    const m = r.us?.m;
    return ({ mcap: r.mcap, per: m?.per, pbr: m?.pbr, roe: m?.roe, op: m?.opMargin, rev: m?.revGrowth, z: r.us?.band?.z, r1m: r.live?.ret1m, gem: r.gem } as any)[sort.k] ?? -Infinity;
  };
  const sorted = [...withGem].sort((a, b) => (key(a) - key(b)) * sort.dir);
  const avg = (f: (m: any) => number | null) => median(withGem.map((r: any) => (r.us?.m ? f(r.us.m) : null)).filter(isNum));
  const th = (k: string, label: string) => <th><button style={{ border: 0, background: 'none', font: 'inherit', color: sort.k === k ? 'var(--ink)' : undefined }} onClick={() => setSort({ k, dir: sort.k === k ? (-sort.dir as 1 | -1) : -1 })}>{label}{sort.k === k ? (sort.dir < 0 ? ' ↓' : ' ↑') : ''}</button></th>;
  if (d.error) return <div className="err">섹터를 불러오지 못했어요: {d.error}</div>;
  if (!d.data) return <div className="skeleton" style={{ height: 400 }} />;
  const t = d.data.theme;
  const Card = ({ r, tag }: { r: any; tag: string }) => (
    <a href={`#/stock/${r.s}`} className="tile" style={{ gap: 6 }}>
      <span style={{ display: 'flex', justifyContent: 'space-between' }}><span className={`pill ${tag === '알짜' ? 'good' : 'brand'}`}>{tag}</span><span className={`small num ${signClass(r.live?.ret1m)}`}>1개월 {pct(r.live?.ret1m)}</span></span>
      <b style={{ fontSize: 18 }}>{kr ? (r.us?.name ?? r.live?.name ?? r.s) : r.s} <span className="muted small" style={{ fontWeight: 500 }}>{kr ? r.s : r.us?.name}</span></b>
      <span className="small num">시총 {amount(r.mcap, mk)} · PER {mult(r.us?.m?.per)} · ROE {pct(r.us?.m?.roe, 0, false)}</span>
      <span className="small num muted">PER 밴드 {isNum(r.us?.band?.z) ? `${r.us.band.z.toFixed(2)}σ` : '계산 불가'}{r.gem != null ? ` · 알짜 점수 ${r.gem}` : ''}</span>
      {r.live && <Spark data={r.live.spark} />}
    </a>
  );
  return (
    <div id="report">
      <section style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <a href="#/sectors" className="muted small no-export">섹터 목록</a>
          <h1 style={{ fontSize: 34, letterSpacing: -1, margin: '4px 0 4px', fontWeight: 850 }}>{t.name}</h1>
          <span className="muted">{kr ? `구성 종목 ${t.tickers.length}개 동일가중` : `비교 ETF ${t.etf}`} · {d.data.etf && <span className={signClass(d.data.etf.ret1m)}>1개월 {pct(d.data.etf.ret1m)} / 3개월 {pct(d.data.etf.ret3m)}</span>}</span>
        </div>
        <div className="actions no-export">
          <button className="btn" onClick={() => exportNode('report', `${t.name}-섹터`, 'png')}>이미지로 저장</button>
          <button className="btn" onClick={() => exportNode('report', `${t.name}-섹터`, 'pdf')}>PDF로 저장</button>
        </div>
      </section>

      <section className="section">
        <h2>대장주와 숨은 알짜</h2>
        <p className="lead">대장주는 시가총액 상위 3개. 알짜는 나머지 중 수익성·성장이 좋고 PER이 자기 역사와 업종보다 낮으며 고점에서 크게 무너지지 않은 종목이에요.</p>
        <div className="grid g3">
          {leaders.map((r) => <Card key={r.s} r={r} tag="대장주" />)}
          {gems.map((r) => <Card key={r.s} r={r} tag="알짜" />)}
        </div>
      </section>

      <section className="section">
        <h2>종목 비교표</h2>
        <p className="lead">열 이름을 누르면 정렬돼요. 맨 위 줄은 업종 중앙값이에요.</p>
        <div className="panel scroll-x" style={{ padding: '8px 12px' }}>
          <table className="t">
            <thead><tr><th>종목</th>{th('mcap', '시가총액')}{th('per', 'PER')}{th('pbr', 'PBR')}{th('roe', 'ROE')}{th('op', '영업이익률')}{th('rev', '매출성장')}{th('z', 'PER 밴드')}{th('r1m', '1개월')}{th('gem', '알짜 점수')}</tr></thead>
            <tbody>
              <tr className="avg"><td>업종 중앙값</td><td></td><td>{mult(medPer)}</td><td>{mult(avg((m) => m.pbr))}</td><td>{pct(avg((m) => m.roe), 0, false)}</td><td>{pct(avg((m) => m.opMargin), 0, false)}</td><td>{pct(avg((m) => m.revGrowth), 0)}</td><td></td><td></td><td></td></tr>
              {sorted.map((r) => (
                <tr key={r.s} className="click" onClick={() => go(`/stock/${r.s}`)}>
                  <td className="sym">{kr ? (r.us?.name ?? r.live?.name ?? r.s) : r.s}<small>{kr ? r.s : r.us?.name}</small></td>
                  <td>{amount(r.mcap, mk)}</td><td>{mult(r.us?.m?.per)}</td><td>{mult(r.us?.m?.pbr)}</td>
                  <td>{pct(r.us?.m?.roe, 0, false)}</td><td>{pct(r.us?.m?.opMargin, 0, false)}</td><td className={signClass(r.us?.m?.revGrowth)}>{pct(r.us?.m?.revGrowth, 0)}</td>
                  <td>{isNum(r.us?.band?.z) ? `${r.us.band.z.toFixed(2)}σ` : '–'}</td>
                  <td className={signClass(r.live?.ret1m)}>{pct(r.live?.ret1m)}</td><td>{r.gem ?? '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {u.data && <p className="muted small">재무 기준: {kr ? '네이버 증권(지표), DART(PER 밴드용 EPS)' : 'SEC 공시'}, 비교 데이터 {new Date(u.data.builtAt).toLocaleDateString('ko-KR')} 갱신</p>}
      </section>

      <section className="section">
        <h2>섹터 뉴스</h2>
        <p className="lead">최근 7일, 검색어: {t.keywords.join(', ')}</p>
        <div className="panel">
          <ul className="news">
            {d.data.news.map((n: any) => <li key={n.link}><a href={n.link} target="_blank" rel="noreferrer">{n.title}</a><div className="meta">{n.source} · {ago(n.date)}</div></li>)}
            {!d.data.news.length && <li className="muted">최근 7일 뉴스가 없어요.</li>}
          </ul>
        </div>
      </section>
    </div>
  );
}
