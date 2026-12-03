import { useState } from 'react';
import { Bell, CalendarClock, CalendarPlus, Clock, Gift, MapPin, RotateCcw, Sparkles, Star, Users, Wallet } from 'lucide-react';
import { useDB, mutate } from '../../lib/store';
import { useNow } from '../../lib/hooks';
import { go } from '../../lib/router';
import { tr } from '../../lib/i18n';
import { daysBetween, fmtDay, fmtHour, fmtTime, num, rupee } from '../../lib/format';
import {
  activeOffers,
  barberMap,
  bonusExpiringSoon,
  freeSlots,
  getCustomer,
  happyHourToday,
  lastBill,
  nextDue,
  queuePosition,
  salonOf,
  serviceMap,
  serviceMinutes,
  upcomingBooking,
  walletBalance,
} from '../../lib/selectors';
import { cancelBooking, leaveQueue, rateBill } from '../../lib/actions';
import { Badge, Page, SalonLogo, Stars, attempt, toast } from '../../components/ui';
import type { Customer, DB } from '../../lib/types';

export function dueLine(daysLeft: number, serviceName: string) {
  const svc = serviceName.toLowerCase();
  if (daysLeft > 1) return tr(`Aapka next ${svc} ${daysLeft} din mein due hai`, `आपका अगला ${serviceName} ${daysLeft} दिन में ड्यू है`, `Your next ${svc} is due in ${daysLeft} days`);
  if (daysLeft === 1) return tr(`Aapka next ${svc} kal due hai`, `आपका अगला ${serviceName} कल ड्यू है`, `Your next ${svc} is due tomorrow`);
  if (daysLeft === 0) return tr(`Aapka ${svc} aaj due hai ✂️`, `आपका ${serviceName} आज ड्यू है ✂️`, `Your ${svc} is due today ✂️`);
  return tr(`Aapka ${svc} ${-daysLeft} din se due hai`, `आपका ${serviceName} ${-daysLeft} दिन से ड्यू है`, `Your ${svc} was due ${-daysLeft} days ago`);
}

export function DueCard({ db, me, now }: { db: DB; me: Customer; now: Date }) {
  const due = nextDue(db, me, now);
  if (!due) return null;
  const mins = serviceMinutes(db, [due.serviceId]);
  const slots = freeSlots(db, now, mins, undefined, now).slice(0, 8);
  const tomorrow = !slots.length;
  const shown = tomorrow ? freeSlots(db, new Date(now.getTime() + 86400000), mins, undefined, now).slice(0, 8) : slots;
  const overdue = due.daysLeft <= 0;
  return (
    <div className={`card ${overdue ? 'brand' : 'soft'}`}>
      <div className="row top">
        <div className="ico" style={{ background: overdue ? 'rgba(255,255,255,.2)' : '#fff' }}>
          <CalendarClock size={22} />
        </div>
        <div className="grow">
          <div className="bold" style={{ fontSize: 18 }}>{dueLine(due.daysLeft, due.serviceName)}</div>
          <div className={overdue ? 'small muted' : 'small muted'}>
            {due.sinceDays === 0
              ? tr('', 'पिछली विज़िट: आज', 'Last visit: today')
              : due.sinceDays === 1
                ? tr('', 'पिछली विज़िट: कल', 'Last visit: yesterday')
                : tr('', `पिछली विज़िट: ${due.sinceDays} दिन पहले`, `Last visit: ${due.sinceDays} days ago`)}
          </div>
        </div>
      </div>
      {shown.length > 0 && (
        <>
          <div className="small bold">{tomorrow ? tr('Kal ke khaali slot', 'कल के ख़ाली स्लॉट', "Tomorrow's free slots") : tr('Aaj ke khaali slot', 'आज के ख़ाली स्लॉट', "Today's free slots")}</div>
          <div className="chips">
            {shown.map((s) => (
              <button key={s.start.toISOString()} className="slot-chip" onClick={() => go(`/c/book?services=${due.serviceId}&slot=${encodeURIComponent(s.start.toISOString())}`)}>
                {fmtTime(s.start)}
              </button>
            ))}
          </div>
        </>
      )}
      <button className={`btn block ${overdue ? 'white' : 'primary'}`} onClick={() => go(`/c/book?services=${due.serviceId}&step=slot`)}>
        {tr('Book now', 'अभी बुक करें', 'Book now')}
      </button>
    </div>
  );
}

function RateCard({ db, billId, now }: { db: DB; billId: string; now: Date }) {
  const s = salonOf(db);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [done, setDone] = useState(false);
  const bill = db.bills.find((b) => b.id === billId)!;
  const barber = barberMap(db).get(bill.barberId);
  if (done && stars >= 4) {
    return (
      <div className="card goodbox">
        <div className="bold">{tr('Shukriya! 🙏 Google par 1 line likh denge?', 'धन्यवाद! 🙏 Google पर एक लाइन लिख देंगे?', 'Thank you! 🙏 Leave us a line on Google?')}</div>
        {s.reviewLink ? (
          <a className="btn primary block" href={s.reviewLink} target="_blank" rel="noreferrer">
            <Star size={18} /> {tr('Google par review do', 'Google पर रिव्यू दें', 'Review us on Google')}
          </a>
        ) : (
          <button className="btn primary block" onClick={() => toast(tr('Demo: owner Settings mein apna Google review link daalega', 'डेमो: मालिक Settings में अपना Google रिव्यू लिंक डालेगा', 'Demo: the owner adds their Google review link in Settings'))}>
            <Star size={18} /> {tr('Google par review do', 'Google पर रिव्यू दें', 'Review us on Google')}
          </button>
        )}
      </div>
    );
  }
  if (done) {
    return (
      <div className="card flat">
        <div className="bold">{tr('Feedback ke liye shukriya 🙏', 'फ़ीडबैक के लिए धन्यवाद 🙏', 'Thanks for the feedback 🙏')}</div>
        <div className="small muted">{tr('Owner tak pahuncha diya. Agli baar behtar karenge.', 'मालिक तक पहुँचा दिया। अगली बार बेहतर करेंगे।', 'Sent to the owner. We will do better next time.')}</div>
      </div>
    );
  }
  return (
    <div className="card">
      <div className="bold">{tr('Pichhli visit kaisi lagi?', 'पिछली विज़िट कैसी लगी?', 'How was your last visit?')}</div>
      <div className="small muted">
        {fmtDay(bill.at, now)} · {bill.items.map((i) => i.name).join(', ')} · {barber?.name.split(' ')[0]}
      </div>
      <Stars value={stars} onChange={(n) => {
        setStars(n);
        if (n >= 4) {
          mutate((d) => rateBill(d, billId, n, undefined, now));
          setDone(true);
        }
      }} />
      {stars > 0 && stars < 4 && (
        <>
          <textarea className="input" placeholder={tr('Kya behtar kar sakte the?', 'क्या बेहतर कर सकते थे?', 'What could we do better?')} value={comment} onChange={(e) => setComment(e.target.value)} />
          <button
            className="btn primary block"
            onClick={() => {
              mutate((d) => rateBill(d, billId, stars, comment.trim() || undefined, now));
              setDone(true);
            }}
          >
            {tr('Bhejo', 'भेजें', 'Send')}
          </button>
        </>
      )}
    </div>
  );
}

export default function CustomerHome() {
  const db = useDB();
  const now = useNow();
  const s = salonOf(db);
  const me = getCustomer(db, db.ui.customerId)!;
  const bal = walletBalance(me);
  const up = upcomingBooking(db, me.id, now);
  const last = lastBill(db, me.id);
  const svc = serviceMap(db);
  const bm = barberMap(db);
  const hh = happyHourToday(s, now);
  const offers = activeOffers(db, now);
  const myQueue = db.queue.find((q) => q.salonId === db.salonId && q.customerId === me.id && q.status === 'waiting');
  const rated = last && db.ratings.some((r) => r.billId === last.id);
  const showRate = last && !rated && daysBetween(new Date(last.at), now) <= 30;
  const expiring = bonusExpiringSoon(me, now);
  const recentInbox = db.messages.some(
    (m) => m.customerId === me.id && ['reminder', 'offer', 'birthday', 'winback', 'referral'].includes(m.kind) && daysBetween(new Date(m.createdAt), now) <= 3,
  );
  const lastIds = last ? last.items.flatMap((i) => (i.comboId ? [] : i.serviceIds)) : [];
  const lastCombo = last?.items.find((i) => i.comboId)?.comboId;

  return (
    <Page
      title={s.name}
      hero={
        <>
          <div className="hero-top">
            <SalonLogo salon={s} size={44} />
            <div className="grow">
              <div className="hero-title">{s.name}</div>
              <div className="hero-sub">{s.address || s.city}</div>
            </div>
            <button className="icon-btn" aria-label="Reminders" onClick={() => go('/c/reminders')}>
              <Bell size={22} />
              {recentInbox && <span className="dot" />}
            </button>
          </div>
          <div className="hero-hello">
            {tr('Namaste', 'नमस्ते', 'Hello')}, {me.name.split(' ')[0]} 👋
          </div>
          <div className="hero-label">{tr('Wallet balance', 'वॉलेट बैलेंस', 'Wallet balance')}</div>
          <div className="hero-amount">{rupee(bal.total)}</div>
          <div className="hero-meta">
            <span>
              {tr('Jama', 'जमा', 'Paid')} {rupee(bal.paid)} · {tr('Bonus', 'बोनस', 'Bonus')} {rupee(bal.bonus)}
            </span>
            {expiring && (
              <span className="hero-pill">
                ⏳ {tr('', `${rupee(expiring.amount)} बोनस ${fmtDay(expiring.date, now)} ख़त्म`, `${rupee(expiring.amount)} bonus expires ${fmtDay(expiring.date, now)}`)}
              </span>
            )}
          </div>
        </>
      }
    >
      <div className="quick">
        <button onClick={() => go('/c/book')}>
          <span className="qi">
            <CalendarPlus size={24} />
          </span>
          {tr('', 'बुक करें', 'Book')}
        </button>
        <button onClick={() => go('/c/book?tab=queue')}>
          <span className="qi green">
            <Users size={24} />
          </span>
          {tr('', 'लाइन में लगें', 'Walk-in')}
        </button>
        <button onClick={() => go('/c/wallet')}>
          <span className="qi saffron">
            <Wallet size={24} />
          </span>
          {tr('', 'टॉप-अप', 'Top-up')}
        </button>
        <button onClick={() => go('/c/refer')}>
          <span className="qi pink">
            <Gift size={24} />
          </span>
          {tr('', 'रेफ़र करें', 'Refer')}
        </button>
      </div>

      {myQueue && <QueueCard db={db} id={myQueue.id} now={now} />}

      {up ? (
        <div className="card">
          <div className="row between">
            <div className="bold row" style={{ gap: 6 }}>
              <Clock size={18} /> {tr('Aapki booking', 'आपकी बुकिंग', 'Your booking')}
            </div>
            <Badge tone="good">{tr('Pakki', 'पक्की', 'Confirmed')}</Badge>
          </div>
          <div className="big">
            {fmtDay(up.start, now)}, {fmtTime(up.start)}
          </div>
          <div className="small muted">
            {up.serviceIds.map((id) => svc.get(id)?.name).join(', ')} · {bm.get(up.barberId)?.name}
          </div>
          <div className="row">
            <a className="btn sm" href={s.mapsLink} target="_blank" rel="noreferrer">
              <MapPin size={16} /> {tr('Rasta dekho', 'रास्ता देखें', 'Directions')}
            </a>
            <button className="btn sm danger" onClick={() => attempt(() => mutate((d) => cancelBooking(d, up.id)), tr('Booking cancel ho gayi', 'बुकिंग रद्द हो गई', 'Booking cancelled'))}>
              {tr('Cancel', 'रद्द करें', 'Cancel')}
            </button>
          </div>
        </div>
      ) : (
        <DueCard db={db} me={me} now={now} />
      )}

      {last && (
        <button
          className="card tap"
          style={{ textAlign: 'left' }}
          onClick={() => {
            const parts = [`services=${lastIds.join(',')}`, `barber=${last.barberId}`, 'step=slot'];
            if (lastCombo) parts.push(`combo=${lastCombo}`);
            go(`/c/book?${parts.join('&')}`);
          }}
        >
          <div className="row">
            <div className="ico brand">
              <RotateCcw size={20} />
            </div>
            <div className="grow">
              <div className="bold">{tr('Pichhli baar jaisa book karo', 'पिछली बार जैसा बुक करें', 'Book same as last time')}</div>
              <div className="small muted ellipsis">
                {last.items.map((i) => i.name).join(' + ')} · {bm.get(last.barberId)?.name.split(' ')[0]}
              </div>
            </div>
            <span className="bold num">{rupee(last.subtotal)}</span>
          </div>
        </button>
      )}

      {(hh || offers.length > 0) && (
        <div className="card" style={{ background: 'linear-gradient(140deg,#fff3dc,#ffffff 70%)' }}>
          <div className="bold row" style={{ gap: 6 }}>
            <Sparkles size={18} color="#f2a600" /> {tr('Aaj ka offer', 'आज का ऑफ़र', "Today's offer")}
          </div>
          {hh && (
            <div>
              <div className="bold" style={{ fontSize: 18 }}>
                {fmtHour(hh.startHour)}–{fmtHour(hh.endHour)}: {hh.percent}% off 😎
              </div>
              <div className="small muted">{tr('Dopahar salon khaali hai. Line nahi lagegi', 'दोपहर सैलून ख़ाली है, लाइन नहीं लगेगी', 'Afternoons are quiet, so there’s no waiting')}</div>
            </div>
          )}
          {offers.map((o) => (
            <div key={o.id}>
              <div className="bold" style={{ fontSize: 18 }}>
                {o.title}: {o.kind === 'percent' ? `${o.value}% off` : `₹${num(o.value)} off`}
              </div>
              {o.note && <div className="small muted">{o.note}</div>}
            </div>
          ))}
          <button className="btn soft block" onClick={() => go('/c/book')}>
            {tr('Slot book karo', 'स्लॉट बुक करें', 'Book a slot')}
          </button>
        </div>
      )}

      {showRate && last && <RateCard db={db} billId={last.id} now={now} />}

    </Page>
  );
}

export function QueueCard({ db, id, now }: { db: DB; id: string; now: Date }) {
  const pos = queuePosition(db, id, now);
  return (
    <div className="card goodbox">
      <div className="bold row" style={{ gap: 6 }}>
        <Users size={18} /> {tr('Aap line mein hain', 'आप लाइन में हैं', 'You are in the queue')}
      </div>
      <div className="big">
        {pos.ahead === 0
          ? tr('Aap agle ho! 🎉', 'अगली बारी आपकी! 🎉', "You're next! 🎉")
          : tr(`${pos.ahead} log aage, lagbhag ${pos.wait} min`, `${pos.ahead} लोग आगे, लगभग ${pos.wait} मिनट`, `${pos.ahead} people ahead, about ${pos.wait} min`)}
      </div>
      <button
        className="btn sm"
        style={{ alignSelf: 'flex-start' }}
        onClick={() => {
          mutate((d) => leaveQueue(d, id));
          toast(tr('Line chhod di', 'लाइन छोड़ दी', 'Left the queue'));
        }}
      >
        {tr('Line chhodo', 'लाइन छोड़ें', 'Leave queue')}
      </button>
    </div>
  );
}
