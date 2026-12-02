import { useMemo, useState } from 'react';
import { BellRing, Plus, QrCode, RotateCcw, Search, UserPlus, X } from 'lucide-react';
import { useDB, mutate } from '../../lib/store';
import { useNow } from '../../lib/hooks';
import { go, type Route } from '../../lib/router';
import { tr } from '../../lib/i18n';
import { fmtPhone, fmtTime, num, rupee, sameDay, timeAgo } from '../../lib/format';
import {
  activeOffers,
  activeServices,
  barberMap,
  barbersOf,
  combosOf,
  customersOf,
  customerStats,
  findCustomerByPhone,
  getCustomer,
  happyHourAt,
  isPresent,
  mostTakenWith,
  queuePosition,
  referralDiscountFor,
  salonOf,
  serviceMap,
  walletBalance,
} from '../../lib/selectors';
import { callNext, cancelBooking, createBill, createCustomer, joinQueue, leaveQueue, priceBill, type BillDraft } from '../../lib/actions';
import { CATEGORIES } from '../../lib/seed';
import { Avatar, Badge, Field, Page, Seg, Sheet, Toggle, attempt, toast } from '../../components/ui';
import { cleanPhone, sum } from '../../lib/util';
import type { BillItem, DB, ID } from '../../lib/types';

type Tab = 'new' | 'bookings' | 'queue';

function svcItem(db: DB, id: ID): BillItem {
  const s = serviceMap(db).get(id)!;
  return { serviceId: id, serviceIds: [id], name: s.name, price: s.price, isAddon: s.isAddon };
}

export default function OwnerBilling({ route }: { route: Route }) {
  const db = useDB();
  const now = useNow();
  const q = route.q;
  const [tab, setTab] = useState<Tab>((q.get('tab') as Tab) || 'new');
  return (
    <Page title={tr('Billing', 'बिलिंग', 'Billing')} sub={salonOf(db).name}>
      <Seg
        value={tab}
        onChange={setTab}
        options={[
          ['new', tr('Naya bill', 'नया बिल', 'New bill')],
          ['bookings', tr('Bookings', 'बुकिंग', 'Bookings')],
          ['queue', tr('Line', 'लाइन', 'Queue')],
        ]}
      />
      {tab === 'new' && <NewBill db={db} now={now} route={route} />}
      {tab === 'bookings' && <TodayBookings db={db} now={now} />}
      {tab === 'queue' && <Queue db={db} now={now} />}
    </Page>
  );
}

function NewBill({ db, now, route }: { db: DB; now: Date; route: Route }) {
  const s = salonOf(db);
  const svc = serviceMap(db);
  const q = route.q;
  const booking = q.get('booking') ? db.bookings.find((b) => b.id === q.get('booking')) : undefined;
  const qEntry = q.get('queue') ? db.queue.find((x) => x.id === q.get('queue')) : undefined;
  const pre = getCustomer(db, q.get('customer') ?? booking?.customerId ?? qEntry?.customerId);

  const [phone, setPhone] = useState(pre?.phone ?? qEntry?.phone ?? '');
  const [customerId, setCustomerId] = useState<ID | undefined>(pre?.id);
  const [newName, setNewName] = useState(qEntry && !pre ? qEntry.name.replace(/\s*\(walk-in\)/, '') : '');
  const [newRef, setNewRef] = useState('');
  const [newConsent, setNewConsent] = useState(true);
  const [items, setItems] = useState<BillItem[]>(() => (booking?.serviceIds ?? qEntry?.serviceIds ?? []).map((id) => svcItem(db, id)));
  const c = getCustomer(db, customerId);
  const stats = c ? customerStats(db, c) : undefined;
  const [barberId, setBarberId] = useState<ID>(booking?.barberId ?? qEntry?.barberId ?? stats?.favBarberId ?? barbersOf(db).find((b) => isPresent(b, now))?.id ?? '');
  const hh = happyHourAt(s, now);
  const [useHH, setUseHH] = useState(true);
  const [offerId, setOfferId] = useState<ID | undefined>();
  const [manual, setManual] = useState('');
  const [walletOn, setWalletOn] = useState(true);
  const [walletAmt, setWalletAmt] = useState<string>('');
  const [payMode, setPayMode] = useState<BillDraft['payMode']>('upi');
  const [split, setSplit] = useState({ cash: '', upi: '', card: '' });
  const [cat, setCat] = useState('Hair');
  const [search, setSearch] = useState('');
  const [showQR, setShowQR] = useState(false);

  const digits = cleanPhone(phone);
  const suggestions = useMemo(() => {
    if (customerId || digits.length < 3) return [];
    return customersOf(db)
      .filter((x) => x.phone.includes(digits))
      .slice(0, 4);
  }, [db, digits, customerId]);

  const pickCustomer = (id: ID) => {
    const x = getCustomer(db, id)!;
    setCustomerId(id);
    setPhone(x.phone);
    const st = customerStats(db, x);
    if (st.favBarberId && !booking && !qEntry) setBarberId(st.favBarberId);
  };

  const onPhone = (v: string) => {
    const p = v.replace(/\D/g, '').slice(0, 10);
    setPhone(p);
    if (p.length === 10) {
      const found = findCustomerByPhone(db, p);
      if (found) pickCustomer(found.id);
    }
  };

  const saveNew = () =>
    attempt(() => {
      const created = mutate((d) => createCustomer(d, { name: newName, phone: digits, consent: newConsent, refCode: newRef || undefined, at: new Date() }));
      setCustomerId(created.id);
    }, tr('Customer save ho gaya · welcome message bheja', 'ग्राहक सेव हुआ · स्वागत संदेश भेजा', 'Customer saved · welcome message queued'));

  const repeatLast = () => {
    const last = stats?.bills[0];
    if (!last) return;
    setItems(last.items.map((i) => ({ ...i, price: i.comboId ? combosOf(db).find((x) => x.id === i.comboId)?.price ?? i.price : svc.get(i.serviceId!)?.price ?? i.price })));
    setBarberId(last.barberId);
  };

  const addService = (id: ID) => setItems((xs) => [...xs, svcItem(db, id)]);
  const removeAt = (i: number) => setItems((xs) => xs.filter((_, k) => k !== i));
  const cartIds = items.flatMap((i) => i.serviceIds);

  // Suggest a combo when the cart already has all its services.
  const comboHint = combosOf(db).find((cb) => {
    if (!cb.active || items.some((i) => i.comboId === cb.id)) return false;
    return cb.serviceIds.every((id) => items.some((i) => !i.comboId && i.serviceId === id));
  });
  const applyCombo = (comboId: ID) => {
    const cb = combosOf(db).find((x) => x.id === comboId)!;
    setItems((xs) => {
      const left = [...xs];
      for (const id of cb.serviceIds) {
        const k = left.findIndex((i) => !i.comboId && i.serviceId === id);
        if (k >= 0) left.splice(k, 1);
      }
      return [...left, { comboId: cb.id, serviceIds: cb.serviceIds, name: cb.name, price: cb.price, isAddon: false }];
    });
  };

  const mainId = cartIds.find((id) => !svc.get(id)?.isAddon) ?? 'svc_haircut';
  const addonHints = mostTakenWith(db, mainId, 4).filter((x) => !cartIds.includes(x.serviceId));

  const bal = c ? walletBalance(c).total : 0;
  const refDisc = referralDiscountFor(db, c);
  const offers = activeOffers(db, now);

  const draft: BillDraft = {
    customerId: customerId ?? '',
    barberId,
    items,
    useHappyHour: useHH,
    offerId,
    manualDiscount: Number(manual) || 0,
    useReferral: true,
    walletUse: walletOn ? (walletAmt === '' ? bal : Number(walletAmt) || 0) : 0,
    payMode,
    split: { cash: Number(split.cash) || 0, upi: Number(split.upi) || 0, card: Number(split.card) || 0 },
    bookingId: booking?.id,
    queueId: qEntry?.id,
  };
  const p = priceBill(db, draft, now);
  const splitSum = sum(Object.values(draft.split!), (x) => x);
  const canBill = !!c && items.length > 0 && !!barberId && (payMode !== 'split' || p.rest === 0 || Math.round(splitSum) === Math.round(p.rest));

  const submit = () => {
    let id = '';
    const ok = attempt(() => {
      const bill = mutate((d) => createBill(d, draft, { byRole: 'owner', byName: s.ownerName, at: new Date() }));
      id = bill.id;
    });
    if (ok) go(`/o/bill/${id}?new=1`, true);
  };

  const visibleServices = activeServices(db).filter((x) => (search ? x.name.toLowerCase().includes(search.toLowerCase()) : x.category === cat));
  const presentBarbers = barbersOf(db).filter((b) => isPresent(b, now));

  return (
    <>
      {/* 1. Customer */}
      {!c ? (
        <div className="card">
          <Field label={tr('Customer ka mobile number', 'ग्राहक का मोबाइल नंबर', "Customer's mobile number")}>
            <div className="input-prefix">
              <b>+91</b>
              <input className="input big" inputMode="numeric" maxLength={10} value={phone} onChange={(e) => onPhone(e.target.value)} placeholder="98765 43210" autoFocus />
            </div>
          </Field>
          {suggestions.length > 0 && (
            <div className="list">
              {suggestions.map((x) => (
                <button key={x.id} className="list-row" onClick={() => pickCustomer(x.id)}>
                  <Avatar name={x.name} size={34} />
                  <div className="grow">
                    <div className="title">{x.name}</div>
                    <div className="sub">+91 {fmtPhone(x.phone)}</div>
                  </div>
                  {walletBalance(x).total > 0 && <Badge tone="brand">{rupee(walletBalance(x).total)}</Badge>}
                </button>
              ))}
            </div>
          )}
          {digits.length === 10 && !findCustomerByPhone(db, digits) && (
            <div className="card soft">
              <div className="bold row" style={{ gap: 6 }}>
                <UserPlus size={18} /> {tr('Naya customer — sirf naam daalo', 'नया ग्राहक — सिर्फ़ नाम डालें', 'New customer — just a name')}
              </div>
              <input className="input" placeholder={tr('Naam', 'नाम', 'Name')} value={newName} onChange={(e) => setNewName(e.target.value)} autoFocus />
              <input className="input" placeholder={tr('Referral code (optional)', 'रेफ़रल कोड (वैकल्पिक)', 'Referral code (optional)')} value={newRef} onChange={(e) => setNewRef(e.target.value.toUpperCase())} />
              <label className="check small">
                <input type="checkbox" checked={newConsent} onChange={(e) => setNewConsent(e.target.checked)} />
                <span>{tr('Customer ne WhatsApp updates ke liye haan kaha', 'ग्राहक ने व्हाट्सऐप अपडेट के लिए हाँ कहा', 'Customer agreed to WhatsApp updates')}</span>
              </label>
              <button className="btn primary block" disabled={!newName.trim()} onClick={saveNew}>
                {tr('Save karo', 'सेव करें', 'Save customer')}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="card">
          <div className="row">
            <Avatar name={c.name} size={44} />
            <div className="grow">
              <div className="bold" style={{ fontSize: 18 }}>
                {c.name} {stats?.visits === 0 && <Badge tone="good">{tr('Naya', 'नया', 'New')}</Badge>}
              </div>
              <div className="small muted">
                +91 {fmtPhone(c.phone)} · {stats?.visits} {tr('visits', 'विज़िट', 'visits')}
                {stats?.favBarberId ? ` · ❤ ${barberMap(db).get(stats.favBarberId)?.name.split(' ')[0]}` : ''}
              </div>
            </div>
            <button
              className="icon-btn"
              aria-label="Change customer"
              onClick={() => {
                setCustomerId(undefined);
                setPhone('');
                setItems([]);
              }}
            >
              <X size={20} />
            </button>
          </div>
          {c.notes && <div className="card warnbox small" style={{ padding: 10 }}>📝 {c.notes}</div>}
          <div className="row wrap" style={{ gap: 8 }}>
            {bal > 0 && <Badge tone="brand">{tr('Wallet', 'वॉलेट', 'Wallet')} {rupee(bal)}</Badge>}
            {refDisc > 0 && <Badge tone="good">{tr(`Referral: ₹${refDisc} off`, `रेफ़रल: ₹${refDisc} छूट`, `Referral: ₹${refDisc} off`)}</Badge>}
          </div>
          {stats && stats.bills[0] && items.length === 0 && (
            <button className="btn soft block" onClick={repeatLast}>
              <RotateCcw size={18} /> {tr('Pichhli baar jaisa', 'पिछली बार जैसा', 'Same as last time')}: {stats.bills[0].items.map((i) => i.name).join(' + ')}
            </button>
          )}
        </div>
      )}

      {/* 2. Services */}
      {c && (
        <>
          <div className="section-title">{tr('Services', 'सर्विस', 'Services')}</div>
          {items.length > 0 && (
            <div className="list">
              {items.map((i, k) => (
                <div key={k} className="list-row" style={{ minHeight: 50, padding: '8px 12px' }}>
                  <div className="grow">
                    <div className="title">{i.name}</div>
                    {i.isAddon && <div className="tiny faint">add-on</div>}
                  </div>
                  <span className="bold num">{rupee(i.price)}</span>
                  <button className="icon-btn" aria-label="Remove" onClick={() => removeAt(k)} style={{ width: 36, height: 36 }}>
                    <X size={18} />
                  </button>
                </div>
              ))}
            </div>
          )}
          {comboHint && (
            <button className="card soft tap" style={{ textAlign: 'left', padding: 12 }} onClick={() => applyCombo(comboHint.id)}>
              <div className="bold">
                🎁 {tr('Combo laga do', 'कॉम्बो लगाएँ', 'Apply combo')}: {comboHint.name} {rupee(comboHint.price)}
              </div>
              <div className="small good">
                {tr('Customer ki bachat', 'ग्राहक की बचत', 'Customer saves')} {rupee(sum(comboHint.serviceIds, (id) => svc.get(id)?.price ?? 0) - comboHint.price)}
              </div>
            </button>
          )}
          {addonHints.length > 0 && items.length > 0 && (
            <div className="chips">
              {addonHints.map((a) => (
                <button key={a.serviceId} className="chip" onClick={() => addService(a.serviceId)}>
                  <Plus size={14} /> {svc.get(a.serviceId)?.name} {rupee(svc.get(a.serviceId)?.price ?? 0)}
                </button>
              ))}
            </div>
          )}
          <div className="input-prefix">
            <b>
              <Search size={18} />
            </b>
            <input className="input" placeholder={tr('Service dhoondo', 'सर्विस खोजें', 'Search services')} value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          {!search && (
            <div className="chips">
              {CATEGORIES.map((x) => (
                <button key={x} className={`chip${cat === x ? ' on' : ''}`} onClick={() => setCat(x)}>
                  {x}
                </button>
              ))}
              <button className={`chip${cat === 'Combos' ? ' on' : ''}`} onClick={() => setCat('Combos')}>
                Combos
              </button>
            </div>
          )}
          <div className="grid2">
            {cat === 'Combos' && !search
              ? combosOf(db)
                  .filter((x) => x.active)
                  .map((cb) => (
                    <button key={cb.id} className="btn" style={{ height: 'auto', padding: 10, flexDirection: 'column', alignItems: 'flex-start', whiteSpace: 'normal', textAlign: 'left', gap: 2 }} onClick={() => setItems((xs) => [...xs, { comboId: cb.id, serviceIds: cb.serviceIds, name: cb.name, price: cb.price, isAddon: false }])}>
                      <span className="small">{cb.name}</span>
                      <span className="num" style={{ color: 'var(--brand)' }}>{rupee(cb.price)}</span>
                    </button>
                  ))
              : visibleServices.map((x) => {
                  const n = cartIds.filter((id) => id === x.id).length;
                  return (
                    <button key={x.id} className="btn" style={{ height: 'auto', minHeight: 56, padding: 10, flexDirection: 'column', alignItems: 'flex-start', whiteSpace: 'normal', textAlign: 'left', gap: 2, borderColor: n ? 'var(--brand)' : undefined, position: 'relative' }} onClick={() => addService(x.id)}>
                      <span className="small">
                        {x.emoji} {x.name}
                      </span>
                      <span className="num" style={{ color: 'var(--brand)' }}>{rupee(x.price)}</span>
                      {n > 0 && (
                        <span className="badge dark" style={{ position: 'absolute', top: 6, right: 6 }}>
                          {n}
                        </span>
                      )}
                    </button>
                  );
                })}
          </div>

          {/* 3. Barber */}
          <div className="section-title">{tr('Barber', 'बार्बर', 'Barber')}</div>
          <div className="chips">
            {presentBarbers.map((b) => (
              <button key={b.id} className={`chip${barberId === b.id ? ' on' : ''}`} onClick={() => setBarberId(b.id)} style={{ minHeight: 48 }}>
                <Avatar name={b.name} photo={b.photo} color={b.color} size={30} /> {b.name.split(' ')[0]}
              </button>
            ))}
          </div>

          {/* 4. Offers & wallet */}
          <div className="card">
            {hh && <ToggleLine label={`Happy hour ${hh.percent}% off`} on={useHH} onChange={setUseHH} />}
            {offers.map((o) => (
              <ToggleLine key={o.id} label={`${o.title} (${o.kind === 'percent' ? o.value + '%' : '₹' + o.value} off)`} on={offerId === o.id} onChange={(v) => setOfferId(v ? o.id : undefined)} />
            ))}
            {refDisc > 0 && <div className="small good bold">✓ {tr(`Referral ki pehli visit: ₹${refDisc} off apne aap`, `रेफ़रल की पहली विज़िट: ₹${refDisc} छूट अपने आप`, `Referral first visit: ₹${refDisc} off applied`)}</div>}
            <div className="row">
              <span className="grow bold">{tr('Extra discount', 'अतिरिक्त छूट', 'Extra discount')}</span>
              <div className="input-prefix" style={{ width: 120 }}>
                <b>₹</b>
                <input className="input" inputMode="numeric" value={manual} onChange={(e) => setManual(e.target.value.replace(/\D/g, ''))} placeholder="0" style={{ minHeight: 42 }} />
              </div>
            </div>
            {bal > 0 && (
              <>
                <div className="divider" />
                <ToggleLine label={`${tr('Wallet se do', 'वॉलेट से दें', 'Pay from wallet')} (${rupee(bal)})`} on={walletOn} onChange={setWalletOn} />
                {walletOn && (
                  <div className="row">
                    <span className="grow small muted">{tr('Kitna wallet se?', 'कितना वॉलेट से?', 'How much from wallet?')}</span>
                    <div className="input-prefix" style={{ width: 120 }}>
                      <b>₹</b>
                      <input className="input" inputMode="numeric" value={walletAmt === '' ? String(p.walletUse) : walletAmt} onChange={(e) => setWalletAmt(e.target.value.replace(/\D/g, ''))} style={{ minHeight: 42 }} />
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* 5. Payment */}
          {p.rest > 0 && (
            <>
              <div className="section-title">
                {tr('Baaki payment', 'बाक़ी भुगतान', 'Remaining payment')} {rupee(p.rest)}
              </div>
              <Seg
                value={payMode}
                onChange={setPayMode}
                options={[
                  ['upi', 'UPI'],
                  ['cash', 'Cash'],
                  ['card', 'Card'],
                  ['split', 'Split'],
                ]}
              />
              {payMode === 'upi' && (
                <button className="btn soft block" onClick={() => setShowQR(true)}>
                  <QrCode size={18} /> {tr('UPI QR dikhao', 'UPI QR दिखाएँ', 'Show UPI QR')}
                </button>
              )}
              {payMode === 'split' && (
                <div className="grid3">
                  {(['cash', 'upi', 'card'] as const).map((m) => (
                    <Field key={m} label={m.toUpperCase()}>
                      <input className="input" inputMode="numeric" value={split[m]} onChange={(e) => setSplit({ ...split, [m]: e.target.value.replace(/\D/g, '') })} placeholder="0" />
                    </Field>
                  ))}
                </div>
              )}
              {payMode === 'split' && Math.round(splitSum) !== Math.round(p.rest) && (
                <div className="small warn bold">
                  {tr('Split ka total', 'स्प्लिट का कुल', 'Split total')} {rupee(splitSum)} / {rupee(p.rest)}
                </div>
              )}
            </>
          )}

          {/* Summary */}
          <div className="card flat receipt">
            <div className="line">
              <span>{tr('Services', 'सर्विस', 'Services')}</span>
              <span>{rupee(p.subtotal)}</span>
            </div>
            {p.discounts.map((d, k) => (
              <div key={k} className="line good">
                <span>{d.label}</span>
                <span>−{rupee(d.amount)}</span>
              </div>
            ))}
            {p.gst && (
              <div className="line small muted">
                <span>
                  GST {p.gst.rate}% {p.gst.inclusive ? tr('(shaamil)', '(शामिल)', '(incl.)') : ''}
                </span>
                <span>₹{(p.gst.cgst + p.gst.sgst).toFixed(2)}</span>
              </div>
            )}
            <div className="line bold">
              <span>Total</span>
              <span>{rupee(p.total)}</span>
            </div>
            {p.walletUse > 0 && (
              <div className="line">
                <span>{tr('Wallet se', 'वॉलेट से', 'From wallet')}</span>
                <span>−{rupee(p.walletUse)}</span>
              </div>
            )}
          </div>
          <button className="btn primary lg block" disabled={!canBill} onClick={submit}>
            {tr('Bill banao', 'बिल बनाएँ', 'Create bill')} · {p.rest > 0 ? `${rupee(p.rest)} ${payMode === 'split' ? 'split' : payMode.toUpperCase()}` : tr('Wallet se poora', 'पूरा वॉलेट से', 'Fully from wallet')}
          </button>
        </>
      )}

      <Sheet open={showQR} title={tr('UPI se pay karein', 'UPI से भुगतान करें', 'Pay by UPI')} onClose={() => setShowQR(false)}>
        <div className="col center" style={{ alignItems: 'center' }}>
          <FakeQR seed={`${s.slug}${p.rest}`} />
          <div className="big num">{rupee(p.rest)}</div>
          <div className="small muted">{s.name}</div>
          <div className="tiny faint">{tr('Demo QR — asli payment follow-up 2 mein Razorpay/Cashfree se', 'डेमो QR — असली भुगतान फ़ॉलो-अप 2 में Razorpay/Cashfree से', 'Demo QR — real payments come with Razorpay/Cashfree in follow-up 2')}</div>
        </div>
        <button className="btn primary lg block" onClick={() => setShowQR(false)}>
          {tr('Payment mil gaya', 'भुगतान मिल गया', 'Payment received')}
        </button>
      </Sheet>
    </>
  );
}

function ToggleLine({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="row between">
      <span className="bold">{label}</span>
      <Toggle on={on} onChange={onChange} label={label} />
    </div>
  );
}

/** Decorative QR-like grid for the demo (not scannable). */
function FakeQR({ seed }: { seed: string }) {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const n = 21;
  const cells: boolean[] = [];
  for (let i = 0; i < n * n; i++) {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    cells.push((h >>> 0) % 2 === 0);
  }
  const finder = (x: number, y: number) => {
    for (const [fx, fy] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
      if (x >= fx && x < fx + 7 && y >= fy && y < fy + 7) {
        const dx = x - fx;
        const dy = y - fy;
        return dx === 0 || dy === 0 || dx === 6 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4) ? 1 : 0;
      }
    }
    return -1;
  };
  return (
    <svg className="qr" viewBox={`0 0 ${n} ${n}`} shapeRendering="crispEdges" aria-label="UPI QR (demo)">
      {cells.map((on, i) => {
        const x = i % n;
        const y = Math.floor(i / n);
        const f = finder(x, y);
        return (f === 1 || (f === -1 && on)) && <rect key={i} x={x} y={y} width={1} height={1} fill="#15151c" />;
      })}
    </svg>
  );
}

function TodayBookings({ db, now }: { db: DB; now: Date }) {
  const svc = serviceMap(db);
  const bm = barberMap(db);
  const [day, setDay] = useState<'today' | 'tomorrow'>('today');
  const target = day === 'today' ? now : new Date(now.getTime() + 86400000);
  const list = db.bookings.filter((b) => b.salonId === db.salonId && sameDay(new Date(b.start), target)).sort((a, b) => a.start.localeCompare(b.start));
  return (
    <>
      <div className="chips">
        <button className={`chip${day === 'today' ? ' on' : ''}`} onClick={() => setDay('today')}>
          {tr('Aaj', 'आज', 'Today')}
        </button>
        <button className={`chip${day === 'tomorrow' ? ' on' : ''}`} onClick={() => setDay('tomorrow')}>
          {tr('Kal', 'कल', 'Tomorrow')}
        </button>
      </div>
      {list.length === 0 && <div className="card flat center muted">{tr('Koi booking nahi', 'कोई बुकिंग नहीं', 'No bookings')}</div>}
      {list.map((b) => {
        const c = getCustomer(db, b.customerId);
        return (
          <div key={b.id} className="card" style={{ gap: 8 }}>
            <div className="row">
              <div className="bold" style={{ fontSize: 20, minWidth: 78 }}>{fmtTime(b.start)}</div>
              <div className="grow">
                <div className="bold">{c?.name ?? '—'}</div>
                <div className="small muted">
                  {b.serviceIds.map((id) => svc.get(id)?.name).join(', ')} · {bm.get(b.barberId)?.name.split(' ')[0]}
                </div>
              </div>
              {b.status === 'booked' ? <Badge tone="brand">{b.source === 'reminder' ? tr('Reminder se', 'रिमाइंडर से', 'From reminder') : tr('App se', 'ऐप से', 'From app')}</Badge> : <Badge tone={b.status === 'done' ? 'good' : 'bad'}>{b.status}</Badge>}
            </div>
            {b.status === 'booked' && (
              <div className="row">
                <button className="btn sm primary" onClick={() => go(`/o/billing?booking=${b.id}`)}>
                  {tr('Bill banao', 'बिल बनाएँ', 'Bill')}
                </button>
                <button className="btn sm" onClick={() => mutate((d) => cancelBooking(d, b.id, 'noshow'))}>
                  {tr('Nahi aaye', 'नहीं आए', 'No-show')}
                </button>
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

function Queue({ db, now }: { db: DB; now: Date }) {
  const svc = serviceMap(db);
  const bm = barberMap(db);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [ids, setIds] = useState<ID[]>(['svc_haircut']);
  const waiting = db.queue.filter((x) => x.salonId === db.salonId && x.status === 'waiting').sort((a, b) => a.joinedAt.localeCompare(b.joinedAt));
  const serving = db.queue.filter((x) => x.salonId === db.salonId && x.status === 'serving');
  const quick = ['svc_haircut', 'svc_beard', 'svc_shave', 'svc_kids', 'svc_wcut', 'svc_headmassage'];

  return (
    <>
      <div className="grid2">
        <button className="btn lg" onClick={() => setOpen(true)}>
          <Plus size={20} /> Walk-in
        </button>
        <button
          className="btn primary lg"
          disabled={!waiting.length}
          onClick={() => {
            const e = mutate((d) => callNext(d, undefined, new Date()));
            if (e) toast(`${e.name} ${tr('ko bulaya', 'को बुलाया', 'called')} 🔔`);
          }}
        >
          <BellRing size={20} /> {tr('Agla bulao', 'अगला बुलाएँ', 'Call next')}
        </button>
      </div>

      {serving.length > 0 && <div className="section-title">{tr('Abhi chal raha', 'अभी चल रहा', 'In the chair')}</div>}
      {serving.map((e) => (
        <div key={e.id} className="card goodbox" style={{ gap: 8 }}>
          <div className="row">
            <div className="grow">
              <div className="bold">{e.name}</div>
              <div className="small">
                {e.serviceIds.map((id) => svc.get(id)?.name).join(', ')} · {e.barberId ? bm.get(e.barberId)?.name.split(' ')[0] : ''}
              </div>
            </div>
            <button className="btn sm primary" onClick={() => go(`/o/billing?queue=${e.id}`)}>
              {tr('Bill banao', 'बिल बनाएँ', 'Bill')}
            </button>
          </div>
        </div>
      ))}

      <div className="section-title">
        <span>{tr('Line mein', 'लाइन में', 'Waiting')}</span>
        <Badge>{waiting.length}</Badge>
      </div>
      {waiting.length === 0 && <div className="card flat center muted">{tr('Line khaali hai', 'लाइन ख़ाली है', 'Queue is empty')}</div>}
      {waiting.map((e, i) => (
        <div key={e.id} className="list-row card" style={{ flexDirection: 'row' }}>
          <div className="ico brand bold">{i + 1}</div>
          <div className="grow">
            <div className="title">{e.name}</div>
            <div className="sub">
              {e.serviceIds.map((id) => svc.get(id)?.name).join(', ')} · {timeAgo(e.joinedAt, now)} · ~{queuePosition(db, e.id, now).wait} min
            </div>
          </div>
          <button className="icon-btn" aria-label="Remove" onClick={() => mutate((d) => leaveQueue(d, e.id))}>
            <X size={18} />
          </button>
        </div>
      ))}

      <Sheet open={open} title={tr('Walk-in customer', 'वॉक-इन ग्राहक', 'Walk-in customer')} onClose={() => setOpen(false)}>
        <Field label={tr('Naam', 'नाम', 'Name')}>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </Field>
        <Field label={tr('Mobile (optional)', 'मोबाइल (वैकल्पिक)', 'Mobile (optional)')} hint={tr('Number doge toh baari aane par WhatsApp jayega', 'नंबर देंगे तो बारी आने पर व्हाट्सऐप जाएगा', 'With a number, they get a WhatsApp when it is their turn')}>
          <div className="input-prefix">
            <b>+91</b>
            <input className="input" inputMode="numeric" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} />
          </div>
        </Field>
        <div className="chips wrap">
          {quick.map((id) => (
            <button key={id} className={`chip${ids.includes(id) ? ' on' : ''}`} onClick={() => setIds((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id]))}>
              {svc.get(id)?.name}
            </button>
          ))}
        </div>
        <button
          className="btn primary lg block"
          disabled={!name.trim() || !ids.length}
          onClick={() => {
            const existing = phone.length === 10 ? findCustomerByPhone(db, phone) : undefined;
            const ok = attempt(() => mutate((d) => joinQueue(d, { customerId: existing?.id, name: existing?.name ?? name.trim(), phone: phone || undefined, serviceIds: ids, at: new Date() })));
            if (ok) {
              setOpen(false);
              setName('');
              setPhone('');
              toast(tr('Line mein jod diya', 'लाइन में जोड़ दिया', 'Added to queue'));
            }
          }}
        >
          {tr('Line mein jodo', 'लाइन में जोड़ें', 'Add to queue')}
        </button>
      </Sheet>
      <div className="tiny faint">
        {tr('Customers apne phone par live position dekhte hain', 'ग्राहक अपने फ़ोन पर लाइव स्थिति देखते हैं', 'Customers see their live position on their phone')} · {num(waiting.length)} {tr('waiting', 'इंतज़ार में', 'waiting')}
      </div>
    </>
  );
}
