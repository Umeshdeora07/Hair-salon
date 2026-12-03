import { useEffect, type CSSProperties } from 'react';
import { BarChart3, CalendarCheck, CalendarPlus, Gift, Home, IndianRupee, Menu, Receipt, Scissors, User, Users, Wallet } from 'lucide-react';
import { onStoreError, useDB, useSession } from './lib/store';
import { go, useRoute, type Route } from './lib/router';
import { setLang, tr } from './lib/i18n';
import { getCustomer, salonOf } from './lib/selectors';
import { shade, tint } from './lib/util';
import { Toasts, toast } from './components/ui';
import type { DB, Role } from './lib/types';

import { ChooseRole, GoogleLogin, LanguagePicker, SetupNeeded, Splash, Welcome } from './screens/auth/Auth';

import CustomerHome from './screens/customer/Home';
import CustomerBook from './screens/customer/Book';
import CustomerWallet from './screens/customer/Wallet';
import CustomerRefer from './screens/customer/Refer';
import CustomerProfile from './screens/customer/Profile';
import CustomerReminders from './screens/customer/Reminders';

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

onStoreError((msg) => toast(msg, true));

const PREFIX: Record<Role, string> = { owner: 'o', staff: 's', customer: 'c' };
const HOME: Record<Role, string> = { owner: '/o/dashboard', staff: '/s/today', customer: '/c/home' };

function Screen({ route, db, role }: { route: Route; db: DB; role: Role }) {
  const [, page, id] = route.seg;
  if (role === 'owner') {
    switch (page) {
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
  if (role === 'staff') return page === 'earnings' ? <StaffEarnings /> : <StaffToday />;
  if (!getCustomer(db, db.ui.customerId)) return <Splash />;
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

const NAV: Record<Role, { to: string; match: string[]; icon: typeof Home; label: () => string }[]> = {
  customer: [
    { to: '/c/home', match: ['home', 'reminders'], icon: Home, label: () => tr('Home', 'होम', 'Home') },
    { to: '/c/book', match: ['book'], icon: CalendarPlus, label: () => tr('Book', 'बुक', 'Book') },
    { to: '/c/wallet', match: ['wallet'], icon: Wallet, label: () => tr('Wallet', 'वॉलेट', 'Wallet') },
    { to: '/c/refer', match: ['refer'], icon: Gift, label: () => tr('Refer', 'रेफ़र', 'Refer') },
    { to: '/c/profile', match: ['profile'], icon: User, label: () => tr('Profile', 'प्रोफ़ाइल', 'Profile') },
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

function BottomNav({ role, route, salonName }: { role: Role; route: Route; salonName: string }) {
  const page = route.seg[1] ?? HOME[role].split('/')[2];
  return (
    <nav className="nav">
      <div className="nav-brand">
        <div className="logo" style={{ width: 40, height: 40 }}>
          <Scissors size={20} />
        </div>
        <div className="grow">
          <div className="bold ellipsis">{salonName}</div>
          <div className="tiny faint">{role === 'owner' ? tr('', 'मालिक', 'Owner') : role === 'staff' ? tr('', 'बार्बर', 'Barber') : tr('', 'ग्राहक', 'Customer')}</div>
        </div>
      </div>
      {NAV[role].map((n) => {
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

export default function App() {
  const route = useRoute();
  const db = useDB();
  const session = useSession();
  setLang(db.ui.lang);
  const salon = db.salons[0] ? salonOf(db) : undefined;
  const color = salon?.color ?? '#4338ca';
  const role = session.status === 'ready' ? session.role : undefined;

  // Each role stays on its own screens: a link to another role's page opens this role's home.
  useEffect(() => {
    if (role && route.seg[0] !== PREFIX[role]) go(HOME[role], true);
  }, [role, route.seg]);

  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
    document.title = salon ? salon.name : 'BaarBaar';
    document.documentElement.lang = db.ui.lang === 'en' ? 'en-IN' : 'hi-IN';
  }, [color, salon, db.ui.lang]);

  const vars = { '--brand': color, '--brand-dark': shade(color, 0.22), '--brand-soft': tint(color, 0.11) } as CSSProperties;

  let body;
  if (session.status === 'setup') body = <SetupNeeded />;
  else if (!session.langChosen) body = <LanguagePicker />;
  else if (session.status === 'signedOut') body = <GoogleLogin />;
  else if (session.status === 'choose') body = <ChooseRole />;
  else if (session.status === 'noLink') body = <Welcome />;
  else if (session.status === 'ready' && role && route.seg[0] === PREFIX[role])
    body = (
      <>
        <Screen route={route} db={db} role={role} />
        <BottomNav role={role} route={route} salonName={salon?.name ?? ''} />
      </>
    );
  else body = <Splash />;

  return (
    <div className="app" style={vars}>
      {body}
      <Toasts />
    </div>
  );
}
