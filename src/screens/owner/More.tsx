import { BellRing, ChevronRight, Copy, FileText, Megaphone, MessageSquare, RotateCcw, Settings, UserCog, Wallet } from 'lucide-react';
import { useDB, resetDemo } from '../../lib/store';
import { go } from '../../lib/router';
import { tr } from '../../lib/i18n';
import { appLink, salonOf } from '../../lib/selectors';
import { planReminders } from '../../lib/actions';
import { Page, toast } from '../../components/ui';
import { useNow } from '../../lib/hooks';
import { APP_NAME } from '../../config';

export default function OwnerMore() {
  const db = useDB();
  const now = useNow();
  const s = salonOf(db);
  const queued = db.messages.filter((m) => m.salonId === db.salonId && m.status === 'queued' && m.channel !== 'app').length;
  const dueCount = planReminders(db, now).filter((p) => p.status !== 'skip').length;
  const link = appLink(db);

  const items = [
    { to: '/o/offers', icon: Megaphone, title: tr('Offers aur messages', 'ऑफ़र और संदेश', 'Offers & messages'), sub: tr('Happy hours, festival, birthday, win-back, templates', 'हैप्पी ऑवर, त्योहार, जन्मदिन, वापसी, टेम्पलेट', 'Happy hours, festivals, birthdays, win-back, templates') },
    { to: '/o/reminders', icon: BellRing, title: tr('Reminders', 'रिमाइंडर', 'Reminders'), sub: tr(`${dueCount} customers ko aaj reminder ja sakta hai`, `${dueCount} ग्राहकों को आज रिमाइंडर जा सकता है`, `${dueCount} customers can get a reminder today`) },
    { to: '/o/outbox', icon: MessageSquare, title: tr('WhatsApp outbox', 'व्हाट्सऐप आउटबॉक्स', 'WhatsApp outbox'), sub: queued ? tr(`${queued} message bhejne baaki`, `${queued} संदेश भेजने बाक़ी`, `${queued} to send`) : tr('Sab bhej diye', 'सब भेज दिए', 'All sent') },
    { to: '/o/staff', icon: UserCog, title: tr('Staff / barbers', 'स्टाफ़ / बार्बर', 'Staff / barbers'), sub: tr('Commission, attendance, services', 'कमीशन, हाज़िरी, सर्विस', 'Commission, attendance, services') },
    { to: '/o/expenses', icon: Wallet, title: tr('Kharche', 'ख़र्चे', 'Expenses'), sub: tr('Kiraya, salary, bijli, saman', 'किराया, सैलरी, बिजली, सामान', 'Rent, salaries, power, products') },
    { to: '/o/bills', icon: FileText, title: tr('Saare bills', 'सारे बिल', 'All bills'), sub: tr('Dekho, bhejo, delete karo', 'देखें, भेजें, डिलीट करें', 'View, resend, delete') },
    { to: '/o/settings', icon: Settings, title: tr('Settings', 'सेटिंग्स', 'Settings'), sub: tr('Salon, wallet, referral, GST, bhasha', 'सैलून, वॉलेट, रेफ़रल, GST, भाषा', 'Salon, wallet, referral, GST, language') },
  ];

  return (
    <Page title={tr('Aur', 'और', 'More')} sub={s.name}>
      <div className="list">
        {items.map((it) => {
          const Icon = it.icon;
          return (
            <button key={it.to} className="list-row" onClick={() => go(it.to)}>
              <div className="ico brand">
                <Icon size={20} />
              </div>
              <div className="grow">
                <div className="title">{it.title}</div>
                <div className="sub">{it.sub}</div>
              </div>
              <ChevronRight size={18} />
            </button>
          );
        })}
      </div>

      <div className="card soft">
        <div className="bold">{tr('Aapke salon ka link', 'आपके सैलून का लिंक', "Your salon's link")}</div>
        <div className="small muted" style={{ wordBreak: 'break-all' }}>{link}</div>
        <button
          className="btn sm"
          style={{ alignSelf: 'flex-start' }}
          onClick={() => {
            navigator.clipboard?.writeText(link).catch(() => {});
            toast(tr('Link copy ho gaya', 'लिंक कॉपी हो गया', 'Link copied'));
          }}
        >
          <Copy size={16} /> {tr('Copy link', 'लिंक कॉपी', 'Copy link')}
        </button>
        <div className="tiny faint">{tr('Counter ke liye QR poster follow-up 6 mein aayega', 'काउंटर के लिए QR पोस्टर फ़ॉलो-अप 6 में आएगा', 'QR poster for the counter comes in follow-up 6')}</div>
      </div>

      <button
        className="btn block"
        onClick={() => {
          if (confirm(tr('Demo data reset karein? Aapke saare badlav hat jayenge.', 'डेमो डेटा रीसेट करें? आपके सारे बदलाव हट जाएँगे।', 'Reset demo data? All your changes will be lost.'))) {
            resetDemo();
            go('/o/dashboard', true);
            toast(tr('Demo data naya ho gaya', 'डेमो डेटा नया हो गया', 'Demo data reset'));
          }
        }}
      >
        <RotateCcw size={18} /> {tr('Demo data reset karo', 'डेमो डेटा रीसेट करें', 'Reset demo data')}
      </button>
      <div className="tiny faint center">
        {APP_NAME} · demo v0.1
      </div>
    </Page>
  );
}
