// /api/* 라우터. 넷리파이 함수와 로컬 개발 서버가 같이 쓴다.
import { macro } from './macro';
import { sectors, sectorDetail, stock, quotes, calendar } from './market';
import { news, search } from './sources';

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
      case 'macro': return json(await macro(), 900);
      case 'sectors': return json(await sectors(), 3600);
      case 'sector': return json(await sectorDetail(p[1]), 1800);
      case 'stock': return json(await stock(p[1]), 600);
      case 'quotes': return json(await quotes(list('symbols')), 300);
      case 'news': return json(await news(q('q'), Number(q('days') || 7), 30), 1800);
      case 'search': return json(await search(q('q')), 3600);
      case 'calendar': return json(await calendar(list('symbols')), 3600);
      default: return new Response(JSON.stringify({ error: 'not found' }), { status: 404 });
    }
  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), { status: 502, headers: { 'Content-Type': 'application/json' } });
  }
}
