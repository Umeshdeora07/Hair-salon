import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  connectAuthEmulator,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
} from 'firebase/auth';
import {
  connectFirestoreEmulator,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import { firebaseConfig } from '../firebase-config';
import { tr } from './i18n';

// Local testing: `VITE_EMULATOR=1 npm run dev` talks to the Firebase emulators
// (firebase emulators:start) instead of the real project.
const useEmulator = import.meta.env.VITE_EMULATOR === '1';

export const isConfigured = useEmulator || !!firebaseConfig.apiKey;

let app: FirebaseApp | undefined;
let auth: Auth | undefined;
let fs: Firestore | undefined;

export function fb() {
  if (!isConfigured) throw new Error('Firebase is not configured');
  if (!app) {
    app = initializeApp(useEmulator ? { apiKey: 'demo-key', projectId: 'demo-baarbaar', authDomain: 'localhost', appId: 'demo' } : firebaseConfig);
    auth = getAuth(app);
    let localCache;
    try {
      // Works offline and opens fast on slow networks.
      localCache = persistentLocalCache({ tabManager: persistentMultipleTabManager() });
    } catch {
      localCache = memoryLocalCache();
    }
    fs = initializeFirestore(app, { ignoreUndefinedProperties: true, localCache });
    if (useEmulator) {
      const host = location.hostname;
      connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
      connectFirestoreEmulator(fs, host, 8080);
      // Test hook: log in as any Google account without the popup.
      (window as unknown as { __testLogin: (email: string, name: string) => Promise<unknown> }).__testLogin = (email, name) =>
        signInWithCredential(auth!, GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true, name })));
    }
    // Finish a redirect login (used when the browser blocks popups).
    getRedirectResult(auth).catch(() => {});
  }
  return { app: app!, auth: auth!, fs: fs! };
}

/** "Continue with Google": free, no SMS. Popup first; redirect if the browser blocks popups. */
export async function signInWithGoogle(lang: string) {
  const { auth } = fb();
  auth.languageCode = lang === 'hi' ? 'hi' : 'en';
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(auth, provider);
  } catch (e) {
    const code = (e as { code?: string })?.code ?? '';
    if (code.includes('popup-blocked') || code.includes('operation-not-supported')) {
      await signInWithRedirect(auth, provider);
      return;
    }
    if (code.includes('popup-closed') || code.includes('cancelled-popup')) return;
    throw new Error(authMessage(e));
  }
}

export function logout() {
  return signOut(fb().auth);
}

export function authMessage(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  const raw = ((e as Error)?.message || String(e)).replace(/^Firebase:\s*/, '').trim();
  const msg = friendly(code);
  if (!msg) return raw;
  return `${msg} (${code})`;
}

function friendly(code: string): string | undefined {
  if (code.includes('operation-not-allowed')) return tr('', 'Firebase में Google लॉगिन चालू नहीं है (Authentication → Sign-in method → Google)', 'Google login is not turned on in Firebase (Authentication → Sign-in method → Google)');
  if (code.includes('unauthorized-domain')) return tr('', 'यह वेबसाइट Firebase में अनुमत नहीं है (Authentication → Settings → Authorized domains)', 'This website is not allowed in Firebase (Authentication → Settings → Authorized domains)');
  if (code.includes('network')) return tr('', 'इंटरनेट जाँचें और दोबारा कोशिश करें', 'Please check your internet and try again');
  if (code.includes('too-many-requests')) return tr('', 'बहुत बार कोशिश हुई, थोड़ी देर बाद करें', 'Too many tries. Please wait a little and try again.');
  if (code.includes('user-disabled')) return tr('', 'यह अकाउंट बंद है', 'This account has been disabled');
  return undefined;
}
