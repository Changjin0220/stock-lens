import { route } from '../../server/router';
export default (req: Request) => route(req);
export const config = { path: '/api/*' };
