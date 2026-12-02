import type { Barber, Bill, Customer, DB, ID, PayMode, Service } from './types';
import { addDays, addMonths, dayKey, fmtDate, fmtTime, hm, pctChange, startOfDay, startOfMonth, startOfYear } from './format';
import { barbersOf, billsOf, customerMap, customersOf, customerStats, nextDue, salonOf, serviceMap, walletBalance } from './selectors';
import { sum } from './util';

export interface Range {
  from: Date;
  to: Date;
}

export function billsBetween(d: DB, from: Date, to: Date): Bill[] {
  const a = from.getTime();
  const b = to.getTime();
  return billsOf(d).filter((x) => {
    const t = new Date(x.at).getTime();
    return t >= a && t <= b;
  });
}

const total = (bills: Bill[]) => sum(bills, (b) => b.total);

/** Today / This month / This year, each against the same stretch of the previous period. */
export function earningsCards(d: DB, now: Date) {
  const card = (from: Date, prevFrom: Date, prevTo: Date) => {
    const value = total(billsBetween(d, from, now));
    const prev = total(billsBetween(d, prevFrom, prevTo));
    return { value, prev, pct: pctChange(value, prev) };
  };
  const yesterday = addDays(now, -1);
  const lastMonth = addMonths(now, -1);
  const lastYear = addMonths(now, -12);
  return {
    today: card(startOfDay(now), startOfDay(yesterday), yesterday),
    month: card(startOfMonth(now), startOfMonth(lastMonth), lastMonth),
    year: card(startOfYear(now), startOfYear(lastYear), lastYear),
  };
}

export function paymentSplit(bills: Bill[]): Record<PayMode, number> {
  const out: Record<PayMode, number> = { cash: 0, upi: 0, card: 0, wallet: 0 };
  for (const b of bills) for (const p of b.payments) out[p.mode] += p.amount;
  return out;
}

export function addonIncome(bills: Bill[]): number {
  return sum(bills, (b) => sum(b.items.filter((i) => i.isAddon), (i) => i.price));
}

export function topServices(bills: Bill[], svc: Map<ID, Service>, n = 5) {
  const m = new Map<ID, { count: number; revenue: number }>();
  for (const b of bills) {
    for (const it of b.items) {
      const list = it.serviceIds.map((id) => svc.get(id)?.price ?? 0);
      const listTotal = sum(list, (x) => x) || 1;
      it.serviceIds.forEach((id, i) => {
        const row = m.get(id) ?? { count: 0, revenue: 0 };
        row.count += 1;
        row.revenue += (it.price * list[i]) / listTotal;
        m.set(id, row);
      });
    }
  }
  return [...m.entries()]
    .map(([id, v]) => ({ id, name: svc.get(id)?.name ?? id, emoji: svc.get(id)?.emoji ?? '', ...v }))
    .sort((a, b) => b.count - a.count || b.revenue - a.revenue)
    .slice(0, n);
}

/** Commission is paid on the bill value before GST. */
export function barberStats(bills: Bill[], barbers: Barber[]) {
  return barbers.map((b) => {
    const mine = bills.filter((x) => x.barberId === b.id);
    const revenue = sum(mine, (x) => (x.gst && !x.gst.inclusive ? x.gst.taxable : x.gst ? x.gst.taxable : x.total));
    return { barber: b, bills: mine.length, revenue, commission: Math.round((revenue * b.commission) / 100) };
  });
}

export function customerSegments(d: DB, from: Date, to: Date, now: Date) {
  const svc = serviceMap(d);
  const inRange = billsBetween(d, from, to);
  const firstBill = new Map<ID, string>();
  for (const b of billsOf(d)) {
    const f = firstBill.get(b.customerId);
    if (!f || b.at < f) firstBill.set(b.customerId, b.at);
  }
  const seen = new Set(inRange.map((b) => b.customerId));
  let newCount = 0;
  for (const id of seen) {
    const f = new Date(firstBill.get(id)!);
    if (f >= from && f <= to) newCount++;
  }
  const dueThisWeek: Customer[] = [];
  const notSeen60: Customer[] = [];
  for (const c of customersOf(d)) {
    const due = nextDue(d, c, now, svc);
    if (due && due.daysLeft >= 0 && due.daysLeft <= 7) dueThisWeek.push(c);
    const st = customerStats(d, c);
    if (st.lastVisit && (now.getTime() - st.lastVisit.getTime()) / 86400000 >= 60) notSeen60.push(c);
  }
  return { newCount, repeatCount: seen.size - newCount, dueThisWeek, notSeen60 };
}

export function walletStats(d: DB, from: Date, to: Date) {
  const tx = d.walletTxns.filter((t) => t.salonId === d.salonId && new Date(t.at) >= from && new Date(t.at) <= to);
  const added = sum(tx.filter((t) => t.type === 'topup'), (t) => t.paid);
  const bonusGiven = sum(tx.filter((t) => t.bonus > 0), (t) => t.bonus);
  const used = -sum(tx.filter((t) => t.type === 'spend'), (t) => t.paid + t.bonus);
  const cs = customersOf(d);
  const owedPaid = sum(cs, (c) => walletBalance(c).paid);
  const owedBonus = sum(cs, (c) => walletBalance(c).bonus);
  const holders = cs.filter((c) => walletBalance(c).total > 0).length;
  return { added, bonusGiven, used, owedPaid, owedBonus, holders };
}

export function referralStats(d: DB, from: Date, to: Date) {
  const refs = d.referrals.filter((r) => r.salonId === d.salonId);
  const inRange = (iso?: string) => !!iso && new Date(iso) >= from && new Date(iso) <= to;
  const s = salonOf(d);
  const rewarded = refs.filter((r) => r.status === 'rewarded' && inRange(r.rewardedAt));
  return {
    invites: refs.filter((r) => inRange(r.createdAt)).length,
    newCustomers: refs.filter((r) => r.friendCustomerId && inRange(r.createdAt)).length,
    rewards: rewarded.length,
    rewardAmount: rewarded.length * s.referral.reward,
  };
}

export function expensesBetween(d: DB, from: Date, to: Date) {
  const a = dayKey(from);
  const b = dayKey(to);
  const rows = d.expenses.filter((e) => e.salonId === d.salonId && e.date >= a && e.date <= b);
  const byCategory: Record<string, number> = {};
  for (const e of rows) byCategory[e.category] = (byCategory[e.category] ?? 0) + e.amount;
  return { total: sum(rows, (e) => e.amount), byCategory, rows };
}

export function monthProfit(d: DB, now: Date, from = startOfMonth(now)) {
  const bills = billsBetween(d, from, now);
  const revenue = total(bills);
  const commission = sum(barberStats(bills, barbersOf(d)), (b) => b.commission);
  const expenses = expensesBetween(d, from, now).total;
  return { revenue, commission, expenses, profit: revenue - commission - expenses };
}

/** Bills by weekday (Mon→Sun) × opening hour. */
export function busyHours(d: DB, bills: Bill[]) {
  const s = salonOf(d);
  const open = Math.floor(hm(s.openTime) / 60);
  const close = Math.ceil(hm(s.closeTime) / 60);
  const hours: number[] = [];
  for (let h = open; h < close; h++) hours.push(h);
  const days = [1, 2, 3, 4, 5, 6, 0];
  const grid = days.map(() => hours.map(() => 0));
  for (const b of bills) {
    const t = new Date(b.at);
    const r = days.indexOf(t.getDay());
    const c = hours.indexOf(t.getHours());
    if (r >= 0 && c >= 0) grid[r][c]++;
  }
  const max = Math.max(1, ...grid.flat());
  return { days, hours, grid, max };
}

/** Quietest 3-hour weekday window — where a happy hour would help most. */
export function quietestWindow(bh: ReturnType<typeof busyHours>) {
  let best = { day: 1, start: bh.hours[0], value: Infinity };
  bh.grid.forEach((row, r) => {
    for (let c = 0; c + 3 <= row.length; c++) {
      const v = row[c] + row[c + 1] + row[c + 2];
      if (v < best.value) best = { day: bh.days[r], start: bh.hours[c], value: v };
    }
  });
  return best;
}

export function dailySeries(d: DB, from: Date, to: Date) {
  const bills = billsBetween(d, from, to);
  const byDay = new Map<string, number>();
  for (const b of bills) {
    const k = dayKey(b.at);
    byDay.set(k, (byDay.get(k) ?? 0) + b.total);
  }
  const out: { day: Date; total: number }[] = [];
  for (let t = startOfDay(from); t <= to; t = addDays(t, 1)) out.push({ day: t, total: byDay.get(dayKey(t)) ?? 0 });
  return out;
}

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Opens in Excel / Google Sheets. */
export function billsCsv(d: DB, bills: Bill[]): string {
  const cm = customerMap(d);
  const bm = new Map(barbersOf(d).map((b) => [b.id, b.name]));
  const head = ['Bill no', 'Date', 'Time', 'Customer', 'Phone', 'Barber', 'Services', 'Subtotal', 'Discount', 'GST', 'Total', 'Cash', 'UPI', 'Card', 'Wallet', 'New customer'];
  const rows = bills
    .slice()
    .sort((a, b) => a.at.localeCompare(b.at))
    .map((b) => {
      const c = cm.get(b.customerId);
      const pay = (m: PayMode) => sum(b.payments.filter((p) => p.mode === m), (p) => p.amount);
      return [
        b.no,
        dayKey(b.at),
        fmtTime(b.at),
        c?.name ?? '',
        c?.phone ?? '',
        bm.get(b.barberId) ?? '',
        b.items.map((i) => i.name).join(' + '),
        b.subtotal,
        sum(b.discounts, (x) => x.amount),
        b.gst ? Math.round(b.gst.cgst + b.gst.sgst) : 0,
        b.total,
        pay('cash'),
        pay('upi'),
        pay('card'),
        pay('wallet'),
        b.newCustomer ? 'Yes' : 'No',
      ].map(csvCell);
    });
  return [head.map(csvCell), ...rows].map((r) => r.join(',')).join('\n');
}

export function rangeLabel(from: Date, to: Date) {
  return `${fmtDate(from)} – ${fmtDate(to)}`;
}
