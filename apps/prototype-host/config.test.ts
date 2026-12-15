import { describe, expect, it } from 'vitest';
import { HostConfigError, connectionMcpUrl, readHostConfig, type HostedHostConfig } from './config.ts';

const hosted = {
  CWM_MODE: 'hosted',
  CWM_PUBLIC_ORIGIN: 'https://calva.example.com',
  CWM_AUTHKIT_DOMAIN: 'https://calva.authkit.app',
  CWM_WORKOS_CLIENT_ID: 'client_123',
  WORKOS_API_KEY: 'sk_test_123',
  CWM_COOKIE_SECRET: 'x'.repeat(32),
  CWM_OWNER_EMAILS: 'Owner@Example.com, second@example.com',
};

describe('readHostConfig', () => {
  it('is local by default and binds localhost only', () => {
    expect(readHostConfig({})).toEqual({ mode: 'local', bindAddress: '127.0.0.1' });
  });

  it('reads a complete hosted configuration', () => {
    const config = readHostConfig(hosted) as HostedHostConfig;
    expect(config).toMatchObject({
      mode: 'hosted',
      bindAddress: '0.0.0.0',
      publicOrigin: 'https://calva.example.com',
      authkitDomain: 'https://calva.authkit.app',
      workosApiBaseUrl: 'https://api.workos.com',
    });
    expect([...config.ownerEmails]).toEqual(['owner@example.com', 'second@example.com']);
  });

  it.each(['CWM_PUBLIC_ORIGIN', 'CWM_AUTHKIT_DOMAIN', 'CWM_WORKOS_CLIENT_ID', 'WORKOS_API_KEY', 'CWM_COOKIE_SECRET', 'CWM_OWNER_EMAILS'])(
    'refuses to start without %s, naming it',
    (name) => {
      expect(() => readHostConfig({ ...hosted, [name]: undefined })).toThrow(new RegExp(name));
    },
  );

  it.each(['CWM_PUBLIC_ORIGIN', 'CWM_AUTHKIT_DOMAIN', 'CWM_WORKOS_API_BASE_URL'])(
    'refuses a plain-http %s unless it is localhost',
    (name) => {
      expect(() => readHostConfig({ ...hosted, [name]: 'http://calva.example.com' })).toThrow(HostConfigError);
      expect(() => readHostConfig({ ...hosted, [name]: 'http://localhost:4400' })).not.toThrow();
    },
  );

  it('refuses an origin with a path', () => {
    expect(() => readHostConfig({ ...hosted, CWM_PUBLIC_ORIGIN: 'https://calva.example.com/app' })).toThrow(/no path/);
  });

  it('refuses a short cookie secret and an unknown mode', () => {
    expect(() => readHostConfig({ ...hosted, CWM_COOKIE_SECRET: 'short' })).toThrow(/32 bytes/);
    expect(() => readHostConfig({ CWM_MODE: 'cloud' })).toThrow(/CWM_MODE/);
  });

  it('builds the per-connection MCP address from the configured origin', () => {
    expect(connectionMcpUrl(readHostConfig(hosted) as HostedHostConfig, 'agent-1a2b')).toBe(
      'https://calva.example.com/mcp/c/agent-1a2b',
    );
  });
});
