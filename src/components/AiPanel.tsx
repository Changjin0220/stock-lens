import { useEffect, useState } from 'react';
import { bridgeUrl, saveAiNote, useAiNotes } from '../lib';

type Status = 'checking' | 'on' | 'off';
const ALL = ['claude', 'codex', 'grok'];

export default function AiPanel({ symbol, prompt, both = false }: { symbol: string; prompt: string; both?: boolean }) {
  const [status, setStatus] = useState<Status>('checking');
  const [engines, setEngines] = useState<string[]>([]);
  const [running, setRunning] = useState<string[]>([]);
  const busy = running.length ? running[0] : null;
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const notes = useAiNotes(symbol);

  const check = () => {
    setStatus('checking');
    fetch(`${bridgeUrl()}/health`, { signal: AbortSignal.timeout(2500) })
      .then((r) => r.json())
      .then((j) => { setEngines(j.engines ?? []); setStatus('on'); })
      .catch(() => setStatus('off'));
  };
  useEffect(check, []);

  const ask = async (engine: string) => {
    setRunning((r) => [...r, engine]); setErr(null);
    try {
      const r = await fetch(`${bridgeUrl()}/ask`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ engine, prompt }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || '실패');
      saveAiNote(symbol, { engine, text: j.text, at: new Date().toISOString() });
    } catch (e) {
      setErr(`${engine} 응답을 받지 못했어요: ${(e as Error).message}`);
    } finally { setRunning((r) => r.filter((x) => x !== engine)); }
  };
  const copy = async () => { await navigator.clipboard.writeText(prompt); setCopied(true); setTimeout(() => setCopied(false), 1800); };
  const label: Record<string, string> = { claude: 'Claude', codex: 'Codex', grok: 'Grok' };

  return (
    <div className="grid g2">
      <div className="panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <b>의견 받기</b>
          <span className={`pill ${status === 'on' ? 'good' : status === 'off' ? '' : 'warn'}`}>{status === 'on' ? 'PC 연결됨' : status === 'off' ? 'PC 연결 안 됨' : '확인 중'}</span>
        </div>
        <div className="actions no-export">
          <button className="btn primary" disabled={status !== 'on' || engines.length < 2 || !!busy} onClick={async () => { await Promise.all(ALL.filter((e) => engines.includes(e)).map((e) => ask(e))); }}>{busy ? '분석 중…' : `${ALL.filter((e) => status !== 'on' || engines.includes(e)).map((e) => label[e]).join('·')} 모두 묻기`}</button>
          {ALL.map((e) => (
            <button key={e} className="btn" disabled={status !== 'on' || !engines.includes(e) || !!busy} onClick={() => ask(e)}>
              {running.includes(e) ? `${label[e]}가 분석 중…` : `${label[e]}에게 묻기`}
            </button>
          ))}
          <button className="btn" onClick={copy}>{copied ? '복사했어요' : '요청문 복사'}</button>
        </div>
        {status === 'off' && (
          <p className="small muted" style={{ marginTop: 14, lineHeight: 1.7 }}>
            PC에서 <b>start-ai-bridge.bat</b>을 켜 두면 이 브라우저에서 바로 Claude Code·Codex·Grok CLI로 의견을 받아요(구독 한도 사용, API 요금 없음).
            아이폰에서는 <b>요청문 복사</b>를 눌러 Claude 앱이나 ChatGPT 앱에 붙여넣으면 돼요. <button className="btn sm" onClick={check} style={{ marginLeft: 6 }}>다시 확인</button>
          </p>
        )}
        {err && <div className="err" style={{ marginTop: 12 }}>{err}</div>}
        <details style={{ marginTop: 14 }} className="no-export">
          <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>AI에게 보내는 요청문 보기</summary>
          <textarea className="prompt" readOnly value={prompt} style={{ marginTop: 10 }} />
        </details>
      </div>
      <div className="panel">
        <b>받은 의견</b>
        {!notes.length && <p className="muted small">아직 받은 의견이 없어요. 의견은 이 기기에 {symbol.startsWith('MARKET-') ? '브리핑 날짜별로' : '종목별로'} 최근 5개까지 저장돼요.</p>}
        {notes.map((n) => (
          <div key={n.at} style={{ marginTop: 12 }}>
            <div className="small muted" style={{ marginBottom: 6 }}><span className="pill brand">{label[n.engine] ?? n.engine}</span> {new Date(n.at).toLocaleString('ko-KR')}</div>
            <div className="ai-out">{n.text}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
