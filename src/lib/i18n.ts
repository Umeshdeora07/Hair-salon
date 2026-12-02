import type { Lang } from './types';

// Two languages: हिंदी and English. Labels are written in place as
// tr(hinglish, hindi, english); the first (older Hinglish) text is only a
// fallback and is never shown when a Hindi or English text exists.

let current: Lang = 'en';

export function asLang(l: unknown): Lang {
  return l === 'hi' ? 'hi' : 'en';
}

export function setLang(l: Lang) {
  current = asLang(l);
}
export function getLang(): Lang {
  return current;
}

export function tr(hinglish: string, hindi?: string, english?: string): string {
  return current === 'hi' ? (hindi ?? hinglish) : (english ?? hinglish);
}

/** Same as tr(), but for a fixed language (e.g. the salon's message language). */
export function trIn(lang: Lang, hinglish: string, hindi?: string, english?: string): string {
  return lang === 'hi' ? (hindi ?? hinglish) : (english ?? hinglish);
}

export const LANG_LABEL: Record<Lang, string> = {
  hi: 'हिंदी',
  en: 'English',
};

/** First-time default: Hindi if the phone is set to Hindi, else English. */
export function deviceLang(): Lang {
  try {
    return navigator.language?.toLowerCase().startsWith('hi') ? 'hi' : 'en';
  } catch {
    return 'en';
  }
}
