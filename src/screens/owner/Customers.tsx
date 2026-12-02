import { useMemo, useState } from 'react';
import { ChevronRight, Search } from 'lucide-react';
import { useDB } from '../../lib/store';
import { useNow } from '../../lib/hooks';
import { go, type Route } from '../../lib/router';
import { tr } from '../../lib/i18n';
import { daysBetween, fmtPhone, rupee, timeAgo } from '../../lib/format';
import { birthdayThisMonth, customersOf, customerStats, nextDue, salonOf, serviceMap, walletBalance } from '../../lib/selectors';
import { Avatar, Badge, Page } from '../../components/ui';

type Filter = 'all' | 'due' | 'lost45' | 'lost60' | 'birthday' | 'top' | 'wallet';

export default function OwnerCustomers({ route }: { route: Route }) {
  const db = useDB();
  const now = useNow();
  const s = salonOf(db);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>((route.q.get('filter') as Filter) || 'all');
  const svc = serviceMap(db);

  const rows = useMemo(
    () =>
      customersOf(db).map((c) => {
        const st = customerStats(db, c);
        return { c, st, due: nextDue(db, c, now, svc), bal: walletBalance(c).total, since: st.lastVisit ? daysBetween(st.lastVisit, now) : Infinity };
      }),
    [db, now, svc],
  );

  const counts: Record<Filter, number> = {
    all: rows.length,
    due: rows.filter((r) => r.due && r.due.daysLeft >= 0 && r.due.daysLeft <= 7).length,
    lost45: rows.filter((r) => r.since >= 45 && r.since !== Infinity).length,
    lost60: rows.filter((r) => r.since >= 60 && r.since !== Infinity).length,
    birthday: rows.filter((r) => birthdayThisMonth(r.c, now)).length,
    top: Math.min(10, rows.length),
    wallet: rows.filter((r) => r.bal > 0).length,
  };

  let list = rows;
  if (filter === 'due') list = list.filter((r) => r.due && r.due.daysLeft >= 0 && r.due.daysLeft <= 7).sort((a, b) => a.due!.daysLeft - b.due!.daysLeft);
  else if (filter === 'lost45') list = list.filter((r) => r.since >= 45 && r.since !== Infinity).sort((a, b) => b.since - a.since);
  else if (filter === 'lost60') list = list.filter((r) => r.since >= 60 && r.since !== Infinity).sort((a, b) => b.since - a.since);
  else if (filter === 'birthday') list = list.filter((r) => birthdayThisMonth(r.c, now)).sort((a, b) => (a.c.birthday ?? '').localeCompare(b.c.birthday ?? ''));
  else if (filter === 'top') list = [...list].sort((a, b) => b.st.spent - a.st.spent).slice(0, 10);
  else if (filter === 'wallet') list = list.filter((r) => r.bal > 0).sort((a, b) => b.bal - a.bal);
  else list = [...list].sort((a, b) => a.since - b.since);

  const term = q.trim().toLowerCase();
  if (term) list = list.filter((r) => r.c.name.toLowerCase().includes(term) || r.c.phone.includes(term.replace(/\s/g, '')));

  const filters: [Filter, string][] = [
    ['all', tr('Sab', 'सभी', 'All')],
    ['due', tr('Is hafte due', 'इस हफ़्ते ड्यू', 'Due this week')],
    ['lost45', tr('45+ din se nahi aaye', '45+ दिन से नहीं आए', 'Not seen 45+ days')],
    ['lost60', '60+ ' + tr('din', 'दिन', 'days')],
    ['birthday', tr('Is mahine birthday', 'इस महीने जन्मदिन', 'Birthday this month')],
    ['top', tr('Top kharch', 'सबसे ज़्यादा ख़र्च', 'Top spenders')],
    ['wallet', tr('Wallet balance', 'वॉलेट बैलेंस', 'Has wallet balance')],
  ];

  return (
    <Page title={tr('Customers', 'ग्राहक', 'Customers')} sub={`${rows.length} ${tr('saved customers', 'सेव ग्राहक', 'saved customers')} · ${s.name}`}>
      <div className="input-prefix">
        <b>
          <Search size={18} />
        </b>
        <input className="input" placeholder={tr('Naam ya phone se dhoondo', 'नाम या फ़ोन से खोजें', 'Search by name or phone')} value={q} onChange={(e) => setQ(e.target.value)} inputMode="search" />
      </div>
      <div className="chips">
        {filters.map(([f, label]) => (
          <button key={f} className={`chip${filter === f ? ' on' : ''}`} onClick={() => setFilter(f)}>
            {label} <span className="count">{counts[f]}</span>
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <div className="card flat center muted">{tr('Koi customer nahi mila', 'कोई ग्राहक नहीं मिला', 'No customers found')}</div>
      ) : (
        <div className="list">
          {list.map(({ c, st, due, bal, since }) => (
            <button key={c.id} className="list-row" onClick={() => go(`/o/customers/${c.id}`)}>
              <Avatar name={c.name} size={40} color={c.gender === 'F' ? '#c2417a' : undefined} />
              <div className="grow">
                <div className="title ellipsis">{c.name}</div>
                <div className="sub">
                  +91 {fmtPhone(c.phone)} · {st.lastVisit ? timeAgo(st.lastVisit, now) : tr('abhi visit nahi', 'अभी विज़िट नहीं', 'no visit yet')}
                </div>
                <div className="row wrap" style={{ gap: 4, marginTop: 3 }}>
                  {filter === 'due' && due && <Badge tone="brand">{due.daysLeft === 0 ? tr('Aaj due', 'आज ड्यू', 'Due today') : `${due.daysLeft} ${tr('din mein', 'दिन में', 'days')}`}</Badge>}
                  {since >= 45 && since !== Infinity && <Badge tone="bad">{since} {tr('din', 'दिन', 'days')}</Badge>}
                  {birthdayThisMonth(c, now) && <Badge tone="warn">🎂 {c.birthday?.slice(3)}</Badge>}
                  {bal > 0 && <Badge tone="brand">💰 {rupee(bal)}</Badge>}
                </div>
              </div>
              <div className="right">
                <div className="bold num">{rupee(st.spent)}</div>
                <div className="tiny faint">{st.visits} {tr('visits', 'विज़िट', 'visits')}</div>
              </div>
              <ChevronRight size={18} className="faint" />
            </button>
          ))}
        </div>
      )}
    </Page>
  );
}
