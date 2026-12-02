import { BellRing, ChevronRight, Copy, FileText, LogOut, Megaphone, MessageSquare, Repeat, Settings, UserCog, Wallet } from 'lucide-react';
import { chooseAnother, signOutEverywhere, useDB, useSession } from '../../lib/store';
import { go } from '../../lib/router';
import { tr } from '../../lib/i18n';
import { appLink, salonOf } from '../../lib/selectors';
import { planReminders } from '../../lib/actions';
import { Page, toast } from '../../components/ui';
import { useNow } from '../../lib/hooks';
import { APP_NAME } from '../../config';
import { QR } from '../../components/QR';
import { LanguageSwitch } from '../auth/Auth';

export default function OwnerMore() {
  const db = useDB();
  const now = useNow();
  const session = useSession();
  const s = salonOf(db);
  const queued = db.messages.filter((m) => m.salonId === db.salonId && m.status === 'queued' && m.channel !== 'app').length;
  const dueCount = planReminders(db, now).filter((p) => p.status !== 'skip').length;
  const link = appLink(db);

  const items = [
    { to: '/o/staff', icon: UserCog, title: tr('Staff / barbers', 'स्टाफ़ / बार्बर', 'Staff / barbers'), sub: tr('Number jodo — barber usi se login karega', 'नंबर जोड़ें — बार्बर उसी से लॉगिन करेगा', 'Add their number — they log in with it') },
    { to: '/o/offers', icon: Megaphone, title: tr('Offers aur messages', 'ऑफ़र और संदेश', 'Offers & messages'), sub: tr('Happy hours, festival, birthday, win-back, templates', 'हैप्पी ऑवर, त्योहार, जन्मदिन, वापसी, टेम्पलेट', 'Happy hours, festivals, birthdays, win-back, templates') },
    { to: '/o/reminders', icon: BellRing, title: tr('Reminders', 'रिमाइंडर', 'Reminders'), sub: tr(`${dueCount} customers ko aaj reminder ja sakta hai`, `${dueCount} ग्राहकों को आज रिमाइंडर जा सकता है`, `${dueCount} customers can get a reminder today`) },
    { to: '/o/outbox', icon: MessageSquare, title: tr('WhatsApp outbox', 'व्हाट्सऐप आउटबॉक्स', 'WhatsApp outbox'), sub: queued ? tr(`${queued} message bhejne baaki`, `${queued} संदेश भेजने बाक़ी`, `${queued} to send`) : tr('Sab bhej diye', 'सब भेज दिए', 'All sent') },
    { to: '/o/expenses', icon: Wallet, title: tr('Kharche', 'ख़र्चे', 'Expenses'), sub: tr('Kiraya, salary, bijli, saman', 'किराया, सैलरी, बिजली, सामान', 'Rent, salaries, power, products') },
    { to: '/o/bills', icon: FileText, title: tr('Saare bills', 'सारे बिल', 'All bills'), sub: tr('Dekho, bhejo, delete karo', 'देखें, भेजें, डिलीट करें', 'View, resend, delete') },
    { to: '/o/settings', icon: Settings, title: tr('Settings', 'सेटिंग्स', 'Settings'), sub: tr('Salon, UPI, wallet, referral, GST', 'सैलून, UPI, वॉलेट, रेफ़रल, GST', 'Salon, UPI, wallet, referral, GST') },
  ];

  return (
    <Page title={tr('Aur', 'और', 'More')} sub={`${s.name} · ${tr('Owner', 'मालिक', 'Owner')}`}>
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

      <div className="section-title">{tr('Customers ke liye QR / link', 'ग्राहकों के लिए QR / लिंक', 'QR / link for customers')}</div>
      <div className="card center" style={{ alignItems: 'center' }}>
        <div className="bold" style={{ fontSize: 18 }}>{s.name}</div>
        <QR text={link} size={210} label={tr('Salon ka QR', 'सैलून का QR', 'Salon QR')} />
        <div className="small muted">{tr('Scan karke customer apne number se judte hain. Counter par lagayein ya WhatsApp par bhejein.', 'स्कैन करके ग्राहक अपने नंबर से जुड़ते हैं। काउंटर पर लगाएँ या व्हाट्सऐप पर भेजें।', 'Customers scan this and join with their number. Put it on the counter or share on WhatsApp.')}</div>
        <div className="tiny faint" style={{ wordBreak: 'break-all' }}>{link}</div>
        <div className="tiny muted">
          {tr('Salon code', 'सैलून कोड', 'Salon code')}: <b>{s.slug}</b>
        </div>
        <button
          className="btn sm"
          onClick={() => {
            navigator.clipboard?.writeText(link).catch(() => {});
            toast(tr('Link copy ho gaya', 'लिंक कॉपी हो गया', 'Link copied'));
          }}
        >
          <Copy size={16} /> {tr('Link copy karo', 'लिंक कॉपी करें', 'Copy link')}
        </button>
      </div>

      <div className="section-title">{tr('Bhasha', 'भाषा', 'Language')}</div>
      <LanguageSwitch />

      <div className="section-title">{tr('Account', 'अकाउंट', 'Account')}</div>
      <div className="small muted">+91 {session.phone?.slice(3)} · {tr('Owner', 'मालिक', 'Owner')}</div>
      {session.links.length > 1 && (
        <button className="btn block" onClick={() => chooseAnother()}>
          <Repeat size={18} /> {tr('Doosra account / salon', 'दूसरा अकाउंट / सैलून', 'Switch account / salon')}
        </button>
      )}
      <button className="btn block" onClick={() => void signOutEverywhere()}>
        <LogOut size={18} /> {tr('Logout', 'लॉग आउट', 'Log out')}
      </button>
      <div className="tiny faint center">{APP_NAME}</div>
    </Page>
  );
}
