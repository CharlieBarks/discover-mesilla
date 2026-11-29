export function GET() {
  const body = 'User-agent: *\nAllow: /\n\nSitemap: https://discovermesilla.com/sitemap-index.xml\n';
  return new Response(body, { headers: { 'Content-Type': 'text/plain' } });
}
