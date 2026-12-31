import { useApi, useWatchlist, watch, pct, price, marketOf, signClass, go, ago } from '../lib';
import { Spark } from '../components/charts';

export default function Watchlist() {
  const wl = useWatchlist();
  const syms = wl.map((w) => w.symbol).join(',');
  const q = useApi<any[]>(syms ? `/api/quotes?symbols=${syms}` : null);
  if (!wl.length) return <div className="panel empty"><b>관심 종목이 비어 있어요</b>종목 화면에서 ☆ 관심 추가를 누르면 여기에 모여요. 위 검색창에서 티커나 종목명을 찾아보세요. 미국·한국 종목이 한 목록에 같이 모여요.</div>;
  return (
    <section>
      <h2 style={{ fontSize: 30, letterSpacing: -1, margin: '0 0 6px', fontWeight: 850 }}>워치리스트</h2>
      <p style={{ color: 'var(--ink-2)', margin: '0 0 18px' }}>등급·σ는 마지막으로 종목 화면을 열었을 때 값이에요. 이 기기(브라우저)에 저장돼요.</p>
      <div className="panel scroll-x" style={{ padding: '8px 12px' }}>
        <table className="t">
          <thead><tr><th>종목</th><th>현재가</th><th>오늘</th><th>1개월</th><th>추가 후</th><th>52주 고점 대비</th><th>등급</th><th>PER 밴드</th><th style={{ width: 120 }}>3개월</th><th></th></tr></thead>
          <tbody>
            {wl.map((w) => {
              const l = q.data?.find((x) => x.symbol === w.symbol);
              return (
                <tr key={w.symbol} className="click" onClick={() => go(`/stock/${w.symbol}`)}>
                  <td className="sym"><span className={marketOf(w.symbol) === 'KR' ? 'txt-kr' : 'txt-us'} style={{ fontSize: 11, fontWeight: 800, marginRight: 6 }}>{marketOf(w.symbol) === 'KR' ? '한국' : '미국'}</span>{marketOf(w.symbol) === 'KR' ? w.name : w.symbol}<small>{marketOf(w.symbol) === 'KR' ? w.symbol : w.name}</small></td>
                  <td className="num">{l ? price(l.price, marketOf(w.symbol)) : '…'}</td>
                  <td className={`num ${signClass(l?.chg1d)}`}>{pct(l?.chg1d, 2)}</td>
                  <td className={`num ${signClass(l?.ret1m)}`}>{pct(l?.ret1m)}</td>
                  <td className={`num ${signClass(l ? l.price / w.addedPrice - 1 : null)}`}>{l ? pct(l.price / w.addedPrice - 1) : '–'}</td>
                  <td className="num">{pct(l?.fromHigh)}</td>
                  <td>{w.last ? <b>{w.last.grade} <span className="muted small">{w.last.score}점{w.last.verdict ? ` · ${w.last.verdict}` : ''}</span></b> : '–'}</td>
                  <td className="num">{w.last?.z != null ? `${w.last.z.toFixed(2)}σ` : '–'}{w.last && <div className="muted small">{ago(w.last.at)}</div>}</td>
                  <td>{l && <Spark data={l.spark} />}</td>
                  <td><button className="btn sm" onClick={(e) => { e.stopPropagation(); watch.toggle(w); }}>빼기</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
