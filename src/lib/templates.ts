import type { Template } from './types';

// Reminder lines (Zomato / Swiggy style). They rotate so a customer never
// gets the same line twice in a row. Placeholders: {name} {slot} {balance} {days}
export const REMINDER_TEMPLATES: Template[] = [
  { id: 'tpl_r1', kind: 'reminder', label: 'Sir, baal set', when: 'male', slotDay: 'today', active: true, text: 'Sir, baal set karwa lijiye, aaj shaam {slot} ka slot khaali hai ✂️' },
  { id: 'tpl_r2', kind: 'reminder', label: 'Din ho gaye', when: 'any', active: true, text: '{name} ji, {days} din ho gaye! Baal bol rahe hain: ab toh cut karwa do 😄' },
  { id: 'tpl_r3', kind: 'reminder', label: 'Mirror complain', when: 'any', active: true, text: 'Mirror ne complain kiya hai… fresh look ka time aa gaya 🪞' },
  { id: 'tpl_r4', kind: 'reminder', label: 'Weekend plan', when: 'weekend', slotDay: 'tomorrow', active: true, text: 'Weekend plan? Pehle fresh haircut, phir selfie 📸 Kal {slot} free hai.' },
  { id: 'tpl_r5', kind: 'reminder', label: 'Beard wild', when: 'beard', active: true, text: 'Beard thodi wild ho gayi? 🧔 ₹99 mein trim, 15 minute ka kaam.' },
  { id: 'tpl_r6', kind: 'reminder', label: 'Wallet balance', when: 'wallet', active: true, text: 'Aapke wallet mein ₹{balance} pade hain, aaj use kar lijiye 💰' },
  { id: 'tpl_r7', kind: 'reminder', label: 'Head massage', when: 'massage', active: true, text: 'Thaka hua din? 20 minute head massage, sirf ₹199 😌' },
  { id: 'tpl_r8', kind: 'reminder', label: 'Shaadi season', when: 'wedding', active: true, text: 'Shaadi ka season hai 💍 Groom package ready hai, slot jaldi book kijiye.' },
  { id: 'tpl_r9', kind: 'reminder', label: 'Birthday gift', when: 'birthday', active: true, text: 'Happy Birthday {name}! 🎂 Aapke wallet mein ₹100 ka gift daal diya hai.' },
  { id: 'tpl_r10', kind: 'reminder', label: 'Win-back', when: 'winback', active: true, text: 'Bahut din ho gaye 😢 Wapas aaiye, is hafte haircut par 20% off.' },
  { id: 'tpl_r11', kind: 'reminder', label: 'Happy hours', when: 'happyhour', active: true, text: 'Dopahar 2–5 baje salon khaali hai. Aaj aaiye, line nahi lagegi 😎' },
  { id: 'tpl_r12', kind: 'reminder', label: "Ma'am hair spa", when: 'female', slotDay: 'tomorrow', active: true, text: "Ma'am, hair spa ka time ho gaya 💆‍♀️ Kal {slot} ka slot khaali hai." },
];

export const SYSTEM_TEMPLATES: Template[] = [
  {
    id: 'tpl_bill', kind: 'system', key: 'bill', label: 'Bill', active: true,
    text: '🧾 *{salon}*\nBill {billNo} · {date}\n{items}\n*Total: ₹{total}*{walletLine}\n\nShukriya {name} ji! 🙏 Agli baar app se slot book karein: {link}',
  },
  {
    id: 'tpl_welcome', kind: 'system', key: 'welcome', label: 'Welcome (new customer)', active: true,
    text: 'Namaste {name} ji! 🙏 *{salon}* mein swagat hai.\nWallet offer: ₹{packPay} do, ₹{packGet} ki service lo 💰\nApna salon app (download nahi karna): {link}',
  },
  {
    id: 'tpl_topup', kind: 'system', key: 'topup', label: 'Wallet top-up', active: true,
    text: '✅ ₹{paid} aapke {salon} wallet mein add ho gaye{bonusLine}.\nNaya balance: *₹{balance}*',
  },
  {
    id: 'tpl_booking', kind: 'system', key: 'booking', label: 'Booking confirmed', active: true,
    text: '📅 Booking pakki, {name} ji!\n{when} · {barber}\n{services}\n{salon}, {address}',
  },
  {
    id: 'tpl_referral', kind: 'system', key: 'referral', label: 'Referral reward', active: true,
    text: '🎉 {friend} ne apni pehli visit kar li! ₹{reward} aapke wallet mein add ho gaye. Balance: ₹{balance}',
  },
  {
    id: 'tpl_birthday', kind: 'system', key: 'birthday', label: 'Birthday gift', active: true,
    text: 'Happy Birthday {name}! 🎂 Aapke wallet mein ₹{gift} ka gift daal diya hai.',
  },
  {
    id: 'tpl_winback', kind: 'system', key: 'winback', label: 'Win-back (45+ days)', active: true,
    text: 'Bahut din ho gaye 😢 Wapas aaiye, is hafte haircut par {percent}% off.',
  },
  {
    id: 'tpl_offer', kind: 'system', key: 'offer', label: 'Festival / season offer', active: true,
    text: '{title} 🎉 {offerText}, {to} tak. Slot book karein: {link}',
  },
  {
    id: 'tpl_queue', kind: 'system', key: 'queue', label: 'Your turn (walk-in queue)', active: true,
    text: '{name} ji, aapki baari aa gayi! ✂️ {barber} aapka intezaar kar rahe hain.',
  },
  {
    id: 'tpl_summary', kind: 'system', key: 'summary', label: 'Owner closing summary', active: true,
    text: 'Aaj ki kamai: ₹{total} | {count} customers | {newCount} new',
  },
];

/** Added under every customer message so they can always opt out. */
export const STOP_LINE = '\n\nUpdates band karne ke liye STOP likhein.';

export const SAMPLE_VARS = {
  name: 'Rahul',
  slot: '6:30 pm',
  balance: '1,250',
  days: 25,
  salon: 'Kings Cut Salon',
  billNo: 'KC/26-27/0412',
  date: '2 Dec',
  items: '• Haircut ₹199\n• Beard trim ₹99',
  total: '298',
  walletLine: '\nWallet se: ₹298 · Baaki: ₹952',
  link: 'https://…/#/c/home',
  packPay: 500,
  packGet: 550,
  paid: 1000,
  bonusLine: ' + ₹150 bonus',
  when: 'Aaj, 6:30 pm',
  barber: 'Raju',
  services: 'Haircut, Beard trim',
  address: 'MG Road',
  friend: 'Amit',
  reward: 100,
  gift: 100,
  percent: 20,
  title: 'Diwali Dhamaka',
  offerText: 'Sab services par 15% off',
  to: '15 Nov',
  count: 31,
  newCount: 6,
};
