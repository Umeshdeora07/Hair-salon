// Security-rule tests. Run with the emulator:
//   npx firebase-tools emulators:exec --only firestore --project demo-baarbaar "npm run test:rules"
import { test, before, after } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, setDoc, deleteDoc, collection, query, where, writeBatch } from 'firebase/firestore';

const OWNER_A = 'ownerA';
const STAFF_A = 'staffA'; // raju@gmail.com, invited as brb_1
const CUST_A = 'custA'; // linked to +919000000003
const OTHER = 'otherUser';
const OWNER_B = 'ownerB';
const P3 = '+919000000003';
const P4 = '+919000000004';
const P7 = '+919000000007';

let env;
const tok = { owner: { email: 'owner@gmail.com', email_verified: true } };
const as = (uid, email = `${uid}@gmail.com`) => env.authenticatedContext(uid, { email, email_verified: true }).firestore();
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
    await setDoc(doc(d, 'salons/A'), { name: 'Salon A', ownerUid: OWNER_A, _v: 1, billSeq: 0 });
    await setDoc(doc(d, 'salons/B'), { name: 'Salon B', ownerUid: OWNER_B, _v: 1, billSeq: 0 });
    await setDoc(doc(d, 'salons/A/services/s1'), { name: 'Haircut', price: 199 });
    await setDoc(doc(d, 'salons/A/barbers/brb_1'), { name: 'Raju', active: true });
    await setDoc(doc(d, 'salons/A/barbers/brb_2'), { name: 'Imran', active: true });
    await setDoc(doc(d, 'salons/A/staff/brb_1'), { commission: 30, email: 'raju@gmail.com' });
    await setDoc(doc(d, 'salons/A/staff/brb_2'), { commission: 30, email: 'imran@gmail.com' });
    await setDoc(doc(d, 'staffInvites/raju@gmail.com/salons/A'), { barberId: 'brb_1' });
    await setDoc(doc(d, 'salons/A/members/' + STAFF_A), { uid: STAFF_A, role: 'staff', barberId: 'brb_1' });
    await setDoc(doc(d, 'salons/A/members/' + CUST_A), { uid: CUST_A, role: 'customer', customerId: P3 });
    await setDoc(doc(d, 'salons/A/customers/' + P3), cust(P3, { wallet: { paid: 500, lots: [] }, appKey: 'KEY3' }));
    await setDoc(doc(d, 'salons/A/customers/' + P4), cust(P4, { appKey: 'KEY4' }));
    await setDoc(doc(d, 'salons/A/keys/KEY4'), { customerId: P4 });
    await setDoc(doc(d, 'salons/B/customers/+919000000099'), cust('+919000000099'));
    await setDoc(doc(d, 'salons/A/bills/b1'), { customerId: P3, barberId: 'brb_1', total: 199 });
    await setDoc(doc(d, 'salons/A/bills/b2'), { customerId: P4, barberId: 'brb_2', total: 299 });
    await setDoc(doc(d, 'salons/A/bookings/k1'), { customerId: P4, barberId: 'brb_2', status: 'booked' });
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
  await assertFails(setDoc(doc(as(OWNER_A), 'salons/B'), { name: 'Salon B', ownerUid: OWNER_A, _v: 2, billSeq: 0 }));
});

test('barber sees only own bills, bookings and commission', async () => {
  const s = as(STAFF_A, 'raju@gmail.com');
  await assertSucceeds(getDocs(query(collection(s, 'salons/A/bills'), where('barberId', '==', 'brb_1'))));
  await assertFails(getDocs(query(collection(s, 'salons/A/bills'), where('barberId', '==', 'brb_2'))));
  await assertFails(getDocs(collection(s, 'salons/A/bills')));
  await assertFails(getDocs(collection(s, 'salons/A/customers')));
  await assertFails(getDoc(doc(s, 'salons/A/bookings/k1')));
  await assertSucceeds(getDoc(doc(s, 'salons/A/staff/brb_1')));
  await assertFails(getDoc(doc(s, 'salons/A/staff/brb_2')));
  await assertFails(setDoc(doc(s, 'salons/A/bills/b9'), { customerId: P3, barberId: 'brb_1', total: 1 }));
});

test('only the invited Gmail can claim a barber invite', async () => {
  const imposter = as('imp', 'someone@gmail.com');
  await assertFails(setDoc(doc(imposter, 'salons/A/members/imp'), { uid: 'imp', role: 'staff', barberId: 'brb_1' }));
  const raju2 = as('rajuNewPhone', 'raju@gmail.com');
  await assertFails(setDoc(doc(raju2, 'salons/A/members/rajuNewPhone'), { uid: 'rajuNewPhone', role: 'staff', barberId: 'brb_2' }));
  await assertSucceeds(setDoc(doc(raju2, 'salons/A/members/rajuNewPhone'), { uid: 'rajuNewPhone', role: 'staff', barberId: 'brb_1' }));
});

test('customer sees only their own data', async () => {
  const c = as(CUST_A);
  await assertSucceeds(getDoc(doc(c, 'salons/A/customers/' + P3)));
  await assertFails(getDoc(doc(c, 'salons/A/customers/' + P4)));
  await assertFails(getDocs(collection(c, 'salons/A/customers')));
  await assertSucceeds(getDocs(query(collection(c, 'salons/A/bills'), where('customerId', '==', P3))));
  await assertFails(getDocs(query(collection(c, 'salons/A/bills'), where('customerId', '==', P4))));
  await assertFails(getDoc(doc(c, 'salons/A/bookings/k1')));
  await assertSucceeds(getDocs(collection(c, 'salons/A/busy')));
  await assertFails(getDocs(collection(c, 'salons/A/keys')));
});

test('customer cannot add money to their wallet or write wallet history', async () => {
  const c = as(CUST_A);
  await assertFails(setDoc(doc(c, 'salons/A/customers/' + P3), cust(P3, { _v: 2, appKey: 'KEY3', wallet: { paid: 5000, lots: [] } })));
  await assertFails(setDoc(doc(c, 'salons/A/walletTxns/t1'), { customerId: P3, paid: 5000 }));
  await assertSucceeds(setDoc(doc(c, 'salons/A/customers/' + P3), cust(P3, { _v: 2, appKey: 'KEY3', name: 'New name', wallet: { paid: 500, lots: [] } })));
  await assertFails(setDoc(doc(c, 'salons/A/customers/' + P3), cust(P3, { _v: 2, appKey: 'KEY3', name: 'Again', wallet: { paid: 500, lots: [] } })));
});

test('wallet can never go below zero, even for the owner', async () => {
  await assertFails(setDoc(doc(as(OWNER_A), 'salons/A/customers/' + P4), cust(P4, { _v: 2, appKey: 'KEY4', wallet: { paid: -10, lots: [] } })));
  await assertSucceeds(setDoc(doc(as(OWNER_A), 'salons/A/customers/' + P4), cust(P4, { _v: 2, appKey: 'KEY4', wallet: { paid: 550, lots: [] } })));
});

test('personal link: only the right key links an account to a customer', async () => {
  const u = as('linkUser');
  await assertFails(setDoc(doc(u, 'salons/A/members/linkUser'), { uid: 'linkUser', role: 'customer', customerId: P3, key: 'KEY4' }));
  await assertFails(setDoc(doc(u, 'salons/A/members/linkUser'), { uid: 'linkUser', role: 'customer', customerId: P4, key: 'WRONG' }));
  await assertFails(setDoc(doc(u, 'salons/A/members/linkUser'), { uid: 'linkUser', role: 'customer', customerId: P3 }));
  const b = writeBatch(u);
  b.set(doc(u, 'salons/A/members/linkUser'), { uid: 'linkUser', role: 'customer', customerId: P4, key: 'KEY4' });
  b.set(doc(u, 'people/linkUser/links/A_customer'), { salonId: 'A', role: 'customer' });
  await assertSucceeds(b.commit());
  await assertSucceeds(getDoc(doc(u, 'salons/A/customers/' + P4)));
});

test('new customer signs up with a new number and an empty wallet only', async () => {
  const n = as(OTHER);
  const signup = (phone, extra = {}) => {
    const b = writeBatch(n);
    b.set(doc(n, 'salons/A/customers/' + phone), cust(phone, { selfUid: OTHER, appKey: 'NEWKEY', ...extra }));
    b.set(doc(n, 'salons/A/members/' + OTHER), { uid: OTHER, role: 'customer', customerId: phone });
    b.set(doc(n, 'salons/A/keys/NEWKEY'), { customerId: phone });
    b.set(doc(n, `people/${OTHER}/links/A_customer`), { salonId: 'A', role: 'customer' });
    return b.commit();
  };
  await assertFails(signup(P3)); // number already belongs to a customer
  await assertFails(signup(P7, { wallet: { paid: 100, lots: [] } }));
  await assertFails(signup(P7, { referredBy: P7 }));
  await assertSucceeds(signup(P7, { referredBy: P3 }));
  await assertFails(setDoc(doc(n, `people/${OTHER}/links/A_owner`), { salonId: 'A', role: 'owner' }));
  await assertFails(setDoc(doc(n, `people/${CUST_A}/links/A_customer`), { salonId: 'A', role: 'customer' }));
});

test('customer can book only for themselves; only the owner bills', async () => {
  const c = as(CUST_A);
  const b = writeBatch(c);
  b.set(doc(c, 'salons/A/bookings/k2'), { customerId: P3, barberId: 'brb_1', status: 'booked', start: '2030-01-01T10:00:00.000Z' });
  b.set(doc(c, 'salons/A/busy/k2'), { barberId: 'brb_1', start: '2030-01-01T10:00:00.000Z', minutes: 30 });
  await assertSucceeds(b.commit());
  await assertFails(setDoc(doc(c, 'salons/A/bookings/k3'), { customerId: P4, barberId: 'brb_1', status: 'booked' }));
  await assertFails(setDoc(doc(c, 'salons/A/bills/b5'), { customerId: P3, total: 0 }));
  await assertSucceeds(setDoc(doc(as(OWNER_A), 'salons/A/bills/b5'), { customerId: P3, barberId: 'brb_1', total: 199 }));
});

test('a new owner can register a salon; nobody can take a salon code', async () => {
  const o = as('newOwner');
  const b = writeBatch(o);
  b.set(doc(o, 'salons/C'), { name: 'Salon C', ownerUid: 'newOwner', _v: 1 });
  b.set(doc(o, 'slugs/salon-c'), { salonId: 'C' });
  b.set(doc(o, 'salons/C/services/s1'), { name: 'Haircut', price: 199 });
  b.set(doc(o, 'people/newOwner/links/C_owner'), { salonId: 'C', role: 'owner' });
  await assertSucceeds(b.commit());
  await assertFails(setDoc(doc(as(CUST_A), 'slugs/salon-c'), { salonId: 'A' }));
  await assertFails(setDoc(doc(as('x'), 'salons/D'), { name: 'D', ownerUid: 'someoneElse', _v: 1 }));
});

test('owner can revoke a customer link', async () => {
  await assertSucceeds(deleteDoc(doc(as(OWNER_A), 'salons/A/members/linkUser')));
  await assertFails(getDoc(doc(as('linkUser'), 'salons/A/customers/' + P4)));
});
