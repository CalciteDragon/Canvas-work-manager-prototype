import type { SignOut } from '../core/identity/sign-out';

/**
 * The hosted build's sign-out (Slice 87): the host's `POST /auth/logout` clears the session
 * cookie, then the browser shows `/auth/signed-out`. A refused or failed logout rejects and
 * stays put, so the page never claims a sign-out that didn't happen.
 */
export const hostedSignOut =
  (fetchImpl: typeof fetch = fetch, go: (url: string) => void = (url) => window.location.assign(url)): SignOut =>
  async () => {
    const response = await fetchImpl('/auth/logout', { method: 'POST', credentials: 'same-origin' });
    if (!response.ok) throw new Error(`sign-out refused (${response.status})`);
    go('/auth/signed-out');
  };
