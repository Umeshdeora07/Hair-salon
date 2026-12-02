import { useState } from 'react';
import { Cake, Clock, Megaphone, Pencil, Plus, Send, Trash2, UserX } from 'lucide-react';
import { useDB, mutate } from '../../lib/store';
import { useNow } from '../../lib/hooks';
import { go } from '../../lib/router';
import { tr } from '../../lib/i18n';
import { addDays, dayKey, fmtDate, fmtHour, weekdayName } from '../../lib/format';
import { birthdayThisMonth, customersOf, isBirthdayToday, offersOf, salonOf } from '../../lib/selectors';
import { sendBirthdayGifts, sendOffer, sendWinBack, winBackTargets } from '../../lib/actions';
import { Badge, Field, Page, Seg, Sheet, Toggle, ToggleRow, toast } from '../../components/ui';
import { SAMPLE_VARS, stopLine } from '../../lib/templates';
import { asLang } from '../../lib/i18n';
import { fill, uid } from '../../lib/util';
import type { HappyHour, Offer, Salon, Template } from '../../lib/types';

export default function OwnerOffers() {
  const db = useDB();
  const now = useNow();
  const s = salonOf(db);
  const [offer, setOffer] = useState<Offer | null>(null);
  const [tpl, setTpl] = useState<Template | null>(null);
  const consenting = customersOf(db).filter((c) => c.consentWhatsApp).length;
  const winTargets = winBackTargets(db, now);
  const bdaysToday = customersOf(db).filter((c) => isBirthdayToday(c, now));
  const bdaysMonth = customersOf(db).filter((c) => birthdayThisMonth(c, now));

  const updSalon = (fn: (x: Salon) => void) =>
    mutate((d) => {
      const x = d.salons.find((y) => y.id === d.salonId);
      if (x) fn(x);
    });
  const updHH = (id: string, fn: (h: HappyHour) => void) =>
    updSalon((x) => {
      const h = x.happyHours.find((y) => y.id === id);
      if (h) fn(h);
    });

  const templates = db.templates.filter((t) => t.salonId === db.salonId);

  return (
    <Page title={tr('Offers aur messages', 'ऑफ़र और संदेश', 'Offers & messages')} backTo="/o/more">
      {/* Happy hours */}
      <div className="section-title">
        <span className="row" style={{ gap: 6 }}>
          <Clock size={16} /> {tr('Happy hours (khaali slot bharo)', 'हैप्पी ऑवर (ख़ाली स्लॉट भरें)', 'Happy hours (fill empty slots)')}
        </span>
        <button
          className="btn sm ghost"
          onClick={() => updSalon((x) => x.happyHours.push({ id: uid('hh'), days: [1, 2, 3, 4], startHour: 14, endHour: 17, percent: 20, active: true }))}
        >
          <Plus size={16} /> {tr('Naya', 'नया', 'Add')}
        </button>
      </div>
      {s.happyHours.map((h) => (
        <div key={h.id} className="card">
          <div className="row between">
            <div className="bold" style={{ fontSize: 18 }}>
              {fmtHour(h.startHour)}–{fmtHour(h.endHour)}, {h.percent}% off
            </div>
            <Toggle on={h.active} onChange={(v) => updHH(h.id, (x) => (x.active = v))} />
          </div>
          <div className="chips wrap">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <button key={d} className={`chip${h.days.includes(d) ? ' on' : ''}`} style={{ minHeight: 36, padding: '0 10px' }} onClick={() => updHH(h.id, (x) => (x.days = x.days.includes(d) ? x.days.filter((y) => y !== d) : [...x.days, d]))}>
                {weekdayName(d)}
              </button>
            ))}
          </div>
          <div className="grid3">
            <Field label={tr('Se', 'से', 'From')}>
              <select className="input" value={h.startHour} onChange={(e) => updHH(h.id, (x) => (x.startHour = Number(e.target.value)))}>
                {Array.from({ length: 13 }, (_, i) => i + 9).map((x) => (
                  <option key={x} value={x}>
                    {fmtHour(x)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={tr('Tak', 'तक', 'To')}>
              <select className="input" value={h.endHour} onChange={(e) => updHH(h.id, (x) => (x.endHour = Number(e.target.value)))}>
                {Array.from({ length: 13 }, (_, i) => i + 10).map((x) => (
                  <option key={x} value={x}>
                    {fmtHour(x)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="% off">
              <input className="input" inputMode="numeric" value={h.percent} onChange={(e) => updHH(h.id, (x) => (x.percent = Math.min(90, Number(e.target.value.replace(/\D/g, '')) || 0)))} />
            </Field>
          </div>
          <button className="btn sm danger" style={{ alignSelf: 'flex-start' }} onClick={() => updSalon((x) => (x.happyHours = x.happyHours.filter((y) => y.id !== h.id)))}>
            <Trash2 size={16} /> {tr('Hatao', 'हटाएँ', 'Remove')}
          </button>
        </div>
      ))}

      {/* Festival offers */}
      <div className="section-title">
        <span className="row" style={{ gap: 6 }}>
          <Megaphone size={16} /> {tr('Festival / shaadi season offers', 'त्योहार / शादी सीज़न ऑफ़र', 'Festival & wedding-season offers')}
        </span>
        <button className="btn sm ghost" onClick={() => setOffer({ id: '', salonId: s.id, title: '', kind: 'percent', value: 10, from: dayKey(now), to: dayKey(addDays(now, 14)), active: true })}>
          <Plus size={16} /> {tr('Naya', 'नया', 'Add')}
        </button>
      </div>
      {offersOf(db).map((o) => {
        const live = o.active && o.from <= dayKey(now) && o.to >= dayKey(now);
        return (
          <div key={o.id} className="card">
            <div className="row between">
              <div>
                <div className="bold" style={{ fontSize: 17 }}>{o.title}</div>
                <div className="small muted">
                  {o.kind === 'percent' ? `${o.value}% off` : `₹${o.value} off`} · {fmtDate(o.from)} – {fmtDate(o.to)}
                </div>
              </div>
              {live ? <Badge tone="good">{tr('Chalu', 'चालू', 'Live')}</Badge> : <Badge>{o.to < dayKey(now) ? tr('Khatam', 'ख़त्म', 'Ended') : tr('Band', 'बंद', 'Off')}</Badge>}
            </div>
            <div className="row">
              <button className="btn sm" onClick={() => setOffer({ ...o })}>
                <Pencil size={16} /> {tr('Badlo', 'बदलें', 'Edit')}
              </button>
              {live && (
                <button
                  className="btn sm wa"
                  onClick={() => {
                    const n = mutate((d) => sendOffer(d, o.id, new Date()));
                    toast(tr(`${n} customers ke liye outbox mein daala`, `${n} ग्राहकों के लिए आउटबॉक्स में डाला`, `Queued for ${n} customers`));
                  }}
                >
                  <Send size={16} /> {tr(`${consenting} ko bhejo`, `${consenting} को भेजें`, `Send to ${consenting}`)}
                </button>
              )}
            </div>
          </div>
        );
      })}
      <div className="tiny faint">{tr(`Offers sirf unhe jaate hain jinhone WhatsApp updates ke liye haan kaha (${consenting} customers). Har message mein STOP ka option.`, `ऑफ़र सिर्फ़ उन्हें जाते हैं जिन्होंने व्हाट्सऐप अपडेट के लिए हाँ कहा (${consenting} ग्राहक)। हर संदेश में STOP का विकल्प।`, `Offers go only to customers who opted in to WhatsApp updates (${consenting}). Every message has a STOP option.`)}</div>

      {/* Birthday */}
      <div className="section-title">
        <span className="row" style={{ gap: 6 }}>
          <Cake size={16} /> {tr('Birthday gift', 'जन्मदिन तोहफ़ा', 'Birthday gift')}
        </span>
      </div>
      <div className="card">
        <ToggleRow
          title={tr(`Birthday par ₹${s.birthdayGift.amount} bonus wallet mein`, `जन्मदिन पर ₹${s.birthdayGift.amount} बोनस वॉलेट में`, `₹${s.birthdayGift.amount} bonus in wallet on birthday`)}
          sub={tr('Apne aap, subah', 'अपने आप, सुबह', 'Automatic, in the morning')}
          on={s.birthdayGift.enabled}
          onChange={(v) => updSalon((x) => (x.birthdayGift.enabled = v))}
        />
        <Field label={tr('Gift amount (₹)', 'तोहफ़ा राशि (₹)', 'Gift amount (₹)')}>
          <input className="input" inputMode="numeric" value={s.birthdayGift.amount} onChange={(e) => updSalon((x) => (x.birthdayGift.amount = Number(e.target.value.replace(/\D/g, '')) || 0))} />
        </Field>
        <div className="small muted">
          {tr('Is mahine birthday', 'इस महीने जन्मदिन', 'Birthdays this month')}: <b>{bdaysMonth.length}</b> · {tr('Aaj', 'आज', 'Today')}: <b>{bdaysToday.length}</b>
        </div>
        {bdaysToday.length > 0 && (
          <button
            className="btn sm soft"
            style={{ alignSelf: 'flex-start' }}
            onClick={() => {
              const n = mutate((d) => sendBirthdayGifts(d, new Date()));
              toast(n ? tr(`${n} ko gift bheja`, `${n} को तोहफ़ा भेजा`, `Gift sent to ${n}`) : tr('Aaj ke gift pehle hi ja chuke', 'आज के तोहफ़े पहले ही जा चुके', "Today's gifts were already sent"));
            }}
          >
            {tr('Aaj ke gift abhi bhejo', 'आज के तोहफ़े अभी भेजें', "Send today's gifts now")}
          </button>
        )}
      </div>

      {/* Win-back */}
      <div className="section-title">
        <span className="row" style={{ gap: 6 }}>
          <UserX size={16} /> {tr('Wapas bulao (win-back)', 'वापस बुलाएँ (विन-बैक)', 'Win-back')}
        </span>
      </div>
      <div className="card">
        <ToggleRow
          title={tr(`${s.winBack.days} din se nahi aaye toh offer bhejo`, `${s.winBack.days} दिन से नहीं आए तो ऑफ़र भेजें`, `Send an offer after ${s.winBack.days} days away`)}
          on={s.winBack.enabled}
          onChange={(v) => updSalon((x) => (x.winBack.enabled = v))}
        />
        <div className="grid2">
          <Field label={tr('Kitne din baad', 'कितने दिन बाद', 'After days')}>
            <input className="input" inputMode="numeric" value={s.winBack.days} onChange={(e) => updSalon((x) => (x.winBack.days = Number(e.target.value.replace(/\D/g, '')) || 0))} />
          </Field>
          <Field label="% off">
            <input className="input" inputMode="numeric" value={s.winBack.percent} onChange={(e) => updSalon((x) => (x.winBack.percent = Number(e.target.value.replace(/\D/g, '')) || 0))} />
          </Field>
        </div>
        <button
          className="btn wa"
          disabled={!s.winBack.enabled || winTargets.length === 0}
          onClick={() => {
            const n = mutate((d) => sendWinBack(d, new Date()));
            toast(tr(`${n} message outbox mein`, `${n} संदेश आउटबॉक्स में`, `${n} messages queued`));
            go('/o/outbox');
          }}
        >
          <Send size={18} /> {tr(`${winTargets.length} customers ko bhejo`, `${winTargets.length} ग्राहकों को भेजें`, `Send to ${winTargets.length} customers`)}
        </button>
      </div>

      {/* Templates */}
      <div className="section-title">{tr('Message templates', 'संदेश टेम्पलेट', 'Message templates')}</div>
      <div className="tiny faint" style={{ marginTop: -6 }}>
        {tr('Reminder lines ghoomti rehti hain — ek customer ko same line do baar lagataar nahi jaati.', 'रिमाइंडर लाइनें बदलती रहती हैं — एक ग्राहक को एक ही लाइन लगातार दो बार नहीं जाती।', 'Reminder lines rotate — a customer never gets the same line twice in a row.')}
      </div>
      <div className="list">
        {templates.map((t) => (
          <button key={t.id} className="list-row" onClick={() => setTpl({ ...t })} style={{ opacity: t.active ? 1 : 0.5 }}>
            <div className="grow">
              <div className="row" style={{ gap: 6 }}>
                <Badge tone={t.kind === 'reminder' ? 'brand' : undefined}>{t.kind === 'reminder' ? tr('Reminder', 'रिमाइंडर', 'Reminder') : tr('System', 'सिस्टम', 'System')}</Badge>
                <span className="title small">{t.label}</span>
              </div>
              <div className="sub ellipsis">{t.text.split('\n')[0]}</div>
            </div>
            <Pencil size={16} className="faint" />
          </button>
        ))}
      </div>

      <OfferSheet value={offer} onClose={() => setOffer(null)} />
      <TemplateSheet value={tpl} onClose={() => setTpl(null)} />
    </Page>
  );
}

function OfferSheet({ value, onClose }: { value: Offer | null; onClose: () => void }) {
  const [x, setX] = useState<Offer | null>(value);
  const [last, setLast] = useState<Offer | null>(value);
  if (value !== last) {
    setLast(value);
    setX(value);
  }
  if (!x) return null;
  return (
    <Sheet open={!!value} title={x.id ? tr('Offer badlo', 'ऑफ़र बदलें', 'Edit offer') : tr('Naya offer', 'नया ऑफ़र', 'New offer')} onClose={onClose}>
      <Field label={tr('Naam', 'नाम', 'Title')}>
        <input className="input" value={x.title} onChange={(e) => setX({ ...x, title: e.target.value })} placeholder="Diwali Dhamaka" />
      </Field>
      <Seg<Offer['kind']>
        value={x.kind}
        onChange={(v) => setX({ ...x, kind: v })}
        options={[
          ['percent', '% off'],
          ['flat', '₹ off'],
        ]}
      />
      <Field label={x.kind === 'percent' ? '%' : '₹'}>
        <input className="input" inputMode="numeric" value={x.value || ''} onChange={(e) => setX({ ...x, value: Number(e.target.value.replace(/\D/g, '')) || 0 })} />
      </Field>
      <div className="grid2">
        <Field label={tr('Se', 'से', 'From')}>
          <input className="input" type="date" value={x.from} onChange={(e) => setX({ ...x, from: e.target.value })} />
        </Field>
        <Field label={tr('Tak', 'तक', 'To')}>
          <input className="input" type="date" value={x.to} min={x.from} onChange={(e) => setX({ ...x, to: e.target.value })} />
        </Field>
      </div>
      <Field label={tr('Note (customer ko dikhega)', 'नोट (ग्राहक को दिखेगा)', 'Note (shown to customers)')}>
        <input className="input" value={x.note ?? ''} onChange={(e) => setX({ ...x, note: e.target.value })} />
      </Field>
      <ToggleRow title={tr('Chalu', 'चालू', 'Active')} on={x.active} onChange={(v) => setX({ ...x, active: v })} />
      <button
        className="btn primary lg block"
        disabled={!x.title.trim() || !x.value}
        onClick={() => {
          mutate((d) => {
            if (!x.id) d.offers.push({ ...x, id: uid('off') });
            else {
              const i = d.offers.findIndex((y) => y.id === x.id);
              if (i >= 0) d.offers[i] = x;
            }
          });
          onClose();
          toast(tr('Save ho gaya', 'सेव हो गया', 'Saved'));
        }}
      >
        {tr('Save karo', 'सेव करें', 'Save')}
      </button>
      {x.id && (
        <button
          className="btn danger block"
          onClick={() => {
            mutate((d) => {
              d.offers = d.offers.filter((y) => y.id !== x.id);
            });
            onClose();
          }}
        >
          <Trash2 size={18} /> {tr('Delete', 'डिलीट', 'Delete')}
        </button>
      )}
    </Sheet>
  );
}

function TemplateSheet({ value, onClose }: { value: Template | null; onClose: () => void }) {
  const db = useDB();
  const [x, setX] = useState<Template | null>(value);
  const [last, setLast] = useState<Template | null>(value);
  if (value !== last) {
    setLast(value);
    setX(value);
  }
  if (!x) return null;
  const preview = fill(x.text, SAMPLE_VARS) + (x.key === 'summary' ? '' : stopLine(asLang(salonOf(db).defaultLang)));
  return (
    <Sheet open={!!value} title={x.label} onClose={onClose}>
      <Field label={tr('Message', 'संदेश', 'Message')} hint={tr('Badalne wali cheezein: {name} {slot} {balance} {days} {salon} …', 'बदलने वाली चीज़ें: {name} {slot} {balance} {days} {salon} …', 'Placeholders: {name} {slot} {balance} {days} {salon} …')}>
        <textarea className="input" rows={5} value={x.text} onChange={(e) => setX({ ...x, text: e.target.value })} />
      </Field>
      <div className="small bold muted">{tr('Preview', 'प्रीव्यू', 'Preview')}</div>
      <div className="msg-bubble">{preview}</div>
      <ToggleRow title={tr('Chalu', 'चालू', 'Active')} on={x.active} onChange={(v) => setX({ ...x, active: v })} />
      <button
        className="btn primary lg block"
        disabled={!x.text.trim()}
        onClick={() => {
          mutate((d) => {
            const t = d.templates.find((y) => y.id === x.id && y.salonId === d.salonId);
            if (t) {
              t.text = x.text;
              t.active = x.active;
            }
          });
          onClose();
          toast(tr('Template save ho gaya', 'टेम्पलेट सेव हो गया', 'Template saved'));
        }}
      >
        {tr('Save karo', 'सेव करें', 'Save')}
      </button>
    </Sheet>
  );
}
