import type { Barber, Bill, Booking, Customer, DB, HappyHour, ID, Offer, Salon, Service } from './types';
import { addDays, dayKey, daysBetween, hm, sameDay, startOfDay } from './format';
import { sum } from './util';

// Every query is scoped to the current salon (d.salonId).

export const salonOf = (d: DB): Salon => d.salons.find((s) => s.id === d.salonId)!;
export const servicesOf = (d: DB): Service[] => d.services.filter((s) => s.salonId === d.salonId);
export const activeServices = (d: DB): Service[] => servicesOf(d).filter((s) => s.active);
export const combosOf = (d: DB) => d.combos.filter((c) => c.salonId === d.salonId);
export const barbersOf = (d: DB): Barber[] => d.barbers.filter((b) => b.salonId === d.salonId);
export const customersOf = (d: DB): Customer[] => d.customers.filter((c) => c.salonId === d.salonId && !c.deleted);
export const billsOf = (d: DB): Bill[] => d.bills.filter((b) => b.salonId === d.salonId && !b.deleted);
export const offersOf = (d: DB): Offer[] => d.offers.filter((o) => o.salonId === d.salonId);

export function serviceMap(d: DB): Map<ID, Service> {
  return new Map(servicesOf(d).map((s) => [s.id, s]));
}
export function barberMap(d: DB): Map<ID, Barber> {
  return new Map(barbersOf(d).map((b) => [b.id, b]));
}
export function customerMap(d: DB): Map<ID, Customer> {
  return new Map(d.customers.filter((c) => c.salonId === d.salonId).map((c) => [c.id, c]));
}

export function getCustomer(d: DB, id?: ID): Customer | undefined {
  return id ? d.customers.find((c) => c.id === id && c.salonId === d.salonId && !c.deleted) : undefined;
}

export function findCustomerByPhone(d: DB, phone: string): Customer | undefined {
  const p = phone.replace(/\D/g, '').slice(-10);
  return customersOf(d).find((c) => c.phone === p);
}

export function walletBalance(c: Customer, now = new Date()) {
  // Bonus past its expiry date never counts, even before the owner's phone writes the expiry.
  const t = now.toISOString();
  const bonus = sum(c.wallet.lots, (l) => (l.expiresAt && l.expiresAt <= t ? 0 : l.remaining));
  return { paid: c.wallet.paid, bonus, total: c.wallet.paid + bonus };
}

export function bonusExpiringSoon(c: Customer, now: Date, days = 7): { amount: number; date: Date } | null {
  const limit = addDays(now, days).getTime();
  const soon = c.wallet.lots.filter((l) => l.remaining > 0 && l.expiresAt && new Date(l.expiresAt).getTime() <= limit);
  if (!soon.length) return null;
  const date = new Date(Math.min(...soon.map((l) => new Date(l.expiresAt!).getTime())));
  return { amount: sum(soon, (l) => l.remaining), date };
}

/** Bonus money the customer actually spent on bills = real savings. */
export function walletSaved(d: DB, customerId: ID): number {
  return sum(
    d.walletTxns.filter((t) => t.customerId === customerId && t.type === 'spend'),
    (t) => -t.bonus,
  );
}

export function customerBills(d: DB, customerId: ID): Bill[] {
  return billsOf(d)
    .filter((b) => b.customerId === customerId)
    .sort((a, b) => b.at.localeCompare(a.at));
}

export function lastBill(d: DB, customerId: ID): Bill | undefined {
  return customerBills(d, customerId)[0];
}

export function customerStats(d: DB, c: Customer) {
  const bills = customerBills(d, c.id);
  const spent = sum(bills, (b) => b.total);
  const byBarber = new Map<ID, number>();
  for (const b of bills) byBarber.set(b.barberId, (byBarber.get(b.barberId) ?? 0) + 1);
  let favBarberId: ID | undefined;
  let best = 0;
  for (const [id, n] of byBarber) if (n > best) (best = n), (favBarberId = id);
  return {
    visits: bills.length,
    spent,
    avg: bills.length ? spent / bills.length : 0,
    lastVisit: bills[0] ? new Date(bills[0].at) : undefined,
    firstVisit: bills.length ? new Date(bills[bills.length - 1].at) : undefined,
    favBarberId,
    bills,
  };
}

export interface DueInfo {
  lastVisit: Date;
  dueDate: Date;
  daysLeft: number; // negative = overdue
  sinceDays: number;
  serviceId: ID;
  serviceName: string;
}

/** Reminder due date = last visit + that service's "come back after X days". */
export function nextDue(d: DB, c: Customer, now: Date, svc = serviceMap(d)): DueInfo | null {
  const last = lastBill(d, c.id);
  if (!last) return null;
  let best: Service | undefined;
  for (const it of last.items) {
    for (const sid of it.serviceIds) {
      const s = svc.get(sid);
      if (s && s.returnDays > 0 && (!best || s.returnDays < best.returnDays)) best = s;
    }
  }
  if (!best) return null;
  const lastVisit = new Date(last.at);
  const dueDate = startOfDay(addDays(lastVisit, best.returnDays));
  return {
    lastVisit,
    dueDate,
    daysLeft: daysBetween(now, dueDate),
    sinceDays: daysBetween(lastVisit, now),
    serviceId: best.id,
    serviceName: best.name,
  };
}

export function upcomingBooking(d: DB, customerId: ID, now: Date): Booking | undefined {
  return d.bookings
    .filter((b) => b.salonId === d.salonId && b.customerId === customerId && b.status === 'booked' && new Date(b.start).getTime() > now.getTime() - 30 * 60000)
    .sort((a, b) => a.start.localeCompare(b.start))[0];
}

export function happyHourAt(s: Salon, at: Date): HappyHour | undefined {
  const h = at.getHours() + at.getMinutes() / 60;
  return s.happyHours.find((x) => x.active && x.days.includes(at.getDay()) && h >= x.startHour && h < x.endHour);
}

export function happyHourToday(s: Salon, at: Date): HappyHour | undefined {
  return s.happyHours.find((x) => x.active && x.days.includes(at.getDay()) && at.getHours() < x.endHour);
}

export function activeOffers(d: DB, at: Date): Offer[] {
  const k = dayKey(at);
  return offersOf(d).filter((o) => o.active && o.from <= k && o.to >= k);
}

export function isPresent(b: Barber, day: Date): boolean {
  return b.active && (b.attendance[dayKey(day)] ?? 'P') !== 'A';
}

export function isClosedOn(s: Salon, day: Date): boolean {
  return s.weeklyOff !== null && day.getDay() === s.weeklyOff;
}

export interface Slot {
  start: Date;
  barberIds: ID[];
}

/** Free slots for a day. A slot is free when at least one (or the chosen) barber has no booking overlapping it. */
export function freeSlots(d: DB, day: Date, minutes: number, barberId: ID | undefined, now: Date): Slot[] {
  const s = salonOf(d);
  if (isClosedOn(s, day)) return [];
  const open = hm(s.openTime);
  const close = hm(s.closeTime);
  const barbers = barbersOf(d).filter((b) => isPresent(b, day) && (!barberId || b.id === barberId));
  const bookings = d.bookings.filter((b) => b.salonId === s.id && b.status === 'booked' && sameDay(new Date(b.start), day));
  const step = Math.max(10, s.slotMinutes);
  const need = Math.max(minutes, step);
  const out: Slot[] = [];
  for (let t = open; t + Math.min(need, step) <= close; t += step) {
    const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(t / 60), t % 60);
    if (start.getTime() < now.getTime() + 10 * 60000) continue;
    const end = start.getTime() + need * 60000;
    const free = barbers.filter(
      (b) =>
        !bookings.some((bk) => {
          if (bk.barberId !== b.id) return false;
          const bs = new Date(bk.start).getTime();
          const be = bs + Math.max(bk.minutes, step) * 60000;
          return bs < end && start.getTime() < be;
        }),
    );
    if (free.length) out.push({ start, barberIds: free.map((b) => b.id) });
  }
  return out;
}

/** First free slot from `from` onwards (today, else the next open days). */
export function nextFreeSlot(d: DB, from: Date, minutes: number, now: Date, eveningFirst = false): Slot | undefined {
  for (let i = 0; i < 7; i++) {
    const day = addDays(startOfDay(from), i);
    const slots = freeSlots(d, day, minutes, undefined, now);
    if (!slots.length) continue;
    if (eveningFirst) {
      const eve = slots.find((x) => x.start.getHours() >= 17);
      if (eve) return eve;
    }
    return slots[0];
  }
  return undefined;
}

export function serviceMinutes(d: DB, ids: ID[]): number {
  const m = serviceMap(d);
  return Math.max(15, sum(ids, (id) => m.get(id)?.minutes ?? 0));
}

export function waitingQueue(d: DB) {
  return d.queue
    .filter((q) => q.salonId === d.salonId && q.status === 'waiting')
    .sort((a, b) => a.joinedAt.localeCompare(b.joinedAt));
}

/** "3 people ahead, about 25 min" */
export function queuePosition(d: DB, entryId: ID, now: Date) {
  const q = waitingQueue(d);
  const idx = q.findIndex((x) => x.id === entryId);
  const present = Math.max(1, barbersOf(d).filter((b) => isPresent(b, now)).length);
  const ahead = idx < 0 ? q.length : idx;
  const avg = 25;
  const serving = d.queue.filter((x) => x.salonId === d.salonId && x.status === 'serving').length;
  const busyChairs = Math.min(present, serving);
  const wait = Math.ceil((ahead + busyChairs) / present) * avg;
  return { ahead, wait: Math.max(ahead === 0 && busyChairs < present ? 0 : 5, wait) };
}

/** Add-ons most often taken together with a service, from real bills.
 *  Customers cannot read other people's bills, so they use the owner's summary. */
export function mostTakenWith(d: DB, serviceId: ID, limit = 4): { serviceId: ID; count: number }[] {
  if (d.ui.customerId) {
    const svc = serviceMap(d);
    return (salonOf(d)?.popularAddons?.[serviceId] ?? [])
      .filter((id) => svc.get(id)?.active)
      .slice(0, limit)
      .map((id, i) => ({ serviceId: id, count: limit - i }));
  }
  return mostTakenWithFromBills(d, serviceId, limit).map((id, i) => ({ serviceId: id, count: limit - i }));
}

export function mostTakenWithFromBills(d: DB, serviceId: ID, limit = 4): ID[] {
  const svc = serviceMap(d);
  const counts = new Map<ID, number>();
  for (const b of billsOf(d)) {
    const ids = b.items.flatMap((i) => i.serviceIds);
    if (!ids.includes(serviceId)) continue;
    for (const id of new Set(ids)) {
      if (id === serviceId) continue;
      const s = svc.get(id);
      if (!s || !s.isAddon || !s.active) continue;
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([id]) => id);
}

/** Friend's ₹50 off applies on the first bill of a referred customer. */
export function referralDiscountFor(d: DB, c: Customer | undefined): number {
  if (!c || !c.referredBy || c.firstBillDiscountUsed) return 0;
  if (customerBills(d, c.id).length > 0) return 0;
  return salonOf(d).referral.friendDiscount;
}

export function birthdayThisMonth(c: Customer, now: Date) {
  return !!c.birthday && Number(c.birthday.slice(0, 2)) === now.getMonth() + 1;
}

export function isBirthdayToday(c: Customer, now: Date) {
  return !!c.birthday && c.birthday === `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function templateByKey(d: DB, key: string) {
  return d.templates.find((t) => t.salonId === d.salonId && t.key === key);
}

export function appLink(d: DB, path = '/c/home'): string {
  const s = salonOf(d);
  const base = typeof location !== 'undefined' ? location.href.split('#')[0] : '';
  return `${base}#${path}${path.includes('?') ? '&' : '?'}salon=${s.slug}`;
}
