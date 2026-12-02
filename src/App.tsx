import { useEffect, type CSSProperties } from 'react';
import {
  BarChart3,
  CalendarCheck,
  CalendarPlus,
  Gift,
  Home,
  IndianRupee,
  Menu,
  Receipt,
  Scissors,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import { useDB, mutate } from './lib/store';
import { go, isEmbedded, useRoute, type Route } from './lib/router';
import { LANG_LABEL, setLang, tr } from './lib/i18n';
import { barbersOf, customersOf, getCustomer, salonOf } from './lib/selectors';
import { shade, tint } from './lib/util';
import { Toasts } from './components/ui';
import type { DB, Lang } from './lib/types';

import CustomerHome from './screens/customer/Home';
import CustomerBook from './screens/customer/Book';
import CustomerWallet from './screens/customer/Wallet';
import CustomerRefer from './screens/customer/Refer';
import CustomerProfile from './screens/customer/Profile';
import CustomerReminders from './screens/customer/Reminders';
import CustomerLogin from './screens/customer/Login';

import OwnerDashboard from './screens/owner/Dashboard';
import OwnerBilling from './screens/owner/Billing';
import OwnerBillView from './screens/owner/BillView';
import OwnerCustomers from './screens/owner/Customers';
import OwnerCustomerDetail from './screens/owner/CustomerDetail';
import OwnerServices from './screens/owner/Services';
import OwnerMore from './screens/owner/More';
import OwnerOffers from './screens/owner/Offers';
import OwnerReminders from './screens/owner/Reminders';
import OwnerStaff from './screens/owner/Staff';
import OwnerExpenses from './screens/owner/Expenses';
import OwnerOutbox from './screens/owner/Outbox';
import OwnerSettings from './screens/owner/Settings';
import OwnerBills from './screens/owner/Bills';

import { StaffToday, StaffEarnings } from './screens/staff/Staff';

type Mode = 'customer' | 'owner' | 'staff';

function modeOf(r: Route): Mode {
  return r.seg[0] === 'o' ? 'owner' : r.seg[0] === 's' ? 'staff' : 'customer';
}

function Screen({ route, db }: { route: Route; db: DB }) {
  const [m, page, id] = route.seg;
  if (m === 'o') {
    switch (page) {
      case 'dashboard':
        return <OwnerDashboard />;
      case 'billing':
        return <OwnerBilling key={route.q.toString()} route={route} />;
      case 'bill':
        return <OwnerBillView key={id} id={id} isNew={route.q.get('new') === '1'} />;
      case 'customers':
        return id ? <OwnerCustomerDetail key={id} id={id} /> : <OwnerCustomers key={route.q.toString()} route={route} />;
      case 'services':
        return <OwnerServices />;
      case 'more':
        return <OwnerMore />;
      case 'offers':
        return <OwnerOffers />;
      case 'reminders':
        return <OwnerReminders />;
      case 'staff':
        return <OwnerStaff />;
      case 'expenses':
        return <OwnerExpenses />;
      case 'outbox':
        return <OwnerOutbox />;
      case 'settings':
        return <OwnerSettings />;
      case 'bills':
        return <OwnerBills />;
      default:
        return <OwnerDashboard />;
    }
  }
  if (m === 's') {
    return page === 'earnings' ? <StaffEarnings /> : <StaffToday />;
  }
  // Customer side needs a login (mobile + OTP).
  const me = getCustomer(db, db.ui.customerId);
  if (!me || page === 'login') return <CustomerLogin route={route} />;
  switch (page) {
    case 'book':
      return <CustomerBook key={route.q.toString()} route={route} />;
    case 'wallet':
      return <CustomerWallet />;
    case 'refer':
      return <CustomerRefer />;
    case 'profile':
      return <CustomerProfile />;
    case 'reminders':
      return <CustomerReminders />;
    default:
      return <CustomerHome />;
  }
}

const NAV: Record<Mode, { to: string; match: string[]; icon: typeof Home; label: () => string }[]> = {
  customer: [
    { to: '/c/home', match: ['home', 'reminders'], icon: Home, label: () => tr('Home', 'होम', 'Home') },
    { to: '/c/book', match: ['book'], icon: CalendarPlus, label: () => tr('Book', 'बुक', 'Book') },
    { to: '/c/wallet', match: ['wallet'], icon: Wallet, label: () => tr('Wallet', 'वॉलेट', 'Wallet') },
    { to: '/c/refer', match: ['refer'], icon: Gift, label: () => tr('Refer', 'रेफ़र', 'Refer') },
    { to: '/c/profile', match: ['profile', 'login'], icon: User, label: () => tr('Profile', 'प्रोफ़ाइल', 'Profile') },
  ],
  owner: [
    { to: '/o/dashboard', match: ['dashboard'], icon: BarChart3, label: () => tr('Dashboard', 'डैशबोर्ड', 'Dashboard') },
    { to: '/o/billing', match: ['billing', 'bill'], icon: Receipt, label: () => tr('Billing', 'बिलिंग', 'Billing') },
    { to: '/o/customers', match: ['customers'], icon: Users, label: () => tr('Customers', 'ग्राहक', 'Customers') },
    { to: '/o/services', match: ['services'], icon: Scissors, label: () => tr('Services', 'सर्विस', 'Services') },
    { to: '/o/more', match: ['more', 'offers', 'reminders', 'staff', 'expenses', 'outbox', 'settings', 'bills'], icon: Menu, label: () => tr('More', 'और', 'More') },
  ],
  staff: [
    { to: '/s/today', match: ['today'], icon: CalendarCheck, label: () => tr('Aaj', 'आज', 'Today') },
    { to: '/s/earnings', match: ['earnings'], icon: IndianRupee, label: () => tr('Kamai', 'कमाई', 'Earnings') },
  ],
};

function BottomNav({ mode, route, loggedIn }: { mode: Mode; route: Route; loggedIn: boolean }) {
  if (mode === 'customer' && !loggedIn) return null;
  const page = route.seg[1] ?? (mode === 'owner' ? 'dashboard' : mode === 'staff' ? 'today' : 'home');
  return (
    <nav className="nav">
      {NAV[mode].map((n) => {
        const on = n.match.includes(page);
        const Icon = n.icon;
        return (
          <a
            key={n.to}
            href={'#' + n.to}
            className={on ? 'on' : ''}
            aria-current={on ? 'page' : undefined}
            onClick={(e) => {
              e.preventDefault();
              go(n.to);
            }}
          >
            <Icon size={24} />
            {n.label()}
          </a>
        );
      })}
    </nav>
  );
}

function DemoBar({ mode, db }: { mode: Mode; db: DB }) {
  const customers = customersOf(db).slice().sort((a, b) => (a.id === 'cus_rahul' ? -1 : b.id === 'cus_rahul' ? 1 : a.name.localeCompare(b.name)));
  return (
    <div className="demobar">
      <span className="tag">DEMO</span>
      <div className="seg">
        {(
          [
            ['customer', tr('Customer', 'ग्राहक', 'Customer'), '/c/home'],
            ['owner', tr('Owner', 'मालिक', 'Owner'), '/o/dashboard'],
            ['staff', tr('Barber', 'बार्बर', 'Barber'), '/s/today'],
          ] as const
        ).map(([m, label, to]) => (
          <button key={m} className={mode === m ? 'on' : ''} onClick={() => go(to)}>
            {label}
          </button>
        ))}
      </div>
      {mode === 'customer' && (
        <select
          className="persona"
          aria-label="Demo customer"
          value={db.ui.customerId ?? ''}
          onChange={(e) =>
            mutate((d) => {
              d.ui.customerId = e.target.value || undefined;
            })
          }
        >
          <option value="">{tr('Logged out', 'लॉग आउट', 'Logged out')}</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      )}
      {mode === 'staff' && (
        <select
          className="persona"
          aria-label="Demo barber"
          value={db.ui.barberId ?? ''}
          onChange={(e) =>
            mutate((d) => {
              d.ui.barberId = e.target.value;
            })
          }
        >
          {barbersOf(db).map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      )}
      {mode === 'owner' && (
        <select
          className="persona"
          aria-label="Language"
          value={db.ui.lang}
          onChange={(e) =>
            mutate((d) => {
              d.ui.lang = e.target.value as Lang;
            })
          }
        >
          {(Object.keys(LANG_LABEL) as Lang[]).map((l) => (
            <option key={l} value={l}>
              {LANG_LABEL[l]}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}

export default function App() {
  const route = useRoute();
  const db = useDB();
  setLang(db.ui.lang);
  const salon = salonOf(db);
  const mode = modeOf(route);

  useEffect(() => {
    if (!isEmbedded && !location.hash) go('/c/home', true);
  }, []);

  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', salon.color);
    document.title = mode === 'customer' ? salon.name : `${salon.name} · ${mode === 'owner' ? 'Owner' : 'Barber'}`;
    document.documentElement.lang = db.ui.lang === 'en' ? 'en-IN' : 'hi-IN';
  }, [salon.color, salon.name, mode, db.ui.lang]);

  const vars = {
    '--brand': salon.color,
    '--brand-dark': shade(salon.color, 0.22),
    '--brand-soft': tint(salon.color, 0.11),
  } as CSSProperties;

  const loggedIn = !!getCustomer(db, db.ui.customerId);

  return (
    <div className="app" style={vars}>
      <DemoBar mode={mode} db={db} />
      <Screen route={route} db={db} />
      <BottomNav mode={mode} route={route} loggedIn={loggedIn || mode !== 'customer'} />
      <Toasts />
    </div>
  );
}
