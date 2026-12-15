import { DRIVE_SCOPE } from '@core/driveStore';
import { GOOGLE_WEB_CLIENT_ID } from '@core/google';

/**
 * Google sign-in in the browser (Google Identity Services token model). Access tokens last about an hour and are
 * kept in sessionStorage, so a reload does not ask again; a new tab or an expired token shows "Sign in with Google".
 * A popup can only open from a click, which is why sync never signs in on its own.
 */

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface TokenClient {
  requestAccessToken: (o?: { prompt?: string; login_hint?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient: (cfg: {
            client_id: string;
            scope: string;
            login_hint?: string;
            callback: (r: TokenResponse) => void;
            error_callback?: (e: { type: string; message?: string }) => void;
          }) => TokenClient;
          revoke: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

const TOKEN_KEY = 'scripta.google.token';

let gis: Promise<void> | null = null;
function loadGis(): Promise<void> {
  gis ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      gis = null;
      reject(new Error('Could not load Google sign-in. Check your connection or ad blocker.'));
    };
    document.head.appendChild(s);
  });
  return gis;
}

/** Start loading early so the click that signs in can open the popup at once (browsers block late popups). */
export function preloadGoogle(): void {
  if (GOOGLE_WEB_CLIENT_ID) void loadGis().catch(() => undefined);
}

export function cachedToken(): string | null {
  try {
    const raw = sessionStorage.getItem(TOKEN_KEY);
    if (!raw) return null;
    const { token, exp } = JSON.parse(raw) as { token: string; exp: number };
    return exp - 60_000 > Date.now() ? token : null;
  } catch {
    return null;
  }
}

export function forgetToken(): void {
  sessionStorage.removeItem(TOKEN_KEY);
}

/** Opens Google's popup. Must be called from a click. */
export async function requestGoogleToken(account: string): Promise<string> {
  if (!GOOGLE_WEB_CLIENT_ID) throw new Error('Google sign-in is not set up for this site yet.');
  await loadGis();
  const oauth2 = window.google!.accounts.oauth2;
  return new Promise((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: GOOGLE_WEB_CLIENT_ID,
      scope: DRIVE_SCOPE,
      login_hint: account,
      callback: (r) => {
        if (!r.access_token) {
          reject(new Error(r.error_description ?? r.error ?? 'Google did not give access.'));
          return;
        }
        sessionStorage.setItem(
          TOKEN_KEY,
          JSON.stringify({ token: r.access_token, exp: Date.now() + (r.expires_in ?? 3600) * 1000 }),
        );
        resolve(r.access_token);
      },
      error_callback: (e) =>
        reject(
          new Error(
            e.type === 'popup_closed'
              ? 'Sign-in window was closed.'
              : (e.message ?? `Google sign-in failed (${e.type}).`),
          ),
        ),
    });
    client.requestAccessToken({ prompt: '' });
  });
}
