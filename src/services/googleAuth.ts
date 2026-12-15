import {
  GoogleSignin,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import { DRIVE_SCOPE, type DriveAuth } from '../core/driveStore';
import { GOOGLE_WEB_CLIENT_ID } from '../core/google';
import { SyncError } from '../core/remoteStore';

/** Google sign-in on the phone, used only to get a Drive token for the hidden app folder. */

export const driveAvailable = GOOGLE_WEB_CLIENT_ID !== '';

let configured = false;
function configure() {
  if (configured) return;
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, scopes: [DRIVE_SCOPE], offlineAccess: false });
  configured = true;
}

/** Opens Google's account picker. Returns the account email, or null if the user backed out. */
export async function signInToGoogle(): Promise<string | null> {
  configure();
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const res = await GoogleSignin.signIn();
    if (!isSuccessResponse(res)) return null;
    const granted = res.data.scopes ?? [];
    if (!granted.includes(DRIVE_SCOPE)) {
      const more = await GoogleSignin.addScopes({ scopes: [DRIVE_SCOPE] });
      if (!more || !(more.data?.scopes ?? []).includes(DRIVE_SCOPE))
        throw new Error('Scripta needs Drive access to keep your notes there.');
    }
    return res.data.user.email;
  } catch (e) {
    if (isErrorWithCode(e)) {
      if (e.code === statusCodes.IN_PROGRESS) return null;
      if (e.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE)
        throw new Error('This phone has no Google Play services, so Google sign-in cannot work here.');
      if (e.code === statusCodes.SIGN_IN_CANCELLED) return null;
    }
    throw e;
  }
}

export async function signOutOfGoogle(): Promise<void> {
  configure();
  try {
    await GoogleSignin.signOut();
  } catch {
    /* already signed out */
  }
}

let lastToken: string | null = null;

/** Tokens for Drive. Signs in silently when the app was restarted; `fresh` drops a token Drive rejected. */
export const phoneDriveAuth: DriveAuth = {
  async getToken(fresh) {
    configure();
    if (fresh && lastToken) {
      await GoogleSignin.clearCachedAccessToken(lastToken).catch(() => undefined);
      lastToken = null;
    }
    if (!GoogleSignin.getCurrentUser()) {
      const res = await GoogleSignin.signInSilently().catch((e: unknown) => {
        throw new SyncError(`Google sign-in failed: ${(e as Error).message}`, 'network');
      });
      if (res.type !== 'success') throw new SyncError('Signed out of Google. Open Sync and sign in again.', 'auth');
    }
    lastToken = (await GoogleSignin.getTokens()).accessToken;
    return lastToken;
  },
};
