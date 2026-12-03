import { useMemo, useState } from 'react';
import { CheckCircle2, Clock, Plus, Users } from 'lucide-react';
import { useDB, mutate } from '../../lib/store';
import { useNow } from '../../lib/hooks';
import { go, type Route } from '../../lib/router';
import { tr } from '../../lib/i18n';
import { addDays, fmtDay, fmtTime, rupee, startOfDay } from '../../lib/format';
import {
  activeServices,
  barbersOf,
  combosOf,
  freeSlots,
  getCustomer,
  isClosedOn,
  isPresent,
  queuePosition,
  salonOf,
  serviceMap,
  waitingQueue,
} from '../../lib/selectors';
import { createBooking, joinQueue } from '../../lib/actions';
import { CATEGORIES } from '../../lib/defaults';
import { Avatar, Badge, Page, Seg, attempt } from '../../components/ui';
import { AddonStrip, ComboStrip } from '../../components/shared';
import { QueueCard } from './Home';
import type { Booking, ID } from '../../lib/types';
import { sum } from '../../lib/util';

export default function CustomerBook({ route }: { route: Route }) {
  const db = useDB();
  const now = useNow();
  const s = salonOf(db);
  const me = getCustomer(db, db.ui.customerId)!;
  const svc = serviceMap(db);
  const q = route.q;

  const initialSlot = q.get('slot') ? new Date(q.get('slot')!) : null;
  const [tab, setTab] = useState<'slot' | 'queue'>(q.get('tab') === 'queue' ? 'queue' : 'slot');
  const [step, setStep] = useState<'services' | 'slot' | 'done'>(initialSlot || q.get('step') === 'slot' ? 'slot' : 'services');
  const [selected, setSelected] = useState<ID[]>(() => (q.get('services') ?? '').split(',').filter((id) => svc.has(id)));
  const [comboIds, setComboIds] = useState<ID[]>(() => (q.get('combo') ? [q.get('combo')!] : []));
  const [barberId, setBarberId] = useState<ID | ''>(q.get('barber') ?? '');
  const [day, setDay] = useState<Date>(startOfDay(initialSlot ?? now));
  const [slotISO, setSlotISO] = useState<string>(initialSlot ? initialSlot.toISOString() : '');
  const [cat, setCat] = useState<string>(me.gender === 'F' ? 'Women' : 'Hair');
  const [booked, setBooked] = useState<Booking | null>(null);

  const combos = combosOf(db).filter((c) => comboIds.includes(c.id));
  const comboServiceIds = combos.flatMap((c) => c.serviceIds);
  const allIds = [...new Set([...comboServiceIds, ...selected])];
  const extraIds = selected.filter((id) => !comboServiceIds.includes(id));
  const price = sum(combos, (c) => c.price) + sum(extraIds, (id) => svc.get(id)?.price ?? 0);
  const minutes = Math.max(15, sum(allIds, (id) => svc.get(id)?.minutes ?? 0));

  const toggle = (id: ID) => setSelected((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id]));
  const toggleCombo = (id: ID) => setComboIds((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id]));

  const barbers = barbersOf(db).filter((b) => b.active && allIds.every((id) => b.serviceIds.includes(id)));
  const slots = useMemo(() => freeSlots(db, day, minutes, barberId || undefined, now), [db, day, minutes, barberId, now]);
  const days = Array.from({ length: 7 }, (_, i) => addDays(startOfDay(now), i));

  const confirm = () => {
    const start = new Date(slotISO);
    let bk: Booking | null = null;
    const ok = attempt(() => {
      bk = mutate((d) => createBooking(d, { customerId: me.id, serviceIds: allIds, start, barberId: barberId || undefined, source: q.get('slot') ? 'reminder' : 'app', at: new Date() }));
    });
    if (ok && bk) {
      setBooked(bk);
      setStep('done');
    }
  };

  // ───────── walk-in queue tab ─────────
  const queue = waitingQueue(db);
  const mine = db.queue.find((x) => x.salonId === db.salonId && x.customerId === me.id && x.status === 'waiting');
  const [qServices, setQServices] = useState<ID[]>([me.gender === 'F' ? 'svc_wcut' : 'svc_haircut']);
  const quick = (me.gender === 'F' ? ['svc_wcut', 'svc_threading', 'svc_blowdry', 'svc_spa'] : ['svc_haircut', 'svc_beard', 'svc_shave', 'svc_headmassage']).filter((id) => svc.get(id)?.active);

  if (step === 'done' && booked) {
    const b = booked as Booking;
    return (
      <Page title={tr('Booking pakki!', 'बुकिंग पक्की!', 'Booking confirmed!')}>
        <div className="card goodbox center" style={{ alignItems: 'center' }}>
          <CheckCircle2 size={56} />
          <div className="big">
            {fmtDay(b.start, now)}, {fmtTime(b.start)}
          </div>
          <div>{b.serviceIds.map((id) => svc.get(id)?.name).join(', ')}</div>
          <div className="small">
            {tr('Barber', 'बार्बर', 'Barber')}: {barbersOf(db).find((x) => x.id === b.barberId)?.name}
          </div>
        </div>
        <div className="card flat small">✅ {tr('WhatsApp par confirmation bhej diya. Reminders ab ruk gaye.', 'व्हाट्सऐप पर कन्फ़र्मेशन भेज दिया। रिमाइंडर अब रुक गए।', 'Confirmation sent on WhatsApp. Reminders are paused now.')}</div>
        <a className="btn block" href={s.mapsLink} target="_blank" rel="noreferrer">
          {tr('Salon ka rasta', 'सैलून का रास्ता', 'Directions to salon')}
        </a>
        <button className="btn primary block lg" onClick={() => go('/c/home')}>
          {tr('Home par jao', 'होम पर जाएँ', 'Go home')}
        </button>
      </Page>
    );
  }

  return (
    <Page
      title={tr('Book karo', 'बुक करें', 'Book')}
      sub={s.name}
      footer={
        tab === 'slot' ? (
          step === 'services' ? (
            <>
              <div className="grow">
                {allIds.length > 0 && (
                  <div className="bold num">
                    {rupee(price)} <span className="faint small">· {minutes} min</span>
                  </div>
                )}
                <div className="tiny muted">{allIds.length ? `${allIds.length} ${allIds.length === 1 ? tr('service', 'सर्विस', 'service') : tr('services', 'सर्विस', 'services')}` : tr('Service chuniye', 'सर्विस चुनें', 'Pick a service')}</div>
              </div>
              <button className="btn primary lg" disabled={!allIds.length} onClick={() => setStep('slot')}>
                {tr('Aage: slot chuno', 'आगे: स्लॉट चुनें', 'Next: pick slot')}
              </button>
            </>
          ) : (
            <>
              <div className="grow">
                <div className="bold">{slotISO ? `${fmtDay(slotISO, now)}, ${fmtTime(slotISO)}` : tr('Slot chuniye', 'स्लॉट चुनें', 'Pick a slot')}</div>
                <div className="tiny muted num">
                  {rupee(price)} · {minutes} min
                </div>
              </div>
              <button className="btn primary lg" disabled={!slotISO || !allIds.length} onClick={confirm}>
                {tr('Book karo', 'बुक करें', 'Confirm')}
              </button>
            </>
          )
        ) : undefined
      }
    >
      <Seg
        value={tab}
        onChange={setTab}
        options={[
          ['slot', <><Clock size={16} style={{ verticalAlign: -3 }} /> {tr('Slot book karo', 'स्लॉट बुक', 'Book a slot')}</>],
          ['queue', <><Users size={16} style={{ verticalAlign: -3 }} /> {tr('Walk-in line', 'वॉक-इन लाइन', 'Walk-in queue')}</>],
        ]}
      />

      {tab === 'queue' && (
        <>
          {mine ? (
            <QueueCard db={db} id={mine.id} now={now} />
          ) : (
            <>
              <div className="card soft">
                <div className="big">
                  {queue.length === 0
                    ? tr('Abhi line khaali hai 🎉', 'अभी लाइन ख़ाली है 🎉', 'No queue right now 🎉')
                    : tr(`Abhi line mein ${queue.length} log hain`, `अभी लाइन में ${queue.length} लोग हैं`, `${queue.length} people in the queue`)}
                </div>
                <div className="small muted">
                  {tr('Lagbhag intezaar', 'लगभग इंतज़ार', 'About')} {queuePosition(db, '__new__', now).wait} min ·{' '}
                  {tr('Line mein lag kar ghar se niklo', 'लाइन में लगकर घर से निकलें', 'Join now, leave home when close')}
                </div>
              </div>
              <div className="section-title">{tr('Kya karwana hai?', 'क्या करवाना है?', 'What do you need?')}</div>
              <div className="chips wrap">
                {quick.map((id) => (
                  <button key={id} className={`chip${qServices.includes(id) ? ' on' : ''}`} onClick={() => setQServices((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id]))}>
                    {svc.get(id)?.emoji} {svc.get(id)?.name}
                  </button>
                ))}
              </div>
              <button
                className="btn primary lg block"
                disabled={!qServices.length}
                onClick={() => attempt(() => mutate((d) => joinQueue(d, { customerId: me.id, name: me.name, phone: me.phone, serviceIds: qServices, at: new Date() })), tr('Aap line mein aa gaye ✅', 'आप लाइन में आ गए ✅', "You're in the queue ✅"))}
              >
                {tr('Line mein lago', 'लाइन में लगें', 'Join queue')}
              </button>
            </>
          )}
        </>
      )}

      {tab === 'slot' && step === 'services' && (
        <>
          <div className="chips">
            {CATEGORIES.map((c) => {
              const n = selected.filter((id) => svc.get(id)?.category === c).length;
              return (
                <button key={c} className={`chip${cat === c ? ' on' : ''}`} onClick={() => setCat(c)}>
                  {c} {n > 0 && <span className="count">{n}</span>}
                </button>
              );
            })}
          </div>
          <div className="card" style={{ paddingTop: 4, paddingBottom: 4 }}>
            {activeServices(db)
              .filter((x) => x.category === cat)
              .map((x) => {
                const on = allIds.includes(x.id);
                const inCombo = comboServiceIds.includes(x.id);
                return (
                  <div key={x.id} className="svc-row">
                    <div className="emoji" aria-hidden>
                      {x.emoji}
                    </div>
                    <div className="grow">
                      <div className="bold">{x.name}</div>
                      <div className="small muted num">
                        {rupee(x.price)} · {x.minutes} min {x.gender === 'F' ? '· Women' : x.gender === 'M' ? '· Men' : ''}
                      </div>
                    </div>
                    <button className={`add-btn${on ? ' on' : ''}`} disabled={inCombo} onClick={() => toggle(x.id)}>
                      {on ? '✓' : <><Plus size={16} /> {tr('Add', 'जोड़ें', 'Add')}</>}
                    </button>
                  </div>
                );
              })}
          </div>
          {selected.length > 0 && <AddonStrip db={db} selected={allIds} onToggle={toggle} />}
          <ComboStrip db={db} onAdd={toggleCombo} activeIds={comboIds} />
        </>
      )}

      {tab === 'slot' && step === 'slot' && (
        <>
          <div className="card flat">
            <div className="row between">
              <div className="grow">
                <div className="bold">{allIds.map((id) => svc.get(id)?.name).join(', ') || tr('Koi service nahi', 'कोई सर्विस नहीं', 'No service')}</div>
                <div className="small muted num">
                  {rupee(price)} · {minutes} min
                </div>
              </div>
              <button className="btn sm" onClick={() => setStep('services')}>
                {tr('Badlo', 'बदलें', 'Change')}
              </button>
            </div>
          </div>

          {allIds.length > 0 && <AddonStrip db={db} selected={allIds} onToggle={toggle} title={tr('Saath mein le lo?', 'साथ में ले लें?', 'Add with it?')} />}

          <div className="section-title">{tr('Barber (optional)', 'बार्बर (वैकल्पिक)', 'Barber (optional)')}</div>
          <div className="chips">
            <button className={`chip${!barberId ? ' on' : ''}`} onClick={() => setBarberId('')}>
              {tr('Koi bhi', 'कोई भी', 'Anyone')}
            </button>
            {barbers.map((b) => (
              <button key={b.id} className={`chip${barberId === b.id ? ' on' : ''}`} onClick={() => setBarberId(b.id)} disabled={!isPresent(b, day)}>
                <Avatar name={b.name} photo={b.photo} size={26} color={b.color} /> {b.name.split(' ')[0]}
                {!isPresent(b, day) && <span className="tiny"> ({tr('chhutti', 'छुट्टी', 'off')})</span>}
              </button>
            ))}
          </div>

          <div className="section-title">{tr('Din', 'दिन', 'Day')}</div>
          <div className="chips">
            {days.map((dd) => {
              const closed = isClosedOn(s, dd);
              const on = dd.getTime() === day.getTime();
              return (
                <button
                  key={dd.toISOString()}
                  className={`chip${on ? ' on' : ''}`}
                  disabled={closed}
                  onClick={() => {
                    setDay(dd);
                    setSlotISO('');
                  }}
                  style={{ flexDirection: 'column', minHeight: 54, lineHeight: 1.1, padding: '0 14px' }}
                >
                  <span className="tiny">{fmtDay(dd, now).split(',')[0]}</span>
                  <span className="bold">{dd.getDate()}</span>
                </button>
              );
            })}
          </div>

          <div className="section-title">
            <span>{tr('Khaali slot', 'ख़ाली स्लॉट', 'Free slots')}</span>
            <Badge>{slots.length}</Badge>
          </div>
          {slots.length === 0 ? (
            <div className="card flat center muted">{isClosedOn(s, day) ? tr('Is din salon band hai', 'इस दिन सैलून बंद है', 'Salon closed this day') : tr('Is din koi slot khaali nahi. Doosra din chuniye.', 'इस दिन कोई स्लॉट ख़ाली नहीं। दूसरा दिन चुनें।', 'No free slots. Try another day.')}</div>
          ) : (
            <div className="slots">
              {slots.map((x) => {
                const iso = x.start.toISOString();
                return (
                  <button key={iso} className={`slot${slotISO === iso ? ' on' : ''}`} onClick={() => setSlotISO(iso)}>
                    {fmtTime(x.start)}
                  </button>
                );
              })}
            </div>
          )}
          {slotISO && !slots.some((x) => x.start.toISOString() === slotISO) && (
            <div className="card warnbox small">{tr('Yeh slot ab khaali nahi. Doosra chuniye', 'यह स्लॉट अब ख़ाली नहीं, दूसरा चुनें', 'That slot was just taken. Please pick another one.')}</div>
          )}
        </>
      )}
    </Page>
  );
}
