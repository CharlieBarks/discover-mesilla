// discovermesilla.com. Every address is a static file from the build, except /admin/*, which
// comes here first (run_worker_first in wrangler.jsonc): Charlie's review queue and listing editor.
// /admin sits behind Cloudflare Access ("Discover Mesilla admin (Charlie only)"), and admin.js
// checks Access's signed login token itself too, so nothing there answers without his login.

import { admin } from './admin.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) return admin(request, env, url);
    return env.ASSETS.fetch(request);
  },
};
