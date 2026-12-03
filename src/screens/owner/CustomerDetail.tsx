import { useEffect, useState } from 'react';
import { Link2, MessageCircle, Minus, Phone, Plus, Receipt, Undo2, Wallet } from 'lucide-react';
import { getPhoto, mutate, personalLink, resetCustomerAccess, useDB } from '../../lib/store';
import { useNow } from '../../lib/hooks';
import { go } from '../../lib/router';
import { tr } from '../../lib/i18n';
import { fmtDate, fmtDay, fmtPhone, fmtTime, monthName, rupee } from '../../lib/format';
import { barberMap, customerStats, getCustomer, nextDue, salonOf, walletBalance } from '../../lib/selectors';
import { adjustWallet, refundToWallet, topUp } from '../../lib/actions';
import { Avatar, Badge, Page, ReasonSheet, Seg, Sheet, attempt, toast } from '../../components/ui';
import { WalletHistory } from '../../components/shared';
import { waLink } from '../../lib/util';
import type { PayMode, WalletPack } from '../../lib/types';

export default function OwnerCustomerDetail({ id }: { id: string }) {
  const db = useDB();
  const now = useNow();
  const s = salonOf(db);
  const c = getCustomer(db, id);
  const [tab, setTab] = useState<'visits' | 'wallet'>('visits');
  const [refund, setRefund] = useState(false);
  const [adjust, setAdjust] = useState(false);
  const [top, setTop] = useState(false);
  const [pack, setPack] = useState<WalletPack | null>(null);
  const [mode, setMode] = useState<PayMode>('cash');
  const [notes, setNotes] = useState(c?.notes ?? '');
  const [photo, setPhoto] = useState<string | undefined>();
  useEffect(() => {
    if (c?.photoConsent) getPhoto(c.id).then(setPhoto).catch(() => {});
  }, [c?.id, c?.photoConsent]);
  if (!c) return <Page title="Customer" backTo="/o/customers"><div className="empty">{tr('Customer nahi mila', 'ग्राहक नहीं मिला', 'Customer not found')}</div></Page>;
  const st = customerStats(db, c);
  const bal = walletBalance(c);
  const due = nextDue(db, c, now);
  const bm = barberMap(db);
  const fav = st.favBarberId ? bm.get(st.favBarberId) : undefined;
  const referrer = c.referredBy ? getCustomer(db, c.referredBy) : undefined;

  return (
    <Page title={c.name} sub={`+91 ${fmtPhone(c.phone)}`} backTo="/o/customers">
      <div className="card">
        <div className="row">
          <Avatar name={c.name} size={56} color={c.gender === 'F' ? '#c2417a' : undefined} />
          <div className="grow">
            <div className="big">{c.name}</div>
            <div className="small muted">
              {tr('Customer since', 'ग्राहक कब से', 'Customer since')} {fmtDate(c.createdAt, true)}
              {c.birthday && ` · 🎂 ${Number(c.birthday.slice(3))} ${monthName(Number(c.birthday.slice(0, 2)) - 1)}`}
            </div>
            <div className="row wrap" style={{ gap: 4, marginTop: 4 }}>
              {c.consentWhatsApp ? <Badge tone="good">WhatsApp ✓</Badge> : <Badge>{tr('WhatsApp offers nahi', 'व्हाट्सऐप ऑफ़र नहीं', 'No WhatsApp offers')}</Badge>}
              {c.remindersPaused && <Badge tone="warn">{tr('Reminders pause', 'रिमाइंडर रुके', 'Reminders paused')}</Badge>}
              {referrer && <Badge tone="brand">{tr('Refer kiya', 'रेफ़र किया', 'Referred by')}: {referrer.name.split(' ')[0]}</Badge>}
            </div>
          </div>
        </div>
        <div className="grid2">
          <a className="btn" href={`tel:+91${c.phone}`}>
            <Phone size={18} /> {tr('Call', 'कॉल', 'Call')}
          </a>
          <a className="btn wa" href={waLink(c.phone, `Namaste ${c.name.split(' ')[0]} ji! – ${s.name}`)} target="_blank" rel="noreferrer">
            <MessageCircle size={18} /> WhatsApp
          </a>
        </div>
        <button className="btn primary block" onClick={() => go(`/o/billing?customer=${c.id}`)}>
          <Receipt size={18} /> {tr('Naya bill', 'नया बिल', 'New bill')}
        </button>
        <a
          className="btn soft block"
          href={waLink(c.phone, tr('', `नमस्ते ${c.name.split(' ')[0]} जी! ${s.name} में आपका वॉलेट, बिल और बुकिंग यहाँ देखें: ${personalLink(c.appKey)}`, `Hello ${c.name.split(' ')[0]}! See your ${s.name} wallet, bills and bookings here: ${personalLink(c.appKey)}`))}
          target="_blank"
          rel="noreferrer"
        >
          <Link2 size={18} /> {tr('', 'ऐप का पर्सनल लिंक भेजें', 'Send personal app link')}
        </a>
        <button
          className="btn ghost sm"
          style={{ alignSelf: 'center' }}
          onClick={() =>
            void resetCustomerAccess(c.id)
              .then((n) => toast(tr('', `${n} अकाउंट हटाए गए। नया लिंक भेजें।`, `${n} linked account(s) removed. Send the new link.`)))
              .catch(() => toast(tr('', 'नहीं हो पाया, दोबारा कोशिश करें', 'Could not reset, please try again'), true))
          }
        >
          {tr('', 'ऐप लॉगिन रीसेट करें', 'Reset app login')}
        </button>
      </div>

      <div className="grid2">
        <div className="stat">
          <span className="label">{tr('Visits', 'विज़िट', 'Visits')}</span>
          <span className="value">{st.visits}</span>
        </div>
        <div className="stat">
          <span className="label">{tr('Kul kharch', 'कुल ख़र्च', 'Total spent')}</span>
          <span className="value">{rupee(st.spent)}</span>
        </div>
        <div className="stat">
          <span className="label">{tr('Pasandida barber', 'पसंदीदा बार्बर', 'Favourite barber')}</span>
          <span className="value" style={{ fontSize: 17 }}>{fav?.name ?? '-'}</span>
        </div>
        <div className="stat">
          <span className="label">{tr('Agla due', 'अगला ड्यू', 'Next due')}</span>
          <span className="value" style={{ fontSize: 17 }}>{due ? (due.daysLeft < 0 ? `${-due.daysLeft} ${tr('din late', 'दिन देर', 'days late')}` : fmtDay(due.dueDate, now)) : '-'}</span>
        </div>
      </div>

      <div className="card soft">
        <div className="row between">
          <div>
            <div className="small muted row" style={{ gap: 4 }}>
              <Wallet size={16} /> {tr('Wallet', 'वॉलेट', 'Wallet')}
            </div>
            <div className="big num">{rupee(bal.total)}</div>
            <div className="tiny muted">
              {tr('Jama', 'जमा', 'Paid')} {rupee(bal.paid)} · Bonus {rupee(bal.bonus)}
            </div>
          </div>
          <button className="btn sm primary" onClick={() => setTop(true)}>
            <Plus size={16} /> Top-up
          </button>
        </div>
        <div className="grid2">
          <button className="btn sm" onClick={() => setRefund(true)}>
            <Undo2 size={16} /> {tr('Refund', 'रिफ़ंड', 'Refund')}
          </button>
          <button className="btn sm" onClick={() => setAdjust(true)} disabled={bal.total <= 0}>
            <Minus size={16} /> {tr('Kam karo', 'कम करें', 'Deduct')}
          </button>
        </div>
      </div>

      {photo && (
        <div className="card">
          <div className="bold">{tr('Pichhli haircut ki photo', 'पिछली हेयरकट की फ़ोटो', 'Last haircut photo')}</div>
          <img src={photo} alt="" style={{ borderRadius: 12, maxHeight: 280, objectFit: 'cover' }} />
        </div>
      )}
      <div className="card">
        <div className="bold">{tr('Notes', 'नोट्स', 'Notes')}</div>
        <textarea className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={tr('e.g. short sides, no gel', 'जैसे: साइड छोटी, जेल नहीं', 'e.g. short sides, no gel')} />
        {notes !== c.notes && (
          <button
            className="btn sm primary"
            style={{ alignSelf: 'flex-start' }}
            onClick={() =>
              mutate((d) => {
                const x = d.customers.find((y) => y.id === c.id);
                if (x) x.notes = notes;
              })
            }
          >
            {tr('Save', 'सेव', 'Save')}
          </button>
        )}
      </div>

      <Seg
        value={tab}
        onChange={setTab}
        options={[
          ['visits', tr('Visits', 'विज़िट', 'Visits')],
          ['wallet', tr('Wallet log', 'वॉलेट लॉग', 'Wallet log')],
        ]}
      />
      {tab === 'visits' &&
        (st.bills.length === 0 ? (
          <div className="card flat center muted">{tr('Abhi koi visit nahi', 'अभी कोई विज़िट नहीं', 'No visits yet')}</div>
        ) : (
          <div className="list">
            {st.bills.map((b) => (
              <button key={b.id} className="list-row" onClick={() => go(`/o/bill/${b.id}`)}>
                <div className="grow">
                  <div className="title ellipsis">{b.items.map((i) => i.name).join(' + ')}</div>
                  <div className="sub">
                    {fmtDate(b.at, true)}, {fmtTime(b.at)} · {bm.get(b.barberId)?.name.split(' ')[0]}
                  </div>
                </div>
                <div className="right bold num">{rupee(b.total)}</div>
              </button>
            ))}
          </div>
        ))}
      {tab === 'wallet' && <WalletHistory db={db} customerId={c.id} showWho />}

      <Sheet open={top} title={tr('Counter par top-up', 'काउंटर पर टॉप-अप', 'Top-up at counter')} onClose={() => (setTop(false), setPack(null))}>
        <div className="col">
          {s.walletPacks.map((p) => (
            <button key={p.id} className={`btn block lg${pack?.id === p.id ? ' primary' : ''}`} onClick={() => setPack(p)}>
              {rupee(p.pay)} → {rupee(p.get)} <span className="tiny">(+{rupee(p.get - p.pay)} bonus)</span>
            </button>
          ))}
        </div>
        <Seg<PayMode>
          value={mode}
          onChange={setMode}
          options={[
            ['cash', 'Cash'],
            ['upi', 'UPI'],
            ['card', 'Card'],
          ]}
        />
        <button
          className="btn primary lg block"
          disabled={!pack}
          onClick={() => {
            if (!pack) return;
            if (attempt(() => mutate((d) => topUp(d, c.id, pack.pay, pack.get, { byRole: 'owner', byName: s.ownerName, payMode: mode, at: new Date() })), tr('Top-up ho gaya · WhatsApp confirmation outbox mein', 'टॉप-अप हो गया · व्हाट्सऐप कन्फ़र्मेशन आउटबॉक्स में', 'Topped up · WhatsApp confirmation queued'))) {
              setTop(false);
              setPack(null);
            }
          }}
        >
          {pack ? `${rupee(pack.pay)} ${tr('liye', 'लिए', 'received')} (${mode.toUpperCase()})` : tr('Pack chuniye', 'पैक चुनें', 'Choose a pack')}
        </button>
      </Sheet>

      <ReasonSheet
        open={refund}
        title={tr('Wallet mein refund', 'वॉलेट में रिफ़ंड', 'Refund to wallet')}
        confirmLabel={tr('Refund karo', 'रिफ़ंड करें', 'Refund')}
        withAmount
        onClose={() => setRefund(false)}
        onConfirm={(reason, amount) => {
          if (attempt(() => mutate((d) => refundToWallet(d, c.id, amount, reason, s.ownerName, new Date())), tr('Refund ho gaya', 'रिफ़ंड हो गया', 'Refunded'))) setRefund(false);
        }}
      >
        <div className="small muted">{tr('Sirf owner kar sakta hai. Har entry log mein kisne/kab/kyun ke saath rahegi.', 'सिर्फ़ मालिक कर सकता है। हर एंट्री लॉग में किसने/कब/क्यों के साथ रहेगी।', 'Owner only. Every entry is logged with who, when and why.')}</div>
      </ReasonSheet>
      <ReasonSheet
        open={adjust}
        title={tr('Wallet se kam karo', 'वॉलेट से कम करें', 'Deduct from wallet')}
        confirmLabel={tr('Kam karo', 'कम करें', 'Deduct')}
        danger
        withAmount
        maxAmount={bal.total}
        onClose={() => setAdjust(false)}
        onConfirm={(reason, amount) => {
          if (attempt(() => mutate((d) => adjustWallet(d, c.id, amount, reason, s.ownerName, new Date())), tr('Wallet update ho gaya', 'वॉलेट अपडेट हो गया', 'Wallet updated'))) setAdjust(false);
        }}
      >
        <div className="small muted">{tr('Balance zero se neeche nahi ja sakta. Cash wapas nahi hota (closed wallet).', 'बैलेंस शून्य से नीचे नहीं जा सकता। कैश वापस नहीं होता (क्लोज़्ड वॉलेट)।', 'Balance can never go below zero. No cash-out (closed wallet).')}</div>
      </ReasonSheet>
    </Page>
  );
}
