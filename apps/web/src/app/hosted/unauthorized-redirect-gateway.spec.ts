import { describe, expect, it, vi } from 'vitest';
import { GatewayError } from '../core/gateway/gateway-error';
import type { WorkManagerGateway } from '../core/gateway/work-manager-gateway';
import { withSignInOnUnauthorized } from './unauthorized-redirect-gateway';

describe('withSignInOnUnauthorized (Slice 87)', () => {
  const gateway = (error: unknown) =>
    ({ projects: { list: () => Promise.reject(error) }, ping: () => Promise.reject(error) }) as unknown as WorkManagerGateway;

  it('sends the browser to sign-in on unauthorized and still rejects to the caller', async () => {
    const signIn = vi.fn();
    const wrapped = withSignInOnUnauthorized(gateway(new GatewayError('unauthorized', 401, 'sign in')), signIn);
    await expect((wrapped.projects as unknown as { list(): Promise<unknown> }).list()).rejects.toBeInstanceOf(GatewayError);
    expect(signIn).toHaveBeenCalledTimes(1);
  });

  it('leaves every other failure alone', async () => {
    const signIn = vi.fn();
    const wrapped = withSignInOnUnauthorized(gateway(new GatewayError('rule_violation', 409, 'no')), signIn) as unknown as { ping(): Promise<unknown> };
    await expect(wrapped.ping()).rejects.toBeInstanceOf(GatewayError);
    expect(signIn).not.toHaveBeenCalled();
  });
});
