import type { Combo, Gender, ID, Salon, Service, Template } from './types';
import { templatesFor } from './templates';
import type { Lang } from './types';

// What a new salon starts with. The owner can edit, add or delete all of it.

export const CATEGORIES = ['Hair', 'Beard & shave', 'Face', 'Relax', 'Women', 'Packages'];

type S = [id: string, name: string, category: string, price: number, minutes: number, gender: Gender, returnDays: number, isAddon: boolean, emoji: string];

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

export function defaultServices(salonId: ID): Service[] {
  return SERVICES.map(([id, name, category, price, minutes, gender, returnDays, isAddon, emoji]) => ({
    id, salonId, name, category, price, minutes, gender, returnDays, isAddon, emoji, active: true,
  }));
}

export function defaultCombos(salonId: ID): Combo[] {
  return [
    { id: 'cmb_1', salonId, name: 'Haircut + Beard trim + Head massage', serviceIds: ['svc_haircut', 'svc_beard', 'svc_headmassage'], price: 449, active: true },
    { id: 'cmb_2', salonId, name: 'Haircut + Hair wash', serviceIds: ['svc_haircut', 'svc_wash'], price: 229, active: true },
    { id: 'cmb_3', salonId, name: 'Face cleanup + D-tan', serviceIds: ['svc_cleanup', 'svc_dtan'], price: 599, active: true },
  ];
}

export function defaultTemplates(salonId: ID, lang: Lang): (Template & { salonId: ID })[] {
  return templatesFor(lang).map((t) => ({ ...t, salonId }));
}

export function slugify(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
}

export function newSalon(input: { id: ID; slug: string; name: string; city: string; address: string; ownerName: string; ownerUid: string; ownerEmail: string; phone: string; lang: Lang; now: Date }): Salon {
  const initials =
    input.name
      .split(/\s+/)
      .filter((w) => /^[A-Za-z]/.test(w))
      .map((w) => w[0].toUpperCase())
      .join('')
      .slice(0, 3) || 'SL';
  const phone10 = input.phone.replace(/\D/g, '').slice(-10);
  return {
    id: input.id,
    _v: 1,
    slug: input.slug,
    ownerUid: input.ownerUid,
    ownerEmail: input.ownerEmail,
    upiId: '',
    name: input.name,
    city: input.city,
    color: '#4338ca',
    address: input.address,
    mapsLink: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${input.name} ${input.address} ${input.city}`)}`,
    reviewLink: '',
    phone: phone10,
    ownerName: input.ownerName,
    ownerWhatsApp: phone10,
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
    defaultLang: input.lang,
    gst: { enabled: false, gstin: '', rate: 18, inclusive: true },
    billPrefix: initials,
    billSeq: 0,
    birthdayGift: { enabled: true, amount: 100 },
    winBack: { enabled: true, days: 45, percent: 20 },
    happyHours: [{ id: 'hh_1', days: [1, 2, 3, 4], startHour: 14, endHour: 17, percent: 20, active: true }],
    createdAt: input.now.toISOString(),
  };
}
