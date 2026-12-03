import { useSyncExternalStore } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  where,
  writeBatch,
  type DocumentReference,
  type DocumentSnapshot,
  type Query,
  type QuerySnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import type { Barber, Booking, Customer, DB, ID, Lang, Message, QueueEntry, Role, Template } from './types';
import { fb, isConfigured, logout } from './firebase';
import { housekeeping } from './actions';
import { mostTakenWithFromBills } from './selectors';
import { addDays, startOfDay } from './format';
import { cleanPhone, secretKey, uid } from './util';
import { defaultCombos, defaultServices, defaultTemplates, newSalon, slugify } from './defaults';
import { stopLine } from './templates';
import { asLang, tr } from './i18n';

// ───────────────────────── How data flows ─────────────────────────
// Everyone logs in with Google (free, no SMS). After login we look up which
// salons this account belongs to (people/{uid}/links), claim any barber invite
// for this Gmail or personal customer link, then listen only to the documents
// that role may read (firestore.rules enforces the same limits).
// Screens read one in-memory `DB`. A change is made with mutate(): the business
// rules in actions.ts run on a copy, and the changed documents are written back
// to Firestore in a batch.

// ───────── this device's preferences ─────────
interface Prefs {
  lang?: Lang;
  active?: { salonId: ID; role: Role };
  joinSlug?: string;
  joinRef?: string;
  joinKey?: string;
}
const PREFS_KEY = 'baarbaar-prefs';
let prefs: Prefs = (() => {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') as Prefs;
    if (p.lang !== 'hi' && p.lang !== 'en') delete p.lang;
    return p;
  } catch {
    return {};
  }
})();
function savePrefs() {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* private mode */
  }
}
// A salon's link (…?salon=kings-cut-indore&ref=RAHUL11) or a customer's personal
// link (…?salon=…&key=…) remembers what to join after login.
{
  const slug = location.href.match(/[?&]salon=([a-z0-9-]+)/i)?.[1];
  const ref = location.href.match(/[?&]ref=([a-z0-9]+)/i)?.[1];
  const key = location.href.match(/[?&]key=([a-z0-9]+)/i)?.[1];
  if (slug) prefs.joinSlug = slug.toLowerCase();
  if (ref) prefs.joinRef = ref.toUpperCase();
  if (key) prefs.joinKey = key;
  if (slug || ref || key) savePrefs();
}

// ───────── session ─────────
export interface Link {
  id: string;
  salonId: ID;
  role: Role;
  salonName: string;
}
export type Status = 'setup' | 'boot' | 'signedOut' | 'loadingLinks' | 'choose' | 'noLink' | 'loading' | 'ready';
export interface Session {
  status: Status;
  uid?: string;
  email?: string;
  name?: string;
  links: Link[];
  role?: Role;
  salonId?: ID;
  langChosen: boolean;
  joinSlug?: string;
  joinRef?: string;
  error?: string;
}

function emptyDB(lang: Lang, salonId = ''): DB {
  return {
    salonId,
    salons: [],
    services: [],
    combos: [],
    barbers: [],
    customers: [],
    walletTxns: [],
    bills: [],
    bookings: [],
    queue: [],
    messages: [],
    referrals: [],
    expenses: [],
    ratings: [],
    offers: [],
    templates: [],
    ui: { lang },
  };
}

let session: Session = {
  status: isConfigured ? 'boot' : 'setup',
  links: [],
  langChosen: !!prefs.lang,
  joinSlug: prefs.joinSlug,
  joinRef: prefs.joinRef,
};
let db: DB = emptyDB(prefs.lang ?? 'en');

const subs = new Set<() => void>();
function emit() {
  for (const l of subs) l();
}
function subscribe(l: () => void) {
  subs.add(l);
  return () => void subs.delete(l);
}
export function useDB(): DB {
  return useSyncExternalStore(subscribe, () => db, () => db);
}
export function useSession(): Session {
  return useSyncExternalStore(subscribe, () => session, () => session);
}
export function getDB(): DB {
  return db;
}
function setSession(p: Partial<Session>) {
  session = { ...session, ...p };
  emit();
}

let errorHandler: (msg: string) => void = () => {};
export function onStoreError(fn: (msg: string) => void) {
  errorHandler = fn;
}

export function setLanguage(l: Lang) {
  prefs.lang = l;
  savePrefs();
  db = { ...db, ui: { ...db.ui, lang: l } };
  setSession({ langChosen: true });
}

// ───────── auth → links → role ─────────
if (isConfigured) {
  onAuthStateChanged(fb().auth, (user) => {
    stopListeners();
    if (!user) {
      db = emptyDB(db.ui.lang);
      setSession({ status: 'signedOut', uid: undefined, email: undefined, name: undefined, links: [], role: undefined, salonId: undefined, error: undefined });
      return;
    }
    setSession({ status: 'loadingLinks', uid: user.uid, email: (user.email ?? '').toLowerCase(), name: user.displayName ?? '' });
    void refreshLinks();
  });
}

function linkOf(id: string, data: Record<string, unknown>): Link {
  return { id, salonId: data.salonId as ID, role: data.role as Role, salonName: (data.salonName as string) ?? '' };
}

/** A barber's first login: turn the owner's invite for this Gmail into membership. */
async function claimStaffInvites(existing: Link[]): Promise<Link[]> {
  const { fs } = fb();
  const { uid: me, email, name } = session;
  if (!me || !email) return [];
  const added: Link[] = [];
  const invites = await getDocs(collection(fs, 'staffInvites', email, 'salons'));
  for (const inv of invites.docs) {
    const sid = inv.id;
    if (existing.some((l) => l.salonId === sid && l.role === 'staff')) continue;
    const salonName = (inv.data().salonName as string) ?? '';
    const b = writeBatch(fs);
    b.set(doc(fs, 'salons', sid, 'members', me), { uid: me, role: 'staff', barberId: inv.data().barberId, email, name, at: new Date().toISOString() });
    b.set(doc(fs, 'people', me, 'links', `${sid}_staff`), { salonId: sid, role: 'staff', salonName });
    try {
      await b.commit();
      added.push({ id: `${sid}_staff`, salonId: sid, role: 'staff', salonName });
    } catch {
      /* already a member of this salon in another role */
    }
  }
  return added;
}

/** A customer opened their personal link: connect this Google account to their record. */
async function claimPersonalLink(existing: Link[]): Promise<Link | undefined> {
  const { fs } = fb();
  const me = session.uid;
  const key = prefs.joinKey;
  const slug = prefs.joinSlug;
  if (!me || !key || !slug) return undefined;
  const sid = await salonIdForSlug(slug);
  prefs.joinKey = undefined;
  savePrefs();
  if (!sid) return undefined;
  const already = existing.find((l) => l.salonId === sid && l.role === 'customer');
  if (already) return already;
  const k = await getDoc(doc(fs, 'salons', sid, 'keys', key));
  if (!k.exists()) {
    session = { ...session, error: tr('', 'यह लिंक अब काम नहीं करता। सैलून से नया लिंक माँगें।', 'This link no longer works. Please ask the salon for a new one.') };
    return undefined;
  }
  const salon = await getDoc(doc(fs, 'salons', sid));
  const salonName = (salon.data()?.name as string) ?? '';
  const b = writeBatch(fs);
  b.set(doc(fs, 'salons', sid, 'members', me), { uid: me, role: 'customer', customerId: k.data().customerId, key, email: session.email, name: session.name, at: new Date().toISOString() });
  b.set(doc(fs, 'people', me, 'links', `${sid}_customer`), { salonId: sid, role: 'customer', salonName });
  try {
    await b.commit();
  } catch {
    session = { ...session, error: tr('', 'यह अकाउंट इस सैलून से पहले ही किसी और रूप में जुड़ा है।', 'This account is already linked to this salon in another way.') };
    return undefined;
  }
  clearJoin();
  return { id: `${sid}_customer`, salonId: sid, role: 'customer', salonName };
}

export async function refreshLinks() {
  const { fs } = fb();
  const me = session.uid;
  if (!me) return;
  try {
    const snap = await getDocs(collection(fs, 'people', me, 'links'));
    let links: Link[] = snap.docs.map((d) => linkOf(d.id, d.data()));
    links = [...links, ...(await claimStaffInvites(links))];
    const fromKey = await claimPersonalLink(links);
    if (fromKey && !links.some((l) => l.id === fromKey.id)) links = [...links, fromKey];
    session = { ...session, links };
    if (fromKey) return openLink(fromKey);
    if (prefs.joinSlug) {
      const sid = await salonIdForSlug(prefs.joinSlug);
      if (sid && !links.some((l) => l.salonId === sid)) {
        setSession({ status: 'noLink' });
        return;
      }
      const l = links.find((x) => x.salonId === sid && x.role === 'customer') ?? links.find((x) => x.salonId === sid);
      clearJoin();
      if (l) return openLink(l);
    }
    const a = prefs.active;
    const remembered = a && links.find((l) => l.salonId === a.salonId && l.role === a.role);
    if (remembered) return openLink(remembered);
    if (links.length === 1) return openLink(links[0]);
    setSession({ status: links.length ? 'choose' : 'noLink' });
  } catch (e) {
    setSession({ status: 'noLink', error: (e as Error).message });
  }
}

export function clearJoin() {
  prefs.joinSlug = undefined;
  prefs.joinRef = undefined;
  prefs.joinKey = undefined;
  savePrefs();
  session = { ...session, joinSlug: undefined, joinRef: undefined };
}

export function chooseAnother() {
  stopListeners();
  prefs.active = undefined;
  savePrefs();
  db = emptyDB(db.ui.lang);
  setSession({ status: session.links.length ? 'choose' : 'noLink', role: undefined, salonId: undefined });
}

export async function signOutEverywhere() {
  prefs.active = undefined;
  savePrefs();
  await logout();
}

// ───────── listeners per role ─────────
let unsubs: Unsubscribe[] = [];
let pending = new Set<string>();
type StaffRow = { barberId: ID; commission: number; phone: string; email: string };
let raw = {
  barbers: [] as Barber[],
  staff: [] as StaffRow[],
  myBookings: [] as Booking[],
  busy: [] as { id: string; barberId: ID; start: string; minutes: number }[],
  myQueue: [] as QueueEntry[],
  queueSlots: [] as { id: string; joinedAt: string; status: QueueEntry['status'] }[],
};

function stopListeners() {
  unsubs.forEach((u) => u());
  unsubs = [];
  pending = new Set();
}

type Row = Record<string, unknown> & { id: string };

function compose() {
  const role = session.role;
  const byBarber = new Map(raw.staff.map((s) => [s.barberId, s]));
  const barbers = raw.barbers.map((b) => {
    const st = byBarber.get(b.id);
    return { ...b, phone: st?.phone ?? '', email: st?.email ?? '', commission: st?.commission ?? 0 };
  });
  let { bookings, queue } = db;
  if (role === 'customer') {
    const mine = new Set(raw.myBookings.map((b) => b.id));
    bookings = [
      ...raw.myBookings,
      ...raw.busy
        .filter((x) => !mine.has(x.id))
        .map((x): Booking => ({ id: x.id, salonId: db.salonId, customerId: '', barberId: x.barberId, serviceIds: [], start: x.start, minutes: x.minutes, status: 'booked', source: 'app', createdAt: x.start, _pseudo: true })),
    ];
    const mineQ = new Set(raw.myQueue.map((q) => q.id));
    queue = [
      ...raw.myQueue,
      ...raw.queueSlots.filter((x) => !mineQ.has(x.id)).map((x): QueueEntry => ({ id: x.id, salonId: db.salonId, name: '', serviceIds: [], joinedAt: x.joinedAt, status: x.status, _pseudo: true })),
    ];
  }
  db = { ...db, barbers, bookings, queue };
}

const staffRow = (r: Row): StaffRow => ({ barberId: r.id, commission: Number(r.commission) || 0, phone: (r.phone as string) ?? '', email: (r.email as string) ?? '' });

function startListeners(sid: ID, role: Role, who: { customerId?: ID; barberId?: ID }) {
  const { fs } = fb();
  const col = (name: string) => collection(fs, 'salons', sid, name);
  const since = (days: number) => addDays(startOfDay(new Date()), -days).toISOString();

  const watch = (key: string, ref: Query | DocumentReference, apply: (rows: Row[]) => void) => {
    pending.add(key);
    const onNext = (snap: QuerySnapshot | DocumentSnapshot) => {
      const rows: Row[] =
        'docs' in snap
          ? snap.docs.map((d) => ({ ...d.data(), id: d.id }) as Row)
          : snap.exists()
            ? [{ ...snap.data(), id: snap.id } as Row]
            : [];
      apply(rows);
      const wasPending = pending.delete(key);
      if (wasPending && pending.size === 0 && session.status === 'loading') onReady();
      else emit();
    };
    const onErr = (err: Error) => {
      console.warn('listen', key, err);
      if (session.status === 'loading' || (err as { code?: string }).code === 'permission-denied') {
        stopListeners();
        setSession({ status: session.links.length > 1 ? 'choose' : 'noLink', error: tr('', 'इस सैलून का एक्सेस नहीं मिला', 'No access to this salon') });
      }
    };
    unsubs.push('type' in ref && ref.type === 'document' ? onSnapshot(ref as DocumentReference, onNext, onErr) : onSnapshot(ref as Query, onNext, onErr));
  };
  const put = <K extends keyof DB>(k: K) => (rows: Row[]) => {
    db = { ...db, [k]: rows };
  };

  // Everyone in the salon
  watch('salon', doc(fs, 'salons', sid), (rows) => (db = { ...db, salons: rows as unknown as DB['salons'] }));
  watch('services', col('services'), put('services'));
  watch('combos', col('combos'), put('combos'));
  watch('offers', col('offers'), put('offers'));
  watch('templates', col('templates'), put('templates'));
  watch('barbers', col('barbers'), (rows) => {
    raw.barbers = rows as unknown as Barber[];
    compose();
  });
  const live: QueueEntry['status'][] = ['waiting', 'serving'];

  if (role === 'owner') {
    watch('staff', col('staff'), (rows) => {
      raw.staff = rows.map(staffRow);
      compose();
    });
    watch('customers', col('customers'), put('customers'));
    watch('walletTxns', query(col('walletTxns'), where('at', '>=', since(400))), put('walletTxns'));
    watch('bills', query(col('bills'), where('at', '>=', since(400))), put('bills'));
    watch('bookings', query(col('bookings'), where('start', '>=', since(60))), put('bookings'));
    watch('queue', query(col('queue'), where('status', 'in', live)), put('queue'));
    watch('messages', query(col('messages'), where('createdAt', '>=', since(45))), put('messages'));
    watch('referrals', col('referrals'), put('referrals'));
    watch('expenses', col('expenses'), put('expenses'));
    watch('ratings', col('ratings'), put('ratings'));
  } else if (role === 'staff') {
    const barberId = who.barberId!;
    watch('me', doc(fs, 'salons', sid, 'staff', barberId), (rows) => {
      raw.staff = rows.map(staffRow);
      compose();
    });
    watch('bookings', query(col('bookings'), where('barberId', '==', barberId)), put('bookings'));
    watch('bills', query(col('bills'), where('barberId', '==', barberId)), put('bills'));
    watch('queue', query(col('queue'), where('status', 'in', live)), put('queue'));
  } else {
    const cid = who.customerId!;
    const mine = (name: string, field = 'customerId') => query(col(name), where(field, '==', cid));
    watch('me', doc(fs, 'salons', sid, 'customers', cid), put('customers'));
    watch('bills', mine('bills'), put('bills'));
    watch('walletTxns', mine('walletTxns'), put('walletTxns'));
    watch('messages', mine('messages'), put('messages'));
    watch('referrals', mine('referrals', 'referrerId'), put('referrals'));
    watch('ratings', mine('ratings'), put('ratings'));
    watch('bookings', mine('bookings'), (rows) => {
      raw.myBookings = rows as unknown as Booking[];
      compose();
    });
    watch('busy', query(col('busy'), where('start', '>=', since(1))), (rows) => {
      raw.busy = rows as unknown as typeof raw.busy;
      compose();
    });
    watch('queue', mine('queue'), (rows) => {
      raw.myQueue = (rows as unknown as QueueEntry[]).filter((q) => live.includes(q.status));
      compose();
    });
    watch('queueSlots', query(col('queueSlots'), where('status', 'in', live)), (rows) => {
      raw.queueSlots = rows as unknown as typeof raw.queueSlots;
      compose();
    });
  }
}

async function openLink(l: Link) {
  stopListeners();
  prefs.active = { salonId: l.salonId, role: l.role };
  savePrefs();
  raw = { barbers: [], staff: [], myBookings: [], busy: [], myQueue: [], queueSlots: [] };
  db = emptyDB(db.ui.lang, l.salonId);
  setSession({ status: 'loading', role: l.role, salonId: l.salonId, error: undefined });
  const who: { customerId?: ID; barberId?: ID } = {};
  if (l.role !== 'owner') {
    try {
      const m = await getDoc(doc(fb().fs, 'salons', l.salonId, 'members', session.uid!));
      if (m.exists() && m.data().role === l.role) {
        who.customerId = m.data().customerId;
        who.barberId = m.data().barberId;
      }
    } catch {
      /* handled below */
    }
    if (!who.customerId && !who.barberId) {
      setSession({
        status: session.links.length > 1 ? 'choose' : 'noLink',
        error: l.role === 'staff' ? tr('', 'मालिक ने आपको स्टाफ़ से हटा दिया है', 'The owner has removed you from staff') : tr('', 'इस सैलून में आपका अकाउंट अब जुड़ा नहीं है', 'Your account is no longer linked to this salon'),
      });
      return;
    }
  }
  db = { ...db, ui: { lang: db.ui.lang, customerId: who.customerId, barberId: who.barberId } };
  startListeners(l.salonId, l.role, who);
}

export function openLinkById(id: string) {
  const l = session.links.find((x) => x.id === id);
  if (l) void openLink(l);
}

function onReady() {
  setSession({ status: 'ready' });
  if (session.role === 'owner') {
    // Daily jobs run on the owner's device: bonus expiry, birthday gifts,
    // referral rewards waiting on the monthly cap, "most taken with" add-ons,
    // and a personal-link key for every customer.
    mutate((d) => {
      housekeeping(d, new Date());
      for (const c of d.customers) if (!c.appKey && !c.deleted) c.appKey = secretKey();
      const s = d.salons[0];
      if (s) {
        const pop: Record<ID, ID[]> = {};
        for (const svc of d.services.filter((x) => !x.isAddon).map((x) => x.id).sort()) {
          const top = mostTakenWithFromBills(d, svc, 4);
          if (top.length) pop[svc] = top;
        }
        if (JSON.stringify(pop) !== JSON.stringify(s.popularAddons ?? {})) s.popularAddons = pop;
      }
    });
  }
}

// ───────── writes ─────────
type Op = { kind: 'set'; ref: DocumentReference; data: object } | { kind: 'del'; ref: DocumentReference };

const SIMPLE = ['services', 'combos', 'offers', 'walletTxns', 'bills', 'messages', 'referrals', 'expenses', 'ratings', 'templates'] as const;

function diff<T extends { id: string; _pseudo?: boolean }>(a: T[], b: T[], onSet: (n: T, o?: T) => void, onDel?: (o: T) => void) {
  const am = new Map(a.map((x) => [x.id, x]));
  const bm = new Map(b.map((x) => [x.id, x]));
  for (const [id, n] of bm) {
    if (n._pseudo) continue;
    const o = am.get(id);
    if (!o || JSON.stringify(o) !== JSON.stringify(n)) onSet(n, o);
  }
  if (onDel) for (const [id, o] of am) if (!bm.has(id) && !o._pseudo) onDel(o);
}

function opsFor(prev: DB, next: DB): Op[] {
  const { fs } = fb();
  const sid = next.salonId;
  const ops: Op[] = [];
  const set = (ref: DocumentReference, data: object) => ops.push({ kind: 'set', ref, data });
  const del = (ref: DocumentReference) => ops.push({ kind: 'del', ref });
  const P = (...p: string[]) => doc(fs, 'salons', sid, ...p);
  const salonName = next.salons[0]?.name ?? '';
  const isOwner = session.role === 'owner';

  for (const k of SIMPLE) {
    diff(prev[k] as { id: string }[], next[k] as { id: string }[], (n) => set(P(k, n.id), n), (o) => del(P(k, o.id)));
  }
  const ps = prev.salons[0];
  const ns = next.salons[0];
  if (ns && ps && JSON.stringify(ps) !== JSON.stringify(ns)) {
    ns._v = (ps._v ?? 0) + 1; // keep the local copy in step, so a quick second change is not stale
    set(doc(fs, 'salons', sid), ns);
  }

  diff(prev.customers, next.customers, (n, o) => {
    n._v = (o?._v ?? 0) + 1;
    set(P('customers', n.id), n);
    if (isOwner) {
      if (!o && n.referralCode) set(P('refCodes', n.referralCode), { customerId: n.id });
      if (n.appKey && n.appKey !== o?.appKey) set(P('keys', n.appKey), { customerId: n.id });
      if (o?.appKey && o.appKey !== n.appKey) del(P('keys', o.appKey));
    }
  });

  diff(prev.barbers, next.barbers, (n, o) => {
    const { phone, commission, email, ...pub } = n;
    set(P('barbers', n.id), pub);
    const mail = (email ?? '').trim().toLowerCase();
    const oldMail = (o?.email ?? '').trim().toLowerCase();
    set(P('staff', n.id), { commission, phone: phone ?? '', email: mail, name: n.name });
    if (mail) set(doc(fs, 'staffInvites', mail, 'salons', sid), { barberId: n.id, salonName });
    if (oldMail && oldMail !== mail) del(doc(fs, 'staffInvites', oldMail, 'salons', sid));
  });

  diff(prev.bookings, next.bookings, (n, o) => {
    set(P('bookings', n.id), n);
    if (n.status === 'booked') set(P('busy', n.id), { barberId: n.barberId, start: n.start, minutes: n.minutes, status: 'booked' });
    else if (o && o.status === 'booked') del(P('busy', n.id));
  });

  diff(prev.queue, next.queue, (n) => {
    set(P('queue', n.id), n);
    set(P('queueSlots', n.id), { joinedAt: n.joinedAt, status: n.status });
  });
  return ops;
}

async function commit(prev: DB, next: DB) {
  const { fs } = fb();
  const ops = opsFor(prev, next);
  for (let i = 0; i < ops.length; i += 450) {
    const b = writeBatch(fs);
    for (const op of ops.slice(i, i + 450)) {
      if (op.kind === 'set') b.set(op.ref, op.data);
      else b.delete(op.ref);
    }
    try {
      await b.commit();
    } catch (e) {
      const code = (e as { code?: string }).code ?? '';
      console.warn('commit failed', e);
      errorHandler(
        code === 'permission-denied'
          ? tr('', 'यह बदलाव सेव नहीं हुआ (अनुमति नहीं)। डेटा दोबारा लोड हो गया।', 'Not saved (no permission). The data has been reloaded.')
          : tr('', 'सेव नहीं हुआ। इंटरनेट जाँचकर दोबारा कोशिश करें।', 'Not saved. Please check your internet and try again.'),
      );
      return;
    }
  }
}

/** Apply a change with the business rules, show it at once, and save it. */
export function mutate<T>(fn: (d: DB) => T): T {
  const prev = db;
  const next = structuredClone(db);
  const out = fn(next);
  db = next;
  if (next.ui.lang !== prev.ui.lang) {
    prefs.lang = next.ui.lang;
    savePrefs();
  }
  emit();
  if (session.status === 'ready' && session.salonId === next.salonId) void commit(prev, next);
  return out;
}

// ───────── direct calls (before a salon is open) ─────────

export async function salonIdForSlug(slug: string): Promise<ID | undefined> {
  const s = await getDoc(doc(fb().fs, 'slugs', slug.toLowerCase()));
  return s.exists() ? (s.data().salonId as ID) : undefined;
}

export async function lookupSalon(slug: string) {
  const sid = await salonIdForSlug(slug);
  if (!sid) return undefined;
  const s = await getDoc(doc(fb().fs, 'salons', sid));
  if (!s.exists()) return undefined;
  const d = s.data();
  return { id: sid, name: d.name as string, city: d.city as string, address: d.address as string, logo: d.logo as string | undefined, color: d.color as string, walletPacks: d.walletPacks as { pay: number; get: number }[], friendDiscount: d.referral?.friendDiscount as number };
}

async function uniqueCode(sid: ID, name: string): Promise<string> {
  const base = (name.split(' ')[0] || 'SALON').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6) || 'SALON';
  for (let i = 0; i < 8; i++) {
    const code = `${base}${Math.floor(Math.random() * 90 + 10)}${i > 3 ? i : ''}`;
    const s = await getDoc(doc(fb().fs, 'salons', sid, 'refCodes', code));
    if (!s.exists()) return code;
  }
  return base + Date.now().toString().slice(-5);
}

/** Owner sign-up: creates the salon with the sample services, combos and messages. */
export async function registerSalon(input: { name: string; city: string; address: string; ownerName: string; phone: string }) {
  const { fs } = fb();
  const me = session.uid!;
  const base = slugify(`${input.name} ${input.city}`) || 'salon';
  let slug = base;
  for (let i = 0; i < 6; i++) {
    if (!(await getDoc(doc(fs, 'slugs', slug))).exists()) break;
    slug = `${base}-${Math.floor(Math.random() * 900 + 100)}`;
  }
  const sid = uid('sal');
  const lang = asLang(db.ui.lang);
  const salon = newSalon({
    id: sid,
    slug,
    name: input.name.trim(),
    city: input.city.trim(),
    address: input.address.trim(),
    ownerName: input.ownerName.trim(),
    ownerUid: me,
    ownerEmail: session.email ?? '',
    phone: input.phone,
    lang,
    now: new Date(),
  });
  const b = writeBatch(fs);
  b.set(doc(fs, 'salons', sid), salon);
  b.set(doc(fs, 'slugs', slug), { salonId: sid });
  for (const s of defaultServices(sid)) b.set(doc(fs, 'salons', sid, 'services', s.id), s);
  for (const c of defaultCombos(sid)) b.set(doc(fs, 'salons', sid, 'combos', c.id), c);
  for (const t of defaultTemplates(sid, lang)) b.set(doc(fs, 'salons', sid, 'templates', t.id), t);
  b.set(doc(fs, 'people', me, 'links', `${sid}_owner`), { salonId: sid, role: 'owner', salonName: salon.name });
  await b.commit();
  const link: Link = { id: `${sid}_owner`, salonId: sid, role: 'owner', salonName: salon.name };
  session = { ...session, links: [...session.links, link] };
  await openLink(link);
}

export class AlreadyCustomer extends Error {}

/** A new customer signs up at a salon (from its QR code / link) with their mobile number. */
export async function joinSalon(sid: ID, input: { name: string; phone: string; gender: Customer['gender']; birthday?: string; consent: boolean; refCode?: string }) {
  const { fs } = fb();
  const me = session.uid!;
  const phone = cleanPhone(input.phone);
  if (!/^[6-9]\d{9}$/.test(phone)) throw new Error(tr('', '10 अंकों का सही मोबाइल नंबर डालें', 'Please enter a valid 10-digit mobile number'));
  const cid = '+91' + phone;
  const salonSnap = await getDoc(doc(fs, 'salons', sid));
  if (!salonSnap.exists()) throw new Error('Salon not found');
  const salonName = salonSnap.data().name as string;
  const now = new Date().toISOString();
  let referredBy: ID | undefined;
  if (input.refCode) {
    const r = await getDoc(doc(fs, 'salons', sid, 'refCodes', input.refCode.trim().toUpperCase()));
    const rid = r.exists() ? (r.data().customerId as ID) : undefined;
    if (rid && rid !== cid) referredBy = rid;
  }
  const code = await uniqueCode(sid, input.name);
  const appKey = secretKey();
  const c: Customer = {
    id: cid,
    _v: 1,
    salonId: sid,
    name: input.name.trim() || 'Customer',
    phone,
    gender: input.gender,
    birthday: input.birthday,
    createdAt: now,
    consentWhatsApp: input.consent,
    reminderChannel: input.consent ? 'both' : 'app',
    remindersPaused: false,
    referralCode: code,
    referredBy,
    notes: '',
    photoConsent: false,
    wallet: { paid: 0, lots: [] },
    reminder: { unanswered: 0 },
    appKey,
    selfUid: me,
  };
  const b = writeBatch(fs);
  b.set(doc(fs, 'salons', sid, 'customers', cid), c);
  b.set(doc(fs, 'salons', sid, 'members', me), { uid: me, role: 'customer', customerId: cid, email: session.email, name: session.name, at: now });
  b.set(doc(fs, 'salons', sid, 'keys', appKey), { customerId: cid });
  b.set(doc(fs, 'salons', sid, 'refCodes', code), { customerId: cid });
  if (referredBy) {
    b.set(doc(fs, 'salons', sid, 'referrals', `${referredBy}_${cid}`), {
      id: `${referredBy}_${cid}`,
      salonId: sid,
      referrerId: referredBy,
      friendName: c.name,
      friendPhone: phone,
      friendCustomerId: cid,
      createdAt: now,
      status: 'invited',
    });
  }
  const tpl = await getDoc(doc(fs, 'salons', sid, 'templates', 'tpl_welcome'));
  const t = tpl.exists() ? (tpl.data() as Template) : undefined;
  if (t?.active) {
    const pack = (salonSnap.data().walletPacks ?? [])[0];
    const slug = salonSnap.data().slug as string;
    const link = `${location.href.split('#')[0]}#/c/home?salon=${slug}&key=${appKey}`;
    const text = t.text
      .replace('{name}', c.name.split(' ')[0])
      .replace(/\{salon\}/g, salonName)
      .replace('{packPay}', pack ? String(pack.pay) : '')
      .replace('{packGet}', pack ? String(pack.get) : '')
      .replace('{link}', link);
    const m: Message = { id: uid('msg'), salonId: sid, customerId: cid, toName: c.name, toPhone: phone, kind: 'welcome', channel: 'whatsapp', text: text + stopLine(asLang(salonSnap.data().defaultLang)), createdAt: now, status: 'queued' };
    b.set(doc(fs, 'salons', sid, 'messages', m.id), m);
  }
  b.set(doc(fs, 'people', me, 'links', `${sid}_customer`), { salonId: sid, role: 'customer', salonName });
  try {
    await b.commit();
  } catch (e) {
    if ((e as { code?: string }).code === 'permission-denied') throw new AlreadyCustomer();
    throw e;
  }
  clearJoin();
  const link: Link = { id: `${sid}_customer`, salonId: sid, role: 'customer', salonName };
  session = { ...session, links: [...session.links.filter((l) => l.id !== link.id), link] };
  await openLink(link);
}

/** Customer leaves the salon: their name is removed and this account is unlinked (bills stay with the salon). */
export async function leaveSalonAsCustomer() {
  const { fs } = fb();
  const me = session.uid!;
  const sid = session.salonId!;
  const cid = db.ui.customerId!;
  const c = db.customers.find((x) => x.id === cid);
  if (c) {
    const b1 = writeBatch(fs);
    b1.set(doc(fs, 'salons', sid, 'customers', cid), { ...c, deleted: true, name: 'Deleted user', consentWhatsApp: false, photoConsent: false, _v: (c._v ?? 0) + 1 });
    b1.delete(doc(fs, 'salons', sid, 'photos', cid));
    await b1.commit();
  }
  const b2 = writeBatch(fs);
  b2.delete(doc(fs, 'people', me, 'links', `${sid}_customer`));
  b2.delete(doc(fs, 'salons', sid, 'members', me));
  await b2.commit();
  session = { ...session, links: session.links.filter((l) => !(l.salonId === sid && l.role === 'customer')) };
  chooseAnother();
}

/** Owner: unlink every account from a customer and give them a new personal link. */
export async function resetCustomerAccess(customerId: ID) {
  const { fs } = fb();
  const sid = db.salonId;
  const ms = await getDocs(query(collection(fs, 'salons', sid, 'members'), where('customerId', '==', customerId)));
  const b = writeBatch(fs);
  ms.docs.forEach((m) => b.delete(m.ref));
  await b.commit();
  mutate((d) => {
    const c = d.customers.find((x) => x.id === customerId);
    if (c) c.appKey = secretKey();
  });
  return ms.size;
}

// Haircut photos live in their own documents so the owner's customer list stays light.
export async function getPhoto(customerId: ID): Promise<string | undefined> {
  const s = await getDoc(doc(fb().fs, 'salons', db.salonId, 'photos', customerId));
  return s.exists() ? (s.data().data as string) : undefined;
}
export async function setPhoto(customerId: ID, data: string | null) {
  const ref = doc(fb().fs, 'salons', db.salonId, 'photos', customerId);
  const b = writeBatch(fb().fs);
  if (data) b.set(ref, { data, at: new Date().toISOString() });
  else b.delete(ref);
  await b.commit();
}

/** The customer's personal link (opens their own page after Google login). */
export function personalLink(appKey: string | undefined): string {
  const s = db.salons[0];
  const base = location.href.split('#')[0];
  return `${base}#/c/home?salon=${s?.slug ?? ''}${appKey ? `&key=${appKey}` : ''}`;
}
