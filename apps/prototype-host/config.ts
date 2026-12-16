/**
 * How the host runs (Slice 87): **local**, the prototype as it has always been, or **hosted**,
 * one owner's workspace at a public HTTPS origin behind WorkOS AuthKit.
 *
 * Read once, in `main.ts`, and passed down; nothing else in the host reads `CWM_MODE` except
 * through {@link readHostMode} (§47's "one central flag"). A hosted setting that is missing or malformed refuses to start, naming
 * the variable: a public host that came up half-configured is the failure that matters most.
 */
export type HostConfig = LocalHostConfig | HostedHostConfig;

/** `CWM_MODE` alone, for stdio, which must refuse hosted mode without the hosted settings it never uses. */
export const readHostMode = (env: Env = process.env): string => env['CWM_MODE']?.trim() || 'local';

export interface LocalHostConfig {
  readonly mode: 'local';
  readonly bindAddress: '127.0.0.1';
}

export interface HostedHostConfig {
  readonly mode: 'hosted';
  readonly bindAddress: string;
  /** `https://app.example.com`, no trailing slash. Every public URL the host names is built from it. */
  readonly publicOrigin: string;
  /** The AuthKit domain: the issuer of agent access tokens, and where its JWKS lives. */
  readonly authkitDomain: string;
  /** The WorkOS API the browser sign-in exchanges its code with. */
  readonly workosApiBaseUrl: string;
  readonly workosClientId: string;
  readonly workosApiKey: string;
  /** HMAC key for the session cookie. */
  readonly cookieSecret: string;
  /** Lower-cased emails allowed to sign in as the workspace's owner. */
  readonly ownerEmails: ReadonlySet<string>;
}

export class HostConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'HostConfigError';
  }
}

type Env = Readonly<Record<string, string | undefined>>;

const required = (env: Env, name: string): string => {
  const value = env[name]?.trim();
  if (value === undefined || value === '') throw new HostConfigError(`${name} is required when CWM_MODE=hosted`);
  return value;
};

/**
 * `https://…`, or `http://localhost[:port]` for the local hosted run. An `http://` value
 * anywhere else would send the WorkOS key or fetch signing keys in cleartext.
 */
const origin = (env: Env, name: string, fallback?: string): string => {
  const raw = env[name]?.trim() || fallback;
  if (raw === undefined) throw new HostConfigError(`${name} is required when CWM_MODE=hosted`);
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new HostConfigError(`${name} must be a URL, not "${raw}"`);
  }
  const local = url.protocol === 'http:' && url.hostname === 'localhost';
  if (url.protocol !== 'https:' && !local) {
    throw new HostConfigError(`${name} must be https:// (or http://localhost for a local run), not "${raw}"`);
  }
  if (url.pathname !== '/' || url.search !== '' || url.hash !== '') {
    throw new HostConfigError(`${name} must be an origin with no path, not "${raw}"`);
  }
  return url.origin;
};

export const readHostConfig = (env: Env = process.env): HostConfig => {
  const mode = readHostMode(env);
  if (mode === 'local') return { mode: 'local', bindAddress: '127.0.0.1' };
  if (mode !== 'hosted') throw new HostConfigError(`CWM_MODE must be "local" or "hosted", not "${mode}"`);

  const cookieSecret = required(env, 'CWM_COOKIE_SECRET');
  if (Buffer.byteLength(cookieSecret) < 32) throw new HostConfigError('CWM_COOKIE_SECRET must be at least 32 bytes');

  const ownerEmails = new Set(
    required(env, 'CWM_OWNER_EMAILS')
      .split(',')
      .map((email) => email.trim().toLowerCase())
      .filter((email) => email !== ''),
  );
  if (ownerEmails.size === 0) throw new HostConfigError('CWM_OWNER_EMAILS must name at least one email');

  return {
    mode: 'hosted',
    bindAddress: env['CWM_BIND_ADDRESS']?.trim() || '0.0.0.0',
    publicOrigin: origin(env, 'CWM_PUBLIC_ORIGIN'),
    authkitDomain: origin(env, 'CWM_AUTHKIT_DOMAIN'),
    workosApiBaseUrl: origin(env, 'CWM_WORKOS_API_BASE_URL', 'https://api.workos.com'),
    workosClientId: required(env, 'CWM_WORKOS_CLIENT_ID'),
    workosApiKey: required(env, 'WORKOS_API_KEY'),
    cookieSecret,
    ownerEmails,
  };
};

/** The one MCP address a hosted connection has (Slice 87): its own path, bound by the token's `aud`. */
export const connectionMcpUrl = (config: HostedHostConfig, connectionId: string): string =>
  `${config.publicOrigin}/mcp/c/${encodeURIComponent(connectionId)}`;
