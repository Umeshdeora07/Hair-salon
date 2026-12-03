// Every record carries salonId so one database can serve many salons
// without any salon ever seeing another's data.

export type ID = string;
export type Lang = 'hi' | 'en';
export type Gender = 'M' | 'F' | 'U';
export type PayMode = 'cash' | 'upi' | 'card' | 'wallet';
export type Role = 'customer' | 'owner' | 'staff';

export interface WalletPack {
  id: ID;
  pay: number;
  get: number;
}

export interface HappyHour {
  id: ID;
  days: number[]; // 0 = Sunday … 6 = Saturday
  startHour: number;
  endHour: number;
  percent: number;
  active: boolean;
}

export interface Offer {
  id: ID;
  salonId: ID;
  title: string;
  kind: 'percent' | 'flat';
  value: number;
  from: string; // YYYY-MM-DD
  to: string;
  active: boolean;
  note?: string;
}

export type TemplateWhen =
  | 'any'
  | 'male'
  | 'female'
  | 'beard'
  | 'wallet'
  | 'weekend'
  | 'wedding'
  | 'birthday'
  | 'winback'
  | 'happyhour'
  | 'massage';

export interface Template {
  id: ID;
  kind: 'reminder' | 'system';
  key?: string; // system templates: bill, welcome, topup, booking, referral, birthday, winback, summary, queue
  label: string;
  text: string;
  when?: TemplateWhen;
  slotDay?: 'today' | 'tomorrow';
  active: boolean;
}

export interface Salon {
  id: ID;
  _v?: number; // bumped on every write; the server rejects stale writes
  slug: string;
  ownerUid: string; // the owner's Google account
  ownerEmail: string;
  ownerPhone?: string; // older salons (phone login)
  upiId: string; // salon's own UPI ID for the counter QR, e.g. kingscut@okaxis
  name: string;
  city: string;
  logo?: string; // data URL
  color: string;
  address: string;
  mapsLink: string;
  reviewLink: string;
  phone: string;
  ownerName: string;
  ownerWhatsApp: string;
  openTime: string; // "10:00"
  closeTime: string; // "21:00"
  weeklyOff: number | null; // 0–6 or null
  chairs: number;
  slotMinutes: number;
  walletPacks: WalletPack[];
  bonusExpiry: { enabled: boolean; months: number };
  referral: { friendDiscount: number; reward: number; monthlyLimit: number };
  reminders: { enabled: boolean; fromHour: number; toHour: number; gapDays: number; maxUnanswered: number };
  defaultLang: Lang; // language of WhatsApp messages to customers
  gst: { enabled: boolean; gstin: string; rate: number; inclusive: boolean };
  billPrefix: string;
  billSeq: number;
  birthdayGift: { enabled: boolean; amount: number };
  winBack: { enabled: boolean; days: number; percent: number };
  happyHours: HappyHour[];
  popularAddons?: Record<ID, ID[]>; // "Most taken with", refreshed from bills on the owner's phone
  createdAt: string;
}

export interface Service {
  id: ID;
  salonId: ID;
  name: string;
  category: string;
  price: number;
  minutes: number;
  gender: Gender;
  active: boolean;
  returnDays: number; // "come back after X days"; 0 = no reminder
  isAddon: boolean;
  emoji: string;
}

export interface Combo {
  id: ID;
  salonId: ID;
  name: string;
  serviceIds: ID[];
  price: number;
  active: boolean;
}

export interface Barber {
  id: ID;
  salonId: ID;
  name: string;
  phone: string;
  email?: string; // Gmail the barber logs in with
  photo?: string;
  serviceIds: ID[];
  commission: number; // %
  attendance: Record<string, 'P' | 'A' | 'H'>; // by YYYY-MM-DD
  active: boolean;
  color: string;
}

export interface BonusLot {
  id: ID;
  amount: number;
  remaining: number;
  createdAt: string;
  expiresAt?: string;
  source: string;
}

export interface Customer {
  id: ID; // '+91' + phone, so a customer is the same person on every device
  _v?: number;
  salonId: ID;
  name: string;
  phone: string; // 10 digits
  gender: Gender;
  birthday?: string; // MM-DD
  createdAt: string;
  consentWhatsApp: boolean;
  reminderChannel: 'whatsapp' | 'app' | 'both';
  remindersPaused: boolean;
  referralCode: string;
  referredBy?: ID;
  notes: string;
  photoConsent: boolean;
  deleted?: boolean;
  appKey?: string; // secret in the customer's personal link (sent on WhatsApp)
  selfUid?: string; // set when the customer signed up themselves
  wallet: { paid: number; lots: BonusLot[] };
  reminder: { lastSentAt?: string; lastTemplateId?: ID; unanswered: number };
  firstBillDiscountUsed?: boolean;
}

export type WalletTxnType = 'topup' | 'spend' | 'referral' | 'refund' | 'birthday' | 'expiry' | 'adjust' | 'reversal';

export interface WalletTxn {
  id: ID;
  salonId: ID;
  customerId: ID;
  at: string;
  type: WalletTxnType;
  paid: number; // + credit / − debit
  bonus: number;
  byRole: Role | 'system';
  byName: string;
  reason: string;
  billId?: ID;
  payMode?: PayMode;
}

export interface BillItem {
  serviceId?: ID;
  comboId?: ID;
  serviceIds: ID[]; // for combos: the services inside
  name: string;
  price: number;
  isAddon: boolean;
}

export interface Discount {
  label: string;
  amount: number;
  kind: 'happyhour' | 'referral' | 'offer' | 'manual';
}

export interface Bill {
  id: ID;
  salonId: ID;
  no: string;
  customerId: ID;
  customerName?: string;
  barberId: ID;
  at: string;
  items: BillItem[];
  subtotal: number;
  discounts: Discount[];
  total: number; // amount the customer owes (incl. GST)
  gst?: { rate: number; taxable: number; cgst: number; sgst: number; gstin: string; inclusive: boolean };
  payments: { mode: PayMode; amount: number }[];
  walletBonusUsed: number;
  walletPaidUsed: number;
  bookingId?: ID;
  deleted?: { at: string; reason: string };
  newCustomer: boolean;
}

export interface Booking {
  id: ID;
  salonId: ID;
  customerId: ID;
  barberId: ID;
  serviceIds: ID[];
  start: string;
  minutes: number;
  status: 'booked' | 'done' | 'cancelled' | 'noshow';
  source: 'app' | 'reminder' | 'owner';
  customerName?: string;
  createdAt: string;
  _pseudo?: boolean; // a busy slot from someone else's booking (no personal data)
}

export interface QueueEntry {
  id: ID;
  salonId: ID;
  customerId?: ID;
  name: string;
  phone?: string;
  serviceIds: ID[];
  joinedAt: string;
  status: 'waiting' | 'serving' | 'done' | 'left';
  barberId?: ID;
  _pseudo?: boolean; // someone else's place in the queue (no personal data)
}

export type MessageKind =
  | 'bill'
  | 'welcome'
  | 'topup'
  | 'booking'
  | 'reminder'
  | 'referral'
  | 'birthday'
  | 'offer'
  | 'winback'
  | 'summary'
  | 'queue';

export interface Message {
  id: ID;
  salonId: ID;
  customerId?: ID;
  toName: string;
  toPhone: string;
  kind: MessageKind;
  channel: 'whatsapp' | 'app' | 'both';
  text: string;
  link?: string; // in-app deep link (Book now)
  templateId?: ID;
  createdAt: string;
  sendAt?: string; // set when held back by quiet hours
  status: 'queued' | 'scheduled' | 'sent';
}

export interface Referral {
  id: ID;
  salonId: ID;
  referrerId: ID;
  friendName: string;
  friendPhone: string;
  friendCustomerId?: ID;
  createdAt: string;
  status: 'invited' | 'visited' | 'rewarded';
  rewardedAt?: string;
  note?: string;
}

export interface Expense {
  id: ID;
  salonId: ID;
  date: string; // YYYY-MM-DD
  category: 'rent' | 'salary' | 'products' | 'electricity' | 'other';
  amount: number;
  note: string;
}

export interface Rating {
  id: ID;
  salonId: ID;
  billId: ID;
  customerId: ID;
  stars: number;
  comment?: string;
  at: string;
}

export interface UIState {
  lang: Lang;
  customerId?: ID; // the logged-in customer (customer role)
  barberId?: ID; // the logged-in barber (staff role)
}

export interface DB {
  version?: number;
  seededAt?: string;
  salonId: ID; // salon this device is showing
  salons: Salon[];
  services: Service[];
  combos: Combo[];
  barbers: Barber[];
  customers: Customer[];
  walletTxns: WalletTxn[];
  bills: Bill[];
  bookings: Booking[];
  queue: QueueEntry[];
  messages: Message[];
  referrals: Referral[];
  expenses: Expense[];
  ratings: Rating[];
  offers: Offer[];
  templates: (Template & { salonId: ID })[];
  ui: UIState;
}
