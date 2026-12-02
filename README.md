# BaarBaar — salon wallet, reminders & billing (demo)

First working version of the **Hair Salon App** prompt: a mobile-first web app (PWA) for Indian hair salons and barbershops that turns every walk-in into a saved customer who keeps coming back — prepaid wallet, smart reminders, add-ons, referrals — plus one owner dashboard for all earnings.

This is the **"Build this first"** stage: every screen works with realistic sample data (1 salon, 3 barbers, 40 customers, 3 months of bills, wallet top-ups and referrals). Nothing real is connected yet: payments use a **Test Pay** button and WhatsApp messages go to an **outbox** with a "Send on WhatsApp" link.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173 (also on your phone over Wi-Fi)
npm run build      # static files in dist/ — host anywhere (Netlify, Vercel, GitHub Pages)
```

The black **DEMO** bar at the top switches between **Customer**, **Owner** and **Barber** views, so both sides can be shown on one phone. In Customer view you can pick which sample customer is logged in; in Owner view the same bar switches language (Hinglish / हिंदी / English).

Demo login: any 10-digit number, OTP **1234**. Rahul (the main sample customer) is `5550000001`.
**Owner → More → Reset demo data** regenerates everything relative to today.

## Fill the [brackets]

`src/config.ts` holds the app name, demo salon name, city, number of sample customers and the demo OTP. Prices, wallet packs, referral amounts, reminder rules, GST, colours and every message template are editable inside the app (Owner → Services / More → Settings / Offers & messages).

Sample phone numbers are in the 555… range on purpose (not an Indian mobile series), so tapping "Send on WhatsApp" in the demo can never message a real person.

## What's in it

**Customer** (Home · Book · Wallet · Refer · Profile)
- Wallet: big balance split into paid money and bonus, top-up packs (₹500→₹550, ₹1,000→₹1,150, ₹2,000→₹2,400), test UPI pay, full history, "You saved ₹X", 7-day bonus-expiry warning.
- Reminders: "Your next haircut is due in X days" with today's free slots, WhatsApp / app / both, pause, inbox.
- Booking: services + "Complete your look" add-ons (most taken with the main service, from real bills) + owner combos, optional barber, day and free slot. Or join the walk-in queue and see "3 people ahead, about 25 min".
- Refer & earn: code, Share on WhatsApp, invite by number, friend list (Invited / Visited / Reward added).
- Home: wallet, due date, upcoming booking, today's offer, one-tap "Book same as last time", rate last visit (4–5★ → Google review).
- Profile: visit history with bills, last-haircut photo (opt-in), notifications, language, delete account.

**Owner** (Dashboard · Billing · Customers · Services · More)
- Dashboard: Today / This month / This year with % change, date-range filter, payment split, bills, average bill, add-on income, daily earnings, top 5 services, barber earnings and commission, new vs repeat, due this week, not seen 60+ days, wallet (added / used / still owed), referrals, profit vs last month, busy-hours heatmap with a happy-hour suggestion, Excel (CSV) and PDF (print) download, closing-time WhatsApp summary.
- Billing: type a mobile number → regular opens (or save a new one with just a name) → "Same as last time" → Bill. Add-ons, combo suggestion, barber, happy hour / festival offer / referral discount, wallet (full or part), cash / UPI QR / card / split, GST. Plus today's bookings and the walk-in queue ("+ Walk-in", "Call next").
- Customers: search, filters (due this week, 45+ days, birthday this month, top spenders, wallet balance), customer page with notes, call / WhatsApp, wallet log (who / when / why), counter top-up, refund (owner only, reason required).
- Services: categories, price, time, Men/Women/Both, on/off, "come back after X days", add-on flag, combos.
- More: Offers & messages (happy hours, festival offers, birthday gift, win-back, editable templates with preview), Reminders engine, WhatsApp outbox, Staff (photo, services, commission, attendance), Expenses, All bills (owner-only delete with reason), Settings.

**Barber**: only their own bookings, bills and commission for today and this month.

## Rules built in

- Closed wallet: works only at this salon; no cash-out, no transfer. Paid money never expires; bonus can expire (owner setting, default 6 months) with a 7-day warning. Bonus that expires soonest is used first.
- Every wallet change is logged with who, when and why; balance can never go below zero; only the owner can refund or deduct, with a reason. Deleting a bill returns any wallet money used.
- Referral reward only after the friend's first paid visit, once per new mobile number, no self-referral, monthly cap per customer (owner setting).
- Reminders: due date = last visit + the service's days; sent only 10 am – 8 pm (held back otherwise), at most one per 7 days, stop after 3 unanswered or as soon as the customer books; lines rotate so nobody gets the same one twice in a row; each has a Book-now link with the slot already picked.
- WhatsApp offers only to customers who ticked consent; every customer message ends with a STOP line.
- Every record carries a `salonId`, so one database can hold many salons without mixing data.
- GST on/off with GSTIN and series bill numbers (`KCS/26-27/0001`).
- Indian number format everywhere (₹1,23,456).

## Tech

React + TypeScript + Vite, shipped on Preact's compat layer in production (~80 KB gzipped total) for cheap phones and slow networks. System fonts, no images to download, offline cache via a small service worker, installable (manifest + icons). Data lives in the phone's `localStorage` for the demo (`src/lib/store.ts`); the business rules are plain functions in `src/lib/actions.ts` so they move to a server unchanged.

```
src/config.ts            the [brackets]
src/lib/seed.ts          sample data generator
src/lib/actions.ts       wallet, billing, referral, booking, queue, reminder rules
src/lib/selectors.ts     balances, due dates, free slots, queue position
src/lib/analytics.ts     dashboard numbers, CSV export
src/screens/customer/*   customer app
src/screens/owner/*      owner app
src/screens/staff/*      barber app
```

## Next steps (the follow-up prompts)

1. Real database + mobile OTP login with owner / staff / customer roles — replace `store.ts`; keep `salonId` checks on the server.
2. Razorpay or Cashfree for UPI and cards, settling to the salon's own account — replace `TestPaySheet` and the billing QR.
3. WhatsApp Business API (AiSensy / Interakt / Gupshup / WATI) — send what the outbox holds today; handle STOP replies.
4. Daily 10 am reminder job — `runReminders()` already applies every rule; schedule it.
5. Walk-in queue live updates — the queue works; it needs a shared database to update across phones.
6. Salon sign-up and QR poster.
7. Admin panel and subscription plan.
8. Final check on a small Android phone.
