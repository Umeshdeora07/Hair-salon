import type { Lang, Template } from './types';

// WhatsApp messages, in Hindi and English. A new salon gets the set for the
// owner's language; every message can be edited in Owner → More → Offers & messages.
// Reminder lines rotate so a customer never gets the same line twice in a row.
// Placeholders: {name} {slot} {balance} {days}

type R = [id: string, when: Template['when'], slotDay: Template['slotDay'] | undefined, enLabel: string, en: string, hiLabel: string, hi: string];

const REMINDERS: R[] = [
  ['tpl_r1', 'male', 'today', 'Sir, haircut today', 'Sir, time for a fresh haircut? A {slot} slot is free this evening ✂️', 'सर, आज हेयरकट', 'सर, बाल सेट करवा लीजिए, आज शाम {slot} का स्लॉट ख़ाली है ✂️'],
  ['tpl_r2', 'any', undefined, 'Days since last cut', "{name}, it's been {days} days! Your hair is asking for a cut 😄", 'इतने दिन हो गए', '{name} जी, {days} दिन हो गए! बाल बोल रहे हैं: अब तो कट करवा दो 😄'],
  ['tpl_r3', 'any', undefined, 'Mirror complained', "Your mirror called… it's time for a fresh look 🪞", 'आईने की शिकायत', 'आईने ने शिकायत की है… नए लुक का समय आ गया 🪞'],
  ['tpl_r4', 'weekend', 'tomorrow', 'Weekend plan', 'Weekend plans? Fresh haircut first, then selfies 📸 {slot} is free tomorrow.', 'वीकेंड प्लान', 'वीकेंड का प्लान? पहले नया हेयरकट, फिर सेल्फ़ी 📸 कल {slot} ख़ाली है।'],
  ['tpl_r5', 'beard', undefined, 'Beard trim', 'Beard getting wild? 🧔 A trim for ₹99, done in 15 minutes.', 'दाढ़ी ट्रिम', 'दाढ़ी थोड़ी बढ़ गई? 🧔 ₹99 में ट्रिम, 15 मिनट का काम।'],
  ['tpl_r6', 'wallet', undefined, 'Wallet balance', 'You have ₹{balance} in your wallet — use it today 💰', 'वॉलेट बैलेंस', 'आपके वॉलेट में ₹{balance} पड़े हैं, आज इस्तेमाल कर लीजिए 💰'],
  ['tpl_r7', 'massage', undefined, 'Head massage', 'Tiring day? A 20-minute head massage for just ₹199 😌', 'हेड मसाज', 'थका हुआ दिन? 20 मिनट हेड मसाज, सिर्फ़ ₹199 😌'],
  ['tpl_r8', 'wedding', undefined, 'Wedding season', "It's wedding season 💍 The groom package is ready — book your slot early.", 'शादी का सीज़न', 'शादी का सीज़न है 💍 दूल्हा पैकेज तैयार है, स्लॉट जल्दी बुक कीजिए।'],
  ['tpl_r9', 'birthday', undefined, 'Birthday gift', "Happy Birthday {name}! 🎂 We've added a ₹100 gift to your wallet.", 'जन्मदिन तोहफ़ा', 'जन्मदिन मुबारक {name}! 🎂 आपके वॉलेट में ₹100 का तोहफ़ा डाल दिया है।'],
  ['tpl_r10', 'winback', undefined, 'Win-back', 'We miss you 😢 Come back this week and get 20% off a haircut.', 'वापस बुलाएँ', 'बहुत दिन हो गए 😢 वापस आइए, इस हफ़्ते हेयरकट पर 20% छूट।'],
  ['tpl_r11', 'happyhour', undefined, 'Happy hours', 'The salon is quiet 2–5 pm. Come in today, no waiting 😎', 'हैप्पी ऑवर', 'दोपहर 2–5 बजे सैलून ख़ाली रहता है। आज आइए, लाइन नहीं लगेगी 😎'],
  ['tpl_r12', 'female', 'tomorrow', "Ma'am, hair spa", "Ma'am, time for a hair spa 💆‍♀️ {slot} is free tomorrow.", 'मैडम, हेयर स्पा', 'मैडम, हेयर स्पा का समय हो गया 💆‍♀️ कल {slot} का स्लॉट ख़ाली है।'],
];

type S = [id: string, key: string, enLabel: string, en: string, hiLabel: string, hi: string];

const SYSTEM: S[] = [
  ['tpl_bill', 'bill', 'Bill', '🧾 *{salon}*\nBill {billNo} · {date}\n{items}\n*Total: ₹{total}*{walletLine}\n\nThank you, {name}! 🙏 Book your next visit: {link}', 'बिल', '🧾 *{salon}*\nबिल {billNo} · {date}\n{items}\n*कुल: ₹{total}*{walletLine}\n\nधन्यवाद {name} जी! 🙏 अगली बार ऐप से स्लॉट बुक करें: {link}'],
  ['tpl_welcome', 'welcome', 'Welcome (new customer)', 'Hello {name}! 🙏 Welcome to *{salon}*.\nWallet offer: pay ₹{packPay}, get services worth ₹{packGet} 💰\nYour salon app (no download needed): {link}', 'स्वागत (नया ग्राहक)', 'नमस्ते {name} जी! 🙏 *{salon}* में आपका स्वागत है।\nवॉलेट ऑफ़र: ₹{packPay} दें, ₹{packGet} की सर्विस लें 💰\nआपका सैलून ऐप (डाउनलोड नहीं करना): {link}'],
  ['tpl_topup', 'topup', 'Wallet top-up', '✅ ₹{paid} added to your {salon} wallet{bonusLine}.\nNew balance: *₹{balance}*', 'वॉलेट टॉप-अप', '✅ ₹{paid} आपके {salon} वॉलेट में जुड़ गए{bonusLine}।\nनया बैलेंस: *₹{balance}*'],
  ['tpl_booking', 'booking', 'Booking confirmed', '📅 Booking confirmed, {name}!\n{when} · {barber}\n{services}\n{salon}, {address}', 'बुकिंग पक्की', '📅 बुकिंग पक्की, {name} जी!\n{when} · {barber}\n{services}\n{salon}, {address}'],
  ['tpl_referral', 'referral', 'Referral reward', '🎉 {friend} finished their first visit! ₹{reward} added to your wallet. Balance: ₹{balance}', 'रेफ़रल इनाम', '🎉 {friend} ने अपनी पहली विज़िट कर ली! ₹{reward} आपके वॉलेट में जुड़ गए। बैलेंस: ₹{balance}'],
  ['tpl_birthday', 'birthday', 'Birthday gift', "Happy Birthday {name}! 🎂 We've added a ₹{gift} gift to your wallet.", 'जन्मदिन तोहफ़ा', 'जन्मदिन मुबारक {name}! 🎂 आपके वॉलेट में ₹{gift} का तोहफ़ा डाल दिया है।'],
  ['tpl_winback', 'winback', 'Win-back (45+ days)', 'We miss you 😢 Come back this week and get {percent}% off a haircut.', 'वापस बुलाएँ (45+ दिन)', 'बहुत दिन हो गए 😢 वापस आइए, इस हफ़्ते हेयरकट पर {percent}% छूट।'],
  ['tpl_offer', 'offer', 'Festival / season offer', '{title} 🎉 {offerText}, till {to}. Book a slot: {link}', 'त्योहार / सीज़न ऑफ़र', '{title} 🎉 {offerText}, {to} तक। स्लॉट बुक करें: {link}'],
  ['tpl_queue', 'queue', 'Your turn (walk-in queue)', "{name}, it's your turn! ✂️ {barber} is ready for you.", 'आपकी बारी (वॉक-इन)', '{name} जी, आपकी बारी आ गई! ✂️ {barber} आपका इंतज़ार कर रहे हैं।'],
  ['tpl_summary', 'summary', 'Owner closing summary', "Today's earnings: ₹{total} | {count} customers | {newCount} new", 'मालिक का रोज़ का सारांश', 'आज की कमाई: ₹{total} | {count} ग्राहक | {newCount} नए'],
];

export function templatesFor(lang: Lang): Template[] {
  const hi = lang === 'hi';
  return [
    ...REMINDERS.map(([id, when, slotDay, enLabel, en, hiLabel, hiText]): Template => ({ id, kind: 'reminder', when, slotDay, label: hi ? hiLabel : enLabel, text: hi ? hiText : en, active: true })),
    ...SYSTEM.map(([id, key, enLabel, en, hiLabel, hiText]): Template => ({ id, kind: 'system', key, label: hi ? hiLabel : enLabel, text: hi ? hiText : en, active: true })),
  ];
}

/** Added under every customer message so they can always opt out. */
export function stopLine(lang: Lang): string {
  return lang === 'hi' ? '\n\nसंदेश बंद करने के लिए STOP लिखें।' : '\n\nReply STOP to stop these messages.';
}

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
  walletLine: '\nWallet: ₹298 · Balance: ₹952',
  link: 'https://…/app/',
  packPay: 500,
  packGet: 550,
  paid: 1000,
  bonusLine: ' + ₹150 bonus',
  when: 'Today, 6:30 pm',
  barber: 'Raju',
  services: 'Haircut, Beard trim',
  address: 'MG Road',
  friend: 'Amit',
  reward: 100,
  gift: 100,
  percent: 20,
  title: 'Diwali Dhamaka',
  offerText: '15% off all services',
  to: '15 Nov',
  count: 31,
  newCount: 6,
};
