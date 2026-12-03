import type {
  Bill,
  BillItem,
  Booking,
  Customer,
  DB,
  Discount,
  Gender,
  ID,
  Message,
  PayMode,
  QueueEntry,
  Referral,
  Role,
  Template,
  WalletTxnType,
} from './types';
import {
  activeOffers,
  appLink,
  barberMap,
  barbersOf,
  billsOf,
  customerBills,
  customersOf,
  findCustomerByPhone,
  freeSlots,
  getCustomer,
  happyHourAt,
  happyHourToday,
  isBirthdayToday,
  isPresent,
  nextDue,
  nextFreeSlot,
  referralDiscountFor,
  salonOf,
  serviceMap,
  serviceMinutes,
  templateByKey,
  upcomingBooking,
  walletBalance,
  type DueInfo,
} from './selectors';
import { addDays, addMonths, dayKey, daysBetween, fmtDate, fmtDay, fmtTime, fyLabel, num, pad, startOfDay } from './format';
import { cleanPhone, fill, secretKey, sum, uid } from './util';
import { stopLine } from './templates';
import { asLang, tr, trIn } from './i18n';

/** Language of the salon's WhatsApp messages. */
const ml = (d: DB) => asLang(salonOf(d)?.defaultLang);

export class RuleError extends Error {}

// ───────────────────────── Messages (WhatsApp outbox) ─────────────────────────

export function pushMessage(
  d: DB,
  m: Pick<Message, 'toName' | 'toPhone' | 'kind' | 'text'> & Partial<Message>,
  at: Date,
): Message {
  const isCustomer = m.kind !== 'summary';
  const msg: Message = {
    id: uid('msg'),
    salonId: d.salonId,
    channel: 'whatsapp',
    status: 'queued',
    createdAt: at.toISOString(),
    ...m,
    text: isCustomer && !m.text.includes('STOP') ? m.text + stopLine(ml(d)) : m.text,
  };
  d.messages.push(msg);
  return msg;
}

function sysText(d: DB, key: string, vars: Record<string, string | number | undefined>): string | null {
  const t = templateByKey(d, key);
  if (!t || !t.active) return null;
  return fill(t.text, vars);
}

// ───────────────────────── Wallet (closed wallet rules) ─────────────────────────
// • Works only at this salon. No cash-out, no transfer.
// • Paid money never expires; bonus may expire (owner setting) with a 7-day warning.
// • Every change is logged with who / when / why. Balance can never go below zero.

interface WalletOpts {
  type: WalletTxnType;
  byRole: Role | 'system';
  byName: string;
  reason: string;
  at: Date;
  billId?: ID;
  payMode?: PayMode;
}

export function walletCredit(d: DB, c: Customer, paid: number, bonus: number, o: WalletOpts) {
  if (paid < 0 || bonus < 0) throw new RuleError(tr('', 'राशि नेगेटिव नहीं हो सकती', 'Amount cannot be negative'));
  if (!o.reason.trim()) throw new RuleError(tr('', 'कारण लिखना ज़रूरी है', 'A reason is required'));
  const s = salonOf(d);
  c.wallet.paid += paid;
  if (bonus > 0) {
    c.wallet.lots.push({
      id: uid('lot'),
      amount: bonus,
      remaining: bonus,
      createdAt: o.at.toISOString(),
      expiresAt: s.bonusExpiry.enabled ? addMonths(o.at, s.bonusExpiry.months).toISOString() : undefined,
      source: o.type,
    });
  }
  d.walletTxns.push({
    id: uid('wtx'),
    salonId: d.salonId,
    customerId: c.id,
    at: o.at.toISOString(),
    type: o.type,
    paid,
    bonus,
    byRole: o.byRole,
    byName: o.byName,
    reason: o.reason,
    billId: o.billId,
    payMode: o.payMode,
  });
}

/** Spend from wallet: bonus that expires soonest goes first, then paid money. */
export function walletDebit(d: DB, c: Customer, amount: number, o: WalletOpts): { paid: number; bonus: number } {
  amount = Math.round(amount);
  if (amount <= 0) return { paid: 0, bonus: 0 };
  const bal = walletBalance(c);
  if (amount > bal.total) throw new RuleError(tr('', 'वॉलेट बैलेंस कम है', 'Not enough wallet balance'));
  let left = amount;
  let usedBonus = 0;
  const lots = c.wallet.lots
    .filter((l) => l.remaining > 0)
    .sort((a, b) => (a.expiresAt ?? '9999').localeCompare(b.expiresAt ?? '9999'));
  for (const l of lots) {
    if (!left) break;
    const take = Math.min(l.remaining, left);
    l.remaining -= take;
    left -= take;
    usedBonus += take;
  }
  const usedPaid = left;
  c.wallet.paid -= usedPaid;
  if (c.wallet.paid < 0) throw new RuleError(tr('', 'वॉलेट शून्य से नीचे नहीं जा सकता', 'Wallet cannot go below zero'));
  d.walletTxns.push({
    id: uid('wtx'),
    salonId: d.salonId,
    customerId: c.id,
    at: o.at.toISOString(),
    type: o.type,
    paid: -usedPaid,
    bonus: -usedBonus,
    byRole: o.byRole,
    byName: o.byName,
    reason: o.reason,
    billId: o.billId,
  });
  return { paid: usedPaid, bonus: usedBonus };
}

export function expireBonuses(d: DB, now: Date): number {
  let n = 0;
  for (const c of d.customers) {
    for (const l of c.wallet.lots) {
      if (l.remaining > 0 && l.expiresAt && new Date(l.expiresAt).getTime() <= now.getTime()) {
        d.walletTxns.push({
          id: uid('wtx'),
          salonId: c.salonId,
          customerId: c.id,
          at: l.expiresAt,
          type: 'expiry',
          paid: 0,
          bonus: -l.remaining,
          byRole: 'system',
          byName: 'System',
          reason: tr('', `बोनस ख़त्म (${fmtDate(l.createdAt)} का बोनस)`, `Bonus expired (from ${fmtDate(l.createdAt)})`),
        });
        l.remaining = 0;
        n++;
      }
    }
  }
  return n;
}

export function topUp(
  d: DB,
  customerId: ID,
  pay: number,
  get: number,
  o: { byRole: Role; byName: string; payMode: PayMode; at: Date; silent?: boolean },
) {
  const c = getCustomer(d, customerId);
  if (!c) throw new RuleError('Customer not found');
  if (pay <= 0 || get < pay) throw new RuleError(tr('', 'पैक सही नहीं है', 'Invalid pack'));
  const bonus = get - pay;
  walletCredit(d, c, pay, bonus, {
    type: 'topup',
    byRole: o.byRole,
    byName: o.byName,
    reason: tr('', `टॉप-अप: ₹${num(pay)} दिए, ₹${num(get)} मिले (${o.payMode.toUpperCase()})`, `Top-up: paid ₹${num(pay)}, got ₹${num(get)} (${o.payMode.toUpperCase()})`),
    at: o.at,
    payMode: o.payMode,
  });
  if (!o.silent) {
    const s = salonOf(d);
    const text = sysText(d, 'topup', {
      paid: num(pay),
      salon: s.name,
      bonusLine: bonus ? ` + ₹${num(bonus)} bonus` : '',
      balance: num(walletBalance(c).total),
    });
    if (text) pushMessage(d, { toName: c.name, toPhone: c.phone, kind: 'topup', text, customerId: c.id }, o.at);
  }
}

/** Owner only, reason required. Credits the wallet (paid money). */
export function refundToWallet(d: DB, customerId: ID, amount: number, reason: string, byName: string, at: Date) {
  const c = getCustomer(d, customerId);
  if (!c) throw new RuleError('Customer not found');
  if (amount <= 0) throw new RuleError(tr('', 'राशि 0 से ज़्यादा होनी चाहिए', 'Amount must be more than 0'));
  if (!reason.trim()) throw new RuleError(tr('', 'कारण लिखना ज़रूरी है', 'A reason is required'));
  walletCredit(d, c, Math.round(amount), 0, { type: 'refund', byRole: 'owner', byName, reason, at });
}

/** Owner only, reason required. Never below zero. */
export function adjustWallet(d: DB, customerId: ID, amount: number, reason: string, byName: string, at: Date) {
  const c = getCustomer(d, customerId);
  if (!c) throw new RuleError('Customer not found');
  if (!reason.trim()) throw new RuleError(tr('', 'कारण लिखना ज़रूरी है', 'A reason is required'));
  if (amount > walletBalance(c).total) throw new RuleError(tr('', 'वॉलेट शून्य से नीचे नहीं जा सकता', 'Wallet cannot go below zero'));
  walletDebit(d, c, amount, { type: 'adjust', byRole: 'owner', byName, reason, at });
}

// ───────────────────────── Customers & referrals ─────────────────────────

function makeReferralCode(d: DB, name: string): string {
  const base = (name.split(' ')[0] || 'SALON').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6) || 'SALON';
  const used = new Set(d.customers.map((c) => c.referralCode));
  for (let i = 11; i < 999; i++) {
    const code = `${base}${i}`;
    if (!used.has(code)) return code;
  }
  return base + Date.now().toString().slice(-4);
}

export function findByReferralCode(d: DB, code: string): Customer | undefined {
  const k = code.trim().toUpperCase();
  return k ? customersOf(d).find((c) => c.referralCode === k) : undefined;
}

export function createCustomer(
  d: DB,
  input: {
    name: string;
    phone: string;
    gender?: Gender;
    birthday?: string;
    consent: boolean;
    refCode?: string;
    referrerId?: ID;
    at: Date;
    silent?: boolean;
    createdAt?: Date;
  },
): Customer {
  const phone = cleanPhone(input.phone);
  if (phone.length !== 10) throw new RuleError(tr('', '10 अंकों का मोबाइल नंबर डालें', 'Enter a 10-digit mobile number'));
  const existing = findCustomerByPhone(d, phone);
  if (existing) return existing;
  const name = input.name.trim() || 'Customer';
  let referredBy: ID | undefined = input.referrerId && input.referrerId !== '+91' + phone ? input.referrerId : undefined;
  if (input.refCode) {
    const ref = findByReferralCode(d, input.refCode);
    // No self-referral; one reward per new mobile number (this number is new here).
    if (ref && ref.phone !== phone) referredBy = ref.id;
  }
  const c: Customer = {
    id: '+91' + phone,
    salonId: d.salonId,
    name,
    phone,
    gender: input.gender ?? 'M',
    birthday: input.birthday,
    createdAt: (input.createdAt ?? input.at).toISOString(),
    consentWhatsApp: input.consent,
    reminderChannel: input.consent ? 'both' : 'app',
    remindersPaused: false,
    referralCode: '',
    referredBy,
    notes: '',
    photoConsent: false,
    wallet: { paid: 0, lots: [] },
    reminder: { unanswered: 0 },
    appKey: secretKey(),
  };
  c.referralCode = makeReferralCode(d, name);
  d.customers.push(c);

  if (referredBy) {
    const inv = d.referrals.find((r) => r.salonId === d.salonId && r.friendPhone === phone && r.referrerId === referredBy);
    if (inv) {
      inv.friendCustomerId = c.id;
      inv.friendName = name;
    } else {
      d.referrals.push({
        id: `${referredBy}_${c.id}`,
        salonId: d.salonId,
        referrerId: referredBy,
        friendName: name,
        friendPhone: phone,
        friendCustomerId: c.id,
        createdAt: input.at.toISOString(),
        status: 'invited',
      });
    }
  }

  if (!input.silent) {
    const s = salonOf(d);
    const pack = s.walletPacks[0];
    const text = sysText(d, 'welcome', {
      name: name.split(' ')[0],
      salon: s.name,
      packPay: pack ? num(pack.pay) : '',
      packGet: pack ? num(pack.get) : '',
      link: appLink(d, `/c/home?key=${c.appKey}`),
    });
    if (text) pushMessage(d, { toName: name, toPhone: phone, kind: 'welcome', text, customerId: c.id }, input.at);
  }
  return c;
}

export function inviteFriend(d: DB, referrerId: ID, friendName: string, friendPhone: string, at: Date): Referral {
  const referrer = getCustomer(d, referrerId);
  const phone = cleanPhone(friendPhone);
  if (!referrer) throw new RuleError('Customer not found');
  if (phone.length !== 10) throw new RuleError(tr('', '10 अंकों का मोबाइल नंबर डालें', 'Enter a 10-digit mobile number'));
  if (phone === referrer.phone) throw new RuleError(tr('', 'आप ख़ुद को रेफ़र नहीं कर सकते', 'You cannot refer yourself'));
  if (findCustomerByPhone(d, phone)) throw new RuleError(tr('', 'यह नंबर पहले से सैलून का ग्राहक है', 'This number is already a customer here'));
  if (d.referrals.some((r) => r.salonId === d.salonId && r.friendPhone === phone && r.referrerId === referrerId)) throw new RuleError(tr('', 'इस नंबर को पहले ही इनवाइट किया जा चुका है', 'You have already invited this number'));
  const r: Referral = {
    id: `${referrerId}_+91${phone}`,
    salonId: d.salonId,
    referrerId,
    friendName: friendName.trim() || 'Friend',
    friendPhone: phone,
    friendCustomerId: '+91' + phone,
    createdAt: at.toISOString(),
    status: 'invited',
  };
  d.referrals.push(r);
  return r;
}

function rewardsThisMonth(d: DB, referrerId: ID, at: Date) {
  const m = at.getMonth();
  const y = at.getFullYear();
  return d.referrals.filter((r) => {
    if (r.referrerId !== referrerId || r.status !== 'rewarded' || !r.rewardedAt) return false;
    const x = new Date(r.rewardedAt);
    return x.getMonth() === m && x.getFullYear() === y;
  }).length;
}

/** Reward only after the friend's first paid visit; one per new number; no self-referral; monthly cap. */
function rewardReferral(d: DB, friend: Customer, at: Date, silent?: boolean) {
  const s = salonOf(d);
  const referrer = getCustomer(d, friend.referredBy);
  if (!referrer || referrer.id === friend.id || referrer.phone === friend.phone) return;
  if (d.referrals.some((r) => r.salonId === d.salonId && r.friendPhone === friend.phone && r.status === 'rewarded')) return;
  let ref =
    d.referrals.find((r) => r.salonId === d.salonId && r.referrerId === referrer.id && (r.friendCustomerId === friend.id || r.friendPhone === friend.phone)) ??
    d.referrals.find((r) => r.salonId === d.salonId && (r.friendCustomerId === friend.id || r.friendPhone === friend.phone));
  if (!ref) {
    ref = {
      id: `${referrer.id}_${friend.id}`,
      salonId: d.salonId,
      referrerId: referrer.id,
      friendName: friend.name,
      friendPhone: friend.phone,
      friendCustomerId: friend.id,
      createdAt: at.toISOString(),
      status: 'invited',
    };
    d.referrals.push(ref);
  }
  if (rewardsThisMonth(d, referrer.id, at) >= s.referral.monthlyLimit) {
    ref.status = 'visited';
    ref.note = tr('', 'इस महीने की सीमा पूरी, अगले महीने मिलेगा', 'Monthly limit reached, so the reward will be added next month');
    return;
  }
  grantReferral(d, ref, referrer, at, silent);
}

function grantReferral(d: DB, ref: Referral, referrer: Customer, at: Date, silent?: boolean) {
  const s = salonOf(d);
  walletCredit(d, referrer, 0, s.referral.reward, {
    type: 'referral',
    byRole: 'system',
    byName: 'System',
    reason: tr('', `रेफ़रल: ${ref.friendName} की पहली पेड विज़िट`, `Referral: ${ref.friendName}'s first paid visit`),
    at,
  });
  ref.status = 'rewarded';
  ref.rewardedAt = at.toISOString();
  ref.note = undefined;
  if (!silent) {
    const text = sysText(d, 'referral', {
      friend: ref.friendName.split(' ')[0],
      reward: num(s.referral.reward),
      balance: num(walletBalance(referrer).total),
    });
    if (text) pushMessage(d, { toName: referrer.name, toPhone: referrer.phone, kind: 'referral', text, customerId: referrer.id }, at);
  }
}

/** Pending "visited" referrals get paid when the monthly cap frees up. */
export function settlePendingReferrals(d: DB, now: Date): number {
  const s = salonOf(d);
  let n = 0;
  for (const ref of d.referrals.filter((r) => r.salonId === d.salonId && r.status === 'visited')) {
    const referrer = getCustomer(d, ref.referrerId);
    if (!referrer) continue;
    if (rewardsThisMonth(d, referrer.id, now) >= s.referral.monthlyLimit) continue;
    grantReferral(d, ref, referrer, now);
    n++;
  }
  return n;
}

// ───────────────────────── Billing ─────────────────────────

export interface BillDraft {
  customerId: ID;
  barberId: ID;
  items: BillItem[];
  useHappyHour: boolean;
  offerId?: ID;
  manualDiscount: number;
  useReferral: boolean;
  walletUse: number;
  payMode: 'cash' | 'upi' | 'card' | 'split';
  split?: { cash: number; upi: number; card: number };
  bookingId?: ID;
  queueId?: ID;
}

export interface Pricing {
  subtotal: number;
  discounts: Discount[];
  afterDiscount: number;
  gst?: Bill['gst'];
  total: number;
  walletMax: number;
  walletUse: number;
  rest: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export function priceBill(d: DB, draft: BillDraft, at: Date): Pricing {
  const s = salonOf(d);
  const c = getCustomer(d, draft.customerId);
  const subtotal = sum(draft.items, (i) => i.price);
  const discounts: Discount[] = [];
  let left = subtotal;
  const add = (x: Discount) => {
    const amount = Math.min(left, Math.round(x.amount));
    if (amount > 0) {
      discounts.push({ ...x, amount });
      left -= amount;
    }
  };
  if (draft.useHappyHour) {
    const hh = happyHourAt(s, at);
    if (hh) add({ kind: 'happyhour', label: tr('', `हैप्पी ऑवर ${hh.percent}% छूट`, `Happy hour ${hh.percent}% off`), amount: (subtotal * hh.percent) / 100 });
  }
  if (draft.offerId) {
    const o = activeOffers(d, at).find((x) => x.id === draft.offerId);
    if (o) add({ kind: 'offer', label: o.title, amount: o.kind === 'percent' ? (subtotal * o.value) / 100 : o.value });
  }
  if (draft.useReferral) {
    const ref = referralDiscountFor(d, c);
    if (ref) add({ kind: 'referral', label: tr('', 'रेफ़रल: पहली विज़िट', 'Referral: first visit'), amount: ref });
  }
  if (draft.manualDiscount > 0) add({ kind: 'manual', label: tr('', 'छूट', 'Discount'), amount: draft.manualDiscount });

  const afterDiscount = left;
  let total = afterDiscount;
  let gst: Bill['gst'];
  if (s.gst.enabled) {
    if (s.gst.inclusive) {
      const taxable = r2(total / (1 + s.gst.rate / 100));
      const tax = r2(total - taxable);
      gst = { rate: s.gst.rate, taxable, cgst: r2(tax / 2), sgst: r2(tax / 2), gstin: s.gst.gstin, inclusive: true };
    } else {
      const tax = Math.round((total * s.gst.rate) / 100);
      gst = { rate: s.gst.rate, taxable: total, cgst: r2(tax / 2), sgst: r2(tax / 2), gstin: s.gst.gstin, inclusive: false };
      total += tax;
    }
  }
  const walletMax = c ? Math.min(walletBalance(c).total, total) : 0;
  const walletUse = Math.max(0, Math.min(Math.round(draft.walletUse), walletMax));
  return { subtotal, discounts, afterDiscount, gst, total, walletMax, walletUse, rest: total - walletUse };
}

export function createBill(d: DB, draft: BillDraft, o: { byRole: Role; byName: string; at: Date; silent?: boolean }): Bill {
  const s = salonOf(d);
  const c = getCustomer(d, draft.customerId);
  if (!c) throw new RuleError(tr('', 'ग्राहक चुनें', 'Choose a customer'));
  if (!draft.items.length) throw new RuleError(tr('', 'कम से कम एक सर्विस चुनें', 'Choose at least one service'));
  if (!barbersOf(d).some((b) => b.id === draft.barberId)) throw new RuleError(tr('', 'बार्बर चुनें', 'Choose a barber'));
  const p = priceBill(d, draft, o.at);

  const payments: Bill['payments'] = [];
  if (p.walletUse > 0) payments.push({ mode: 'wallet', amount: p.walletUse });
  if (p.rest > 0) {
    if (draft.payMode === 'split') {
      const sp = draft.split ?? { cash: 0, upi: 0, card: 0 };
      const given = sp.cash + sp.upi + sp.card;
      if (Math.round(given) !== Math.round(p.rest)) throw new RuleError(tr('', `स्प्लिट का कुल ₹${num(p.rest)} होना चाहिए`, `Split must add up to ₹${num(p.rest)}`));
      (['cash', 'upi', 'card'] as const).forEach((m) => sp[m] > 0 && payments.push({ mode: m, amount: sp[m] }));
    } else {
      payments.push({ mode: draft.payMode, amount: p.rest });
    }
  }

  const isNew = customerBills(d, c.id).length === 0;
  s.billSeq += 1;
  const bill: Bill = {
    id: uid('bil'),
    salonId: s.id,
    no: `${s.billPrefix}/${fyLabel(o.at)}/${pad(s.billSeq, 4)}`,
    customerId: c.id,
    customerName: c.name,
    barberId: draft.barberId,
    at: o.at.toISOString(),
    items: draft.items,
    subtotal: p.subtotal,
    discounts: p.discounts,
    total: p.total,
    gst: p.gst,
    payments,
    walletBonusUsed: 0,
    walletPaidUsed: 0,
    bookingId: draft.bookingId,
    newCustomer: isNew,
  };
  if (p.walletUse > 0) {
    const used = walletDebit(d, c, p.walletUse, {
      type: 'spend',
      byRole: o.byRole,
      byName: o.byName,
      reason: `Bill ${bill.no}`,
      at: o.at,
      billId: bill.id,
    });
    bill.walletBonusUsed = used.bonus;
    bill.walletPaidUsed = used.paid;
  }
  d.bills.push(bill);

  if (p.discounts.some((x) => x.kind === 'referral')) c.firstBillDiscountUsed = true;
  c.reminder.unanswered = 0; // visited → reminders reset
  if (draft.bookingId) {
    const bk = d.bookings.find((b) => b.id === draft.bookingId);
    if (bk) bk.status = 'done';
  }
  if (draft.queueId) {
    const q = d.queue.find((x) => x.id === draft.queueId);
    if (q) q.status = 'done';
  }
  if (isNew && bill.total > 0 && c.referredBy) rewardReferral(d, c, o.at, o.silent);

  if (!o.silent) {
    const bal = walletBalance(c).total;
    const L = ml(d);
    const walletLine = p.walletUse > 0 ? trIn(L, '', `\nवॉलेट से: ₹${num(p.walletUse)} · वॉलेट में बाक़ी: ₹${num(bal)}`, `\nFrom wallet: ₹${num(p.walletUse)} · Wallet left: ₹${num(bal)}`) : bal > 0 ? trIn(L, '', `\nवॉलेट बैलेंस: ₹${num(bal)}`, `\nWallet balance: ₹${num(bal)}`) : '';
    const text = sysText(d, 'bill', {
      salon: s.name,
      billNo: bill.no,
      date: `${fmtDate(o.at)} ${fmtTime(o.at)}`,
      items: bill.items.map((i) => `• ${i.name} ₹${num(i.price)}`).join('\n') + (p.discounts.length ? '\n' + p.discounts.map((x) => `• ${x.label} −₹${num(x.amount)}`).join('\n') : '') + (p.gst ? `\nGST ${p.gst.rate}% (GSTIN ${p.gst.gstin}) ₹${num(p.gst.cgst + p.gst.sgst)}` : ''),
      total: num(p.total),
      walletLine,
      name: c.name.split(' ')[0],
      link: appLink(d, c.appKey ? `/c/home?key=${c.appKey}` : '/c/book'),
    });
    if (text) pushMessage(d, { toName: c.name, toPhone: c.phone, kind: 'bill', text, customerId: c.id }, o.at);
  }
  return bill;
}

/** Owner only, with a reason. Wallet money used on the bill goes back to the wallet. */
export function deleteBill(d: DB, billId: ID, reason: string, byName: string, at: Date) {
  if (!reason.trim()) throw new RuleError(tr('', 'कारण लिखना ज़रूरी है', 'A reason is required'));
  const b = d.bills.find((x) => x.id === billId && x.salonId === d.salonId);
  if (!b || b.deleted) throw new RuleError('Bill not found');
  b.deleted = { at: at.toISOString(), reason };
  const c = d.customers.find((x) => x.id === b.customerId);
  if (c && (b.walletPaidUsed || b.walletBonusUsed)) {
    walletCredit(d, c, b.walletPaidUsed, b.walletBonusUsed, {
      type: 'reversal',
      byRole: 'owner',
      byName,
      reason: tr('', `बिल ${b.no} हटाया: ${reason}`, `Bill ${b.no} deleted: ${reason}`),
      at,
      billId: b.id,
    });
  }
}

export function rateBill(d: DB, billId: ID, stars: number, comment: string | undefined, at: Date) {
  const b = d.bills.find((x) => x.id === billId);
  if (!b) return;
  const existing = d.ratings.find((r) => r.billId === billId);
  if (existing) {
    existing.stars = stars;
    existing.comment = comment;
    return;
  }
  d.ratings.push({ id: uid('rat'), salonId: d.salonId, billId, customerId: b.customerId, stars, comment, at: at.toISOString() });
}

// ───────────────────────── Bookings & queue ─────────────────────────

export function createBooking(
  d: DB,
  input: { customerId: ID; serviceIds: ID[]; start: Date; barberId?: ID; source: Booking['source']; at: Date; silent?: boolean },
): Booking {
  const c = getCustomer(d, input.customerId);
  if (!c) throw new RuleError('Customer not found');
  if (!input.serviceIds.length) throw new RuleError(tr('', 'सर्विस चुनें', 'Choose a service'));
  const minutes = serviceMinutes(d, input.serviceIds);
  const day = startOfDay(input.start);
  const slot = freeSlots(d, day, minutes, input.barberId, input.at).find((x) => x.start.getTime() === input.start.getTime());
  if (!slot) throw new RuleError(tr('', 'यह स्लॉट अब ख़ाली नहीं है, दूसरा चुनें', 'That slot was just taken. Please pick another one.'));
  const fav = customerBills(d, c.id)[0]?.barberId;
  const barberId = input.barberId ?? (fav && slot.barberIds.includes(fav) ? fav : slot.barberIds[0]);
  const bk: Booking = {
    id: uid('bok'),
    salonId: d.salonId,
    customerId: c.id,
    barberId,
    serviceIds: input.serviceIds,
    start: input.start.toISOString(),
    minutes,
    status: 'booked',
    source: input.source,
    customerName: c.name,
    createdAt: input.at.toISOString(),
  };
  d.bookings.push(bk);
  c.reminder.unanswered = 0; // booked → reminders stop
  if (!input.silent) {
    const s = salonOf(d);
    const svc = serviceMap(d);
    const text = sysText(d, 'booking', {
      name: c.name.split(' ')[0],
      when: `${fmtDay(input.start, input.at)}, ${fmtTime(input.start)}`,
      barber: barberMap(d).get(barberId)?.name.split(' ')[0] ?? '',
      services: input.serviceIds.map((id) => svc.get(id)?.name).filter(Boolean).join(', '),
      salon: s.name,
      address: s.address,
    });
    if (text) pushMessage(d, { toName: c.name, toPhone: c.phone, kind: 'booking', text, customerId: c.id }, input.at);
  }
  return bk;
}

export function cancelBooking(d: DB, id: ID, status: 'cancelled' | 'noshow' = 'cancelled') {
  const b = d.bookings.find((x) => x.id === id && x.salonId === d.salonId);
  if (b) b.status = status;
}

export function joinQueue(d: DB, input: { customerId?: ID; name: string; phone?: string; serviceIds: ID[]; at: Date }): QueueEntry {
  if (input.customerId && d.queue.some((q) => q.salonId === d.salonId && q.customerId === input.customerId && q.status === 'waiting')) {
    throw new RuleError(tr('', 'आप पहले से लाइन में हैं', 'You are already in the queue'));
  }
  const e: QueueEntry = {
    id: uid('que'),
    salonId: d.salonId,
    customerId: input.customerId,
    name: input.name,
    phone: input.phone,
    serviceIds: input.serviceIds,
    joinedAt: input.at.toISOString(),
    status: 'waiting',
  };
  d.queue.push(e);
  return e;
}

export function leaveQueue(d: DB, id: ID) {
  const q = d.queue.find((x) => x.id === id);
  if (q) q.status = 'left';
}

export function callNext(d: DB, barberId: ID | undefined, at: Date): QueueEntry | undefined {
  const next = d.queue
    .filter((q) => q.salonId === d.salonId && q.status === 'waiting')
    .sort((a, b) => a.joinedAt.localeCompare(b.joinedAt))[0];
  if (!next) return undefined;
  const free = barberId ?? barbersOf(d).find((b) => isPresent(b, at))?.id;
  next.status = 'serving';
  next.barberId = free;
  const phone = next.phone ?? getCustomer(d, next.customerId)?.phone;
  if (phone) {
    const text = sysText(d, 'queue', {
      name: next.name.split(' ')[0],
      barber: free ? barberMap(d).get(free)?.name.split(' ')[0] : trIn(ml(d), '', 'हम', 'We'),
    });
    if (text) pushMessage(d, { toName: next.name, toPhone: phone, kind: 'queue', text, customerId: next.customerId }, at);
  }
  return next;
}

// ───────────────────────── Reminder engine ─────────────────────────
// Due date = last visit + service days. Send only 10 am – 8 pm, max one per
// 7 days, stop after 3 unanswered, stop as soon as the customer books.

export interface ReminderPlan {
  customer: Customer;
  due: DueInfo;
  status: 'send' | 'scheduled' | 'skip';
  reason: string;
  channel: Message['channel'];
  template?: Template;
  text?: string;
  slot?: Date;
  sendAt?: Date;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function templateFits(d: DB, t: Template, c: Customer, due: DueInfo, now: Date): boolean {
  const s = salonOf(d);
  switch (t.when) {
    case 'male':
      return c.gender === 'M';
    case 'female':
      return c.gender === 'F';
    case 'beard': {
      const svc = serviceMap(d);
      return customerBills(d, c.id).some((b) => b.items.some((i) => i.serviceIds.some((id) => svc.get(id)?.category === 'Beard & shave')));
    }
    case 'wallet':
      return walletBalance(c).total > 0;
    case 'weekend':
      return now.getDay() === 5 || now.getDay() === 6;
    case 'wedding':
      return c.gender === 'M' && [10, 11, 0, 1].includes(now.getMonth());
    case 'birthday':
      return false; // sent by the birthday gift job, not as a reminder
    case 'winback':
      return s.winBack.enabled && due.sinceDays >= s.winBack.days;
    case 'happyhour':
      return !!happyHourToday(s, now);
    default:
      return true;
  }
}

export function pickTemplate(d: DB, c: Customer, due: DueInfo, now: Date): Template | undefined {
  const all = d.templates.filter((t) => t.salonId === d.salonId && t.kind === 'reminder' && t.active);
  const fits = all.filter((t) => t.id !== c.reminder.lastTemplateId && templateFits(d, t, c, due, now));
  const winback = fits.find((t) => t.when === 'winback');
  if (winback) return winback;
  const pool = fits.filter((t) => t.when !== 'winback');
  if (!pool.length) return all.find((t) => t.id !== c.reminder.lastTemplateId);
  return pool[hash(c.id + dayKey(now)) % pool.length];
}

export function planReminders(d: DB, now: Date): ReminderPlan[] {
  const s = salonOf(d);
  const svc = serviceMap(d);
  const plans: ReminderPlan[] = [];
  for (const c of customersOf(d)) {
    const due = nextDue(d, c, now, svc);
    if (!due || due.daysLeft > 0) continue;
    const channel: Message['channel'] = c.consentWhatsApp ? c.reminderChannel : 'app';
    const base = { customer: c, due, channel };
    if (!s.reminders.enabled) {
      plans.push({ ...base, status: 'skip', reason: tr('', 'रिमाइंडर बंद हैं (Settings)', 'Reminders are off (Settings)') });
      continue;
    }
    if (c.remindersPaused) {
      plans.push({ ...base, status: 'skip', reason: tr('', 'ग्राहक ने रिमाइंडर रोके हैं', 'Customer paused reminders') });
      continue;
    }
    if (upcomingBooking(d, c.id, now)) {
      plans.push({ ...base, status: 'skip', reason: tr('', 'बुकिंग हो चुकी है', 'Already booked') });
      continue;
    }
    if (c.reminder.unanswered >= s.reminders.maxUnanswered) {
      plans.push({ ...base, status: 'skip', reason: tr('', `${s.reminders.maxUnanswered} रिमाइंडर का जवाब नहीं, रुक गए`, `Stopped after ${s.reminders.maxUnanswered} reminders with no reply`) });
      continue;
    }
    if (c.reminder.lastSentAt && daysBetween(new Date(c.reminder.lastSentAt), now) < s.reminders.gapDays) {
      const ago = daysBetween(new Date(c.reminder.lastSentAt), now);
      plans.push({ ...base, status: 'skip', reason: tr('', `${ago === 0 ? 'आज' : ago + ' दिन पहले'} भेजा था (${s.reminders.gapDays} दिन का अंतर)`, `Sent ${ago === 0 ? 'today' : ago + ' days ago'} (${s.reminders.gapDays}-day gap)`) });
      continue;
    }
    const tpl = pickTemplate(d, c, due, now);
    if (!tpl) {
      plans.push({ ...base, status: 'skip', reason: tr('', 'कोई चालू संदेश नहीं', 'No active message') });
      continue;
    }
    const h = now.getHours();
    const inWindow = h >= s.reminders.fromHour && h < s.reminders.toHour;
    const sendAt = inWindow
      ? now
      : h < s.reminders.fromHour
        ? new Date(now.getFullYear(), now.getMonth(), now.getDate(), s.reminders.fromHour)
        : new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, s.reminders.fromHour);
    const minutes = svc.get(due.serviceId)?.minutes ?? 30;
    const from = tpl.slotDay === 'tomorrow' ? addDays(sendAt, 1) : sendAt;
    const slot = nextFreeSlot(d, from, minutes, sendAt, tpl.slotDay !== 'tomorrow');
    const text = fill(tpl.text, {
      name: c.name.split(' ')[0],
      slot: slot ? fmtTime(slot.start) : trIn(ml(d), '', 'कोई भी समय', 'any time'),
      balance: num(walletBalance(c).total),
      days: due.sinceDays,
    });
    plans.push({
      ...base,
      status: inWindow ? 'send' : 'scheduled',
      reason: inWindow ? tr('', 'भेजने के लिए तैयार', 'Ready to send') : tr('', `शांत समय, ${fmtDay(sendAt, now)} ${fmtTime(sendAt)} को जाएगा`, `Quiet hours. Will go ${fmtDay(sendAt, now)} at ${fmtTime(sendAt)}`),
      template: tpl,
      text,
      slot: slot?.start,
      sendAt,
    });
  }
  const order = { send: 0, scheduled: 1, skip: 2 };
  return plans.sort((a, b) => order[a.status] - order[b.status] || a.due.daysLeft - b.due.daysLeft);
}

export function runReminders(d: DB, now: Date): number {
  let n = 0;
  for (const p of planReminders(d, now)) {
    if (p.status === 'skip' || !p.text) continue;
    const c = d.customers.find((x) => x.id === p.customer.id)!;
    const link = p.slot ? `/c/book?slot=${encodeURIComponent(p.slot.toISOString())}&services=${p.due.serviceId}` : '/c/book';
    pushMessage(
      d,
      {
        toName: c.name,
        toPhone: c.phone,
        kind: 'reminder',
        channel: p.channel,
        // WhatsApp has no buttons in a wa.me message, so "Book now" is a link that opens booking with the slot picked.
        text: `${p.text}\nBook now 👉 ${appLink(d, link)}`,
        link,
        templateId: p.template?.id,
        customerId: c.id,
        status: p.status === 'send' ? 'queued' : 'scheduled',
        sendAt: p.sendAt?.toISOString(),
      },
      now,
    );
    c.reminder.lastSentAt = (p.sendAt ?? now).toISOString();
    c.reminder.lastTemplateId = p.template?.id;
    c.reminder.unanswered += 1;
    n++;
  }
  return n;
}

// ───────────────────────── Offers, birthdays, win-back ─────────────────────────

export function sendBirthdayGifts(d: DB, now: Date): number {
  const s = salonOf(d);
  if (!s.birthdayGift.enabled) return 0;
  let n = 0;
  for (const c of customersOf(d)) {
    if (!isBirthdayToday(c, now)) continue;
    const already = d.walletTxns.some((t) => t.customerId === c.id && t.type === 'birthday' && new Date(t.at).getFullYear() === now.getFullYear());
    if (already) continue;
    walletCredit(d, c, 0, s.birthdayGift.amount, { type: 'birthday', byRole: 'system', byName: 'System', reason: tr('', `जन्मदिन तोहफ़ा ${now.getFullYear()}`, `Birthday gift ${now.getFullYear()}`), at: now });
    const text = sysText(d, 'birthday', { name: c.name.split(' ')[0], gift: num(s.birthdayGift.amount) });
    if (text) pushMessage(d, { toName: c.name, toPhone: c.phone, kind: 'birthday', text, customerId: c.id, channel: c.consentWhatsApp ? 'both' : 'app' }, now);
    n++;
  }
  return n;
}

export function winBackTargets(d: DB, now: Date): Customer[] {
  const s = salonOf(d);
  const svc = serviceMap(d);
  return customersOf(d).filter((c) => {
    if (!c.consentWhatsApp) return false;
    const due = nextDue(d, c, now, svc);
    const last = customerBills(d, c.id)[0];
    if (!last) return false;
    if (daysBetween(new Date(last.at), now) < s.winBack.days) return false;
    if (due && upcomingBooking(d, c.id, now)) return false;
    const recent = d.messages.some((m) => m.customerId === c.id && m.kind === 'winback' && daysBetween(new Date(m.createdAt), now) < 30);
    return !recent;
  });
}

export function sendWinBack(d: DB, now: Date): number {
  const s = salonOf(d);
  let n = 0;
  for (const c of winBackTargets(d, now)) {
    const text = sysText(d, 'winback', { name: c.name.split(' ')[0], percent: s.winBack.percent });
    if (!text) break;
    pushMessage(d, { toName: c.name, toPhone: c.phone, kind: 'winback', text, link: '/c/book', customerId: c.id }, now);
    n++;
  }
  return n;
}

/** Offers go only to customers who ticked "Send me updates on WhatsApp". */
export function sendOffer(d: DB, offerId: ID, now: Date): number {
  const o = d.offers.find((x) => x.id === offerId && x.salonId === d.salonId);
  if (!o) return 0;
  let n = 0;
  for (const c of customersOf(d).filter((x) => x.consentWhatsApp)) {
    const text = sysText(d, 'offer', {
      title: o.title,
      offerText: o.kind === 'percent' ? trIn(ml(d), '', `सभी सर्विस पर ${o.value}% छूट`, `${o.value}% off all services`) : trIn(ml(d), '', `हर बिल पर ₹${num(o.value)} छूट`, `₹${num(o.value)} off every bill`),
      to: fmtDate(o.to),
      link: appLink(d, '/c/book'),
    });
    if (!text) break;
    pushMessage(d, { toName: c.name, toPhone: c.phone, kind: 'offer', text, link: '/c/book', customerId: c.id }, now);
    n++;
  }
  return n;
}

export function closingSummaryText(d: DB, now: Date): string {
  const today = dayKey(now);
  const bills = billsOf(d).filter((b) => dayKey(b.at) === today);
  const total = sum(bills, (b) => b.total);
  const count = new Set(bills.map((b) => b.customerId)).size;
  const newCount = bills.filter((b) => b.newCustomer).length;
  return sysText(d, 'summary', { total: num(total), count, newCount }) ?? `Today: ₹${num(total)} | ${count} customers | ${newCount} new`;
}

export function sendClosingSummary(d: DB, now: Date): Message {
  const s = salonOf(d);
  return pushMessage(d, { toName: s.ownerName, toPhone: s.ownerWhatsApp, kind: 'summary', text: closingSummaryText(d, now) }, now);
}

/** Runs on app open: expire old bonus, birthday gifts, pending referral rewards. */
export function housekeeping(d: DB, now: Date): boolean {
  const a = expireBonuses(d, now);
  const b = sendBirthdayGifts(d, now);
  const c = settlePendingReferrals(d, now);
  return a + b + c > 0;
}

