import { useSyncExternalStore } from 'react';
import type { DB } from './types';
import { seedDB } from './seed';
import { housekeeping } from './actions';

// Demo storage: everything lives in this phone's localStorage.
// Follow-up prompt 1 swaps this for a real database; the shape (every
// record has salonId) is already the one a server would use.

const KEY = 'baarbaar-demo-v2';
const VERSION = 2;

function load(): DB | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const db = JSON.parse(raw) as DB;
    if (db.version !== VERSION) return null;
    return db;
  } catch {
    return null;
  }
}

let db: DB = load() ?? seedDB(new Date());
// Housekeeping on open: expire old bonus (paid money never expires),
// birthday gifts, referral rewards that were waiting for the monthly cap.
{
  const next = structuredClone(db);
  if (housekeeping(next, new Date())) db = next;
}

const listeners = new Set<() => void>();
let saveTimer: ReturnType<typeof setTimeout> | undefined;

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    /* storage full or blocked — the demo keeps working in memory */
  }
}
save();

function emit() {
  for (const l of listeners) l();
}

export function getDB(): DB {
  return db;
}

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useDB(): DB {
  return useSyncExternalStore(subscribe, getDB, getDB);
}

/** Apply a change to a copy of the database, then publish it. */
export function mutate<T>(fn: (d: DB) => T): T {
  const next = structuredClone(db);
  const out = fn(next);
  db = next;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 250);
  emit();
  return out;
}

export function resetDemo() {
  db = seedDB(new Date());
  save();
  emit();
}

window.addEventListener('pagehide', save);
