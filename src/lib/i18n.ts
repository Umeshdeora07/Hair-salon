import type { Lang } from './types';

// Labels are written in place as tr(Hinglish, Hindi, English).
// Hinglish is the default; the switch lives in Profile (customers)
// and in the language chip at the top of every owner screen.

let current: Lang = 'hinglish';

export function setLang(l: Lang) {
  current = l;
}
export function getLang(): Lang {
  return current;
}

export function tr(hinglish: string, hindi?: string, english?: string): string {
  if (current === 'hi') return hindi ?? hinglish;
  if (current === 'en') return english ?? hinglish;
  return hinglish;
}

export const LANG_LABEL: Record<Lang, string> = {
  hinglish: 'Hinglish',
  hi: 'हिंदी',
  en: 'English',
};
