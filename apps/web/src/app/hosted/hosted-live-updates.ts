import { Injectable, inject } from '@angular/core';
import { LiveEventSchema } from '@cwm/contracts';
import type { LiveConnectionListener, LiveEventListener, LiveUpdates } from '../core/live/live-updates';
import { RECONNECT_BASE_MS, RECONNECT_CEILING_MS } from '../core/live/prototype-live-updates';
import { SIGN_IN } from './sign-in';

interface Subscription {
  connected?: LiveConnectionListener;
  listener: LiveEventListener;
}

const parseFrame = (data: string): ReturnType<typeof LiveEventSchema.safeParse> => {
  try {
    return LiveEventSchema.safeParse(JSON.parse(data));
  } catch {
    return LiveEventSchema.safeParse(undefined);
  }
};

/**
 * §62's stream for the hosted app (Slice 87): `EventSource` on the same origin's
 * `/prototype/events`, scoped by the session cookie, with no `?user=`. One of the two adapters
 * that name `EventSource`; the other is `PrototypeLiveUpdates`.
 *
 * `EventSource` never says why a stream was refused. So when the source goes `CLOSED`, this
 * asks `/api/me`: a 401 means the session is over and the browser goes to sign-in. Anything
 * else (the host restarting during a deploy, a network blip) backs off and reconnects on the
 * same capped schedule the local adapter uses. A transient drop the browser retries by itself
 * (`CONNECTING`) is left to the browser.
 */
@Injectable()
export class HostedLiveUpdates implements LiveUpdates {
  private readonly signIn = inject(SIGN_IN);
  private readonly subscriptions = new Set<Subscription>();
  private source: EventSource | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryDelay = RECONNECT_BASE_MS;
  private signedOut = false;

  subscribe(listener: LiveEventListener, connected?: LiveConnectionListener): () => void {
    const subscription: Subscription = { listener, connected };
    this.subscriptions.add(subscription);
    if (this.subscriptions.size === 1) this.open();
    return () => {
      this.subscriptions.delete(subscription);
      if (this.subscriptions.size === 0) this.close();
    };
  }

  private open(): void {
    if (this.source !== null || this.signedOut || this.subscriptions.size === 0) return;
    const source = new EventSource('/prototype/events', { withCredentials: true });
    this.source = source;

    source.onopen = () => {
      this.retryDelay = RECONNECT_BASE_MS;
      for (const { connected } of [...this.subscriptions]) {
        if (connected !== undefined) this.notify(connected);
      }
    };
    source.onmessage = ({ data }: MessageEvent<string>) => {
      const parsed = parseFrame(data);
      if (!parsed.success) return;
      for (const { listener } of [...this.subscriptions]) this.notify(() => listener(parsed.data));
    };
    source.onerror = () => {
      if (source.readyState !== EventSource.CLOSED) return;
      source.close();
      if (this.source === source) this.source = null;
      void this.afterRefusal();
    };
  }

  private async afterRefusal(): Promise<void> {
    try {
      const response = await fetch('/api/me', { credentials: 'same-origin' });
      if (response.status === 401) {
        this.signedOut = true;
        this.signIn();
        return;
      }
    } catch {
      // Unreachable: the host is restarting or the network dropped. Back off and retry.
    }
    this.scheduleReconnect();
  }

  private scheduleReconnect(): void {
    if (this.retryTimer !== null || this.subscriptions.size === 0) return;
    const delay = this.retryDelay;
    this.retryDelay = Math.min(this.retryDelay * 2, RECONNECT_CEILING_MS);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.open();
    }, delay);
  }

  private close(): void {
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.source?.close();
    this.source = null;
    this.retryDelay = RECONNECT_BASE_MS;
  }

  /** One feature's callback cannot stop recovery or delivery for the features behind it. */
  private notify(callback: () => void): void {
    try {
      callback();
    } catch (error) {
      console.error('a live-update listener failed', error);
    }
  }
}
