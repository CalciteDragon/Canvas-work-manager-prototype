import { createHmac, timingSafeEqual } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';

/**
 * The hosted browser session (Slice 87): a **signed** cookie, `HttpOnly`, `Secure`,
 * `SameSite=Lax`, that names the signed-in WorkOS user and when the session ends.
 *
 * Signed, not encrypted: it holds nothing secret, only who and until when. Stateless by
 * choice: a copied cookie stays valid until `expiresAt` even after logout, and the 30-day limit
 * is what bounds that ([decision](../../../docs/decisions/2026-12-browser-session-is-a-signed-cookie.md)).
 */
export interface Session {
  /** The WorkOS user id, the same `sub` an agent token for this person carries. */
  readonly sub: string;
  readonly email: string;
  /** Epoch milliseconds. */
  readonly expiresAt: number;
}

export const SESSION_COOKIE = 'cwm_session';
export const SESSION_DAYS = 30;
export const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;

const base64url = (value: Buffer | string): string => Buffer.from(value).toString('base64url');

const sign = (secret: string, payload: string): string =>
  createHmac('sha256', secret).update(payload).digest('base64url');

/** `payload.signature`, both base64url. */
export const sealValue = (secret: string, value: unknown): string => {
  const payload = base64url(JSON.stringify(value));
  return `${payload}.${sign(secret, payload)}`;
};

/** The value, or `null` for anything tampered, malformed or unsigned. */
export const unsealValue = (secret: string, sealed: string | undefined): unknown => {
  if (sealed === undefined) return null;
  const [payload, signature, extra] = sealed.split('.');
  if (payload === undefined || signature === undefined || extra !== undefined) return null;
  const expected = Buffer.from(sign(secret, payload));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
};

/** Parses a `Cookie` header without a library: names and values only. */
export const readCookies = (headers: IncomingHttpHeaders | Readonly<Record<string, string | string[] | undefined>>): Map<string, string> => {
  const header = headers['cookie'];
  const raw = Array.isArray(header) ? header.join('; ') : header ?? '';
  const cookies = new Map<string, string>();
  for (const part of raw.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const name = part.slice(0, index).trim();
    if (name !== '' && !cookies.has(name)) cookies.set(name, part.slice(index + 1).trim());
  }
  return cookies;
};

const isSession = (value: unknown): value is Session =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as Session).sub === 'string' &&
  typeof (value as Session).email === 'string' &&
  typeof (value as Session).expiresAt === 'number';

/** The live session a request carries, or `null`: missing, tampered and expired all read the same. */
export const readSession = (
  secret: string,
  headers: IncomingHttpHeaders | Readonly<Record<string, string | string[] | undefined>>,
  now: number = Date.now(),
): Session | null => {
  const value = unsealValue(secret, readCookies(headers).get(SESSION_COOKIE));
  if (!isSession(value) || value.expiresAt <= now) return null;
  return value;
};

/** `Secure` is dropped only for `http://localhost`, which browsers already treat as secure. */
export const cookieAttributes = (publicOrigin: string, maxAgeSeconds: number): string => {
  const secure = publicOrigin.startsWith('https://') ? '; Secure' : '';
  return `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`;
};

export const sessionCookie = (secret: string, publicOrigin: string, session: Session): string =>
  `${SESSION_COOKIE}=${sealValue(secret, session)}; ${cookieAttributes(publicOrigin, Math.floor(SESSION_MS / 1000))}`;

export const clearCookie = (name: string, publicOrigin: string): string => `${name}=; ${cookieAttributes(publicOrigin, 0)}`;
