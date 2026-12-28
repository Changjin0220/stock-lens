import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// 개발할 때 /api 요청을 넷리파이 함수와 같은 코드로 처리한다
function devApi(): Plugin {
  return {
    name: 'dev-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next();
        const { route } = await server.ssrLoadModule('/server/router.ts');
        const r: Response = await route(new Request('http://localhost' + req.url));
        res.statusCode = r.status;
        r.headers.forEach((v, k) => res.setHeader(k, v));
        res.end(Buffer.from(await r.arrayBuffer()));
      });
    },
  };
}

export default defineConfig({ plugins: [react(), devApi()] });
