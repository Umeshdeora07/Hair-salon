# BaarBaar — salon wallet, reminders & billing

A mobile-first web app (installable on the phone) for Indian hair salons and barbershops. It turns every walk-in into a saved customer who keeps coming back — prepaid wallet, smart reminders, add-ons, referrals — and gives the owner one dashboard for all earnings.

It is a real app: everyone logs in with their Google account (free, no SMS), and data is stored in **Firebase** (Google's database), with security rules so each salon's data stays separate and each person sees only what their role allows.

## How login works

Everyone logs in with **"Continue with Google"**. It is free (no SMS, no OTP), and the app opens the right screens for each person:

| Who | How they get access | What they see |
|---|---|---|
| **Owner** | Logs in and taps **"I own a salon"** to register. That Google account becomes the owner. | Dashboard, billing, customers, services, staff, offers, reminders, expenses, settings. |
| **Barber** | The owner adds their name and **Gmail** in **More → Staff**. The barber logs in with that Gmail. | Only their own bookings, bills and commission. |
| **Customer** | Every bill and welcome message on WhatsApp carries the customer's **personal link**. Opening it and logging in connects their Google account to their record. New customers can also scan the salon's QR code and sign up with their mobile number. | Only their own wallet, visits, bookings, reminders and referrals. |

If a number is already a customer, nobody else can sign up with it; they need the personal link from the salon. The owner can resend that link or reset a customer's app login from the customer's page.

Language: **हिंदी or English**, chosen on first open and changeable any time.

## Setup (one time)

1. **Firebase project**: <https://console.firebase.google.com> → *Add project*.
2. **Turn on Google login**: *Authentication → Sign-in method → Add new provider → Google → Enable*, pick a support email, *Save*.
3. **Allow the website**: *Authentication → Settings → Authorized domains → Add domain* `umeshdeora07.github.io`.
4. **Database**: *Firestore Database → Create database*, location **asia-south1 (Mumbai)**, *Production mode*.
5. **Security rules**: *Firestore → Rules*, replace everything with [`firestore.rules`](firestore.rules), *Publish*. (Paste it again whenever this file changes.)
6. **Connect the app**: copy the web app's `firebaseConfig` into [`src/firebase-config.ts`](src/firebase-config.ts).
7. **Publish the website**: GitHub *Settings → Pages → Source: GitHub Actions*. The home page is at <https://umeshdeora07.github.io/Hair-salon/> and the app at <https://umeshdeora07.github.io/Hair-salon/app/>.

Google login and the free Firestore quota cover a small salon at no cost; no billing account is needed.

**Install on the phone:** Android (Chrome) ⋮ → *Add to Home screen / Install app*; iPhone (Safari) Share → *Add to Home Screen*. On a computer the same link opens as a full website with a side menu.

## What's in it

**Customer** (Home · Book · Wallet · Refer · Profile) — wallet balance (paid + bonus), packs, history, "You saved ₹X", bonus-expiry warning; "next haircut due in X days" with today's free slots; booking with "Complete your look" add-ons and combos, optional barber, free slots; walk-in queue with live position; refer & earn with WhatsApp share; visit history, rating (4–5★ → Google review), haircut photo (opt-in), notifications, language, delete account.

**Owner** (Dashboard · Billing · Customers · Services · More) — earnings today / month / year with % change, payment split, top services, barber commission, new vs repeat, due this week, lost 60+ days, wallet owed, referrals, profit vs last month, busy-hours heatmap, Excel (CSV) / PDF; counter billing in a few taps (mobile number → "same as last time" → bill), combos, offers, referral discount, wallet + UPI / cash / card / split, **real UPI QR** for the amount (add your UPI ID in Settings), GST and series bill numbers; customers with filters, notes, wallet log, counter top-up, refund; services and prices; staff with commission and attendance; offers, birthday gifts, win-back, editable message templates; reminder engine; WhatsApp outbox; expenses; salon QR / link.

**Barber** — today's bookings, call next from the queue, own bills and commission.

## Rules the app enforces

- Closed wallet: only at this salon, no cash-out or transfer. Paid money never expires; bonus can expire (default 6 months) with a 7-day warning. **Only the owner can add, refund or deduct wallet money** (with a reason); customers top up at the counter until online payments are added. The balance can never go below zero — the database itself refuses it.
- Every wallet change is logged (who, when, why) and the log can't be edited.
- Referral reward only after the friend's first paid visit, once per number, no self-referral, monthly cap.
- Reminders: due date = last visit + the service's days; only 10 am – 8 pm, max one per 7 days, stop after 3 unanswered or once booked; lines rotate; a "Book now" link opens booking with the slot picked.
- WhatsApp offers only to customers who opted in; every message has a STOP line.
- Salons never see each other's data; barbers see only their own work; customers only their own records (see `firestore.rules`, tested in `tests/rules.test.mjs`).

## Not connected yet (next steps)

- **Online payments** (Razorpay / Cashfree) for customer self top-up and card payments — follow-up prompt 2. Counter UPI QR already pays straight into the salon's account.
- **Automatic WhatsApp** (AiSensy / Interakt / Gupshup / WATI) — messages wait in **More → WhatsApp outbox** and open in your WhatsApp with one tap — follow-up prompt 3.
- **Automatic daily reminders at 10 am** — today the owner taps "Send reminders" (More → Reminders); scheduling needs a server job — follow-up prompt 4.
- Admin panel and subscription plans — follow-up prompt 7.

## For developers

```bash
npm install
npm run dev                       # needs src/firebase-config.ts filled in
npm run build                     # static files in dist/
```

Local testing without a Firebase project, using the emulators:

```bash
npx firebase-tools emulators:start --only auth,firestore --project demo-baarbaar
VITE_EMULATOR=1 npm run dev       # Google login uses the emulator's test accounts
npm run test:rules                # security-rule tests (emulator must be running)
```

```
landing/index.html       the home page (site root); the app is built into dist/app/
src/firebase-config.ts   your Firebase web config
firestore.rules          who can read / write what
src/lib/store.ts         login → role → live data; saves changes to Firestore
src/lib/actions.ts       wallet, billing, referral, booking, queue, reminder rules
src/lib/defaults.ts      services, prices, combos and messages a new salon starts with
src/screens/auth/*       language, Google login, role choice, register salon, join salon
src/screens/customer/*   customer app
src/screens/owner/*      owner app
src/screens/staff/*      barber app
```

React + TypeScript + Vite (shipped on Preact in production), Firebase Auth (Google) + Firestore with offline cache, installable PWA.
