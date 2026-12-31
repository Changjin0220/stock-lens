// 시그마렌즈 AI 연결 프로그램: PC에 로그인된 Claude Code·Codex·Grok Build CLI로 종목 의견을 받는다.
// API 요금 없이 각 구독(Claude Pro/Max, ChatGPT Plus/Pro)의 사용 한도 안에서 돌아간다.
// 실행: node ai-bridge.mjs  (Windows는 start-ai-bridge.bat 더블클릭)
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const cfgPath = join(here, 'config.json');
const cfg = existsSync(cfgPath) ? JSON.parse(readFileSync(cfgPath, 'utf8')) : {};
const PORT = cfg.port ?? 8787;
// 이 주소에서 연 페이지만 연결 프로그램을 쓸 수 있다 (다른 사이트가 내 CLI를 쓰지 못하게)
const ALLOWED = new Set(['http://localhost:5173', 'http://127.0.0.1:5173', ...(cfg.allowedOrigins ?? [])]);
const isWin = process.platform === 'win32';

function has(cmd) {
  const r = spawnSync(isWin ? 'where' : 'which', [cmd], { encoding: 'utf8', shell: isWin });
  return r.status === 0;
}
const engines = ['claude', 'codex', 'grok'].filter(has);
const GROK_ASK = '이 폴더의 prompt.txt를 읽고 그 안의 요청에 한국어로 답하세요. 파일을 만들거나 고치지 말고 답만 출력하세요.';

function run(engine, prompt) {
  return new Promise((resolve, reject) => {
    const dir = mkdtempSync(join(tmpdir(), 'sigma-'));
    const out = join(dir, 'answer.txt');
    // grok(Grok Build CLI)은 요청문이 길어 명령줄 대신 파일로 넘기고 읽어서 따르게 한다
    if (engine === 'grok') writeFileSync(join(dir, 'prompt.txt'), prompt, 'utf8');
    const args = engine === 'claude'
      ? ['-p', '--output-format', 'text']
      : engine === 'grok'
        ? ['-p', isWin ? `"${GROK_ASK}"` : GROK_ASK, '--output-format', 'plain', '--sandbox', 'read-only']
        : ['exec', '--skip-git-repo-check', '--sandbox', 'read-only', '--output-last-message', out, '-'];
    const p = spawn(engine, args, { cwd: dir, shell: isWin, windowsHide: true });
    let stdout = '', stderr = '';
    const timer = setTimeout(() => { p.kill(); reject(new Error('5분 안에 답이 오지 않았어요')); }, 5 * 60 * 1000);
    p.stdout.on('data', (d) => (stdout += d));
    p.stderr.on('data', (d) => (stderr += d));
    p.on('error', (e) => { clearTimeout(timer); reject(e); });
    p.on('close', (code) => {
      clearTimeout(timer);
      let text = stdout.trim();
      if (engine === 'codex' && existsSync(out)) text = readFileSync(out, 'utf8').trim();
      rmSync(dir, { recursive: true, force: true });
      if (code !== 0 && !text) return reject(new Error(stderr.trim().slice(-400) || `종료 코드 ${code}`));
      resolve(text);
    });
    p.stdin.end(engine === 'grok' ? '' : prompt);
  });
}

http.createServer(async (req, res) => {
  const origin = req.headers.origin ?? '';
  const ok = ALLOWED.has(origin);
  if (ok) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
  }
  const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };
  if (req.method === 'OPTIONS') { res.writeHead(ok ? 204 : 403); return res.end(); }
  if (!ok) return send(403, { error: `허용되지 않은 사이트: ${origin || '(없음)'} · bridge/config.json의 allowedOrigins에 추가하세요` });
  if (req.url === '/health') return send(200, { ok: true, engines });
  if (req.url === '/ask' && req.method === 'POST') {
    let body = '';
    req.on('data', (d) => { body += d; if (body.length > 200_000) req.destroy(); });
    req.on('end', async () => {
      try {
        const { engine, prompt } = JSON.parse(body);
        if (!engines.includes(engine)) return send(400, { error: `${engine} CLI가 이 PC에 없어요` });
        console.log(new Date().toLocaleTimeString(), `${engine}에게 묻는 중…`);
        const text = await run(engine, String(prompt));
        console.log(new Date().toLocaleTimeString(), `${engine} 답변 완료 (${text.length}자)`);
        send(200, { text });
      } catch (e) { send(500, { error: e.message }); }
    });
    return;
  }
  send(404, { error: 'not found' });
}).listen(PORT, '127.0.0.1', () => {
  console.log(`시그마렌즈 AI 연결 프로그램 실행 중: http://127.0.0.1:${PORT}`);
  console.log(`사용 가능한 CLI: ${engines.join(', ') || '없음 (claude, codex, grok 중 하나를 먼저 설치·로그인하세요)'}`);
  console.log(`허용된 사이트: ${[...ALLOWED].join(', ')}`);
  console.log('이 창을 닫으면 연결이 끊겨요.');
});
