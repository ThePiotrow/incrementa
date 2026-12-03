import { readFile } from 'node:fs/promises';
import { playSample } from '../examples/atelier/demo.mjs';
import { inspect } from './inspect.mjs';

const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/inspector.css', ['style.css', 'text/css']],
  ['/inspector.js', ['browser.js', 'text/javascript']],
] as const);
const securityHeaders = {
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'self'; base-uri 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
};
function json(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), {
    status, headers: { ...securityHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  });
}
export async function inspectHttp(method: string, target: string): Promise<Response> {
  if (method !== 'GET') return json({ error: 'Seule la lecture est autorisée.' }, 405);
  if (!target.startsWith('/') || target.startsWith('//') || target.length > 14_000) {
    return json({ error: 'URL non valide.' }, 400);
  }
  const { pathname, searchParams } = new URL(target, 'http://127.0.0.1');
  const asset = assets.get(pathname as '/' | '/inspector.css' | '/inspector.js');
  if (asset) {
    const [file, type] = asset;
    const source = await readFile(new URL('../../tools/inspector-ui/' + file, import.meta.url), 'utf8');
    return new Response(source, { headers: { ...securityHeaders, 'Content-Type': type + '; charset=utf-8' } });
  }
  if (pathname === '/api/sample') return json(await playSample());
  if (pathname === '/api/action') {
    const id = searchParams.get('id');
    const input = searchParams.get('input');
    if (!id || id.length > 160 || !input || input.length > 4096) return json({ error: 'Action ou paramètres invalides.' }, 400);
    try { return json(await inspect(['action', id, input])); }
    catch { return json({ error: 'Paramètres JSON invalides.' }, 400); }
  }
  return json({ error: 'Page introuvable.' }, 404);
}
