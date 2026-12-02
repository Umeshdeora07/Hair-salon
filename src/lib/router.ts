import { useEffect, useState } from 'react';

// Tiny hash router: works from any folder or static host, and the phone's
// back button walks back through screens. When the app runs inside a frame
// (an embedded preview), it keeps the route in memory instead of the URL.

export interface Route {
  path: string;
  seg: string[];
  q: URLSearchParams;
}

export const isEmbedded = (() => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
})();

let memPath = '/c/home';
const memStack: string[] = [];
const memSubs = new Set<() => void>();
let depth = 0;

function current(): string {
  return isEmbedded ? memPath : location.hash.replace(/^#/, '') || '/c/home';
}

function parse(): Route {
  const [p, qs] = current().split('?');
  return { path: p, seg: p.split('/').filter(Boolean), q: new URLSearchParams(qs ?? '') };
}

export function useRoute(): Route {
  const [r, setR] = useState(parse);
  useEffect(() => {
    const on = () => {
      setR(parse());
      window.scrollTo(0, 0);
    };
    if (isEmbedded) {
      memSubs.add(on);
      return () => void memSubs.delete(on);
    }
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return r;
}

export function go(path: string, replace = false) {
  if (isEmbedded) {
    if (!replace) memStack.push(memPath);
    memPath = path;
    memSubs.forEach((f) => f());
    return;
  }
  if (replace) {
    location.replace('#' + path);
  } else {
    depth++;
    location.hash = path;
  }
}

export function back(fallback: string) {
  if (isEmbedded) {
    memPath = memStack.pop() ?? fallback;
    memSubs.forEach((f) => f());
    return;
  }
  if (depth > 0) {
    depth--;
    history.back();
  } else {
    go(fallback, true);
  }
}
