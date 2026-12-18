import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import { createRequestHandler, healthRoutes, resolveRoute, type RouteTable } from './router.ts';

const routes: RouteTable = {
  ...healthRoutes,
  'GET /api/tasks/:id': (request) => ({
    status: 200,
    contentType: 'application/json',
    body: { id: request.params['id'] },
  }),
  'POST /api/boom': () => {
    throw new Error('handler exploded');
  },
};

describe('resolveRoute', () => {
  it('answers GET /prototype/health with a JSON ok', async () => {
    expect(await resolveRoute(routes, 'GET', '/prototype/health')).toEqual({
      status: 200,
      contentType: 'application/json',
      body: { ok: true },
    });
  });

  it('answers an unknown path with a JSON 404 rather than throwing', async () => {
    const result = await resolveRoute(routes, 'GET', '/nope');

    expect(result.status).toBe(404);
    expect(result.contentType).toBe('application/json');
    expect(result.body).toEqual({ error: 'not_found' });
  });

  it('matches on method as well as path', async () => {
    expect((await resolveRoute(routes, 'POST', '/prototype/health')).status).toBe(404);
  });

  it('captures a path parameter, decoded', async () => {
    expect((await resolveRoute(routes, 'GET', '/api/tasks/task%2F1')).body).toEqual({ id: 'task/1' });
  });

  it('does not match a pattern segment against an empty or extra segment', async () => {
    expect((await resolveRoute(routes, 'GET', '/api/tasks/')).status).toBe(404);
    expect((await resolveRoute(routes, 'GET', '/api/tasks/task-1/extra')).status).toBe(404);
  });

  it('answers 404 rather than 405 for a wrong method on a matched path', async () => {
    expect((await resolveRoute(routes, 'DELETE', '/api/tasks/task-1')).status).toBe(404);
  });

  it('answers 404 for a malformed percent-escape rather than letting a URIError escape', async () => {
    // decodeURIComponent runs during matching, outside resolveRoute's error mapping, so
    // an unguarded call here would surface as a 500 for what is a caller mistake.
    const result = await resolveRoute(routes, 'GET', '/api/tasks/%ZZ');

    expect(result.status).toBe(404);
    expect(result.body).toEqual({ error: 'not_found' });
  });

  it('turns a thrown handler error into a mapped result instead of rejecting', async () => {
    const result = await resolveRoute(routes, 'POST', '/api/boom');

    expect(result.status).toBe(500);
    expect(result.body).toEqual({ error: 'internal_error' });
  });
});

describe('createRequestHandler', () => {
  it.each([false, true])('rejects a URL parser failure and can handle the next request (hosted=%s)', async (hosted) => {
    const origin = 'http://localhost:4200';
    const health = vi.fn(() => ({ status: 200, contentType: 'application/json', body: { ok: true } }));
    const fallback = vi.fn();
    const handler = createRequestHandler(
      { 'GET /prototype/health': health },
      {},
      hosted ? { publicOrigin: 'https://example.test', fallback } : undefined,
    );

    const request = () => Object.assign(Readable.from([]), {
      url: '/prototype/health', method: 'GET', headers: { origin },
    }) as IncomingMessage;
    const response = () => ({ writeHead: vi.fn(), end: vi.fn() });
    const failed = response();

    vi.stubGlobal('URL', function () {
      throw new TypeError('parser diagnostic must not be reflected');
    });
    try {
      await handler(request(), failed as unknown as ServerResponse);
    } finally {
      vi.unstubAllGlobals();
    }

    expect(failed.writeHead).toHaveBeenCalledWith(400, expect.objectContaining({
      ...(hosted ? {} : { 'access-control-allow-origin': origin, vary: 'Origin' }),
      'content-type': 'application/json',
    }));
    if (hosted) {
      expect(failed.writeHead.mock.calls[0]?.[1]).not.toHaveProperty('access-control-allow-origin');
    }
    expect(JSON.parse(failed.end.mock.calls[0]?.[0])).toEqual({
      error: 'invalid_request', message: 'Invalid request URL',
    });
    expect(health).not.toHaveBeenCalled();
    expect(fallback).not.toHaveBeenCalled();

    const healthy = response();
    await handler(request(), healthy as unknown as ServerResponse);
    expect(healthy.writeHead).toHaveBeenCalledWith(200, expect.any(Object));
    expect(healthy.end).toHaveBeenCalledWith('{"ok":true}');
  });
});
