import { useMemo } from 'react';
import { ArrowDownLeft, ArrowUpRight, Cake, Gift, Hourglass, Minus, Plus, RotateCcw, Send, Undo2, Wallet } from 'lucide-react';
import type { Bill, DB, ID, Message, WalletTxn } from '../lib/types';
import { activeServices, barberMap, combosOf, customerMap, mostTakenWith, salonOf, serviceMap } from '../lib/selectors';
import { fmtDate, fmtDateTime, fmtTime, num, rupee, timeAgo } from '../lib/format';
import { tr } from '../lib/i18n';
import { sum, waLink } from '../lib/util';
import { mutate } from '../lib/store';
import { go } from '../lib/router';
import { Badge } from './ui';

/** "Complete your look". Like "Complete your meal" on Swiggy. */
export function AddonStrip({ db, selected, onToggle, title }: { db: DB; selected: ID[]; onToggle: (id: ID) => void; title?: string }) {
  const svc = serviceMap(db);
  const main = selected.find((id) => !svc.get(id)?.isAddon) ?? 'svc_haircut';
  const popular = useMemo(() => mostTakenWith(db, main, 6), [db, main]);
  const popularIds = popular.map((p) => p.serviceId);
  const rest = activeServices(db)
    .filter((s) => s.isAddon && !popularIds.includes(s.id))
    .map((s) => s.id);
  const ids = [...popularIds, ...rest];
  if (!ids.length) return null;
  const mainName = svc.get(main)?.name ?? 'Haircut';
  return (
    <div className="col">
      <div className="section-title">
        <span>{title ?? tr('Complete your look ✨', 'लुक पूरा करें ✨', 'Complete your look ✨')}</span>
      </div>
      {popular.length > 0 && <div className="tiny faint" style={{ marginTop: -6 }}>{tr(`${mainName} ke saath sabse zyada liye gaye`, `${mainName} के साथ सबसे ज़्यादा लिए गए`, `Most taken with ${mainName}`)}</div>}
      <div className="hscroll">
        {ids.map((id) => {
          const s = svc.get(id)!;
          const on = selected.includes(id);
          const isPopular = popularIds.includes(id);
          return (
            <div key={id} className="addon-card">
              <div className="pic" aria-hidden>
                {s.emoji}
              </div>
              <div className="name">{s.name}</div>
              <div className="row between">
                <span className="bold num">{rupee(s.price)}</span>
                {isPopular && <span className="tiny faint">🔥</span>}
              </div>
              <button className={`add-btn${on ? ' on' : ''}`} onClick={() => onToggle(id)}>
                {on ? <>✓ {tr('Added', 'जोड़ा', 'Added')}</> : <><Plus size={16} /> {tr('Add', 'जोड़ें', 'Add')}</>}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ComboStrip({ db, onAdd, activeIds = [] }: { db: DB; onAdd: (comboId: ID) => void; activeIds?: ID[] }) {
  const svc = serviceMap(db);
  const combos = combosOf(db).filter((c) => c.active);
  if (!combos.length) return null;
  return (
    <div className="col">
      <div className="section-title">{tr('Combo offers 🎁', 'कॉम्बो ऑफ़र 🎁', 'Combo offers 🎁')}</div>
      <div className="hscroll">
        {combos.map((c) => {
          const list = sum(c.serviceIds, (id) => svc.get(id)?.price ?? 0);
          const on = activeIds.includes(c.id);
          return (
            <div key={c.id} className="combo-card">
              <div className="bold">{c.name}</div>
              <div className="row">
                <span className="big num">{rupee(c.price)}</span>
                <s className="faint small num">{rupee(list)}</s>
                <Badge tone="good">{tr('Bachat', 'बचत', 'Save')} {rupee(list - c.price)}</Badge>
              </div>
              <button className={`add-btn${on ? ' on' : ''}`} onClick={() => onAdd(c.id)} style={{ alignSelf: 'flex-start' }}>
                {on ? <>✓ {tr('Added', 'जोड़ा', 'Added')}</> : <><Plus size={16} /> {tr('Add combo', 'कॉम्बो जोड़ें', 'Add combo')}</>}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const TXN_META: Record<WalletTxn['type'], { icon: typeof Wallet; tone: string; label: () => string }> = {
  topup: { icon: ArrowDownLeft, tone: 'good', label: () => tr('Top-up', 'टॉप-अप', 'Top-up') },
  spend: { icon: ArrowUpRight, tone: '', label: () => tr('Bill payment', 'बिल भुगतान', 'Bill payment') },
  referral: { icon: Gift, tone: 'brand', label: () => tr('Referral reward', 'रेफ़रल इनाम', 'Referral reward') },
  refund: { icon: Undo2, tone: 'good', label: () => tr('Refund', 'रिफ़ंड', 'Refund') },
  reversal: { icon: RotateCcw, tone: 'good', label: () => tr('Bill cancel. Wapas', 'बिल रद्द, पैसा वापस', 'Bill reversed') },
  birthday: { icon: Cake, tone: 'brand', label: () => tr('Birthday gift', 'जन्मदिन तोहफ़ा', 'Birthday gift') },
  expiry: { icon: Hourglass, tone: 'warn', label: () => tr('Bonus expired', 'बोनस ख़त्म', 'Bonus expired') },
  adjust: { icon: Minus, tone: 'bad', label: () => tr('Adjustment', 'सुधार', 'Adjustment') },
};

export function WalletHistory({ db, customerId, showWho }: { db: DB; customerId: ID; showWho?: boolean }) {
  const txns = db.walletTxns.filter((t) => t.customerId === customerId).sort((a, b) => b.at.localeCompare(a.at));
  if (!txns.length) return <div className="empty">{tr('Abhi koi entry nahi', 'अभी कोई एंट्री नहीं', 'No entries yet')}</div>;
  return (
    <div className="list">
      {txns.map((t) => {
        const m = TXN_META[t.type];
        const Icon = m.icon;
        const amt = t.paid + t.bonus;
        return (
          <div key={t.id} className="list-row">
            <div className={`ico ${m.tone}`}>
              <Icon size={20} />
            </div>
            <div className="grow">
              <div className="title">{m.label()}</div>
              <div className="sub">
                {fmtDate(t.at, true)}, {fmtTime(t.at)}
                {t.reason && t.type !== 'birthday' ? ` · ${t.reason}` : ''}
              </div>
              {showWho && <div className="tiny faint">{tr('Kisne', 'किसने', 'By')}: {t.byName} ({t.byRole})</div>}
            </div>
            <div className="right">
              <div className={`bold num ${amt >= 0 ? 'good' : ''}`}>
                {amt >= 0 ? '+' : '−'}
                {rupee(Math.abs(amt)).replace('−', '')}
              </div>
              {t.bonus !== 0 && t.paid !== 0 && (
                <div className="tiny faint num">
                  {rupee(Math.abs(t.paid))} + {rupee(Math.abs(t.bonus))} bonus
                </div>
              )}
              {t.bonus !== 0 && t.paid === 0 && <div className="tiny faint">bonus</div>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function BillReceipt({ db, bill }: { db: DB; bill: Bill }) {
  const s = salonOf(db);
  const c = customerMap(db).get(bill.customerId);
  const b = barberMap(db).get(bill.barberId);
  const modeLabel: Record<string, string> = { cash: 'Cash', upi: 'UPI', card: 'Card', wallet: 'Wallet' };
  return (
    <div className="card receipt">
      <div className="center col tight">
        <div className="bold" style={{ fontSize: 18 }}>{s.name}</div>
        <div className="tiny muted">{s.address}</div>
        {bill.gst && <div className="tiny muted">GSTIN: {bill.gst.gstin}</div>}
      </div>
      <div className="hr-dashed" />
      <div className="line small">
        <span>{tr('Bill no', 'बिल नं', 'Bill no')}</span>
        <b>{bill.no}</b>
      </div>
      <div className="line small">
        <span>{tr('Tareekh', 'तारीख़', 'Date')}</span>
        <span>{fmtDate(bill.at, true)}, {fmtTime(bill.at)}</span>
      </div>
      <div className="line small">
        <span>{tr('Customer', 'ग्राहक', 'Customer')}</span>
        <span>{c?.name ?? '-'}</span>
      </div>
      <div className="line small">
        <span>{tr('Barber', 'बार्बर', 'Barber')}</span>
        <span>{b?.name ?? '-'}</span>
      </div>
      <div className="hr-dashed" />
      {bill.items.map((i, k) => (
        <div key={k} className="line">
          <span>{i.name}</span>
          <span>{rupee(i.price)}</span>
        </div>
      ))}
      {bill.discounts.map((x, k) => (
        <div key={k} className="line good">
          <span>{x.label}</span>
          <span>−{rupee(x.amount)}</span>
        </div>
      ))}
      {bill.gst && (
        <>
          <div className="line small muted">
            <span>{tr('Taxable value', 'कर योग्य राशि', 'Taxable value')}</span>
            <span>₹{bill.gst.taxable.toFixed(2)}</span>
          </div>
          <div className="line small muted">
            <span>CGST {bill.gst.rate / 2}%</span>
            <span>₹{bill.gst.cgst.toFixed(2)}</span>
          </div>
          <div className="line small muted">
            <span>SGST {bill.gst.rate / 2}%</span>
            <span>₹{bill.gst.sgst.toFixed(2)}</span>
          </div>
        </>
      )}
      <div className="hr-dashed" />
      <div className="line big">
        <span>Total</span>
        <span>{rupee(bill.total)}</span>
      </div>
      {bill.payments.map((p, k) => (
        <div key={k} className="line small muted">
          <span>{modeLabel[p.mode]}</span>
          <span>{rupee(p.amount)}</span>
        </div>
      ))}
      {bill.walletBonusUsed > 0 && (
        <div className="card goodbox" style={{ padding: 10 }}>
          <div className="small bold">
            🎉 {tr(`Aapne wallet bonus se ${rupee(bill.walletBonusUsed)} bachaye`, `आपने वॉलेट बोनस से ${rupee(bill.walletBonusUsed)} बचाए`, `You saved ${rupee(bill.walletBonusUsed)} with your wallet bonus`)}
          </div>
        </div>
      )}
      {bill.deleted && (
        <Badge tone="bad">
          {tr('Delete kiya', 'हटाया गया', 'Deleted')}: {bill.deleted.reason}
        </Badge>
      )}
    </div>
  );
}

const KIND_LABEL: Record<Message['kind'], () => string> = {
  bill: () => tr('Bill', 'बिल', 'Bill'),
  welcome: () => tr('Welcome', 'स्वागत', 'Welcome'),
  topup: () => tr('Top-up', 'टॉप-अप', 'Top-up'),
  booking: () => tr('Booking', 'बुकिंग', 'Booking'),
  reminder: () => tr('Reminder', 'रिमाइंडर', 'Reminder'),
  referral: () => tr('Referral', 'रेफ़रल', 'Referral'),
  birthday: () => tr('Birthday', 'जन्मदिन', 'Birthday'),
  offer: () => tr('Offer', 'ऑफ़र', 'Offer'),
  winback: () => tr('Win-back', 'वापसी ऑफ़र', 'Win-back'),
  summary: () => tr('Owner summary', 'मालिक सारांश', 'Owner summary'),
  queue: () => tr('Queue', 'लाइन', 'Queue'),
};

export function kindLabel(k: Message['kind']) {
  return KIND_LABEL[k]();
}

/** Outbox card: real WhatsApp sending comes in follow-up 3; for now a wa.me link. */
export function MessageCard({ m, showTo, now }: { m: Message; showTo?: boolean; now: Date }) {
  const markSent = () =>
    mutate((d) => {
      const x = d.messages.find((y) => y.id === m.id);
      if (x) x.status = 'sent';
    });
  return (
    <div className="card" style={{ gap: 8 }}>
      <div className="row between">
        <div className="row" style={{ gap: 6 }}>
          <Badge tone={m.kind === 'reminder' || m.kind === 'offer' || m.kind === 'winback' ? 'brand' : undefined}>{kindLabel(m.kind)}</Badge>
          {m.status === 'sent' && <Badge tone="good">✓ {tr('Bheja', 'भेजा', 'Sent')}</Badge>}
          {m.status === 'queued' && <Badge tone="warn">{tr('Bhejna hai', 'भेजना है', 'To send')}</Badge>}
          {m.status === 'scheduled' && <Badge>{tr('Scheduled', 'तय', 'Scheduled')} {m.sendAt ? fmtDateTime(m.sendAt, now) : ''}</Badge>}
          {m.channel === 'app' && <Badge>{tr('Sirf app', 'सिर्फ़ ऐप', 'App only')}</Badge>}
        </div>
        <span className="tiny faint">{timeAgo(m.createdAt, now)}</span>
      </div>
      {showTo && (
        <div className="small">
          <b>{m.toName}</b> <span className="faint">· +91 {m.toPhone}</span>
        </div>
      )}
      <div className="msg-bubble">{m.text}</div>
      <div className="row">
        {m.link && !showTo && (
          <button className="btn sm soft" onClick={() => go(m.link!)}>
            {tr('Book now', 'अभी बुक करें', 'Book now')}
          </button>
        )}
        {showTo && m.channel !== 'app' && (
          <a className="btn sm wa" href={waLink(m.toPhone, m.text)} target="_blank" rel="noreferrer" onClick={markSent}>
            <Send size={16} /> {tr('WhatsApp par bhejo', 'व्हाट्सऐप पर भेजें', 'Send on WhatsApp')}
          </a>
        )}
      </div>
    </div>
  );
}

export function moneySplit(paid: number, bonus: number) {
  return `${tr('Paid', 'जमा', 'Paid')} ${rupee(paid)} · Bonus ${rupee(bonus)}`;
}

export { num };
