import { useMemo } from 'react';
import { Send } from 'lucide-react';
import { useDB, mutate } from '../../lib/store';
import { useNow } from '../../lib/hooks';
import { go } from '../../lib/router';
import { tr } from '../../lib/i18n';
import { fmtTime } from '../../lib/format';
import { salonOf } from '../../lib/selectors';
import { planReminders, runReminders } from '../../lib/actions';
import { Badge, Page, toast } from '../../components/ui';

export default function OwnerReminders() {
  const db = useDB();
  const now = useNow();
  const s = salonOf(db);
  const plans = useMemo(() => planReminders(db, now), [db, now]);
  const ready = plans.filter((p) => p.status !== 'skip');
  const skipped = plans.filter((p) => p.status === 'skip');

  return (
    <Page title={tr('Reminders', 'रिमाइंडर', 'Reminders')} sub={tr('Kiska haircut due hai', 'किसका हेयरकट ड्यू है', "Who's due")} backTo="/o/more">
      <div className="card flat small">
        <b>{tr('Niyam', 'नियम', 'Rules')}:</b>{' '}
        {tr(
          `Due date = pichhli visit + service ke din. Sirf ${s.reminders.fromHour} am – ${s.reminders.toHour - 12} pm, ${s.reminders.gapDays} din mein max 1, ${s.reminders.maxUnanswered} baar jawab na aaye toh band, booking hote hi band. WhatsApp sirf jinhone haan kaha.`,
          `ड्यू तारीख़ = पिछली विज़िट + सर्विस के दिन। सिर्फ़ ${s.reminders.fromHour} am – ${s.reminders.toHour - 12} pm, ${s.reminders.gapDays} दिन में अधिकतम 1, ${s.reminders.maxUnanswered} बार जवाब न आए तो बंद, बुकिंग होते ही बंद। व्हाट्सऐप सिर्फ़ जिन्होंने हाँ कहा।`,
          `Due date = last visit + the service's days. Only ${s.reminders.fromHour} am – ${s.reminders.toHour - 12} pm, at most 1 per ${s.reminders.gapDays} days, stop after ${s.reminders.maxUnanswered} unanswered or once booked. WhatsApp only for opted-in customers.`,
        )}
      </div>

      <button
        className="btn wa lg block"
        disabled={!ready.length}
        onClick={() => {
          const n = mutate((d) => runReminders(d, new Date()));
          toast(tr(`${n} reminders outbox mein`, `${n} रिमाइंडर आउटबॉक्स में`, `${n} reminders queued`));
          go('/o/outbox');
        }}
      >
        <Send size={20} /> {tr(`${ready.length} reminders bhejo`, `${ready.length} रिमाइंडर भेजें`, `Send ${ready.length} reminders`)}
      </button>
      <div className="tiny faint center" style={{ marginTop: -6 }}>
        {tr('Follow-up 4 ke baad yeh roz 10 baje apne aap chalega', 'फ़ॉलो-अप 4 के बाद यह रोज़ 10 बजे अपने आप चलेगा', 'After follow-up 4 this runs by itself every day at 10 am')}
      </div>

      <div className="section-title">
        <span>{tr('Bhejne ke liye taiyaar', 'भेजने के लिए तैयार', 'Ready to send')}</span>
        <Badge tone="good">{ready.length}</Badge>
      </div>
      {ready.length === 0 && <div className="card flat center muted">{tr('Abhi koi nahi', 'अभी कोई नहीं', 'Nobody right now')}</div>}
      {ready.map((p) => (
        <div key={p.customer.id} className="card" style={{ gap: 8 }}>
          <div className="row between">
            <button className="bold" style={{ border: 0, background: 'none', padding: 0, color: 'var(--brand)', fontSize: 16 }} onClick={() => go(`/o/customers/${p.customer.id}`)}>
              {p.customer.name}
            </button>
            <div className="row" style={{ gap: 4 }}>
              {p.channel === 'app' && <Badge>{tr('Sirf app', 'सिर्फ़ ऐप', 'App only')}</Badge>}
              <Badge tone={p.due.daysLeft < 0 ? 'bad' : 'brand'}>
                {p.due.serviceName} {p.due.daysLeft === 0 ? tr('aaj due', 'आज ड्यू', 'due today') : `${-p.due.daysLeft} ${tr('din late', 'दिन देर', 'days late')}`}
              </Badge>
            </div>
          </div>
          <div className="msg-bubble">{p.text}</div>
          <div className="tiny faint">
            {p.status === 'scheduled' ? p.reason : ''}
            {p.slot ? ` · Book now → ${fmtTime(p.slot)}` : ''}
          </div>
        </div>
      ))}

      <div className="section-title">
        <span>{tr('Ruke hue', 'रुके हुए', 'Held back')}</span>
        <Badge>{skipped.length}</Badge>
      </div>
      <div className="list">
        {skipped.map((p) => (
          <button key={p.customer.id} className="list-row" onClick={() => go(`/o/customers/${p.customer.id}`)}>
            <div className="grow">
              <div className="title">{p.customer.name}</div>
              <div className="sub">{p.reason}</div>
            </div>
            <span className="tiny faint">
              {p.due.daysLeft === 0 ? tr('aaj', 'आज', 'today') : `${-p.due.daysLeft}d`}
            </span>
          </button>
        ))}
      </div>
    </Page>
  );
}
