# BaarBaar — salon wallet, reminders & billing

A mobile-first web app (installable on the phone) for Indian hair salons and barbershops. It turns every walk-in into a saved customer who keeps coming back — prepaid wallet, smart reminders, add-ons, referrals — and gives the owner one dashboard for all earnings.

It is a real app: logins use the customer's mobile number + SMS OTP, and data is stored in **Firebase** (Google's database), with security rules so each salon's data stays separate and each person sees only what their role allows.

## How login works

Everyone opens the same link and logs in with **their own mobile number + OTP**. The app looks the number up and opens the right screens by itself:

| Who | How they get access | What they see |
|---|---|---|
| **Owner** | Opens the app, logs in, taps **"Mera salon hai"** and registers the salon. That number becomes the owner. | Dashboard, billing, customers, services, staff, offers, reminders, expenses, settings. |
| **Barber / staff** | The owner adds their name + mobile number in **More → Staff**. The barber then logs in with that number. | Only their own bookings, bills and commission (today and this month). |
| **Customer** | Scans the salon's QR / opens its link (**More → QR / link**), logs in, enters their name. Or the owner bills them at the counter first — then they just log in and their history and wallet are already there. | Only their own wallet, visits, bookings, reminders and referrals. |

One number can have more than one role (e.g. an owner who is also a customer elsewhere) — the app asks which account to open, and you can switch later.

Language: **Hinglish, हिंदी or English**, chosen on first open and changeable any time (login screen, customer Profile, owner More, barber Today).

## Setup (one time, about 15 minutes)

1. **Create a Firebase project** — go to <https://console.firebase.google.com> → *Add project* → name it (e.g. `baarbaar-salon`) → you can turn Google Analytics off → *Create*.
2. **Turn on phone login** — *Build → Authentication → Get started → Sign-in method → Phone → Enable → Save*.
   - Under *Phone numbers for testing*, add a few numbers with fixed codes (e.g. `+91 9999900001` → `123456`). These log in **free, without SMS** — use them to try everything.
   - *Authentication → Settings → Authorized domains → Add domain*: `umeshdeora07.github.io`.
   - *Authentication → Settings → SMS region policy*: allow only **India**. This stops SMS fraud from other countries.
3. **Create the database** — *Build → Firestore Database → Create database* → location **asia-south1 (Mumbai)** → *Production mode*.
4. **Paste the security rules** — *Firestore → Rules* → replace everything with the contents of [`firestore.rules`](firestore.rules) → *Publish*.
5. **Connect the app** — *Project settings (⚙) → Your apps → Web (`</>`)* → register an app → copy the `firebaseConfig` values into [`src/firebase-config.ts`](src/firebase-config.ts). (These values are not secret; the security rules protect the data.)
6. **Publish the website** — on GitHub: *Settings → Pages → Build and deployment → Source: GitHub Actions*. Every push then rebuilds the site: the home page at **<https://umeshdeora07.github.io/Hair-salon/>** and the app at **<https://umeshdeora07.github.io/Hair-salon/app/>**.
7. **Real SMS for everyone** (when you're ready) — Firebase sends real OTP SMS only on the pay-as-you-go **Blaze** plan: *Upgrade* in the console and set a budget alert (e.g. ₹500/month). An SMS to India costs about $0.07 (≈ ₹6) and the first 10 per day are free. People stay logged in, so they normally need an OTP only once per phone. The database itself stays within Firebase's free daily quota for a small salon.

Then: open the link on your phone → log in → **"Mera salon hai"** → register → add barbers → put the QR on the counter.

**Install on the phone:** Android (Chrome) ⋮ → *Add to Home screen / Install app*; iPhone (Safari) Share → *Add to Home Screen*.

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
VITE_EMULATOR=1 npm run dev       # OTP codes: http://localhost:9099/emulator/v1/projects/demo-baarbaar/verificationCodes
npm run test:rules                # security-rule tests (emulator must be running)
```

```
landing/index.html       the home page (site root); the app is built into dist/app/
src/firebase-config.ts   your Firebase web config
firestore.rules          who can read / write what
src/lib/store.ts         login → role → live data; saves changes to Firestore
src/lib/actions.ts       wallet, billing, referral, booking, queue, reminder rules
src/lib/defaults.ts      services, prices, combos and messages a new salon starts with
src/screens/auth/*       language, OTP login, role choice, register salon, join salon
src/screens/customer/*   customer app
src/screens/owner/*      owner app
src/screens/staff/*      barber app
```

React + TypeScript + Vite (shipped on Preact in production), Firebase Auth (phone) + Firestore with offline cache, installable PWA.
