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
import { cleanPhone, uid } from './util';
import { defaultCombos, defaultServices, defaultTemplates, newSalon, slugify } from './defaults';
import { stopLine } from './templates';
import { asLang, tr } from './i18n';

// ───────────────────────── How data flows ─────────────────────────
// Firestore is the source of truth. After login we look up which salons this
// phone number belongs to (people/{phone}/links), then listen only to the
// documents that role may read (the security rules enforce the same limits).
// Screens read one in-memory `DB`. A change is made with mutate(): the
// business rules in actions.ts run on a copy, and the documents that changed
// are written back to Firestore in a batch.

// ───────── this phone's preferences ─────────
interface Prefs {
  lang?: Lang;
  active?: { salonId: ID; role: Role };
  joinSlug?: string;
  joinRef?: string;
}
const PREFS_KEY = 'baarbaar-prefs';
let prefs: Prefs = (() => {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') as Prefs;
    // Hinglish was removed: anyone who had it chooses Hindi or English again.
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
// A salon's link (…?salon=kings-cut-indore&ref=RAHUL11) remembers which salon to join.
{
  const slug = location.href.match(/[?&]salon=([a-z0-9-]+)/i)?.[1];
  const ref = location.href.match(/[?&]ref=([a-z0-9]+)/i)?.[1];
  if (slug) prefs.joinSlug = slug.toLowerCase();
  if (ref) prefs.joinRef = ref.toUpperCase();
  if (slug || ref) savePrefs();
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
  phone?: string; // '+91XXXXXXXXXX'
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
    if (!user || !user.phoneNumber) {
      db = emptyDB(db.ui.lang);
      setSession({ status: 'signedOut', phone: undefined, links: [], role: undefined, salonId: undefined, error: undefined });
      return;
    }
    setSession({ status: 'loadingLinks', phone: user.phoneNumber });
    void refreshLinks();
  });
}

export async function refreshLinks() {
  const { fs } = fb();
  const phone = session.phone;
  if (!phone) return;
  try {
    const snap = await getDocs(collection(fs, 'people', phone, 'links'));
    const links: Link[] = snap.docs.map((d) => ({ id: d.id, salonId: d.data().salonId, role: d.data().role, salonName: d.data().salonName }));
    session = { ...session, links };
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

export function startJoin() {
  stopListeners();
  db = emptyDB(db.ui.lang);
  setSession({ status: 'noLink', role: undefined, salonId: undefined });
}

export async function signOutEverywhere() {
  prefs.active = undefined;
  savePrefs();
  await logout();
}

// ───────── listeners per role ─────────
let unsubs: Unsubscribe[] = [];
let pending = new Set<string>();
let raw = {
  barbers: [] as Barber[],
  staff: [] as { id: string; barberId: ID; commission: number; phone: string }[],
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
    return { ...b, phone: st?.phone ?? '', commission: st?.commission ?? 0 };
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

function startListeners(sid: ID, role: Role, phone: string, barberId?: ID) {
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
        setSession({ status: session.links.length > 1 ? 'choose' : 'noLink', error: tr('Is salon ka access nahi mila', 'इस सैलून का एक्सेस नहीं मिला', 'No access to this salon') });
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
      raw.staff = rows.map((r) => ({ id: r.id, barberId: r.barberId as ID, commission: Number(r.commission) || 0, phone: cleanPhone(r.id) }));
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
    watch('me', doc(fs, 'salons', sid, 'staff', phone), (rows) => {
      raw.staff = rows.map((r) => ({ id: r.id, barberId: r.barberId as ID, commission: Number(r.commission) || 0, phone: cleanPhone(r.id) }));
      compose();
    });
    watch('bookings', query(col('bookings'), where('barberId', '==', barberId)), put('bookings'));
    watch('bills', query(col('bills'), where('barberId', '==', barberId)), put('bills'));
    watch('queue', query(col('queue'), where('status', 'in', live)), put('queue'));
  } else {
    const mine = (name: string, field = 'customerId') => query(col(name), where(field, '==', phone));
    watch('me', doc(fs, 'salons', sid, 'customers', phone), put('customers'));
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
  const phone = session.phone!;
  let barberId: ID | undefined;
  if (l.role === 'staff') {
    try {
      const st = await getDoc(doc(fb().fs, 'salons', l.salonId, 'staff', phone));
      barberId = st.exists() && st.data().active !== false ? (st.data().barberId as ID) : undefined;
    } catch {
      barberId = undefined;
    }
    if (!barberId) {
      setSession({ status: session.links.length > 1 ? 'choose' : 'noLink', error: tr('Owner ne aapko staff se hata diya hai', 'मालिक ने आपको स्टाफ़ से हटा दिया है', 'The owner has removed you from staff') });
      return;
    }
  }
  db = { ...db, ui: { lang: db.ui.lang, customerId: l.role === 'customer' ? phone : undefined, barberId } };
  startListeners(l.salonId, l.role, phone, barberId);
}

export function openLinkById(id: string) {
  const l = session.links.find((x) => x.id === id);
  if (l) void openLink(l);
}

function onReady() {
  setSession({ status: 'ready' });
  if (session.role === 'owner') {
    // Daily jobs run on the owner's phone: bonus expiry, birthday gifts,
    // referral rewards waiting on the monthly cap, "most taken with" add-ons.
    mutate((d) => {
      housekeeping(d, new Date());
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
    if (!o) {
      if (n.referralCode) set(P('refCodes', n.referralCode), { customerId: n.id });
      set(doc(fs, 'people', n.id, 'links', `${sid}_customer`), { salonId: sid, role: 'customer', salonName });
    }
  });

  diff(prev.barbers, next.barbers, (n, o) => {
    const { phone, commission, ...pub } = n;
    set(P('barbers', n.id), pub);
    const key = phone ? '+91' + cleanPhone(phone) : '';
    const oldKey = o?.phone ? '+91' + cleanPhone(o.phone) : '';
    if (key) {
      set(P('staff', key), { barberId: n.id, commission, active: n.active, name: n.name });
      set(doc(fs, 'people', key, 'links', `${sid}_staff`), { salonId: sid, role: 'staff', salonName });
    }
    if (oldKey && oldKey !== key) {
      del(P('staff', oldKey));
      del(doc(fs, 'people', oldKey, 'links', `${sid}_staff`));
    }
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
          ? tr('Yeh badlav save nahi hua (permission nahi). Data dobara load ho gaya.', 'यह बदलाव सेव नहीं हुआ (अनुमति नहीं)। डेटा दोबारा लोड हो गया।', 'Not saved (no permission). Data reloaded.')
          : tr('Save nahi hua. Internet check karke dobara try karein', 'सेव नहीं हुआ, इंटरनेट जाँचकर दोबारा करें', 'Not saved. Please check your internet and try again.'),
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
export async function registerSalon(input: { name: string; city: string; address: string; ownerName: string }) {
  const { fs } = fb();
  const me = session.phone!;
  const base = slugify(`${input.name} ${input.city}`) || 'salon';
  let slug = base;
  for (let i = 0; i < 6; i++) {
    if (!(await getDoc(doc(fs, 'slugs', slug))).exists()) break;
    slug = `${base}-${Math.floor(Math.random() * 900 + 100)}`;
  }
  const sid = uid('sal');
  const lang = asLang(db.ui.lang);
  const salon = newSalon({ id: sid, slug, name: input.name.trim(), city: input.city.trim(), address: input.address.trim(), ownerName: input.ownerName.trim(), ownerPhone: me, lang, now: new Date() });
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

/** Customer sign-up at a salon (opened from the salon's link or code). */
export async function joinSalon(sid: ID, input: { name: string; gender: Customer['gender']; birthday?: string; consent: boolean; refCode?: string }) {
  const { fs } = fb();
  const me = session.phone!;
  const salonSnap = await getDoc(doc(fs, 'salons', sid));
  if (!salonSnap.exists()) throw new Error('Salon not found');
  const salonName = salonSnap.data().name as string;
  const ref = doc(fs, 'salons', sid, 'customers', me);
  const existing = await getDoc(ref);
  const b = writeBatch(fs);
  const now = new Date().toISOString();
  if (existing.exists()) {
    const c = existing.data() as Customer;
    b.set(ref, { ...c, name: input.name.trim() || c.name, deleted: false, _v: (c._v ?? 0) + 1 });
  } else {
    let referredBy: ID | undefined;
    if (input.refCode) {
      const r = await getDoc(doc(fs, 'salons', sid, 'refCodes', input.refCode.trim().toUpperCase()));
      const rid = r.exists() ? (r.data().customerId as ID) : undefined;
      if (rid && rid !== me) referredBy = rid;
    }
    const code = await uniqueCode(sid, input.name);
    const c: Customer = {
      id: me,
      _v: 1,
      salonId: sid,
      name: input.name.trim() || 'Customer',
      phone: cleanPhone(me),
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
    };
    b.set(ref, c);
    b.set(doc(fs, 'salons', sid, 'refCodes', code), { customerId: me });
    if (referredBy) {
      b.set(doc(fs, 'salons', sid, 'referrals', `${referredBy}_${me}`), {
        id: `${referredBy}_${me}`,
        salonId: sid,
        referrerId: referredBy,
        friendName: c.name,
        friendPhone: c.phone,
        friendCustomerId: me,
        createdAt: now,
        status: 'invited',
      });
    }
    const tpl = await getDoc(doc(fs, 'salons', sid, 'templates', 'tpl_welcome'));
    const t = tpl.exists() ? (tpl.data() as Template) : undefined;
    if (t?.active) {
      const pack = (salonSnap.data().walletPacks ?? [])[0];
      const text = t.text
        .replace('{name}', c.name.split(' ')[0])
        .replace(/\{salon\}/g, salonName)
        .replace('{packPay}', pack ? String(pack.pay) : '')
        .replace('{packGet}', pack ? String(pack.get) : '')
        .replace('{link}', location.href.split('#')[0]);
      const m: Message = { id: uid('msg'), salonId: sid, customerId: me, toName: c.name, toPhone: c.phone, kind: 'welcome', channel: 'whatsapp', text: text + stopLine(asLang(salonSnap.data().defaultLang)), createdAt: now, status: 'queued' };
      b.set(doc(fs, 'salons', sid, 'messages', m.id), m);
    }
  }
  b.set(doc(fs, 'people', me, 'links', `${sid}_customer`), { salonId: sid, role: 'customer', salonName });
  await b.commit();
  clearJoin();
  const link: Link = { id: `${sid}_customer`, salonId: sid, role: 'customer', salonName };
  session = { ...session, links: [...session.links.filter((l) => l.id !== link.id), link] };
  await openLink(link);
}

/** Removes this salon from the customer's list (their bills stay with the salon). */
export async function leaveSalonAsCustomer() {
  const { fs } = fb();
  const me = session.phone!;
  const sid = session.salonId!;
  const c = db.customers.find((x) => x.id === me);
  const b = writeBatch(fs);
  if (c) b.set(doc(fs, 'salons', sid, 'customers', me), { ...c, deleted: true, name: 'Deleted user', consentWhatsApp: false, photoConsent: false, _v: (c._v ?? 0) + 1 });
  b.delete(doc(fs, 'salons', sid, 'photos', me));
  b.delete(doc(fs, 'people', me, 'links', `${sid}_customer`));
  await b.commit();
  session = { ...session, links: session.links.filter((l) => !(l.salonId === sid && l.role === 'customer')) };
  chooseAnother();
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
