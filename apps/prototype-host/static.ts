import { createReadStream } from 'node:fs';
import { pipeline } from 'node:stream';
import { stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import type { RawRouteHandler } from './router.ts';

/**
 * The built web app, served by the hosted host itself (Slice 87) so browser, API, event stream
 * and MCP share one origin and the session cookie needs no CORS.
 *
 * - Only GET and HEAD.
 * - A path is decoded, normalised and must stay inside `root`: `..` and `%2e%2e` never escape it.
 * - A file that exists is served. Angular's hashed bundles (`main-ABC123.js`) are immutable.
 * - Anything else is a client-side route and gets `index.html`, never cached, so a deploy is
 *   picked up on the next load. The router never sends a reserved path (`/api`, `/prototype`,
 *   `/mcp`, `/auth`, `/.well-known`) here.
 */
const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const HASHED = /-[A-Za-z0-9_-]{8,}\.(js|mjs|css)$/;

export const createStaticHandler = (folder: string): RawRouteHandler => {
  const root = resolve(folder);

  const fileAt = async (path: string): Promise<string | null> => {
    const candidate = resolve(root, `.${path}`);
    if (candidate !== root && !candidate.startsWith(`${root}${sep}`)) return null;
    try {
      return (await stat(candidate)).isFile() ? candidate : null;
    } catch {
      return null;
    }
  };

  return async (request, response) => {
    const method = request.method ?? 'GET';
    if (method !== 'GET' && method !== 'HEAD') {
      response.writeHead(405, { allow: 'GET, HEAD', 'content-type': 'application/json' });
      response.end(JSON.stringify({ error: 'method_not_allowed' }));
      return;
    }

    let path: string;
    try {
      path = normalize(decodeURIComponent(new URL(request.url ?? '/', 'http://host').pathname));
    } catch {
      response.writeHead(400, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ error: 'invalid_request' }));
      return;
    }
    if (path.split(/[\\/]/).includes('..')) {
      response.writeHead(400, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ error: 'invalid_request' }));
      return;
    }

    const file = (path === '/' ? null : await fileAt(path)) ?? (await fileAt('/index.html'));
    if (file === null) {
      response.writeHead(503, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('The web app has not been built: run `pnpm --filter web exec ng build --configuration production,hosted`.');
      return;
    }

    const isIndex = file === join(root, 'index.html');
    response.writeHead(200, {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
      'cache-control': isIndex ? 'no-cache' : HASHED.test(file) ? 'public, max-age=31536000, immutable' : 'public, max-age=3600',
      'x-content-type-options': 'nosniff',
    });
    if (method === 'HEAD') {
      response.end();
      return;
    }
    // A read that fails after `stat` (the file replaced mid-deploy) ends this response, never the process.
    pipeline(createReadStream(file), response, () => undefined);
  };
};
