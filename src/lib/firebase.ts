import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  connectAuthEmulator,
  getAuth,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signOut,
  type Auth,
  type ConfirmationResult,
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
      auth.settings.appVerificationDisabledForTesting = true;
    }
  }
  return { app: app!, auth: auth!, fs: fs! };
}

let verifier: RecaptchaVerifier | null = null;

/** Sends an SMS OTP to an Indian mobile number (10 digits). */
export async function sendOtp(phone10: string, lang: string): Promise<ConfirmationResult> {
  const { auth } = fb();
  auth.languageCode = lang === 'en' ? 'en' : 'hi';
  if (!verifier) {
    verifier = new RecaptchaVerifier(auth, 'recaptcha-box', { size: 'invisible' });
  }
  try {
    return await signInWithPhoneNumber(auth, '+91' + phone10, verifier);
  } catch (e) {
    verifier?.clear();
    verifier = null;
    throw new Error(authMessage(e));
  }
}

export async function confirmOtp(c: ConfirmationResult, code: string) {
  try {
    await c.confirm(code);
  } catch (e) {
    throw new Error(authMessage(e));
  }
}

export function logout() {
  return signOut(fb().auth);
}

export function authMessage(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  if (code.includes('invalid-verification-code')) return tr('OTP galat hai', 'OTP ग़लत है', 'Wrong OTP');
  if (code.includes('code-expired')) return tr('OTP purana ho gaya, dobara bhejiye', 'OTP पुराना हो गया, दोबारा भेजें', 'OTP expired, send again');
  if (code.includes('invalid-phone-number')) return tr('Mobile number sahi nahi hai', 'मोबाइल नंबर सही नहीं है', 'Invalid mobile number');
  if (code.includes('too-many-requests') || code.includes('quota-exceeded')) return tr('Bahut baar try hua, thodi der baad try karein', 'बहुत बार कोशिश हुई, थोड़ी देर बाद करें', 'Too many tries, please wait and retry');
  if (code.includes('network')) return tr('Internet check karein', 'इंटरनेट जाँचें', 'Check your internet');
  if (code.includes('captcha') || code.includes('app-not-authorized') || code.includes('unauthorized-domain')) return tr('Yeh website Firebase mein allowed nahi hai (owner: setup guide dekhein)', 'यह वेबसाइट Firebase में अनुमत नहीं है (मालिक: सेटअप गाइड देखें)', 'This website is not authorised in Firebase (owner: see setup guide)');
  return (e as Error)?.message || String(e);
}
