import { useEffect, useState } from 'react';

// Tiny hash router: works from any folder or static host, and the phone's
// back button walks back through screens.

export interface Route {
  path: string;
  seg: string[];
  q: URLSearchParams;
}

function parse(): Route {
  const h = location.hash.replace(/^#/, '') || '/c/home';
  const [p, qs] = h.split('?');
  return { path: p, seg: p.split('/').filter(Boolean), q: new URLSearchParams(qs ?? '') };
}

let depth = 0;

export function useRoute(): Route {
  const [r, setR] = useState(parse);
  useEffect(() => {
    const on = () => {
      setR(parse());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return r;
}

export function go(path: string, replace = false) {
  if (replace) {
    location.replace('#' + path);
  } else {
    depth++;
    location.hash = path;
  }
}

export function back(fallback: string) {
  if (depth > 0) {
    depth--;
    history.back();
  } else {
    go(fallback, true);
  }
}
