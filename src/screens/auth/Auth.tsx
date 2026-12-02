import { useEffect, useState, type ReactNode } from 'react';
import { ChevronRight, LogOut, RefreshCw, Scissors, ShieldCheck, Store, User, UserCog } from 'lucide-react';
import type { ConfirmationResult } from 'firebase/auth';
import { APP_NAME } from '../../config';
import { LANG_LABEL, tr } from '../../lib/i18n';
import { confirmOtp, sendOtp } from '../../lib/firebase';
import {
  chooseAnother,
  clearJoin,
  joinSalon,
  lookupSalon,
  openLinkById,
  refreshLinks,
  registerSalon,
  setLanguage,
  signOutEverywhere,
  useDB,
  useSession,
} from '../../lib/store';
import { Field, Seg } from '../../components/ui';
import { rupee } from '../../lib/format';
import type { Gender, Lang } from '../../lib/types';

function Shell({ children, title, sub }: { children: ReactNode; title?: string; sub?: string }) {
  return (
    <div className="content" style={{ paddingTop: 28, paddingBottom: 40, minHeight: '100dvh' }}>
      <div className="row" style={{ gap: 12 }}>
        <div className="logo" style={{ width: 48, height: 48, fontSize: 18 }}>
          <Scissors size={24} />
        </div>
        <div className="grow">
          <div className="big">{APP_NAME}</div>
          <div className="small muted">{tr('Salon ka wallet, reminder aur billing', 'सैलून का वॉलेट, रिमाइंडर और बिलिंग', 'Salon wallet, reminders and billing')}</div>
        </div>
        <LangSelect />
      </div>
      {title && (
        <div style={{ marginTop: 10 }}>
          <h1 style={{ fontSize: 26, fontWeight: 800, lineHeight: 1.15 }}>{title}</h1>
          {sub && <div className="muted" style={{ marginTop: 4 }}>{sub}</div>}
        </div>
      )}
      {children}
    </div>
  );
}

export function LangSelect() {
  const db = useDB();
  return (
    <select className="input" style={{ width: 'auto', minHeight: 40, fontSize: 15, padding: '0 8px' }} aria-label="Language" value={db.ui.lang} onChange={(e) => setLanguage(e.target.value as Lang)}>
      {(Object.keys(LANG_LABEL) as Lang[]).map((l) => (
        <option key={l} value={l}>
          {LANG_LABEL[l]}
        </option>
      ))}
    </select>
  );
}

export function LanguageSwitch() {
  const db = useDB();
  return <Seg<Lang> value={db.ui.lang} onChange={setLanguage} options={(Object.keys(LANG_LABEL) as Lang[]).map((l) => [l, LANG_LABEL[l]])} />;
}

export function Splash() {
  return (
    <div className="content center" style={{ minHeight: '100dvh', justifyContent: 'center', alignItems: 'center' }}>
      <div className="logo pulse" style={{ width: 64, height: 64 }}>
        <Scissors size={30} />
      </div>
      <div className="muted">{tr('Khul raha hai…', 'खुल रहा है…', 'Opening…')}</div>
    </div>
  );
}

export function LanguagePicker() {
  return (
    <Shell title="भाषा चुनें · Choose language" sub="Aap baad mein bhi badal sakte hain · You can change it later">
      {(
        [
          ['hi', 'हिंदी', 'सभी बटन और शब्द हिंदी में'],
          ['en', 'English', 'All buttons and words in English'],
          ['hinglish', 'Hinglish', 'Hindi shabd, English akshar'],
        ] as [Lang, string, string][]
      ).map(([l, name, sub]) => (
        <button key={l} className="card tap" style={{ textAlign: 'left' }} onClick={() => setLanguage(l)}>
          <div className="row">
            <div className="grow">
              <div className="big">{name}</div>
              <div className="small muted">{sub}</div>
            </div>
            <ChevronRight />
          </div>
        </button>
      ))}
    </Shell>
  );
}

export function SetupNeeded() {
  return (
    <Shell title={tr('Setup baaki hai', 'सेटअप बाक़ी है', 'Setup needed')}>
      <div className="card warnbox">
        {tr(
          'Yeh app abhi database (Firebase) se juda nahi hai. Salon owner: README ke "Setup" steps follow karke src/firebase-config.ts mein apni Firebase details daalein.',
          'यह ऐप अभी डेटाबेस (Firebase) से जुड़ा नहीं है। सैलून मालिक: README के "Setup" चरण पूरे करके src/firebase-config.ts में अपनी Firebase जानकारी डालें।',
          'This app is not connected to its database (Firebase) yet. Salon owner: follow the "Setup" steps in the README and put your Firebase details in src/firebase-config.ts.',
        )}
      </div>
    </Shell>
  );
}

function SalonBadge() {
  const s = useSession();
  const [info, setInfo] = useState<Awaited<ReturnType<typeof lookupSalon>>>();
  useEffect(() => {
    if (s.joinSlug) lookupSalon(s.joinSlug).then(setInfo).catch(() => setInfo(undefined));
  }, [s.joinSlug]);
  if (!info) return null;
  return (
    <div className="card soft row">
      <div className="logo" style={{ width: 44, height: 44, background: info.color }}>
        {info.logo ? <img src={info.logo} alt="" /> : info.name.slice(0, 2).toUpperCase()}
      </div>
      <div className="grow">
        <div className="bold">{info.name}</div>
        <div className="small muted">{info.address || info.city}</div>
      </div>
    </div>
  );
}

export function PhoneLogin() {
  const db = useDB();
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [conf, setConf] = useState<ConfirmationResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const send = async () => {
    setBusy(true);
    setErr('');
    try {
      setConf(await sendOtp(phone, db.ui.lang));
    } catch (e) {
      setErr((e as Error).message);
    }
    setBusy(false);
  };
  const verify = async () => {
    if (!conf) return;
    setBusy(true);
    setErr('');
    try {
      await confirmOtp(conf, otp);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Shell title={tr('Mobile number se login', 'मोबाइल नंबर से लॉगिन', 'Log in with your mobile number')} sub={tr('Owner, barber ya customer — sab apne number se. App apne aap sahi screen kholega.', 'मालिक, बार्बर या ग्राहक — सब अपने नंबर से। ऐप अपने आप सही स्क्रीन खोलेगा।', 'Owner, barber or customer — everyone uses their own number. The app opens the right screen by itself.')}>
      <SalonBadge />
      {!conf ? (
        <>
          <Field label={tr('Mobile number', 'मोबाइल नंबर', 'Mobile number')}>
            <div className="input-prefix">
              <b>+91</b>
              <input id="phone" className="input big" inputMode="numeric" autoComplete="tel-national" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} autoFocus />
            </div>
          </Field>
          <button className="btn primary lg block" disabled={phone.length !== 10 || !/^[6-9]/.test(phone) || busy} onClick={send}>
            {busy ? <span className="pulse">{tr('Bhej rahe hain…', 'भेज रहे हैं…', 'Sending…')}</span> : tr('OTP bhejo', 'OTP भेजें', 'Send OTP')}
          </button>
          {phone.length === 10 && !/^[6-9]/.test(phone) && <div className="small bad">{tr('Indian mobile number 6, 7, 8 ya 9 se shuru hota hai', 'भारतीय मोबाइल नंबर 6, 7, 8 या 9 से शुरू होता है', 'Indian mobile numbers start with 6, 7, 8 or 9')}</div>}
        </>
      ) : (
        <>
          <div className="small muted">
            {tr('SMS se OTP bheja gaya', 'SMS से OTP भेजा गया', 'OTP sent by SMS to')} +91 {phone}
          </div>
          <Field label="OTP">
            <input id="otp" className="input big center" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} autoFocus />
          </Field>
          <button className="btn primary lg block" disabled={otp.length !== 6 || busy} onClick={verify}>
            <ShieldCheck size={20} /> {busy ? tr('Check ho raha hai…', 'जाँच हो रही है…', 'Checking…') : tr('Login karo', 'लॉगिन करें', 'Log in')}
          </button>
          <button
            className="btn ghost block"
            onClick={() => {
              setConf(null);
              setOtp('');
            }}
          >
            {tr('Number badlo / OTP dobara', 'नंबर बदलें / OTP दोबारा', 'Change number / resend OTP')}
          </button>
        </>
      )}
      {err && <div className="card warnbox small bold">{err}</div>}
    </Shell>
  );
}

const ROLE_ICON = { owner: Store, staff: UserCog, customer: User };
export function roleLabel(r: 'owner' | 'staff' | 'customer') {
  return r === 'owner' ? tr('Owner', 'मालिक', 'Owner') : r === 'staff' ? tr('Barber / staff', 'बार्बर / स्टाफ़', 'Barber / staff') : tr('Customer', 'ग्राहक', 'Customer');
}

export function ChooseRole() {
  const s = useSession();
  return (
    <Shell title={tr('Kaun sa account kholein?', 'कौन सा अकाउंट खोलें?', 'Which account?')} sub={`+91 ${s.phone?.slice(3)}`}>
      {s.error && <div className="card warnbox small">{s.error}</div>}
      <div className="list">
        {s.links.map((l) => {
          const Icon = ROLE_ICON[l.role];
          return (
            <button key={l.id} className="list-row" onClick={() => openLinkById(l.id)}>
              <div className="ico brand">
                <Icon size={20} />
              </div>
              <div className="grow">
                <div className="title">{l.salonName}</div>
                <div className="sub">{roleLabel(l.role)}</div>
              </div>
              <ChevronRight size={18} />
            </button>
          );
        })}
      </div>
      <NewStart />
    </Shell>
  );
}

function NewStart() {
  const [mode, setMode] = useState<'' | 'join' | 'register'>('');
  return (
    <>
      {mode === '' && (
        <div className="col">
          <button className="btn block" onClick={() => setMode('join')}>
            <User size={18} /> {tr('Kisi salon ka customer bano', 'किसी सैलून के ग्राहक बनें', 'Join a salon as a customer')}
          </button>
          <button className="btn block" onClick={() => setMode('register')}>
            <Store size={18} /> {tr('Apna salon register karo (owner)', 'अपना सैलून रजिस्टर करें (मालिक)', 'Register your salon (owner)')}
          </button>
        </div>
      )}
      {mode === 'join' && <FindSalon onCancel={() => setMode('')} />}
      {mode === 'register' && <RegisterSalon onCancel={() => setMode('')} />}
      <button className="btn ghost block" onClick={() => signOutEverywhere()}>
        <LogOut size={18} /> {tr('Logout', 'लॉग आउट', 'Log out')}
      </button>
    </>
  );
}

/** Logged in, but this number is not linked to the salon yet (or to any salon). */
export function Welcome() {
  const s = useSession();
  const [mode, setMode] = useState<'' | 'join' | 'register' | 'staff'>('');
  if (s.joinSlug) return <JoinSalon slug={s.joinSlug} />;
  return (
    <Shell title={tr('Swagat hai! 🙏', 'स्वागत है! 🙏', 'Welcome! 🙏')} sub={`+91 ${s.phone?.slice(3)} · ${tr('Aap kaun hain?', 'आप कौन हैं?', 'Who are you?')}`}>
      {s.error && <div className="card warnbox small">{s.error}</div>}
      {mode === '' && (
        <>
          <RoleCard icon={<User size={22} />} title={tr('Main customer hoon', 'मैं ग्राहक हूँ', "I'm a customer")} sub={tr('Salon ka link kholiye ya salon code daaliye', 'सैलून का लिंक खोलें या सैलून कोड डालें', "Open the salon's link or enter its code")} onClick={() => setMode('join')} />
          <RoleCard icon={<UserCog size={22} />} title={tr('Main barber / staff hoon', 'मैं बार्बर / स्टाफ़ हूँ', "I'm a barber / staff")} sub={tr('Owner aapka number Staff mein jodega', 'मालिक आपका नंबर स्टाफ़ में जोड़ेगा', 'The owner adds your number under Staff')} onClick={() => setMode('staff')} />
          <RoleCard icon={<Store size={22} />} title={tr('Mera salon hai (owner)', 'मेरा सैलून है (मालिक)', 'I own a salon')} sub={tr('2 minute mein salon register karo', '2 मिनट में सैलून रजिस्टर करें', 'Register your salon in 2 minutes')} onClick={() => setMode('register')} />
        </>
      )}
      {mode === 'join' && <FindSalon onCancel={() => setMode('')} />}
      {mode === 'register' && <RegisterSalon onCancel={() => setMode('')} />}
      {mode === 'staff' && (
        <div className="card soft">
          <div className="bold">{tr('Owner se kahiye:', 'मालिक से कहिए:', 'Ask the owner to:')}</div>
          <div className="small">
            {tr(
              `More → Staff → "+ Naya" mein aapka naam aur yeh number (${s.phone?.slice(3)}) daalein. Phir yahan "Dobara check karo" dabaiye.`,
              `More → Staff → "+ नया" में आपका नाम और यह नंबर (${s.phone?.slice(3)}) डालें। फिर यहाँ "दोबारा जाँचें" दबाएँ।`,
              `Add your name and this number (${s.phone?.slice(3)}) under More → Staff → "+ Add". Then tap "Check again" here.`,
            )}
          </div>
          <button className="btn primary block" onClick={() => refreshLinks()}>
            <RefreshCw size={18} /> {tr('Dobara check karo', 'दोबारा जाँचें', 'Check again')}
          </button>
          <button className="btn ghost block" onClick={() => setMode('')}>
            {tr('Wapas', 'वापस', 'Back')}
          </button>
        </div>
      )}
      {s.links.length > 0 && (
        <button className="btn block" onClick={() => chooseAnother()}>
          {tr('Mere accounts', 'मेरे अकाउंट', 'My accounts')}
        </button>
      )}
      <button className="btn ghost block" onClick={() => signOutEverywhere()}>
        <LogOut size={18} /> {tr('Logout', 'लॉग आउट', 'Log out')}
      </button>
    </Shell>
  );
}

function RoleCard({ icon, title, sub, onClick }: { icon: ReactNode; title: string; sub: string; onClick: () => void }) {
  return (
    <button className="card tap" style={{ textAlign: 'left' }} onClick={onClick}>
      <div className="row">
        <div className="ico brand">{icon}</div>
        <div className="grow">
          <div className="bold" style={{ fontSize: 18 }}>{title}</div>
          <div className="small muted">{sub}</div>
        </div>
        <ChevronRight />
      </div>
    </button>
  );
}

function FindSalon({ onCancel }: { onCancel: () => void }) {
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [slug, setSlug] = useState('');
  if (slug) return <JoinSalon slug={slug} embedded onCancel={() => setSlug('')} />;
  return (
    <div className="card">
      <Field label={tr('Salon code ya link', 'सैलून कोड या लिंक', 'Salon code or link')} hint={tr('Salon ke counter par QR / link milega', 'सैलून के काउंटर पर QR / लिंक मिलेगा', 'Find the QR / link at the salon counter')}>
        <input className="input" value={code} onChange={(e) => (setCode(e.target.value), setErr(''))} placeholder="kings-cut-indore" autoCapitalize="none" />
      </Field>
      {err && <div className="small bad">{err}</div>}
      <button
        className="btn primary block"
        disabled={!code.trim()}
        onClick={async () => {
          const raw = code.trim();
          const s = (raw.match(/salon=([a-z0-9-]+)/i)?.[1] ?? raw).toLowerCase();
          const found = await lookupSalon(s).catch(() => undefined);
          if (found) setSlug(s);
          else setErr(tr('Yeh salon nahi mila', 'यह सैलून नहीं मिला', 'Salon not found'));
        }}
      >
        {tr('Salon dhoondo', 'सैलून खोजें', 'Find salon')}
      </button>
      <button className="btn ghost block" onClick={onCancel}>
        {tr('Wapas', 'वापस', 'Back')}
      </button>
    </div>
  );
}

function JoinSalon({ slug, embedded, onCancel }: { slug: string; embedded?: boolean; onCancel?: () => void }) {
  const s = useSession();
  const [info, setInfo] = useState<Awaited<ReturnType<typeof lookupSalon>> | null>(null);
  const [name, setName] = useState('');
  const [gender, setGender] = useState<Gender>('M');
  const [bday, setBday] = useState('');
  const [code, setCode] = useState(s.joinRef ?? '');
  const [consent, setConsent] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    lookupSalon(slug)
      .then((x) => setInfo(x ?? undefined))
      .catch(() => setInfo(undefined));
  }, [slug]);

  const body =
    info === null ? (
      <div className="muted pulse">{tr('Salon dhoondh rahe hain…', 'सैलून खोज रहे हैं…', 'Finding salon…')}</div>
    ) : !info ? (
      <div className="card warnbox">{tr('Yeh salon link sahi nahi hai', 'यह सैलून लिंक सही नहीं है', 'This salon link is not valid')}</div>
    ) : (
      <>
        <div className="card soft row">
          <div className="logo" style={{ width: 48, height: 48, background: info.color }}>
            {info.logo ? <img src={info.logo} alt="" /> : info.name.slice(0, 2).toUpperCase()}
          </div>
          <div className="grow">
            <div className="bold" style={{ fontSize: 18 }}>{info.name}</div>
            <div className="small muted">{info.address || info.city}</div>
          </div>
        </div>
        <Field label={tr('Aapka naam', 'आपका नाम', 'Your name')}>
          <input id="join-name" className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </Field>
        <Seg<Gender>
          value={gender}
          onChange={setGender}
          options={[
            ['M', tr('Purush', 'पुरुष', 'Male')],
            ['F', tr('Mahila', 'महिला', 'Female')],
          ]}
        />
        <Field label={tr('Birthday (optional)', 'जन्मदिन (वैकल्पिक)', 'Birthday (optional)')} hint={tr('Birthday par wallet mein gift', 'जन्मदिन पर वॉलेट में तोहफ़ा', 'A gift in your wallet on your birthday')}>
          <input className="input" type="date" value={bday ? `2000-${bday}` : ''} onChange={(e) => setBday(e.target.value ? e.target.value.slice(5) : '')} />
        </Field>
        <Field label={tr('Referral code (agar hai)', 'रेफ़रल कोड (अगर है)', 'Referral code (if any)')} hint={info.friendDiscount ? tr(`Dost ke code se pehli visit par ₹${info.friendDiscount} off`, `दोस्त के कोड से पहली विज़िट पर ₹${info.friendDiscount} छूट`, `₹${info.friendDiscount} off your first visit with a friend's code`) : undefined}>
          <input className="input" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
        </Field>
        <label className="check">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>{tr('WhatsApp par updates bhejo (offers, reminders). Kabhi bhi STOP likh kar band.', 'व्हाट्सऐप पर अपडेट भेजें (ऑफ़र, रिमाइंडर)। कभी भी STOP लिखकर बंद।', 'Send me updates on WhatsApp (offers, reminders). Reply STOP anytime.')}</span>
        </label>
        {info.walletPacks?.[0] && (
          <div className="card soft small">
            💰 {tr(`Wallet offer: ${rupee(info.walletPacks[0].pay)} do, ${rupee(info.walletPacks[0].get)} ki service lo`, `वॉलेट ऑफ़र: ${rupee(info.walletPacks[0].pay)} दें, ${rupee(info.walletPacks[0].get)} की सर्विस लें`, `Wallet offer: pay ${rupee(info.walletPacks[0].pay)}, get ${rupee(info.walletPacks[0].get)} of services`)}
          </div>
        )}
        {err && <div className="card warnbox small">{err}</div>}
        <button
          className="btn primary lg block"
          disabled={!name.trim() || busy}
          onClick={async () => {
            setBusy(true);
            setErr('');
            try {
              await joinSalon(info.id, { name, gender, birthday: bday || undefined, consent, refCode: code || undefined });
            } catch (e) {
              setErr((e as Error).message);
              setBusy(false);
            }
          }}
        >
          {busy ? tr('Ho raha hai…', 'हो रहा है…', 'Working…') : tr('Shuru karo', 'शुरू करें', 'Get started')}
        </button>
      </>
    );

  if (embedded) return <div className="col">{body}{onCancel && <button className="btn ghost block" onClick={onCancel}>{tr('Wapas', 'वापस', 'Back')}</button>}</div>;
  return (
    <Shell title={tr('Salon se judiye', 'सैलून से जुड़ें', 'Join the salon')} sub={`+91 ${s.phone?.slice(3)}`}>
      {body}
      <button
        className="btn ghost block"
        onClick={() => {
          clearJoin();
          void refreshLinks();
        }}
      >
        {tr('Abhi nahi', 'अभी नहीं', 'Not now')}
      </button>
    </Shell>
  );
}

function RegisterSalon({ onCancel }: { onCancel: () => void }) {
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [owner, setOwner] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  return (
    <div className="card">
      <div className="bold" style={{ fontSize: 18 }}>{tr('Apna salon register karo', 'अपना सैलून रजिस्टर करें', 'Register your salon')}</div>
      <div className="small muted">{tr('Yeh number salon ka owner hoga. Services aur rate pehle se bhare milenge — baad mein badal sakte ho.', 'यह नंबर सैलून का मालिक होगा। सर्विस और रेट पहले से भरे मिलेंगे — बाद में बदल सकते हैं।', 'This number becomes the owner. Services and prices come pre-filled — change them any time.')}</div>
      <Field label={tr('Salon ka naam', 'सैलून का नाम', 'Salon name')}>
        <input id="reg-name" className="input" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label={tr('Shahar', 'शहर', 'City')}>
        <input id="reg-city" className="input" value={city} onChange={(e) => setCity(e.target.value)} />
      </Field>
      <Field label={tr('Pata', 'पता', 'Address')}>
        <input id="reg-address" className="input" value={address} onChange={(e) => setAddress(e.target.value)} />
      </Field>
      <Field label={tr('Aapka naam', 'आपका नाम', 'Your name')}>
        <input id="reg-owner" className="input" value={owner} onChange={(e) => setOwner(e.target.value)} />
      </Field>
      {err && <div className="small bad">{err}</div>}
      <button
        className="btn primary lg block"
        disabled={!name.trim() || !city.trim() || !owner.trim() || busy}
        onClick={async () => {
          setBusy(true);
          setErr('');
          try {
            await registerSalon({ name, city, address, ownerName: owner });
          } catch (e) {
            setErr((e as Error).message);
            setBusy(false);
          }
        }}
      >
        {busy ? tr('Ban raha hai…', 'बन रहा है…', 'Creating…') : tr('Salon banao', 'सैलून बनाएँ', 'Create salon')}
      </button>
      <button className="btn ghost block" onClick={onCancel}>
        {tr('Wapas', 'वापस', 'Back')}
      </button>
    </div>
  );
}
