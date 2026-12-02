import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useDB } from '../../lib/store';
import { useNow } from '../../lib/hooks';
import { go } from '../../lib/router';
import { tr } from '../../lib/i18n';
import { dayKey, fmtDay, fmtTime, fromDayKey, rupee } from '../../lib/format';
import { barberMap, customerMap } from '../../lib/selectors';
import { Badge, Page } from '../../components/ui';

export default function OwnerBills() {
  const db = useDB();
  const now = useNow();
  const [day, setDay] = useState(dayKey(now));
  const [showDeleted, setShowDeleted] = useState(false);
  const cm = customerMap(db);
  const bm = barberMap(db);
  const list = db.bills
    .filter((b) => b.salonId === db.salonId && dayKey(b.at) === day && (showDeleted || !b.deleted))
    .sort((a, b) => b.at.localeCompare(a.at));
  const total = list.filter((b) => !b.deleted).reduce((a, b) => a + b.total, 0);

  return (
    <Page title={tr('Saare bills', 'सारे बिल', 'All bills')} backTo="/o/more">
      <div className="row">
        <input className="input grow" type="date" value={day} max={dayKey(now)} onChange={(e) => setDay(e.target.value || dayKey(now))} />
      </div>
      <div className="row between">
        <div className="big">
          {fmtDay(fromDayKey(day), now)} · {rupee(total)}
        </div>
        <button className={`chip${showDeleted ? ' on' : ''}`} onClick={() => setShowDeleted(!showDeleted)} style={{ minHeight: 34, fontSize: 13 }}>
          {tr('Deleted bhi', 'डिलीट भी', 'Show deleted')}
        </button>
      </div>
      {list.length === 0 ? (
        <div className="card flat center muted">{tr('Is din koi bill nahi', 'इस दिन कोई बिल नहीं', 'No bills on this day')}</div>
      ) : (
        <div className="list">
          {list.map((b) => (
            <button key={b.id} className="list-row" onClick={() => go(`/o/bill/${b.id}`)} style={{ opacity: b.deleted ? 0.5 : 1 }}>
              <div className="grow">
                <div className="title">
                  {cm.get(b.customerId)?.name} {b.newCustomer && <Badge tone="good">{tr('Naya', 'नया', 'New')}</Badge>} {b.deleted && <Badge tone="bad">deleted</Badge>}
                </div>
                <div className="sub ellipsis">
                  {fmtTime(b.at)} · {b.no} · {bm.get(b.barberId)?.name.split(' ')[0]} · {b.items.map((i) => i.name).join(' + ')}
                </div>
              </div>
              <div className="right">
                <div className="bold num">{rupee(b.total)}</div>
                <div className="tiny faint">{b.payments.map((p) => p.mode.toUpperCase()).join('+')}</div>
              </div>
              <ChevronRight size={18} className="faint" />
            </button>
          ))}
        </div>
      )}
    </Page>
  );
}
