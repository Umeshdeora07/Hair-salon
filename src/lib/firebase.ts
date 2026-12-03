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

// Google's "not a robot" check needs a fresh box for every try; reusing the
// old one after a failed attempt gives "reCAPTCHA has already been rendered".
function freshRecaptchaBox(): HTMLElement {
  document.getElementById('recaptcha-box')?.remove();
  const el = document.createElement('div');
  el.id = 'recaptcha-box';
  document.body.appendChild(el);
  return el;
}

function resetVerifier() {
  try {
    verifier?.clear();
  } catch {
    /* already gone */
  }
  verifier = null;
}

/** Sends an SMS OTP to an Indian mobile number (10 digits). */
export async function sendOtp(phone10: string, lang: string): Promise<ConfirmationResult> {
  const { auth } = fb();
  auth.languageCode = lang === 'en' ? 'en' : 'hi';
  resetVerifier();
  verifier = new RecaptchaVerifier(auth, freshRecaptchaBox(), { size: 'invisible' });
  try {
    return await signInWithPhoneNumber(auth, '+91' + phone10, verifier);
  } catch (e) {
    resetVerifier();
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
  const raw = ((e as Error)?.message || String(e)).replace(/^Firebase:\s*/, '').trim();
  const msg = friendly(code);
  if (!msg) return raw;
  // Firebase's own words (e.g. which setting blocks the SMS) help the owner fix it.
  const detail = raw && !/^Error \(auth\/[\w-]+\)\.?$/.test(raw) ? raw : code;
  return `${msg} (${detail})`;
}

function friendly(code: string): string | undefined {
  if (code.includes('invalid-verification-code')) return tr('OTP galat hai', 'OTP ग़लत है', 'Wrong OTP');
  if (code.includes('code-expired')) return tr('OTP purana ho gaya, dobara bhejiye', 'OTP पुराना हो गया, दोबारा भेजें', 'OTP expired, send again');
  if (code.includes('invalid-phone-number')) return tr('Mobile number sahi nahi hai', 'मोबाइल नंबर सही नहीं है', 'Invalid mobile number');
  if (code.includes('billing-not-enabled')) return tr('SMS login ke liye Firebase mein billing (Blaze plan) on karni hogi', 'SMS लॉगिन के लिए Firebase में बिलिंग (Blaze प्लान) चालू करनी होगी', 'SMS login needs billing (Blaze plan) turned on in Firebase');
  if (code.includes('operation-not-allowed')) return tr('Firebase mein Phone login on nahi hai (Authentication → Sign-in method → Phone)', 'Firebase में फ़ोन लॉगिन चालू नहीं है (Authentication → Sign-in method → Phone)', 'Phone login is not turned on in Firebase (Authentication → Sign-in method → Phone)');
  if (code.includes('too-many-requests') || code.includes('quota-exceeded')) return tr('Bahut baar try hua, thodi der baad try karein', 'बहुत बार कोशिश हुई, थोड़ी देर बाद करें', 'Too many tries, please wait and retry');
  if (code.includes('network')) return tr('Internet check karein', 'इंटरनेट जाँचें', 'Check your internet');
  if (code.includes('unauthorized-domain')) return tr('Yeh website Firebase mein allowed nahi hai (Authentication → Settings → Authorized domains)', 'यह वेबसाइट Firebase में अनुमत नहीं है (Authentication → Settings → Authorized domains)', 'This website is not allowed in Firebase (Authentication → Settings → Authorized domains)');
  if (code.includes('captcha') || code.includes('app-credential') || code.includes('app-not-authorized')) return tr('Robot-check fail hua. Page refresh karke dobara try karein', 'रोबोट-जाँच विफल, पेज रीफ़्रेश करके दोबारा करें', 'The robot check didn’t work. Refresh the page and try again.');
  return undefined;
}
