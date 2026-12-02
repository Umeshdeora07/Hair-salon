// Security-rule tests. Run with the emulator:
//   npx firebase-tools emulators:exec --only firestore --project demo-baarbaar "node --test tests/"
import { test, before, after } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, setDoc, collection, query, where, writeBatch } from 'firebase/firestore';

const OWNER_A = '+919000000001';
const STAFF_A = '+919000000002';
const CUST_A = '+919000000003';
const CUST_A2 = '+919000000004';
const OWNER_B = '+919000000009';
const NEWBIE = '+919000000077';

let env;
const as = (phone) => env.authenticatedContext('uid' + phone.slice(-4), { phone_number: phone }).firestore();
const anon = () => env.unauthenticatedContext().firestore();
const cust = (id, extra = {}) => ({ id, _v: 1, salonId: 'A', name: 'C', phone: id.slice(3), wallet: { paid: 0, lots: [] }, reminder: { unanswered: 0 }, consentWhatsApp: true, ...extra });

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-baarbaar',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const d = ctx.firestore();
    await setDoc(doc(d, 'salons/A'), { name: 'Salon A', ownerPhone: OWNER_A, _v: 1, billSeq: 0 });
    await setDoc(doc(d, 'salons/B'), { name: 'Salon B', ownerPhone: OWNER_B, _v: 1, billSeq: 0 });
    await setDoc(doc(d, 'salons/A/services/s1'), { name: 'Haircut', price: 199 });
    await setDoc(doc(d, 'salons/A/barbers/brb_1'), { name: 'Raju' });
    await setDoc(doc(d, 'salons/A/staff/' + STAFF_A), { barberId: 'brb_1', commission: 30, active: true });
    await setDoc(doc(d, 'salons/A/customers/' + CUST_A), cust(CUST_A, { wallet: { paid: 500, lots: [] } }));
    await setDoc(doc(d, 'salons/A/customers/' + CUST_A2), cust(CUST_A2));
    await setDoc(doc(d, 'salons/B/customers/+919000000099'), cust('+919000000099'));
    await setDoc(doc(d, 'salons/A/bills/b1'), { customerId: CUST_A, barberId: 'brb_1', total: 199 });
    await setDoc(doc(d, 'salons/A/bills/b2'), { customerId: CUST_A2, barberId: 'brb_2', total: 299 });
    await setDoc(doc(d, 'salons/A/bookings/k1'), { customerId: CUST_A2, barberId: 'brb_2', status: 'booked' });
    await setDoc(doc(d, `people/${CUST_A}/links/A_customer`), { salonId: 'A', role: 'customer' });
  });
});
after(async () => env?.cleanup());

test('anyone can see the salon menu, nobody anonymous sees customers', async () => {
  await assertSucceeds(getDoc(doc(anon(), 'salons/A')));
  await assertSucceeds(getDocs(collection(anon(), 'salons/A/services')));
  await assertFails(getDocs(collection(anon(), 'salons/A/customers')));
});

test("owner sees own salon's customers, never another salon's", async () => {
  await assertSucceeds(getDocs(collection(as(OWNER_A), 'salons/A/customers')));
  await assertFails(getDocs(collection(as(OWNER_A), 'salons/B/customers')));
  await assertFails(setDoc(doc(as(OWNER_A), 'salons/B/services/x'), { name: 'Hack' }));
});

test('owner cannot take over another salon', async () => {
  await assertFails(setDoc(doc(as(OWNER_A), 'salons/B'), { name: 'Salon B', ownerPhone: OWNER_A, _v: 2, billSeq: 0 }));
});

test('barber sees only own bills and bookings, not customers or other barbers', async () => {
  const s = as(STAFF_A);
  await assertSucceeds(getDocs(query(collection(s, 'salons/A/bills'), where('barberId', '==', 'brb_1'))));
  await assertFails(getDocs(query(collection(s, 'salons/A/bills'), where('barberId', '==', 'brb_2'))));
  await assertFails(getDocs(collection(s, 'salons/A/bills')));
  await assertFails(getDocs(collection(s, 'salons/A/customers')));
  await assertFails(getDoc(doc(s, 'salons/A/bookings/k1')));
  await assertFails(setDoc(doc(s, 'salons/A/bills/b9'), { customerId: CUST_A, barberId: 'brb_1', total: 1 }));
  await assertSucceeds(getDoc(doc(s, 'salons/A/staff/' + STAFF_A)));
  await assertFails(getDocs(collection(s, 'salons/A/staff')));
});

test('customer sees only their own data', async () => {
  const c = as(CUST_A);
  await assertSucceeds(getDoc(doc(c, 'salons/A/customers/' + CUST_A)));
  await assertFails(getDoc(doc(c, 'salons/A/customers/' + CUST_A2)));
  await assertFails(getDocs(collection(c, 'salons/A/customers')));
  await assertSucceeds(getDocs(query(collection(c, 'salons/A/bills'), where('customerId', '==', CUST_A))));
  await assertFails(getDocs(collection(c, 'salons/A/bills')));
  await assertFails(getDoc(doc(c, 'salons/A/bookings/k1')));
  await assertSucceeds(getDocs(collection(c, 'salons/A/busy')));
  await assertSucceeds(getDocs(collection(c, `people/${CUST_A}/links`)));
  await assertFails(getDocs(collection(c, `people/${CUST_A2}/links`)));
});

test('customer cannot add money to their wallet or write wallet history', async () => {
  const c = as(CUST_A);
  await assertFails(setDoc(doc(c, 'salons/A/customers/' + CUST_A), cust(CUST_A, { _v: 2, wallet: { paid: 5000, lots: [] } })));
  await assertFails(setDoc(doc(c, 'salons/A/walletTxns/t1'), { customerId: CUST_A, paid: 5000 }));
  // allowed: change own name with the version bumped
  await assertSucceeds(setDoc(doc(c, 'salons/A/customers/' + CUST_A), cust(CUST_A, { _v: 2, name: 'New name', wallet: { paid: 500, lots: [] } })));
  // stale version is rejected
  await assertFails(setDoc(doc(c, 'salons/A/customers/' + CUST_A), cust(CUST_A, { _v: 2, name: 'Again', wallet: { paid: 500, lots: [] } })));
});

test('wallet can never go below zero, even for the owner', async () => {
  await assertFails(setDoc(doc(as(OWNER_A), 'salons/A/customers/' + CUST_A2), cust(CUST_A2, { _v: 2, wallet: { paid: -10, lots: [] } })));
  await assertSucceeds(setDoc(doc(as(OWNER_A), 'salons/A/customers/' + CUST_A2), cust(CUST_A2, { _v: 2, wallet: { paid: 550, lots: [] } })));
});

test('new customer signs up with an empty wallet only, no self-referral', async () => {
  const n = as(NEWBIE);
  await assertFails(setDoc(doc(n, 'salons/A/customers/' + NEWBIE), cust(NEWBIE, { wallet: { paid: 100, lots: [] } })));
  await assertFails(setDoc(doc(n, 'salons/A/customers/' + NEWBIE), cust(NEWBIE, { referredBy: NEWBIE })));
  const b = writeBatch(n);
  b.set(doc(n, 'salons/A/customers/' + NEWBIE), cust(NEWBIE, { referredBy: CUST_A }));
  b.set(doc(n, `salons/A/referrals/${CUST_A}_${NEWBIE}`), { referrerId: CUST_A, friendCustomerId: NEWBIE, status: 'invited' });
  b.set(doc(n, `people/${NEWBIE}/links/A_customer`), { salonId: 'A', role: 'customer' });
  await assertSucceeds(b.commit());
  await assertFails(setDoc(doc(n, `people/${NEWBIE}/links/A_owner`), { salonId: 'A', role: 'owner' }));
  await assertFails(setDoc(doc(n, `salons/A/referrals/${NEWBIE}_${NEWBIE}`), { referrerId: NEWBIE, friendCustomerId: NEWBIE, status: 'invited' }));
});

test('customer can book for themselves only', async () => {
  const c = as(CUST_A);
  const b = writeBatch(c);
  b.set(doc(c, 'salons/A/bookings/k2'), { customerId: CUST_A, barberId: 'brb_1', status: 'booked', start: '2030-01-01T10:00:00.000Z' });
  b.set(doc(c, 'salons/A/busy/k2'), { barberId: 'brb_1', start: '2030-01-01T10:00:00.000Z', minutes: 30 });
  await assertSucceeds(b.commit());
  await assertFails(setDoc(doc(c, 'salons/A/bookings/k3'), { customerId: CUST_A2, barberId: 'brb_1', status: 'booked' }));
});

test('only the owner creates bills; a new owner can register a salon', async () => {
  await assertFails(setDoc(doc(as(CUST_A), 'salons/A/bills/b5'), { customerId: CUST_A, total: 0 }));
  await assertSucceeds(setDoc(doc(as(OWNER_A), 'salons/A/bills/b5'), { customerId: CUST_A, barberId: 'brb_1', total: 199 }));
  const o = as(NEWBIE);
  const b = writeBatch(o);
  b.set(doc(o, 'salons/C'), { name: 'Salon C', ownerPhone: NEWBIE, _v: 1 });
  b.set(doc(o, 'slugs/salon-c'), { salonId: 'C' });
  b.set(doc(o, 'salons/C/services/s1'), { name: 'Haircut', price: 199 });
  b.set(doc(o, `people/${NEWBIE}/links/C_owner`), { salonId: 'C', role: 'owner' });
  await assertSucceeds(b.commit());
  await assertFails(setDoc(doc(as(CUST_A), 'slugs/salon-c'), { salonId: 'A' }));
});
