import { useState, type ReactNode } from 'react';
import { Camera, Plus, Trash2 } from 'lucide-react';
import { useDB, mutate } from '../../lib/store';
import { asLang, tr, LANG_LABEL } from '../../lib/i18n';
import { templatesFor } from '../../lib/templates';
import { rupee, weekdayName } from '../../lib/format';
import { salonOf } from '../../lib/selectors';
import { Field, Page, SalonLogo, Seg, ToggleRow, toast } from '../../components/ui';
import { resizeImage, uid } from '../../lib/util';
import type { Lang, Salon } from '../../lib/types';

const SWATCHES = ['#4338ca', '#0f766e', '#9f1239', '#1d4ed8', '#c2410c', '#7e22ce', '#15803d', '#111827'];

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <div className="section-title">{title}</div>
      <div className="card">{children}</div>
    </>
  );
}

const numIn = (v: string) => Number(v.replace(/[^\d]/g, '')) || 0;

export default function OwnerSettings() {
  const db = useDB();
  const saved = salonOf(db);
  const [s, setS] = useState<Salon>(() => structuredClone(saved));
  const dirty = JSON.stringify(s) !== JSON.stringify(saved);
  const set = (fn: (x: Salon) => void) =>
    setS((prev) => {
      const next = structuredClone(prev);
      fn(next);
      return next;
    });

  const save = () => {
    const oldLang = asLang(saved.defaultLang);
    const newLang = asLang(s.defaultLang);
    mutate((d) => {
      const i = d.salons.findIndex((x) => x.id === d.salonId);
      if (i >= 0) d.salons[i] = { ...s, defaultLang: newLang, billSeq: d.salons[i].billSeq };
      if (oldLang !== newLang) {
        // Switch the message templates the owner has not edited to the new language.
        const before = new Map(templatesFor(oldLang).map((t) => [t.id, t]));
        const after = new Map(templatesFor(newLang).map((t) => [t.id, t]));
        for (const t of d.templates) {
          const o = before.get(t.id);
          const n = after.get(t.id);
          if (o && n && t.text === o.text) {
            t.text = n.text;
            t.label = n.label;
          }
        }
      }
    });
    toast(tr('Settings save ho gayi', 'सेटिंग्स सेव हो गईं', 'Settings saved'));
  };

  return (
    <Page
      title={tr('Settings', 'सेटिंग्स', 'Settings')}
      backTo="/o/more"
      footer={
        dirty ? (
          <>
            <button className="btn grow" onClick={() => setS(structuredClone(saved))}>
              {tr('Rehne do', 'रहने दें', 'Discard')}
            </button>
            <button className="btn primary grow lg" onClick={save}>
              {tr('Save karo', 'सेव करें', 'Save')}
            </button>
          </>
        ) : undefined
      }
    >
      <Group title={tr('Salon', 'सैलून', 'Salon')}>
        <div className="row">
          <SalonLogo salon={s} size={64} />
          <label className="btn sm soft">
            <Camera size={16} /> Logo
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) {
                  const url = await resizeImage(f, 256);
                  set((x) => (x.logo = url));
                }
              }}
            />
          </label>
          {s.logo && (
            <button className="btn sm" onClick={() => set((x) => (x.logo = undefined))}>
              {tr('Hatao', 'हटाएँ', 'Remove')}
            </button>
          )}
        </div>
        <Field label={tr('Salon ka naam', 'सैलून का नाम', 'Salon name')}>
          <input className="input" value={s.name} onChange={(e) => set((x) => (x.name = e.target.value))} />
        </Field>
        <div className="small bold muted">{tr('Rang', 'रंग', 'Colour')}</div>
        <div className="row wrap">
          {SWATCHES.map((c) => (
            <button key={c} className={`swatch${s.color === c ? ' on' : ''}`} style={{ background: c }} aria-label={c} onClick={() => set((x) => (x.color = c))} />
          ))}
          <input type="color" value={s.color} onChange={(e) => set((x) => (x.color = e.target.value))} style={{ width: 44, height: 44, border: 0, background: 'none' }} aria-label="Custom colour" />
        </div>
        <Field label={tr('UPI ID (counter QR ke liye)', 'UPI ID (काउंटर QR के लिए)', 'UPI ID (for the counter QR)')} hint={tr('Jaise kingscut@okaxis. Paisa seedha aapke bank mein', 'जैसे kingscut@okaxis. पैसा सीधे आपके बैंक में', 'For example kingscut@okaxis. Payments go straight to your bank.')}>
          <input className="input" value={s.upiId ?? ''} autoCapitalize="none" placeholder="salon@okaxis" onChange={(e) => set((x) => (x.upiId = e.target.value.trim()))} />
        </Field>
        {s.upiId && !/^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(s.upiId) && <div className="small bad">{tr('UPI ID sahi nahi lag rahi', 'UPI ID सही नहीं लग रही', "UPI ID doesn't look right")}</div>}
        <Field label={tr('Pata', 'पता', 'Address')}>
          <input className="input" value={s.address} onChange={(e) => set((x) => (x.address = e.target.value))} />
        </Field>
        <Field label="Google Maps link">
          <input className="input" value={s.mapsLink} onChange={(e) => set((x) => (x.mapsLink = e.target.value))} />
        </Field>
        <Field label={tr('Google review link', 'Google रिव्यू लिंक', 'Google review link')} hint={tr('4–5 star dene wale customers yahan jayenge', '4–5 स्टार देने वाले ग्राहक यहाँ जाएँगे', '4–5 star customers are sent here')}>
          <input className="input" value={s.reviewLink} placeholder="https://g.page/r/…/review" onChange={(e) => set((x) => (x.reviewLink = e.target.value))} />
        </Field>
        <div className="grid2">
          <Field label={tr('Khulta hai', 'खुलता है', 'Opens')}>
            <input className="input" type="time" value={s.openTime} onChange={(e) => set((x) => (x.openTime = e.target.value))} />
          </Field>
          <Field label={tr('Band hota hai', 'बंद होता है', 'Closes')}>
            <input className="input" type="time" value={s.closeTime} onChange={(e) => set((x) => (x.closeTime = e.target.value))} />
          </Field>
        </div>
        <Field label={tr('Hafte ki chhutti', 'हफ़्ते की छुट्टी', 'Weekly off')}>
          <select className="input" value={s.weeklyOff ?? ''} onChange={(e) => set((x) => (x.weeklyOff = e.target.value === '' ? null : Number(e.target.value)))}>
            <option value="">{tr('Koi nahi', 'कोई नहीं', 'None')}</option>
            {[0, 1, 2, 3, 4, 5, 6].map((d) => (
              <option key={d} value={d}>
                {weekdayName(d)}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid2">
          <Field label={tr('Kursiyan (chairs)', 'कुर्सियाँ', 'Chairs')}>
            <input className="input" inputMode="numeric" value={s.chairs} onChange={(e) => set((x) => (x.chairs = numIn(e.target.value)))} />
          </Field>
          <Field label={tr('Slot (min)', 'स्लॉट (मिनट)', 'Slot length (min)')}>
            <select className="input" value={s.slotMinutes} onChange={(e) => set((x) => (x.slotMinutes = Number(e.target.value)))}>
              {[15, 20, 30, 45, 60].map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </Group>

      <Group title={tr('Wallet', 'वॉलेट', 'Wallet')}>
        {s.walletPacks.map((p, i) => (
          <div key={p.id} className="row">
            <Field label={tr('Do', 'दें', 'Pay')}>
              <div className="input-prefix">
                <b>₹</b>
                <input className="input" inputMode="numeric" value={p.pay || ''} onChange={(e) => set((x) => (x.walletPacks[i].pay = numIn(e.target.value)))} />
              </div>
            </Field>
            <Field label={tr('Pao', 'पाएँ', 'Get')}>
              <div className="input-prefix">
                <b>₹</b>
                <input className="input" inputMode="numeric" value={p.get || ''} onChange={(e) => set((x) => (x.walletPacks[i].get = numIn(e.target.value)))} />
              </div>
            </Field>
            <button className="icon-btn" aria-label="Remove pack" style={{ marginTop: 26 }} onClick={() => set((x) => x.walletPacks.splice(i, 1))}>
              <Trash2 size={18} />
            </button>
          </div>
        ))}
        {s.walletPacks.some((p) => p.get < p.pay) && <div className="small bad">{tr('"Pao" hamesha "Do" se zyada ya barabar hona chahiye', '"पाएँ" हमेशा "दें" से ज़्यादा या बराबर होना चाहिए', '"Get" must be at least "Pay"')}</div>}
        <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => set((x) => x.walletPacks.push({ id: uid('pack'), pay: 3000, get: 3700 }))}>
          <Plus size={16} /> {tr('Pack jodo', 'पैक जोड़ें', 'Add pack')}
        </button>
        <div className="divider" />
        <ToggleRow
          title={tr('Bonus expire ho', 'बोनस एक्सपायर हो', 'Bonus expires')}
          sub={tr('Jama paisa kabhi expire nahi hota. Expire se 7 din pehle customer ko bataya jata hai.', 'जमा पैसा कभी एक्सपायर नहीं होता। एक्सपायर से 7 दिन पहले ग्राहक को बताया जाता है।', 'Paid money never expires. Customers are warned 7 days before.')}
          on={s.bonusExpiry.enabled}
          onChange={(v) => set((x) => (x.bonusExpiry.enabled = v))}
        />
        {s.bonusExpiry.enabled && (
          <Field label={tr('Kitne mahine baad', 'कितने महीने बाद', 'After months')}>
            <input className="input" inputMode="numeric" value={s.bonusExpiry.months} onChange={(e) => set((x) => (x.bonusExpiry.months = Math.max(1, numIn(e.target.value))))} />
          </Field>
        )}
      </Group>

      <Group title={tr('Referral', 'रेफ़रल', 'Referral')}>
        <div className="grid2">
          <Field label={tr('Dost ko pehli visit par off', 'दोस्त को पहली विज़िट पर छूट', 'Friend’s first-bill discount')}>
            <div className="input-prefix">
              <b>₹</b>
              <input className="input" inputMode="numeric" value={s.referral.friendDiscount} onChange={(e) => set((x) => (x.referral.friendDiscount = numIn(e.target.value)))} />
            </div>
          </Field>
          <Field label={tr('Bhejne wale ko reward', 'भेजने वाले को इनाम', 'Referrer reward')}>
            <div className="input-prefix">
              <b>₹</b>
              <input className="input" inputMode="numeric" value={s.referral.reward} onChange={(e) => set((x) => (x.referral.reward = numIn(e.target.value)))} />
            </div>
          </Field>
        </div>
        <Field label={tr('Ek customer ko mahine mein max rewards', 'एक ग्राहक को महीने में अधिकतम इनाम', 'Max rewards per customer per month')}>
          <input className="input" inputMode="numeric" value={s.referral.monthlyLimit} onChange={(e) => set((x) => (x.referral.monthlyLimit = numIn(e.target.value)))} />
        </Field>
      </Group>

      <Group title={tr('Reminders', 'रिमाइंडर', 'Reminders')}>
        <ToggleRow title={tr('Reminders chalu', 'रिमाइंडर चालू', 'Reminders on')} on={s.reminders.enabled} onChange={(v) => set((x) => (x.reminders.enabled = v))} />
        <div className="grid2">
          <Field label={tr('Kab se (baje)', 'कब से (बजे)', 'From (hour)')}>
            <input className="input" inputMode="numeric" value={s.reminders.fromHour} onChange={(e) => set((x) => (x.reminders.fromHour = Math.min(23, numIn(e.target.value))))} />
          </Field>
          <Field label={tr('Kab tak (baje, 24h)', 'कब तक (बजे, 24h)', 'Until (hour, 24h)')}>
            <input className="input" inputMode="numeric" value={s.reminders.toHour} onChange={(e) => set((x) => (x.reminders.toHour = Math.min(23, numIn(e.target.value))))} />
          </Field>
          <Field label={tr('Do reminder ke beech din', 'दो रिमाइंडर के बीच दिन', 'Days between reminders')}>
            <input className="input" inputMode="numeric" value={s.reminders.gapDays} onChange={(e) => set((x) => (x.reminders.gapDays = Math.max(1, numIn(e.target.value))))} />
          </Field>
          <Field label={tr('Jawab na aaye toh kitne baad band', 'जवाब न आए तो कितने बाद बंद', 'Stop after unanswered')}>
            <input className="input" inputMode="numeric" value={s.reminders.maxUnanswered} onChange={(e) => set((x) => (x.reminders.maxUnanswered = Math.max(1, numIn(e.target.value))))} />
          </Field>
        </div>
        <div className="tiny faint">{tr('"Kitne din baad wapas aaye" har service par Services mein set hota hai.', '"कितने दिन बाद वापस आए" हर सर्विस पर Services में सेट होता है।', '"Come back after X days" is set per service under Services.')}</div>
      </Group>

      <Group title={tr('', 'WhatsApp संदेशों की भाषा', 'Language of WhatsApp messages')}>
        <Seg<Lang> value={asLang(s.defaultLang)} onChange={(v) => set((x) => (x.defaultLang = v))} options={(Object.keys(LANG_LABEL) as Lang[]).map((l) => [l, LANG_LABEL[l]])} />
        <div className="tiny faint">{tr('', 'ग्राहकों को जाने वाले बिल, रिमाइंडर और ऑफ़र इसी भाषा में होंगे। ऐप की अपनी भाषा "More" में बदलें।', 'Bills, reminders and offers sent to customers use this language. Change your own app language under "More".')}</div>
      </Group>

      <Group title="GST">
        <ToggleRow title={tr('Bill par GST dikhao', 'बिल पर GST दिखाएँ', 'Show GST on bills')} sub={tr('Bill number series mein, GSTIN ke saath', 'बिल नंबर सीरीज़ में, GSTIN के साथ', 'Bill numbers in series, with GSTIN')} on={s.gst.enabled} onChange={(v) => set((x) => (x.gst.enabled = v))} />
        {s.gst.enabled && (
          <>
            <Field label="GSTIN">
              <input className="input" value={s.gst.gstin} maxLength={15} onChange={(e) => set((x) => (x.gst.gstin = e.target.value.toUpperCase()))} />
            </Field>
            <div className="grid2">
              <Field label="Rate %">
                <input className="input" inputMode="numeric" value={s.gst.rate} onChange={(e) => set((x) => (x.gst.rate = numIn(e.target.value)))} />
              </Field>
              <div className="col tight" style={{ justifyContent: 'flex-end' }}>
                <ToggleRow title={tr('Rate mein shaamil', 'रेट में शामिल', 'Included in price')} on={s.gst.inclusive} onChange={(v) => set((x) => (x.gst.inclusive = v))} />
              </div>
            </div>
          </>
        )}
        <Field label={tr('Bill number prefix', 'बिल नंबर प्रीफ़िक्स', 'Bill number prefix')} hint={`${s.billPrefix}/26-27/0001`}>
          <input className="input" value={s.billPrefix} maxLength={6} onChange={(e) => set((x) => (x.billPrefix = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')))} />
        </Field>
      </Group>

      <Group title={tr('Owner', 'मालिक', 'Owner')}>
        <Field label={tr('Aapka naam', 'आपका नाम', 'Your name')}>
          <input className="input" value={s.ownerName} onChange={(e) => set((x) => (x.ownerName = e.target.value))} />
        </Field>
        <Field label={tr('Aapka WhatsApp (roz ka summary yahan)', 'आपका व्हाट्सऐप (रोज़ का सारांश यहाँ)', 'Your WhatsApp (daily summary goes here)')}>
          <div className="input-prefix">
            <b>+91</b>
            <input className="input" inputMode="numeric" maxLength={10} value={s.ownerWhatsApp} onChange={(e) => set((x) => (x.ownerWhatsApp = e.target.value.replace(/\D/g, '')))} />
          </div>
        </Field>
      </Group>
      <div className="tiny faint center">
        {tr('Wallet pack misaal', 'वॉलेट पैक उदाहरण', 'Wallet pack example')}: {s.walletPacks[0] ? `${rupee(s.walletPacks[0].pay)} → ${rupee(s.walletPacks[0].get)}` : '-'}
      </div>
    </Page>
  );
}
