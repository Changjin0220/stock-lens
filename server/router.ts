// /api/* 라우터. 넷리파이 함수와 로컬 개발 서버가 같이 쓴다.
import { macro } from './macro';
import { econ } from './econ';
import { sectors, sectorDetail, stock, quotes, calendar } from './market';
import { news, search } from './sources';
import { isKr } from '../shared/kr-universe';
import { krStock, krQuotes, krSectors, krSectorDetail, krMacro, krSearch, dartReport } from './kr';

const DATA_FILES = ['universe.json', 'universe-kr.json', 'kr-eps.json', 'paper.json', 'econ-ff.json'];
const dataMemo = new Map<string, { at: number; body: string }>();
let dataWhy = '';
async function dataFile(name: string): Promise<string | null> {
  const token = process.env.GITHUB_DATA_TOKEN;
  if (!DATA_FILES.includes(name) && !/^brief-(index|(US|KR)-\d{4}-\d{2})\.json$/.test(name)) { dataWhy = 'unknown file'; return null; }
  if (!token) { dataWhy = 'GITHUB_DATA_TOKEN 없음 (환경변수를 넣은 뒤 다시 배포해야 적용돼요)'; return null; }
  const hit = dataMemo.get(name);
  if (hit && Date.now() - hit.at < 3600e3) return hit.body;
  const repo = process.env.GITHUB_DATA_REPO || 'changjin0220/stock-lens';
  const r = await fetch(`https://api.github.com/repos/${repo}/contents/${name}?ref=data`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github.raw', 'User-Agent': 'stock-lens' },
  }).catch(() => null);
  if (!r?.ok) { dataWhy = r ? `GitHub 응답 ${r.status} (${r.status === 401 ? '토큰이 틀렸거나 만료' : r.status === 404 ? '토큰에 stock-lens 저장소 Contents 읽기 권한이 없거나 data 브랜치 없음' : '기타'})` : 'GitHub 연결 실패'; return hit?.body ?? null; }
  const body = await r.text();
  dataMemo.set(name, { at: Date.now(), body });
  return body;
}

const json = (data: unknown, maxAge = 300) =>
  new Response(JSON.stringify(data), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': `public, max-age=60, s-maxage=${maxAge}, stale-while-revalidate=${maxAge * 4}`,
    },
  });

export async function route(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const p = url.pathname.replace(/^\/(\.netlify\/functions\/)?api\/?/, '').split('/').filter(Boolean);
  const q = (k: string) => url.searchParams.get(k) ?? '';
  const list = (k: string) => q(k).split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
  try {
    switch (p[0]) {
      case 'macro': return json(q('m') === 'KR' ? await krMacro() : await macro(), 900);
      case 'sectors': return json(q('m') === 'KR' ? await krSectors() : await sectors(), 3600);
      case 'sector': return json(p[1]?.startsWith('kr-') ? await krSectorDetail(p[1]) : await sectorDetail(p[1]), 1800);
      case 'stock': return json(isKr(p[1] ?? '') ? await krStock(p[1]) : await stock(p[1]), 600);
      case 'quotes': {
        const l = list('symbols');
        const [a, b] = await Promise.all([quotes(l.filter((s) => !isKr(s))), krQuotes(l.filter(isKr), 60)]);
        return json([...a, ...b], 300);
      }
      case 'news': return json(await news(q('q'), Number(q('days') || 7), 30, q('lang') === 'ko' ? 'ko' : 'en'), 1800);
      case 'search': return json(q('m') === 'KR' ? krSearch(q('q')) : await search(q('q')), 3600);
      case 'data': {
        // /api/data/universe.json → 저장소 data 브랜치의 최신 비교 데이터. 매일 갱신해도 다시 배포할 필요가 없다.
        const r = await dataFile(p[1] ?? '');
        if (!r) return new Response(JSON.stringify({ error: 'no data', why: dataWhy }), { status: 404, headers: { 'Content-Type': 'application/json' } });
        return new Response(r, { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=600', 'Netlify-CDN-Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' } });
      }
      case 'dart': {
        // /api/dart/005930/2026/3 → 그 분기 재무제표 한 건. 지난 보고서는 바뀌지 않아 오래 캐시한다.
        const [code, y, qq] = [p[1], Number(p[2]), Number(p[3]) as 1 | 2 | 3 | 4];
        if (!isKr(code ?? '') || !(y > 2014) || ![1, 2, 3, 4].includes(qq)) return new Response(JSON.stringify({ error: 'bad request' }), { status: 400 });
        const r = await dartReport(code, y, qq);
        const old = y < new Date().getFullYear() - 1;
        return json(r ?? { missing: true, year: y, q: qq }, r ? (old ? 30 * 86400 : 86400) : 6 * 3600);
      }
      case 'econ': return json(await econ(q('kind').toUpperCase(), q('date'), await dataFile('econ-ff.json')), 3 * 3600);
      case 'calendar': return json(await calendar(list('symbols')), 3600);
      default: return new Response(JSON.stringify({ error: 'not found' }), { status: 404 });
    }
  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), { status: 502, headers: { 'Content-Type': 'application/json' } });
  }
}
