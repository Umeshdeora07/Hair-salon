import type { Barber, BillItem, Combo, Customer, DB, Gender, ID, PayMode, Salon, Service } from './types';
import { DEMO_CITY, DEMO_CUSTOMER_COUNT, DEMO_MONTHS_OF_BILLS, DEMO_SALON_NAME } from '../config';
import { addDays, addMonths, dayKey, pad, startOfDay, startOfMonth } from './format';
import { rng, sum } from './util';
import { REMINDER_TEMPLATES, SYSTEM_TEMPLATES } from './templates';
import {
  createBill,
  createBooking,
  createCustomer,
  inviteFriend,
  joinQueue,
  pushMessage,
  rateBill,
  topUp,
  walletCredit,
  type BillDraft,
} from './actions';
import { freeSlots, isPresent, walletBalance } from './selectors';

const SALON_ID = 'salon_demo';
export const DEMO_CUSTOMER_ID = 'cus_rahul';
export const DEMO_PHONE = '5550000001';

type S = [id: string, name: string, category: string, price: number, minutes: number, gender: Gender, returnDays: number, isAddon: boolean, emoji: string];

// Sample services and prices from the prompt. The owner can edit, add or delete any of them.
const SERVICES: S[] = [
  ['svc_haircut', 'Haircut', 'Hair', 199, 30, 'M', 25, false, '✂️'],
  ['svc_kids', 'Kids haircut', 'Hair', 149, 20, 'U', 30, false, '🧒'],
  ['svc_wash', 'Hair wash', 'Hair', 49, 10, 'U', 0, true, '🚿'],
  ['svc_styling', 'Hair styling', 'Hair', 149, 15, 'U', 0, false, '💇'],
  ['svc_color', 'Hair color', 'Hair', 499, 45, 'U', 30, false, '🎨'],
  ['svc_spa', 'Hair spa', 'Hair', 699, 45, 'U', 30, false, '💆'],
  ['svc_dandruff', 'Anti-dandruff treatment', 'Hair', 599, 40, 'U', 30, false, '🧴'],
  ['svc_keratin', 'Keratin', 'Hair', 2999, 120, 'U', 90, false, '✨'],
  ['svc_smooth', 'Smoothening', 'Hair', 3499, 150, 'U', 120, false, '🌟'],
  ['svc_beard', 'Beard trim', 'Beard & shave', 99, 15, 'M', 10, true, '🧔'],
  ['svc_beardstyle', 'Beard styling', 'Beard & shave', 149, 20, 'M', 14, false, '🧔'],
  ['svc_shave', 'Clean shave', 'Beard & shave', 79, 15, 'M', 7, false, '🪒'],
  ['svc_beardcolor', 'Beard color', 'Beard & shave', 199, 20, 'M', 30, true, '🖌️'],
  ['svc_cleanup', 'Face cleanup', 'Face', 299, 30, 'U', 30, true, '🧖'],
  ['svc_dtan', 'D-tan', 'Face', 399, 30, 'U', 30, true, '🌞'],
  ['svc_facial', 'Facial', 'Face', 599, 45, 'U', 30, false, '🌸'],
  ['svc_threading', 'Threading', 'Face', 49, 10, 'F', 15, false, '🧵'],
  ['svc_headmassage', 'Head massage', 'Relax', 199, 20, 'U', 0, true, '💆‍♂️'],
  ['svc_facemassage', 'Face massage', 'Relax', 149, 15, 'U', 0, false, '😌'],
  ['svc_footmassage', 'Foot massage', 'Relax', 249, 20, 'U', 0, false, '🦶'],
  ['svc_wcut', "Women's haircut", 'Women', 399, 45, 'F', 40, false, '💇‍♀️'],
  ['svc_blowdry', 'Blow-dry', 'Women', 299, 30, 'F', 0, false, '💨'],
  ['svc_wax', 'Waxing (arms)', 'Women', 199, 20, 'F', 21, false, '🌷'],
  ['svc_mani', 'Manicure', 'Women', 349, 30, 'F', 30, false, '💅'],
  ['svc_pedi', 'Pedicure', 'Women', 449, 40, 'F', 30, false, '🦶'],
  ['svc_groom', 'Groom package', 'Packages', 2499, 180, 'M', 0, false, '🤵'],
  ['svc_monthly', 'Monthly grooming pack (2 haircuts + 4 beard trims)', 'Packages', 699, 30, 'M', 30, false, '📦'],
];

export const CATEGORIES = ['Hair', 'Beard & shave', 'Face', 'Relax', 'Women', 'Packages'];

const MEN = [
  'Amit Patel', 'Karan Mehta', 'Deepak Yadav', 'Vikram Singh', 'Rohit Jain', 'Sandeep Chouhan', 'Arjun Malviya', 'Nikhil Joshi',
  'Manish Agrawal', 'Saurabh Tiwari', 'Ankit Gupta', 'Mohit Rathore', 'Ravi Kushwaha', 'Harsh Vyas', 'Aakash Soni', 'Pankaj Verma',
  'Gaurav Dubey', 'Abhishek Mishra', 'Yash Khandelwal', 'Tarun Parmar', 'Sumit Bansal', 'Faisal Qureshi', 'Imtiyaz Sheikh',
  'Kunal Saxena', 'Varun Pandey', 'Lokesh Chouhan', 'Shubham Patidar', 'Ajay Solanki', 'Rajat Goyal',
];
const WOMEN = ['Priya Sharma', 'Neha Jain', 'Pooja Malviya', 'Sneha Agrawal', 'Kavita Joshi', 'Ritu Verma', 'Anjali Patidar', 'Shruti Dubey', 'Megha Rathore', 'Ayesha Khan'];
const FIRST_M = ['Rakesh', 'Vivek', 'Naveen', 'Alok', 'Sachin', 'Hemant', 'Dinesh', 'Prakash', 'Jitendra', 'Sanjay', 'Rohan', 'Aditya', 'Aman', 'Irfan', 'Salman'];
const FIRST_F = ['Komal', 'Swati', 'Nisha', 'Rashmi', 'Sonal', 'Divya', 'Payal', 'Simran', 'Tanvi', 'Zoya'];
const LAST = ['Sharma', 'Jain', 'Verma', 'Patel', 'Joshi', 'Yadav', 'Agrawal', 'Gupta', 'Rathore', 'Solanki', 'Dubey', 'Khan', 'Malviya'];

type Profile = 'regular' | 'beard' | 'women' | 'parent' | 'premium' | 'churned';

function slugify(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function seedDB(now: Date): DB {
  const r = rng(20261202);
  const windowStart = startOfDay(addDays(now, -Math.round(DEMO_MONTHS_OF_BILLS * 30.4)));
  const initials = DEMO_SALON_NAME.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w)).map((w) => w[0].toUpperCase()).join('').slice(0, 3) || 'SL';

  const salon: Salon = {
    id: SALON_ID,
    slug: slugify(`${DEMO_SALON_NAME} ${DEMO_CITY}`),
    name: DEMO_SALON_NAME,
    city: DEMO_CITY,
    color: '#4338ca',
    address: `Shop 4, Main Market, ${DEMO_CITY}`,
    mapsLink: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`Main Market ${DEMO_CITY}`)}`,
    reviewLink: '', // owner pastes their Google review link in Settings
    phone: '5550000000',
    ownerName: 'Sunil',
    ownerWhatsApp: '5550000000',
    openTime: '10:00',
    closeTime: '21:00',
    weeklyOff: null,
    chairs: 3,
    slotMinutes: 30,
    walletPacks: [
      { id: 'pack_500', pay: 500, get: 550 },
      { id: 'pack_1000', pay: 1000, get: 1150 },
      { id: 'pack_2000', pay: 2000, get: 2400 },
    ],
    bonusExpiry: { enabled: true, months: 6 },
    referral: { friendDiscount: 50, reward: 100, monthlyLimit: 5 },
    reminders: { enabled: true, fromHour: 10, toHour: 20, gapDays: 7, maxUnanswered: 3 },
    defaultLang: 'hinglish',
    gst: { enabled: false, gstin: '23ABCDE1234F1Z5', rate: 18, inclusive: true },
    billPrefix: initials,
    billSeq: 0,
    birthdayGift: { enabled: true, amount: 100 },
    winBack: { enabled: true, days: 45, percent: 20 },
    happyHours: [{ id: 'hh_1', days: [1, 2, 3, 4], startHour: 14, endHour: 17, percent: 20, active: true }],
    createdAt: addMonths(now, -8).toISOString(),
  };

  const services: Service[] = SERVICES.map(([id, name, category, price, minutes, gender, returnDays, isAddon, emoji]) => ({
    id, salonId: SALON_ID, name, category, price, minutes, gender, returnDays, isAddon, emoji, active: true,
  }));
  const svc = new Map(services.map((s) => [s.id, s]));

  const combos: Combo[] = [
    { id: 'cmb_1', salonId: SALON_ID, name: 'Haircut + Beard trim + Head massage', serviceIds: ['svc_haircut', 'svc_beard', 'svc_headmassage'], price: 449, active: true },
    { id: 'cmb_2', salonId: SALON_ID, name: 'Haircut + Hair wash', serviceIds: ['svc_haircut', 'svc_wash'], price: 229, active: true },
    { id: 'cmb_3', salonId: SALON_ID, name: 'Face cleanup + D-tan', serviceIds: ['svc_cleanup', 'svc_dtan'], price: 599, active: true },
  ];

  const menIds = services.filter((s) => s.gender !== 'F').map((s) => s.id);
  const barbers: Barber[] = [
    { id: 'brb_raju', salonId: SALON_ID, name: 'Raju Verma', phone: '5550000101', serviceIds: menIds, commission: 30, attendance: {}, active: true, color: '#257de0' },
    { id: 'brb_imran', salonId: SALON_ID, name: 'Imran Ali', phone: '5550000102', serviceIds: menIds, commission: 30, attendance: {}, active: true, color: '#f47230' },
    { id: 'brb_pooja', salonId: SALON_ID, name: 'Pooja Sen', phone: '5550000103', serviceIds: services.map((s) => s.id), commission: 35, attendance: {}, active: true, color: '#00b894' },
  ];
  for (const b of barbers) {
    for (let i = 1; i <= 40; i++) {
      const k = dayKey(addDays(now, -i));
      b.attendance[k] = r.weighted([['P', 92], ['A', 4], ['H', 4]] as const);
    }
    b.attendance[dayKey(now)] = 'P';
  }

  const d: DB = {
    version: 2,
    seededAt: now.toISOString(),
    salonId: SALON_ID,
    salons: [salon],
    services,
    combos,
    barbers,
    customers: [],
    walletTxns: [],
    bills: [],
    bookings: [],
    queue: [],
    messages: [],
    referrals: [],
    expenses: [],
    ratings: [],
    offers: [
      { id: 'off_shaadi', salonId: SALON_ID, title: 'Shaadi Season Special', kind: 'percent', value: 10, from: dayKey(addDays(now, -18)), to: dayKey(addDays(now, 45)), active: true, note: 'Groom package aur sab services par' },
      { id: 'off_diwali', salonId: SALON_ID, title: 'Diwali Dhamaka', kind: 'percent', value: 15, from: dayKey(addDays(now, -45)), to: dayKey(addDays(now, -25)), active: false },
    ],
    templates: [...REMINDER_TEMPLATES, ...SYSTEM_TEMPLATES].map((t) => ({ ...t, salonId: SALON_ID })),
    ui: { lang: 'hinglish', customerId: DEMO_CUSTOMER_ID, barberId: 'brb_raju' },
  };

  // ───────── customers ─────────
  // Sample numbers use the 555 range, which is not an Indian mobile series, so a
  // demo tap on "Send on WhatsApp" can never reach a real person.
  const usedPhones = new Set<string>([DEMO_PHONE]);
  const phone = () => {
    for (;;) {
      const p = '555' + String(r.int(1000000, 9999999));
      if (!usedPhones.has(p)) return usedPhones.add(p), p;
    }
  };

  interface Plan {
    id: ID;
    name: string;
    gender: Gender;
    profile: Profile;
    joined: Date;
    old: boolean;
    fav: ID;
    freq: number;
    topups: boolean;
    refBy?: ID;
  }

  const plans: Plan[] = [];
  const total = Math.max(5, DEMO_CUSTOMER_COUNT) - 1; // Rahul is hand-made below
  for (let i = 0; i < total; i++) {
    const female = i % 4 === 3 && plans.filter((p) => p.gender === 'F').length < Math.round(total * 0.25);
    const fromList = female ? WOMEN[plans.filter((p) => p.gender === 'F').length] : MEN[plans.filter((p) => p.gender === 'M').length];
    const name = fromList ?? `${r.pick(female ? FIRST_F : FIRST_M)} ${r.pick(LAST)}`;
    const profile: Profile = female
      ? r.chance(0.12) ? 'churned' : 'women'
      : r.weighted<Profile>([['regular', 46], ['beard', 22], ['parent', 9], ['premium', 8], ['churned', 15]]);
    const old = r.chance(0.62);
    const joined = old ? addDays(windowStart, -r.int(25, 330)) : addDays(windowStart, r.int(2, 82));
    const fav = female ? (r.chance(0.85) ? 'brb_pooja' : 'brb_raju') : r.weighted<ID>([['brb_raju', 46], ['brb_imran', 40], ['brb_pooja', 14]]);
    const freq =
      profile === 'beard' ? r.int(7, 12) : profile === 'women' ? r.int(22, 38) : profile === 'premium' ? r.int(12, 20) : profile === 'parent' ? r.int(20, 30) : r.int(16, 28);
    plans.push({ id: `cus_${pad(i + 1, 3)}`, name, gender: female ? 'F' : 'M', profile, joined, old, fav, freq, topups: r.chance(0.4) });
  }

  // Rahul — the demo login. Joined 7 months ago, wallet with an old bonus that expires soon.
  const rahulJoined = addMonths(now, -7);
  const birthdayYesterday = addDays(now, -1);

  // Create customers in join order so referral codes exist before friends join.
  const creation = [
    { id: DEMO_CUSTOMER_ID, joined: rahulJoined },
    ...plans.map((p) => ({ id: p.id, joined: p.joined })),
  ].sort((a, b) => a.joined.getTime() - b.joined.getTime());

  // Pick referrers: new customers are sometimes referred by an older one (Rahul refers two).
  const newOnes = plans.filter((p) => !p.old).sort((a, b) => a.joined.getTime() - b.joined.getTime());
  newOnes.slice(0, 2).forEach((p) => (p.refBy = DEMO_CUSTOMER_ID));
  const olds = plans.filter((p) => p.old);
  newOnes.slice(2).forEach((p) => {
    if (r.chance(0.35) && olds.length) p.refBy = r.pick(olds).id;
  });

  const idMap = new Map<string, Customer>();
  for (const row of creation) {
    if (row.id === DEMO_CUSTOMER_ID) {
      const c = createCustomer(d, { name: 'Rahul Sharma', phone: DEMO_PHONE, gender: 'M', consent: true, at: rahulJoined, silent: true });
      c.id = DEMO_CUSTOMER_ID;
      c.birthday = `${pad(birthdayYesterday.getMonth() + 1)}-${pad(birthdayYesterday.getDate())}`;
      c.notes = 'Short sides, no gel. Side parting left.';
      c.reminderChannel = 'both';
      idMap.set(row.id, c);
      continue;
    }
    const p = plans.find((x) => x.id === row.id)!;
    const refCode = p.refBy ? idMap.get(p.refBy)?.referralCode : undefined;
    const c = createCustomer(d, {
      name: p.name,
      phone: phone(),
      gender: p.gender,
      consent: r.chance(0.82),
      refCode,
      at: p.joined,
      silent: true,
    });
    // keep referral record pointing at the stable id
    for (const ref of d.referrals) if (ref.friendCustomerId === c.id) ref.friendCustomerId = p.id;
    c.id = p.id;
    if (p.refBy) c.referredBy = p.refBy;
    const bdayMonth = r.chance(0.12) ? now.getMonth() : r.int(0, 11);
    c.birthday = `${pad(bdayMonth + 1)}-${pad(r.int(1, 28))}`;
    if (r.chance(0.2)) c.notes = r.pick(['Fade on sides, 2 number', 'No machine on top', 'Allergic to strong hair color', 'Prefers Imran', 'Beard shape: short boxed', 'Kids ko cartoon chalao 😄', 'Likes hot towel']);
    idMap.set(p.id, c);
  }
  // referral records point at the stable ids
  for (const ref of d.referrals) {
    const friend = d.customers.find((c) => c.id === ref.friendCustomerId);
    if (friend?.referredBy) ref.referrerId = friend.referredBy;
  }

  // ───────── events: visits and top-ups, processed in time order ─────────
  interface Ev {
    at: Date;
    customerId: ID;
    items: BillItem[];
    barberId: ID;
    topup?: { pay: number; get: number; mode: PayMode };
    payMode?: BillDraft['payMode'];
    walletUse?: number;
    useOffer?: boolean;
  }
  const events: Ev[] = [];
  const item = (id: ID): BillItem => {
    const s = svc.get(id)!;
    return { serviceId: id, serviceIds: [id], name: s.name, price: s.price, isAddon: s.isAddon };
  };
  const combo = (id: ID): BillItem => {
    const c = combos.find((x) => x.id === id)!;
    return { comboId: id, serviceIds: c.serviceIds, name: c.name, price: c.price, isAddon: false };
  };

  const hourW: [number, number][] = [[10, 1], [11, 2], [12, 2], [13, 1.4], [14, 0.7], [15, 0.6], [16, 0.9], [17, 2.2], [18, 3], [19, 3.4], [20, 2.6]];
  const visitTime = (day: Date): Date | null => {
    let x = new Date(day);
    if (x.getDay() >= 1 && x.getDay() <= 4 && r.chance(0.25)) x = addDays(x, 6 - x.getDay() + (r.chance(0.5) ? 0 : 1));
    const h = r.weighted(hourW);
    const t = new Date(x.getFullYear(), x.getMonth(), x.getDate(), h, r.pick([0, 5, 10, 15, 20, 30, 35, 40, 45, 50]));
    if (t.getTime() > now.getTime() - 20 * 60000) return null;
    return t;
  };

  for (const p of plans) {
    const first = p.old ? addDays(windowStart, r.int(0, p.freq)) : p.joined;
    const churnEnd = addDays(windowStart, r.int(4, 26));
    let t = first;
    let n = 0;
    let topped = false;
    while (t.getTime() <= now.getTime()) {
      if (p.profile === 'churned' && t > churnEnd) break;
      const at = visitTime(t);
      if (at && at >= windowStart) {
        const items: BillItem[] = [];
        const add = (id: ID) => !items.some((i) => i.serviceIds.includes(id)) && items.push(item(id));
        switch (p.gender === 'F' ? 'women' : p.profile) {
          case 'women': {
            const main = r.weighted<ID>([['svc_wcut', 30], ['svc_threading', 25], ['svc_spa', 12], ['svc_facial', 10], ['svc_mani', 8], ['svc_color', 6], ['svc_wax', 9]]);
            add(main);
            if (r.chance(0.45)) add('svc_threading');
            if (r.chance(0.18)) add(r.pick(['svc_blowdry', 'svc_pedi', 'svc_cleanup', 'svc_wash']));
            break;
          }
          case 'beard':
            if (n % 3 === 0) add('svc_haircut');
            add(r.chance(0.8) ? 'svc_beard' : r.pick(['svc_shave', 'svc_beardstyle']));
            if (r.chance(0.12)) add('svc_headmassage');
            if (r.chance(0.05)) add('svc_beardcolor');
            break;
          case 'parent':
            add('svc_haircut');
            items.push(item('svc_kids'));
            if (r.chance(0.3)) items.push({ ...item('svc_kids') });
            if (r.chance(0.2)) add('svc_beard');
            break;
          case 'premium':
            if (r.chance(0.25)) items.push(combo('cmb_1'));
            else {
              add('svc_haircut');
              if (r.chance(0.6)) add('svc_beard');
            }
            if (r.chance(0.3)) add(r.pick(['svc_dtan', 'svc_cleanup', 'svc_facial', 'svc_spa', 'svc_color']));
            if (r.chance(0.25)) add('svc_headmassage');
            break;
          default:
            if (r.chance(0.12)) items.push(combo('cmb_1'));
            else if (r.chance(0.08)) items.push(combo('cmb_2'));
            else {
              add('svc_haircut');
              if (r.chance(0.45)) add('svc_beard');
              if (r.chance(0.22)) add('svc_headmassage');
              if (r.chance(0.25)) add('svc_wash');
              if (r.chance(0.06)) add(r.pick(['svc_cleanup', 'svc_dtan', 'svc_beardcolor', 'svc_dandruff']));
            }
        }
        const barberId = r.chance(0.78) ? p.fav : r.pick(barbers).id;
        const ev: Ev = { at, customerId: p.id, items, barberId, useOffer: r.chance(0.3) };
        if (p.topups && !topped && n >= (p.old ? 0 : 1) && r.chance(0.5)) {
          const pk = r.weighted<[number, number]>([[[500, 550], 48], [[1000, 1150], 36], [[2000, 2400], 16]]);
          ev.topup = { pay: pk[0], get: pk[1], mode: r.chance(0.65) ? 'upi' : 'cash' };
          topped = true;
        }
        events.push(ev);
        n++;
      }
      t = addDays(t, p.freq + r.int(-3, 4));
    }
  }

  // Groom package for one premium customer in wedding season
  const premium = plans.find((p) => p.profile === 'premium');
  if (premium) {
    const at = new Date(addDays(now, -9).setHours(11, 30, 0, 0));
    events.push({ at, customerId: premium.id, items: [item('svc_groom')], barberId: 'brb_raju', payMode: 'upi' });
  }

  // Rahul's visits (hand-made so his screens tell a clear story)
  const rahulAt = (daysAgo: number, h: number, m = 0) => new Date(addDays(now, -daysAgo).setHours(h, m, 0, 0));
  events.push(
    { at: rahulAt(82, 19, 10), customerId: DEMO_CUSTOMER_ID, items: [item('svc_haircut'), item('svc_beard')], barberId: 'brb_raju', payMode: 'upi', walletUse: 0 },
    { at: rahulAt(57, 18, 40), customerId: DEMO_CUSTOMER_ID, items: [combo('cmb_2')], barberId: 'brb_raju', payMode: 'upi', walletUse: 0 },
    { at: rahulAt(45, 12, 15), customerId: DEMO_CUSTOMER_ID, items: [item('svc_beard'), item('svc_headmassage')], barberId: 'brb_imran', payMode: 'cash', walletUse: 0 },
    { at: rahulAt(22, 19, 30), customerId: DEMO_CUSTOMER_ID, items: [item('svc_haircut'), item('svc_headmassage'), item('svc_wash')], barberId: 'brb_raju', payMode: 'upi', walletUse: 350 },
  );

  // Rahul's old top-up (≈6 months ago): its ₹400 bonus partly remains and expires in 5 days.
  const rahul = idMap.get(DEMO_CUSTOMER_ID)!;
  const oldTopup = addDays(addMonths(now, -6), 5);
  topUp(d, rahul.id, 2000, 2400, { byRole: 'customer', byName: 'Rahul Sharma', payMode: 'upi', at: oldTopup, silent: true });

  events.sort((a, b) => a.at.getTime() - b.at.getTime());
  const recent = addDays(now, -3).getTime();

  for (const ev of events) {
    const c = d.customers.find((x) => x.id === ev.customerId);
    if (!c) continue;
    if (!isPresent(barbers.find((b) => b.id === ev.barberId)!, ev.at)) {
      const alt = barbers.find((b) => isPresent(b, ev.at));
      if (alt) ev.barberId = alt.id;
    }
    if (ev.topup) {
      topUp(d, c.id, ev.topup.pay, ev.topup.get, { byRole: 'owner', byName: 'Counter', payMode: ev.topup.mode, at: new Date(ev.at.getTime() - 60000), silent: ev.at.getTime() < recent });
    }
    const bal = walletBalance(c).total;
    const autoWallet = bal >= 100;
    const payMode: BillDraft['payMode'] = ev.payMode ?? r.weighted<BillDraft['payMode']>([['upi', 55], ['cash', 34], ['card', 7], ['split', 4]]);
    const draft: BillDraft = {
      customerId: c.id,
      barberId: ev.barberId,
      items: ev.items,
      useHappyHour: true,
      offerId: ev.useOffer ? 'off_shaadi' : undefined,
      manualDiscount: 0,
      useReferral: true,
      walletUse: ev.walletUse === undefined ? (autoWallet ? bal : 0) : ev.walletUse,
      payMode: payMode === 'split' ? 'upi' : payMode,
    };
    try {
      const bill = createBill(d, draft, { byRole: 'owner', byName: 'Counter', at: ev.at, silent: ev.at.getTime() < recent });
      if (ev.at.getTime() < now.getTime() - 86400000 && c.id !== DEMO_CUSTOMER_ID && r.chance(0.45)) {
        rateBill(d, bill.id, r.weighted([[5, 60], [4, 28], [3, 9], [2, 3]]), undefined, new Date(ev.at.getTime() + 3 * 3600000));
      }
    } catch {
      /* skip impossible sample visits */
    }
  }

  // Invites that have not joined yet (Rahul invited Vivek)
  try {
    inviteFriend(d, DEMO_CUSTOMER_ID, 'Vivek Rao', '5550000201', addDays(now, -6));
  } catch {
    /* ignore */
  }
  for (let i = 0; i < 4; i++) {
    const ref = r.pick(olds);
    try {
      inviteFriend(d, ref.id, `${r.pick(FIRST_M)} ${r.pick(LAST)}`, phone(), addDays(now, -r.int(1, 40)));
    } catch {
      /* ignore */
    }
  }

  // Rahul's birthday (yesterday): ₹100 bonus + message
  walletCredit(d, rahul, 0, salon.birthdayGift.amount, { type: 'birthday', byRole: 'system', byName: 'System', reason: `Birthday gift ${birthdayYesterday.getFullYear()}`, at: new Date(birthdayYesterday.setHours(10, 0, 0, 0)) });
  pushMessage(d, { toName: rahul.name, toPhone: rahul.phone, kind: 'birthday', channel: 'both', customerId: rahul.id, text: `Happy Birthday Rahul! 🎂 Aapke wallet mein ₹${salon.birthdayGift.amount} ka gift daal diya hai.` }, birthdayYesterday);

  // Past reminders for Rahul (inbox) and the Shaadi offer
  const rem = (daysAgo: number, tplId: string, text: string) =>
    pushMessage(d, { toName: rahul.name, toPhone: rahul.phone, kind: 'reminder', channel: 'both', customerId: rahul.id, text, templateId: tplId, link: '/c/book' }, rahulAt(daysAgo, 11, 5));
  rem(59, 'tpl_r3', 'Mirror ne complain kiya hai… fresh look ka time aa gaya 🪞');
  rem(24, 'tpl_r2', 'Rahul ji, 21 din ho gaye! Baal bol rahe hain: ab toh cut karwa do 😄');
  pushMessage(d, { toName: rahul.name, toPhone: rahul.phone, kind: 'offer', channel: 'both', customerId: rahul.id, text: 'Shaadi Season Special 🎉 Sab services par 10% off. Slot book karein!', link: '/c/book' }, rahulAt(14, 12, 0));
  rahul.reminder = { lastSentAt: rahulAt(24, 11, 5).toISOString(), lastTemplateId: 'tpl_r2', unanswered: 0 };

  // Reminder history for others: some overdue customers were already nudged (1–3 times).
  for (const c of d.customers) {
    if (c.id === DEMO_CUSTOMER_ID) continue;
    const bills = d.bills.filter((b) => b.customerId === c.id).sort((a, b) => b.at.localeCompare(a.at));
    if (!bills.length) continue;
    let minDays = 99;
    for (const it of bills[0].items) for (const sid of it.serviceIds) {
      const s = svc.get(sid);
      if (s && s.returnDays > 0) minDays = Math.min(minDays, s.returnDays);
    }
    if (minDays === 99) continue;
    const due = addDays(startOfDay(new Date(bills[0].at)), minDays);
    if (due >= startOfDay(now) || !r.chance(0.7)) continue;
    let t = addDays(due, 1);
    let count = 0;
    const tpls = REMINDER_TEMPLATES.filter((x) => x.when === 'any' || (x.when === 'male' && c.gender === 'M') || (x.when === 'female' && c.gender === 'F'));
    while (t < now && count < 3) {
      const at = new Date(new Date(t).setHours(r.int(10, 19), r.pick([0, 15, 30]), 0, 0));
      if (at > now) break;
      const tp = tpls[(count + c.name.length) % tpls.length];
      const text = tp.text.replace('{name}', c.name.split(' ')[0]).replace('{days}', String(minDays + 1 + count * 7)).replace('{slot}', '6:30 pm');
      pushMessage(d, { toName: c.name, toPhone: c.phone, kind: 'reminder', channel: c.consentWhatsApp ? c.reminderChannel : 'app', customerId: c.id, text, templateId: tp.id, link: '/c/book' }, at);
      c.reminder = { lastSentAt: at.toISOString(), lastTemplateId: tp.id, unanswered: count + 1 };
      count++;
      t = addDays(t, 7 + r.int(0, 3));
    }
  }

  // Bookings for today (later) and tomorrow
  const bookable = d.customers.filter((c) => c.id !== DEMO_CUSTOMER_ID);
  for (const [dayOffset, count] of [[0, 4], [1, 6]] as const) {
    const day = startOfDay(addDays(now, dayOffset));
    for (let i = 0; i < count; i++) {
      const c = r.pick(bookable);
      if (d.bookings.some((b) => b.customerId === c.id)) continue;
      const ids = c.gender === 'F' ? ['svc_wcut'] : r.chance(0.5) ? ['svc_haircut', 'svc_beard'] : ['svc_haircut'];
      const slots = freeSlots(d, day, 30, undefined, now);
      if (!slots.length) break;
      const slot = slots[r.int(0, Math.min(slots.length - 1, 14))];
      try {
        createBooking(d, { customerId: c.id, serviceIds: ids, start: slot.start, source: r.chance(0.6) ? 'app' : 'reminder', at: now, silent: true });
      } catch {
        /* slot taken */
      }
    }
  }

  // Walk-in queue (only while the salon is open)
  const h = now.getHours();
  if (h >= 10 && h < 20) {
    const walkins = [
      { name: 'Suresh (walk-in)', ids: ['svc_haircut'], ago: 19 },
      { name: r.pick(bookable).name, ids: ['svc_haircut', 'svc_beard'], ago: 12 },
      { name: 'Manoj (walk-in)', ids: ['svc_shave'], ago: 5 },
    ];
    for (const w of walkins) {
      const c = d.customers.find((x) => x.name === w.name);
      joinQueue(d, { customerId: c?.id, name: w.name, phone: c?.phone, serviceIds: w.ids, at: new Date(now.getTime() - w.ago * 60000) });
    }
  }

  // Expenses scale with sample revenue so the profit card looks sane at any sample size.
  const fullMonths = new Map<string, number>();
  for (const b of d.bills) {
    const k = dayKey(b.at).slice(0, 7);
    fullMonths.set(k, (fullMonths.get(k) ?? 0) + b.total);
  }
  const monthly = [...fullMonths.values()].sort((a, b) => b - a).slice(0, 2);
  const R = Math.max(15000, sum(monthly, (x) => x) / Math.max(1, monthly.length));
  const round = (x: number, to: number) => Math.max(to, Math.round(x / to) * to);
  for (let m = startOfMonth(windowStart); m <= now; m = addMonths(m, 1)) {
    const at = (day: number) => new Date(m.getFullYear(), m.getMonth(), day);
    const rows: [number, 'rent' | 'salary' | 'products' | 'electricity' | 'other', number, string][] = [
      [1, 'rent', round(R * 0.2, 500), 'Dukaan ka kiraya'],
      [1, 'salary', round(R * 0.08, 500), 'Helper (safai) salary'],
      [7, 'electricity', round(R * 0.045 * (0.9 + r.next() * 0.25), 10), 'Bijli bill'],
      [10, 'products', round(R * 0.04 * (0.8 + r.next() * 0.4), 10), 'Shampoo, gel, blades'],
      [22, 'products', round(R * 0.03 * (0.8 + r.next() * 0.4), 10), 'Hair color, cream'],
      [15, 'other', round(R * 0.012 * (0.7 + r.next() * 0.6), 10), 'Chai-paani, safai saman'],
    ];
    for (const [day, category, amount, note] of rows) {
      const date = at(day);
      if (date > now) continue;
      d.expenses.push({ id: `exp_${dayKey(date)}_${category}_${day}`, salonId: SALON_ID, date: dayKey(date), category, amount, note });
    }
  }

  // Old notifications are already delivered; anything from the last few minutes stays queued.
  for (const m of d.messages) m.status = 'sent';
  return d;
}
