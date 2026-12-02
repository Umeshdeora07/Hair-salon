import { useEffect, useState } from 'react';
import { Bell, Camera, ChevronRight, LogOut, Pencil, Repeat, Trash2 } from 'lucide-react';
import { chooseAnother, getPhoto, leaveSalonAsCustomer, mutate, setPhoto, signOutEverywhere, useDB, useSession } from '../../lib/store';
import { useNow } from '../../lib/hooks';
import { go } from '../../lib/router';
import { tr } from '../../lib/i18n';
import { fmtDate, fmtPhone, fmtTime, monthName, rupee } from '../../lib/format';
import { barberMap, customerBills, getCustomer, salonOf, walletBalance } from '../../lib/selectors';
import { Avatar, Field, Page, Seg, Sheet, ToggleRow, toast } from '../../components/ui';
import { BillReceipt } from '../../components/shared';
import { resizeImage } from '../../lib/util';
import type { Bill } from '../../lib/types';
import { LanguageSwitch } from '../auth/Auth';

export default function CustomerProfile() {
  const db = useDB();
  const now = useNow();
  const s = salonOf(db);
  const me = getCustomer(db, db.ui.customerId)!;
  const bills = customerBills(db, me.id);
  const bm = barberMap(db);
  const [edit, setEdit] = useState(false);
  const [del, setDel] = useState(false);
  const [bill, setBill] = useState<Bill | null>(null);
  const [name, setName] = useState(me.name);
  const [bday, setBday] = useState(me.birthday ?? '');
  const bal = walletBalance(me).total;
  const session = useSession();
  const [photo, setPhotoState] = useState<string | undefined>();
  useEffect(() => {
    if (me.photoConsent) getPhoto(me.id).then(setPhotoState).catch(() => {});
  }, [me.id, me.photoConsent]);

  const update = (fn: (c: NonNullable<ReturnType<typeof getCustomer>>) => void) =>
    mutate((d) => {
      const c = d.customers.find((x) => x.id === me.id);
      if (c) fn(c);
    });

  return (
    <Page title={tr('Profile', 'प्रोफ़ाइल', 'Profile')} sub={s.name}>
      <div className="card">
        <div className="row">
          <Avatar name={me.name} size={56} />
          <div className="grow">
            <div className="big">{me.name}</div>
            <div className="small muted">+91 {fmtPhone(me.phone)}</div>
            {me.birthday && (
              <div className="small muted">
                🎂 {Number(me.birthday.slice(3))} {monthName(Number(me.birthday.slice(0, 2)) - 1)}
              </div>
            )}
          </div>
          <button
            className="icon-btn"
            aria-label="Edit"
            onClick={() => {
              setName(me.name);
              setBday(me.birthday ?? '');
              setEdit(true);
            }}
          >
            <Pencil size={20} />
          </button>
        </div>
      </div>

      <div className="section-title">{tr('Pichhli haircut ki photo', 'पिछली हेयरकट की फ़ोटो', 'Last haircut photo')}</div>
      <div className="card">
        <ToggleRow
          title={tr('Meri haircut photo save karo', 'मेरी हेयरकट फ़ोटो सेव करें', 'Save my haircut photo')}
          sub={tr('Agli baar barber ko dikha sakte ho', 'अगली बार बार्बर को दिखा सकते हैं', 'Show it to your barber next time')}
          on={me.photoConsent}
          onChange={(v) => {
            update((c) => {
              c.photoConsent = v;
            });
            if (!v) {
              setPhotoState(undefined);
              void setPhoto(me.id, null);
            }
          }}
        />
        {me.photoConsent && (
          <>
            {photo && <img src={photo} alt="" style={{ borderRadius: 12, maxHeight: 260, objectFit: 'cover' }} />}
            <label className="btn soft block">
              <Camera size={18} /> {photo ? tr('Photo badlo', 'फ़ोटो बदलें', 'Change photo') : tr('Photo lo / chuno', 'फ़ोटो लें / चुनें', 'Take / choose photo')}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                hidden
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const url = await resizeImage(f, 400);
                  setPhotoState(url);
                  setPhoto(me.id, url)
                    .then(() => toast(tr('Photo save ho gayi', 'फ़ोटो सेव हो गई', 'Photo saved')))
                    .catch(() => toast(tr('Photo save nahi hui', 'फ़ोटो सेव नहीं हुई', 'Photo not saved'), true));
                }}
              />
            </label>
          </>
        )}
      </div>

      <div className="section-title">
        <span>{tr('Visit history', 'विज़िट हिस्ट्री', 'Visit history')}</span>
        <span className="tiny faint">{bills.length} {tr('visits', 'विज़िट', 'visits')}</span>
      </div>
      {bills.length === 0 ? (
        <div className="card flat center muted">{tr('Abhi tak koi visit nahi', 'अभी तक कोई विज़िट नहीं', 'No visits yet')}</div>
      ) : (
        <div className="list">
          {bills.map((b) => (
            <button key={b.id} className="list-row" onClick={() => setBill(b)}>
              <div className="grow">
                <div className="title ellipsis">{b.items.map((i) => i.name).join(' + ')}</div>
                <div className="sub">
                  {fmtDate(b.at, true)}, {fmtTime(b.at)} · {bm.get(b.barberId)?.name.split(' ')[0]}
                </div>
              </div>
              <div className="right bold num">{rupee(b.total)}</div>
              <ChevronRight size={18} className="faint" />
            </button>
          ))}
        </div>
      )}

      <div className="section-title">{tr('Settings', 'सेटिंग्स', 'Settings')}</div>
      <div className="list">
        <button className="list-row" onClick={() => go('/c/reminders')}>
          <div className="ico brand">
            <Bell size={20} />
          </div>
          <div className="grow">
            <div className="title">{tr('Reminders aur notifications', 'रिमाइंडर और नोटिफ़िकेशन', 'Reminders & notifications')}</div>
            <div className="sub">{me.remindersPaused ? tr('Pause hai', 'रुके हुए हैं', 'Paused') : me.reminderChannel === 'both' ? 'WhatsApp + App' : me.reminderChannel === 'whatsapp' ? 'WhatsApp' : 'App'}</div>
          </div>
          <ChevronRight size={18} />
        </button>
      </div>
      <div className="card">
        <ToggleRow
          title={tr('WhatsApp par updates bhejo', 'व्हाट्सऐप पर अपडेट भेजें', 'Send me updates on WhatsApp')}
          sub={tr('Offers aur reminders. Kabhi bhi STOP likh kar band karein.', 'ऑफ़र और रिमाइंडर। कभी भी STOP लिखकर बंद करें।', 'Offers and reminders. Reply STOP anytime.')}
          on={me.consentWhatsApp}
          onChange={(v) => update((c) => (c.consentWhatsApp = v))}
        />
        <div className="divider" />
        <div className="bold">{tr('Bhasha', 'भाषा', 'Language')}</div>
        <LanguageSwitch />
      </div>

      {session.links.length > 1 && (
        <button className="btn block" onClick={() => chooseAnother()}>
          <Repeat size={18} /> {tr('Doosra account / salon', 'दूसरा अकाउंट / सैलून', 'Switch account / salon')}
        </button>
      )}
      <button className="btn block" onClick={() => void signOutEverywhere()}>
        <LogOut size={18} /> {tr('Logout', 'लॉग आउट', 'Log out')}
      </button>
      <button className="btn danger block" onClick={() => setDel(true)}>
        <Trash2 size={18} /> {tr('Mera account delete karo', 'मेरा अकाउंट डिलीट करें', 'Delete my account')}
      </button>

      <Sheet open={edit} title={tr('Profile badlo', 'प्रोफ़ाइल बदलें', 'Edit profile')} onClose={() => setEdit(false)}>
        <Field label={tr('Naam', 'नाम', 'Name')}>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={tr('Birthday', 'जन्मदिन', 'Birthday')} hint={tr(`Birthday par ₹${s.birthdayGift.amount} gift wallet mein`, `जन्मदिन पर ₹${s.birthdayGift.amount} तोहफ़ा वॉलेट में`, `₹${s.birthdayGift.amount} gift in your wallet on your birthday`)}>
          <input
            className="input"
            type="date"
            value={bday ? `2000-${bday}` : ''}
            onChange={(e) => setBday(e.target.value ? e.target.value.slice(5) : '')}
          />
        </Field>
        <button
          className="btn primary lg block"
          disabled={!name.trim()}
          onClick={() => {
            update((c) => {
              c.name = name.trim();
              c.birthday = bday || undefined;
            });
            setEdit(false);
            toast(tr('Save ho gaya', 'सेव हो गया', 'Saved'));
          }}
        >
          {tr('Save karo', 'सेव करें', 'Save')}
        </button>
      </Sheet>

      <Sheet open={del} title={tr('Account delete karein?', 'अकाउंट डिलीट करें?', 'Delete account?')} onClose={() => setDel(false)}>
        <div className="card warnbox small">
          {tr('Aapka naam, number, history aur photo hata diye jayenge.', 'आपका नाम, नंबर, हिस्ट्री और फ़ोटो हटा दिए जाएँगे।', 'Your name, number, history and photo will be removed.')}
          {bal > 0 && (
            <div className="bold" style={{ marginTop: 6 }}>
              {tr(`Wallet mein ${rupee(bal)} baaki hai — pehle salon mein use kar lijiye.`, `वॉलेट में ${rupee(bal)} बाक़ी है — पहले सैलून में इस्तेमाल कर लीजिए।`, `${rupee(bal)} is still in your wallet — use it at the salon first.`)}
            </div>
          )}
        </div>
        <button
          className="btn danger lg block"
          onClick={() => {
            setDel(false);
            leaveSalonAsCustomer()
              .then(() => toast(tr('Account delete ho gaya', 'अकाउंट डिलीट हो गया', 'Account deleted')))
              .catch(() => toast(tr('Delete nahi hua, dobara try karein', 'डिलीट नहीं हुआ, दोबारा करें', 'Could not delete, try again'), true));
          }}
        >
          {tr('Haan, delete karo', 'हाँ, डिलीट करें', 'Yes, delete')}
        </button>
      </Sheet>

      <Sheet open={!!bill} title={tr('Visit detail', 'विज़िट विवरण', 'Visit detail')} onClose={() => setBill(null)}>
        {bill && <BillReceipt db={db} bill={bill} />}
      </Sheet>
      <div className="tiny faint center">{now.getFullYear()} · {s.name}</div>
    </Page>
  );
}
