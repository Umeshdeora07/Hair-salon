import { useState } from 'react';
import { BellRing, LogOut, Repeat } from 'lucide-react';
import { chooseAnother, mutate, signOutEverywhere, useDB, useSession } from '../../lib/store';
import { LanguageSwitch } from '../auth/Auth';
import { useNow } from '../../lib/hooks';
import { tr } from '../../lib/i18n';
import { dayKey, fmtDate, fmtDay, fmtTime, rupee, sameDay, startOfDay, startOfMonth } from '../../lib/format';
import { barbersOf, customerMap, salonOf, serviceMap } from '../../lib/selectors';
import { billsBetween } from '../../lib/analytics';
import { callNext } from '../../lib/actions';
import { Avatar, Badge, Page, Seg, toast } from '../../components/ui';
import type { Barber, Bill, DB } from '../../lib/types';

// A barber sees only their own bookings and earnings — never salon totals.

function useMe(db: DB): Barber {
  const list = barbersOf(db);
  return list.find((b) => b.id === db.ui.barberId) ?? list[0];
}

function base(b: Bill) {
  return b.gst ? b.gst.taxable : b.total;
}

export function StaffToday() {
  const db = useDB();
  const now = useNow();
  const me = useMe(db);
  const svc = serviceMap(db);
  const cm = customerMap(db);
  const att = me.attendance[dayKey(now)] ?? 'P';
  const bookings = db.bookings.filter((b) => b.salonId === db.salonId && b.barberId === me.id && b.status === 'booked' && sameDay(new Date(b.start), now)).sort((a, b) => a.start.localeCompare(b.start));
  const myBills = billsBetween(db, startOfDay(now), now).filter((b) => b.barberId === me.id);
  const earned = myBills.reduce((a, b) => a + base(b), 0);
  const serving = db.queue.filter((q) => q.salonId === db.salonId && q.status === 'serving' && q.barberId === me.id);
  const waiting = db.queue.filter((q) => q.salonId === db.salonId && q.status === 'waiting').length;

  return (
    <Page
      title={tr('Aaj', 'आज', 'Today')}
      hero={
        <>
          <div className="hero-top">
            <Avatar name={me.name} photo={me.photo} color="rgba(255,255,255,.22)" size={44} />
            <div className="grow">
              <div className="hero-title">
                {tr('Namaste', 'नमस्ते', 'Hello')}, {me.name.split(' ')[0]}
              </div>
              <div className="hero-sub">
                {salonOf(db).name} · {fmtDate(now, true)}
              </div>
            </div>
            <span className="hero-pill">{att === 'A' ? tr('Chhutti', 'छुट्टी', 'Off') : att === 'H' ? tr('Aadha din', 'आधा दिन', 'Half day') : tr('Haazir', 'हाज़िर', 'Present')}</span>
          </div>
          <div className="hero-label">{tr('', 'आज की मेरी कमाई', 'My earnings today')}</div>
          <div className="hero-amount">{rupee((earned * me.commission) / 100)}</div>
          <div className="hero-meta">
            <span>
              {myBills.length} {tr('', 'ग्राहक', 'customers')} · {tr('', 'काम', 'work')} {rupee(earned)} · {me.commission}% {tr('', 'कमीशन', 'commission')}
            </span>
          </div>
        </>
      }
    >
      <div className="card">
        <div className="row between">
          <div className="bold">{tr('', 'वॉक-इन लाइन', 'Walk-in queue')}</div>
          <span className="badge brand">
            {waiting} {tr('', 'इंतज़ार में', 'waiting')}
          </span>
        </div>
        <button
          className="btn primary lg block"
          disabled={!waiting}
          onClick={() => {
            const e = mutate((d) => callNext(d, me.id, new Date()));
            if (e) toast(`${e.name} ${tr('ko bulaya', 'को बुलाया', 'called')} 🔔`);
          }}
        >
          <BellRing size={20} /> {tr('', 'अगला ग्राहक बुलाएँ', 'Call next customer')}
        </button>
      </div>
      {serving.map((q) => (
        <div key={q.id} className="card goodbox">
          <div className="small bold">{tr('Abhi aapki kursi par', 'अभी आपकी कुर्सी पर', 'In your chair now')}</div>
          <div className="big">{q.name}</div>
          <div className="small">{q.serviceIds.map((id) => svc.get(id)?.name).join(', ')}</div>
        </div>
      ))}

      <div className="section-title">{tr('Meri bookings aaj', 'मेरी बुकिंग आज', 'My bookings today')}</div>
      {bookings.length === 0 ? (
        <div className="card flat center muted">{tr('Aaj koi booking nahi', 'आज कोई बुकिंग नहीं', 'No bookings today')}</div>
      ) : (
        <div className="list">
          {bookings.map((b) => (
            <div key={b.id} className="list-row">
              <div className="bold" style={{ minWidth: 72, fontSize: 17 }}>{fmtTime(b.start)}</div>
              <div className="grow">
                <div className="title">{b.customerName ?? cm.get(b.customerId)?.name ?? '—'}</div>
                <div className="sub">{b.serviceIds.map((id) => svc.get(id)?.name).join(', ')}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="section-title">{tr('Aaj ke mere bills', 'आज के मेरे बिल', 'My bills today')}</div>
      <BillList bills={myBills} db={db} commission={me.commission} now={now} />

      <div className="section-title">{tr('Bhasha', 'भाषा', 'Language')}</div>
      <LanguageSwitch />
      <StaffAccount />
    </Page>
  );
}

function BillList({ bills, db, commission, now }: { bills: Bill[]; db: DB; commission: number; now: Date }) {
  const cm = customerMap(db);
  if (!bills.length) return <div className="card flat center muted">{tr('Abhi koi bill nahi', 'अभी कोई बिल नहीं', 'No bills yet')}</div>;
  return (
    <div className="list">
      {bills
        .slice()
        .sort((a, b) => b.at.localeCompare(a.at))
        .map((b) => (
          <div key={b.id} className="list-row">
            <div className="grow">
              <div className="title">{b.customerName ?? cm.get(b.customerId)?.name ?? '—'}</div>
              <div className="sub ellipsis">
                {fmtDay(b.at, now)} {fmtTime(b.at)} · {b.items.map((i) => i.name).join(' + ')}
              </div>
            </div>
            <div className="right">
              <div className="bold num">{rupee(base(b))}</div>
              <div className="tiny good num">+{rupee((base(b) * commission) / 100)}</div>
            </div>
          </div>
        ))}
    </div>
  );
}

export function StaffEarnings() {
  const db = useDB();
  const now = useNow();
  const me = useMe(db);
  const [p, setP] = useState<'today' | 'month'>('month');
  const from = p === 'today' ? startOfDay(now) : startOfMonth(now);
  const bills = billsBetween(db, from, now).filter((b) => b.barberId === me.id);
  const work = bills.reduce((a, b) => a + base(b), 0);
  const commission = (work * me.commission) / 100;
  const byDay = new Map<string, { n: number; work: number }>();
  for (const b of bills) {
    const k = dayKey(b.at);
    const r = byDay.get(k) ?? { n: 0, work: 0 };
    r.n++;
    r.work += base(b);
    byDay.set(k, r);
  }

  return (
    <Page title={tr('Meri kamai', 'मेरी कमाई', 'My earnings')} sub={me.name}>
      <Seg
        value={p}
        onChange={setP}
        options={[
          ['today', tr('Aaj', 'आज', 'Today')],
          ['month', tr('Is mahine', 'इस महीने', 'This month')],
        ]}
      />
      <div className="card brand">
        <div className="small muted">
          {tr('Commission', 'कमीशन', 'Commission')} ({me.commission}%)
        </div>
        <div className="huge num">{rupee(commission)}</div>
        <div className="small muted">
          {bills.length} {tr('customers', 'ग्राहक', 'customers')} · {tr('kaam', 'काम', 'work')} {rupee(work)}
        </div>
      </div>
      {p === 'month' && (
        <>
          <div className="section-title">{tr('Din ke hisaab se', 'दिन के हिसाब से', 'By day')}</div>
          <div className="list">
            {[...byDay.entries()]
              .sort((a, b) => b[0].localeCompare(a[0]))
              .map(([k, r]) => (
                <div key={k} className="list-row" style={{ minHeight: 48 }}>
                  <div className="grow">
                    <div className="title">{fmtDay(new Date(k + 'T12:00:00'), now)}</div>
                    <div className="sub">
                      {r.n} {tr('customers', 'ग्राहक', 'customers')}
                    </div>
                  </div>
                  <div className="right">
                    <div className="bold num good">+{rupee((r.work * me.commission) / 100)}</div>
                    <div className="tiny faint num">{rupee(r.work)}</div>
                  </div>
                </div>
              ))}
            {byDay.size === 0 && <div className="empty">{tr('Abhi kuch nahi', 'अभी कुछ नहीं', 'Nothing yet')}</div>}
          </div>
        </>
      )}
      {p === 'today' && <BillList bills={bills} db={db} commission={me.commission} now={now} />}
    </Page>
  );
}

function StaffAccount() {
  const session = useSession();
  return (
    <>
      <div className="small muted">
        +91 {session.phone?.slice(3)} · {tr('Barber', 'बार्बर', 'Barber')}
      </div>
      {session.links.length > 1 && (
        <button className="btn block" onClick={() => chooseAnother()}>
          <Repeat size={18} /> {tr('Doosra account / salon', 'दूसरा अकाउंट / सैलून', 'Switch account / salon')}
        </button>
      )}
      <button className="btn block" onClick={() => void signOutEverywhere()}>
        <LogOut size={18} /> {tr('Logout', 'लॉग आउट', 'Log out')}
      </button>
    </>
  );
}
