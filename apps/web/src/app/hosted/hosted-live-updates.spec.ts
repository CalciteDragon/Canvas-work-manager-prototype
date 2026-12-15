import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RECONNECT_BASE_MS } from '../core/live/prototype-live-updates';
import { HostedLiveUpdates } from './hosted-live-updates';
import { SIGN_IN } from './sign-in';

/** Just enough of `EventSource` for the hosted adapter's branches. */
class FakeEventSource {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSED = 2;
  static opened: FakeEventSource[] = [];
  readyState = FakeEventSource.CONNECTING;
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  onopen: ((event: Event) => void) | null = null;
  constructor(readonly url: string, readonly init?: EventSourceInit) {
    FakeEventSource.opened.push(this);
  }
  close(): void {
    this.readyState = FakeEventSource.CLOSED;
  }
  refuse(): void {
    this.readyState = FakeEventSource.CLOSED;
    this.onerror?.(new Event('error'));
  }
}

const flush = async () => {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
};

describe('HostedLiveUpdates (Slice 87)', () => {
  let signIn: ReturnType<typeof vi.fn>;
  const setup = (meStatus: number | 'network') => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      if (meStatus === 'network') throw new TypeError('fetch failed');
      return new Response('{}', { status: meStatus });
    }));
    signIn = vi.fn();
    TestBed.configureTestingModule({ providers: [HostedLiveUpdates, { provide: SIGN_IN, useValue: signIn }] });
    return TestBed.inject(HostedLiveUpdates);
  };

  beforeEach(() => {
    FakeEventSource.opened = [];
    vi.stubGlobal('EventSource', FakeEventSource);
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('opens the same-origin stream with credentials and no ?user=', () => {
    setup(200).subscribe(() => undefined);
    expect(FakeEventSource.opened[0]?.url).toBe('/prototype/events');
    expect(FakeEventSource.opened[0]?.init).toEqual({ withCredentials: true });
  });

  it('goes to sign-in when a refused stream finds /api/me answering 401, and stops reconnecting', async () => {
    setup(401).subscribe(() => undefined);
    FakeEventSource.opened[0]!.refuse();
    await flush();
    expect(signIn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeEventSource.opened).toHaveLength(1);
  });

  it.each([200, 'network'] as const)('backs off and reconnects, without signing in, when /api/me answers %s', async (status) => {
    setup(status).subscribe(() => undefined);
    FakeEventSource.opened[0]!.refuse();
    await flush();
    expect(signIn).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(RECONNECT_BASE_MS);
    expect(FakeEventSource.opened).toHaveLength(2);
  });
});
