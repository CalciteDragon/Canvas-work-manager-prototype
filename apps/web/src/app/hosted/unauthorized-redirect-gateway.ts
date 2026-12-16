import type { WorkManagerGateway } from '../core/gateway/work-manager-gateway';
import { GatewayError } from '../core/gateway/gateway-error';

/**
 * The hosted gateway (Slice 87): the ordinary gateway, with one addition. A call refused as
 * `unauthorized` means the session ended while the tab was open (30 days, or a logout
 * elsewhere), so the browser goes to sign-in. The refusal still reaches the caller.
 *
 * The gateway is a tree of per-area gateways (`gateway.tasks.update(…)`), so the wrapper
 * follows objects down and wraps every method it finds. Provided by the hosted composition
 * root only, so nothing in `core/` learns that a hosted mode exists.
 */
export const withSignInOnUnauthorized = (inner: WorkManagerGateway, signIn: () => void): WorkManagerGateway => {
  const wrap = <T extends object>(target: T): T =>
    new Proxy(target, {
      get(object, key, receiver) {
        const value = Reflect.get(object, key, receiver) as unknown;
        if (typeof value === 'function') {
          return (...args: unknown[]) => {
            const result = (value as (...a: unknown[]) => unknown).apply(object, args);
            if (!(result instanceof Promise)) return result;
            return result.catch((error: unknown) => {
              if (error instanceof GatewayError && error.code === 'unauthorized') signIn();
              throw error;
            });
          };
        }
        return typeof value === 'object' && value !== null ? wrap(value) : value;
      },
    });
  return wrap(inner);
};
