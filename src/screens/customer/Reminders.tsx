import { useDB, mutate } from '../../lib/store';
import { useNow } from '../../lib/hooks';
import { tr } from '../../lib/i18n';
import { getCustomer, salonOf } from '../../lib/selectors';
import { Page, Seg, ToggleRow, Empty } from '../../components/ui';
import { MessageCard } from '../../components/shared';
import { DueCard } from './Home';
import type { Customer } from '../../lib/types';
import { BellOff } from 'lucide-react';

export default function CustomerReminders() {
  const db = useDB();
  const now = useNow();
  const s = salonOf(db);
  const me = getCustomer(db, db.ui.customerId)!;
  const inbox = db.messages
    .filter((m) => m.customerId === me.id && ['reminder', 'offer', 'birthday', 'winback', 'referral', 'booking', 'topup'].includes(m.kind) && m.status !== 'scheduled')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const update = (fn: (c: Customer) => void) =>
    mutate((d) => {
      const c = d.customers.find((x) => x.id === me.id);
      if (c) fn(c);
    });

  return (
    <Page title={tr('Reminders', 'रिमाइंडर', 'Reminders')} sub={s.name} backTo="/c/home">
      <DueCard db={db} me={me} now={now} />

      <div className="section-title">{tr('Reminder kaise chahiye?', 'रिमाइंडर कैसे चाहिए?', 'How should we remind you?')}</div>
      <div className="card">
        <Seg<Customer['reminderChannel']>
          value={me.reminderChannel}
          onChange={(v) =>
            update((c) => {
              c.reminderChannel = v;
              if (v !== 'app') c.consentWhatsApp = true;
            })
          }
          options={[
            ['whatsapp', 'WhatsApp'],
            ['app', tr('App', 'ऐप', 'App')],
            ['both', tr('Dono', 'दोनों', 'Both')],
          ]}
        />
        <ToggleRow
          title={tr('Reminders pause karo', 'रिमाइंडर रोकें', 'Pause reminders')}
          sub={tr('Jab tak aap wapas chalu na karein', 'जब तक आप वापस चालू न करें', 'Until you turn them back on')}
          on={me.remindersPaused}
          onChange={(v) => update((c) => (c.remindersPaused = v))}
        />
        <div className="tiny faint">
          {tr(
            `Sirf ${s.reminders.fromHour} baje se ${s.reminders.toHour - 12} baje shaam tak, hafte mein max 1 reminder.`,
            `सिर्फ़ ${s.reminders.fromHour} बजे से शाम ${s.reminders.toHour - 12} बजे तक, हफ़्ते में अधिकतम 1 रिमाइंडर।`,
            `Only between ${s.reminders.fromHour} am and ${s.reminders.toHour - 12} pm, at most one a week.`,
          )}
        </div>
      </div>

      <div className="section-title">{tr('Inbox', 'इनबॉक्स', 'Inbox')}</div>
      {inbox.length === 0 ? (
        <Empty icon={<BellOff size={32} />}>{tr('Abhi koi message nahi', 'अभी कोई संदेश नहीं', 'No messages yet')}</Empty>
      ) : (
        inbox.map((m) => <MessageCard key={m.id} m={m} now={now} />)
      )}
    </Page>
  );
}
