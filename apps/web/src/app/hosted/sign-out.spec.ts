import { describe, expect, it, vi } from 'vitest';
import { hostedSignOut } from './sign-out';

describe('hostedSignOut (Slice 87)', () => {
  it('posts the logout on the same origin, then shows the signed-out page', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 204 }));
    const go = vi.fn();
    await hostedSignOut(fetchImpl as unknown as typeof fetch, go)();
    expect(fetchImpl).toHaveBeenCalledWith('/auth/logout', { method: 'POST', credentials: 'same-origin' });
    expect(go).toHaveBeenCalledWith('/auth/signed-out');
  });

  it('stays on the page and rejects when the logout fails, so it never claims a sign-out that didn’t happen', async () => {
    const go = vi.fn();
    const offline = vi.fn(async () => {
      throw new TypeError('offline');
    });
    await expect(hostedSignOut(offline as unknown as typeof fetch, go)()).rejects.toThrow();
    const refused = vi.fn(async () => new Response(null, { status: 403 }));
    await expect(hostedSignOut(refused as unknown as typeof fetch, go)()).rejects.toThrow();
    expect(go).not.toHaveBeenCalled();
  });
});
