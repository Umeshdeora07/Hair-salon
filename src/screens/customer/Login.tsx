import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useDB, mutate } from '../../lib/store';
import { go, type Route } from '../../lib/router';
import { tr } from '../../lib/i18n';
import { rupee } from '../../lib/format';
import { findCustomerByPhone, salonOf } from '../../lib/selectors';
import { createCustomer, findByReferralCode } from '../../lib/actions';
import { DEMO_OTP } from '../../config';
import { DEMO_PHONE } from '../../lib/seed';
import { Field, Page, SalonLogo, Seg, attempt } from '../../components/ui';
import type { Gender } from '../../lib/types';

// Demo login. Follow-up prompt 1 connects a real OTP (SMS / WhatsApp) service.
export default function CustomerLogin({ route }: { route: Route }) {
  const db = useDB();
  const s = salonOf(db);
  const [step, setStep] = useState<'phone' | 'otp' | 'signup'>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [name, setName] = useState('');
  const [gender, setGender] = useState<Gender>('M');
  const [code, setCode] = useState(route.q.get('ref') ?? '');
  const [consent, setConsent] = useState(true);
  const [err, setErr] = useState('');
  const refOwner = code ? findByReferralCode(db, code) : undefined;
  const pack = s.walletPacks[0];

  const verify = () => {
    if (otp !== DEMO_OTP) {
      setErr(tr('OTP galat hai', 'OTP ग़लत है', 'Wrong OTP'));
      return;
    }
    const existing = findCustomerByPhone(db, phone);
    if (existing) {
      mutate((d) => (d.ui.customerId = existing.id));
      go('/c/home', true);
    } else {
      setStep('signup');
    }
  };

  return (
    <Page title={tr('Login', 'लॉगिन', 'Log in')}>
      <div className="col center" style={{ alignItems: 'center', padding: '12px 0' }}>
        <SalonLogo salon={s} size={72} />
        <div className="big">{s.name}</div>
        <div className="small muted">{s.address}</div>
      </div>

      {step === 'phone' && (
        <>
          <Field label={tr('Mobile number', 'मोबाइल नंबर', 'Mobile number')}>
            <div className="input-prefix">
              <b>+91</b>
              <input className="input big" inputMode="numeric" autoComplete="tel" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} placeholder="98765 43210" autoFocus />
            </div>
          </Field>
          <button className="btn primary lg block" disabled={phone.length !== 10} onClick={() => setStep('otp')}>
            {tr('OTP bhejo', 'OTP भेजें', 'Send OTP')}
          </button>
          <div className="card flat small muted">
            {tr('App download nahi karna. Is page ko home screen par add kar lo.', 'ऐप डाउनलोड नहीं करना। इस पेज को होम स्क्रीन पर जोड़ लें।', 'No download needed. Add this page to your home screen.')}
          </div>
          <div className="tiny faint center">{tr(`Demo: koi bhi naya number daal kar sign-up dekhein, ya ${DEMO_PHONE} (Rahul).`, `डेमो: कोई भी नया नंबर डालकर साइन-अप देखें, या ${DEMO_PHONE} (राहुल)।`, `Demo: try any new number to see sign-up, or ${DEMO_PHONE} (Rahul).`)}</div>
        </>
      )}

      {step === 'otp' && (
        <>
          <div className="small muted center">
            {tr('OTP bheja gaya', 'OTP भेजा गया', 'OTP sent to')} +91 {phone}
          </div>
          <Field label="OTP">
            <input className="input big center" inputMode="numeric" autoComplete="one-time-code" maxLength={4} value={otp} onChange={(e) => (setOtp(e.target.value.replace(/\D/g, '')), setErr(''))} autoFocus />
          </Field>
          {err && <div className="bad small bold">{err}</div>}
          <div className="tiny faint center">Demo OTP: {DEMO_OTP}</div>
          <button className="btn primary lg block" disabled={otp.length !== 4} onClick={verify}>
            <ShieldCheck size={20} /> {tr('Verify karo', 'सत्यापित करें', 'Verify')}
          </button>
          <button className="btn ghost block" onClick={() => setStep('phone')}>
            {tr('Number badlo', 'नंबर बदलें', 'Change number')}
          </button>
        </>
      )}

      {step === 'signup' && (
        <>
          <div className="big">{tr('Swagat hai! 🙏', 'स्वागत है! 🙏', 'Welcome! 🙏')}</div>
          <Field label={tr('Aapka naam', 'आपका नाम', 'Your name')}>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </Field>
          <Seg<Gender>
            value={gender}
            onChange={setGender}
            options={[
              ['M', tr('Purush', 'पुरुष', 'Male')],
              ['F', tr('Mahila', 'महिला', 'Female')],
            ]}
          />
          <Field
            label={tr('Referral code (agar hai)', 'रेफ़रल कोड (अगर है)', 'Referral code (if any)')}
            hint={refOwner ? `✅ ${tr(`${refOwner.name.split(' ')[0]} ne bulaya — pehli visit par ₹${s.referral.friendDiscount} off`, `${refOwner.name.split(' ')[0]} ने बुलाया — पहली विज़िट पर ₹${s.referral.friendDiscount} छूट`, `Invited by ${refOwner.name.split(' ')[0]} — ₹${s.referral.friendDiscount} off your first visit`)}` : code ? tr('Code nahi mila', 'कोड नहीं मिला', 'Code not found') : undefined}
          >
            <input className="input" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="RAHUL11" />
          </Field>
          <label className="check">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>{tr('WhatsApp par updates bhejo (offers, reminders). Kabhi bhi STOP likh kar band.', 'व्हाट्सऐप पर अपडेट भेजें (ऑफ़र, रिमाइंडर)। कभी भी STOP लिखकर बंद।', 'Send me updates on WhatsApp (offers, reminders). Reply STOP anytime.')}</span>
          </label>
          {pack && (
            <div className="card soft small">
              💰 {tr(`Wallet offer: ${rupee(pack.pay)} do, ${rupee(pack.get)} ki service lo`, `वॉलेट ऑफ़र: ${rupee(pack.pay)} दें, ${rupee(pack.get)} की सर्विस लें`, `Wallet offer: pay ${rupee(pack.pay)}, get ${rupee(pack.get)} of services`)}
            </div>
          )}
          <button
            className="btn primary lg block"
            disabled={!name.trim()}
            onClick={() =>
              attempt(() => {
                mutate((d) => {
                  const c = createCustomer(d, { name, phone, gender, consent, refCode: code || undefined, at: new Date() });
                  d.ui.customerId = c.id;
                });
                go('/c/home', true);
              })
            }
          >
            {tr('Shuru karo', 'शुरू करें', 'Get started')}
          </button>
        </>
      )}
    </Page>
  );
}
