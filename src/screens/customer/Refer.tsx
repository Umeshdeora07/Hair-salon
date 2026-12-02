import { useState } from 'react';
import { Copy, Gift, Send, UserPlus } from 'lucide-react';
import { useDB, mutate } from '../../lib/store';
import { useNow } from '../../lib/hooks';
import { tr } from '../../lib/i18n';
import { fmtPhone, rupee, timeAgo } from '../../lib/format';
import { appLink, getCustomer, salonOf } from '../../lib/selectors';
import { inviteFriend } from '../../lib/actions';
import { Badge, Field, Page, Sheet, attempt, toast } from '../../components/ui';
import { waLink } from '../../lib/util';

export default function CustomerRefer() {
  const db = useDB();
  const now = useNow();
  const s = salonOf(db);
  const me = getCustomer(db, db.ui.customerId)!;
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const refs = db.referrals.filter((r) => r.salonId === db.salonId && r.referrerId === me.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const earned = refs.filter((r) => r.status === 'rewarded').length * s.referral.reward;
  const link = appLink(db, `/c/login?ref=${me.referralCode}`);
  const message = tr(
    `${s.name} try karo! 💈 Mere code ${me.referralCode} se pehli visit par ₹${s.referral.friendDiscount} off milega.\n${link}`,
    `${s.name} आज़माइए! 💈 मेरे कोड ${me.referralCode} से पहली विज़िट पर ₹${s.referral.friendDiscount} की छूट।\n${link}`,
    `Try ${s.name}! 💈 Use my code ${me.referralCode} for ₹${s.referral.friendDiscount} off your first visit.\n${link}`,
  );

  return (
    <Page title={tr('Refer karo, kamao', 'रेफ़र करें, कमाएँ', 'Refer and earn')} sub={s.name}>
      <div className="card brand">
        <Gift size={32} />
        <div className="big">
          {tr(`Dost ko ₹${s.referral.friendDiscount} off, aapko ₹${s.referral.reward}`, `दोस्त को ₹${s.referral.friendDiscount} छूट, आपको ₹${s.referral.reward}`, `Friend gets ₹${s.referral.friendDiscount} off, you get ₹${s.referral.reward}`)}
        </div>
        <div className="small muted">
          {tr(
            `Dost ki pehli paid visit ke baad ₹${s.referral.reward} aapke wallet mein.`,
            `दोस्त की पहली पेड विज़िट के बाद ₹${s.referral.reward} आपके वॉलेट में।`,
            `₹${s.referral.reward} lands in your wallet after your friend's first paid visit.`,
          )}
        </div>
      </div>

      <div className="col tight">
        <div className="small bold muted">{tr('Aapka code', 'आपका कोड', 'Your code')}</div>
        <div className="code-box">
          <span>{me.referralCode}</span>
          <button
            className="btn sm soft"
            onClick={() => {
              navigator.clipboard?.writeText(me.referralCode).catch(() => {});
              toast(tr('Code copy ho gaya', 'कोड कॉपी हो गया', 'Code copied'));
            }}
          >
            <Copy size={16} /> Copy
          </button>
        </div>
      </div>

      <a className="btn wa lg block" href={waLink('', message)} target="_blank" rel="noreferrer">
        <Send size={20} /> {tr('WhatsApp par share karo', 'व्हाट्सऐप पर शेयर करें', 'Share on WhatsApp')}
      </a>
      <button className="btn block" onClick={() => setOpen(true)}>
        <UserPlus size={18} /> {tr('Kisi dost ka number daalo', 'किसी दोस्त का नंबर डालें', "Invite a friend's number")}
      </button>

      <div className="grid3">
        <div className="stat">
          <span className="label">{tr('Invite', 'इनवाइट', 'Invited')}</span>
          <span className="value">{refs.length}</span>
        </div>
        <div className="stat">
          <span className="label">{tr('Aaye', 'आए', 'Visited')}</span>
          <span className="value">{refs.filter((r) => r.status !== 'invited').length}</span>
        </div>
        <div className="stat">
          <span className="label">{tr('Kamaye', 'कमाए', 'Earned')}</span>
          <span className="value good">{rupee(earned)}</span>
        </div>
      </div>

      <div className="section-title">{tr('Aapke dost', 'आपके दोस्त', 'Your friends')}</div>
      {refs.length === 0 ? (
        <div className="card flat center muted">{tr('Abhi kisi ko invite nahi kiya. Upar se share kijiye!', 'अभी किसी को इनवाइट नहीं किया। ऊपर से शेयर कीजिए!', 'No invites yet. Share from above!')}</div>
      ) : (
        <div className="list">
          {refs.map((r) => (
            <div key={r.id} className="list-row">
              <div className="grow">
                <div className="title">{r.friendName}</div>
                <div className="sub">
                  +91 {fmtPhone(r.friendPhone)} · {timeAgo(r.createdAt, now)}
                </div>
                {r.note && <div className="tiny warn">{r.note}</div>}
              </div>
              {r.status === 'rewarded' ? (
                <Badge tone="good">+{rupee(s.referral.reward)} {tr('mil gaye', 'मिल गए', 'added')}</Badge>
              ) : r.status === 'visited' ? (
                <Badge tone="warn">{tr('Visit ho gayi', 'विज़िट हो गई', 'Visited')}</Badge>
              ) : (
                <Badge>{tr('Invite kiya', 'इनवाइट किया', 'Invited')}</Badge>
              )}
            </div>
          ))}
        </div>
      )}
      <div className="tiny faint">
        {tr(
          `Rules: reward sirf dost ki pehli paid visit ke baad · har naye number par ek hi baar · khud ko refer nahi kar sakte · mahine mein max ${s.referral.monthlyLimit} rewards.`,
          `नियम: इनाम सिर्फ़ दोस्त की पहली पेड विज़िट के बाद · हर नए नंबर पर एक ही बार · ख़ुद को रेफ़र नहीं कर सकते · महीने में अधिकतम ${s.referral.monthlyLimit} इनाम।`,
          `Rules: reward only after the friend's first paid visit · once per new number · no self-referral · max ${s.referral.monthlyLimit} rewards a month.`,
        )}
      </div>

      <Sheet open={open} title={tr('Dost ko invite karo', 'दोस्त को इनवाइट करें', 'Invite a friend')} onClose={() => setOpen(false)}>
        <Field label={tr('Dost ka naam', 'दोस्त का नाम', "Friend's name")}>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={tr('Mobile number', 'मोबाइल नंबर', 'Mobile number')}>
          <div className="input-prefix">
            <b>+91</b>
            <input className="input" inputMode="numeric" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} />
          </div>
        </Field>
        {phone.length !== 10 ? (
          <button className="btn wa lg block" disabled>
            <Send size={18} /> {tr('WhatsApp par invite bhejo', 'व्हाट्सऐप पर इनवाइट भेजें', 'Send invite on WhatsApp')}
          </button>
        ) : (
          <a
            className="btn wa lg block"
            href={waLink(phone, message)}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => {
              const ok = attempt(() => mutate((d) => inviteFriend(d, me.id, name, phone, new Date())));
              if (!ok) {
                e.preventDefault();
                return;
              }
              setOpen(false);
              setName('');
              setPhone('');
              toast(tr('Invite list mein jud gaya ✅', 'इनवाइट सूची में जुड़ गया ✅', 'Added to your invites ✅'));
            }}
          >
            <Send size={18} /> {tr('WhatsApp par invite bhejo', 'व्हाट्सऐप पर इनवाइट भेजें', 'Send invite on WhatsApp')}
          </a>
        )}
      </Sheet>
    </Page>
  );
}
