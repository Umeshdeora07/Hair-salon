import { useState } from 'react';
import { Camera, LogIn, Plus, Trash2 } from 'lucide-react';
import { useDB, mutate } from '../../lib/store';
import { useNow } from '../../lib/hooks';
import { go } from '../../lib/router';
import { tr } from '../../lib/i18n';
import { dayKey, fmtDate, rupee, startOfMonth } from '../../lib/format';
import { barbersOf, salonOf, servicesOf } from '../../lib/selectors';
import { barberStats, billsBetween } from '../../lib/analytics';
import { Avatar, Field, Page, Seg, Sheet, ToggleRow, toast } from '../../components/ui';
import { resizeImage, uid } from '../../lib/util';
import type { Barber } from '../../lib/types';

const COLORS = ['#257de0', '#f47230', '#00b894', '#6a4ce2', '#ee7fac', '#008a17'];

export default function OwnerStaff() {
  const db = useDB();
  const now = useNow();
  const s = salonOf(db);
  const [edit, setEdit] = useState<Barber | null>(null);
  const today = dayKey(now);
  const month = barberStats(billsBetween(db, startOfMonth(now), now), barbersOf(db));

  const setAtt = (id: string, v: 'P' | 'A' | 'H') =>
    mutate((d) => {
      const b = d.barbers.find((x) => x.id === id);
      if (b) b.attendance[today] = v;
    });

  return (
    <Page
      title={tr('Staff', 'स्टाफ़', 'Staff')}
      sub={s.name}
      backTo="/o/more"
      actions={
        <button
          className="btn sm primary"
          onClick={() => setEdit({ id: '', salonId: s.id, name: '', phone: '', email: '', serviceIds: servicesOf(db).filter((x) => x.gender !== 'F').map((x) => x.id), commission: 30, attendance: {}, active: true, color: COLORS[barbersOf(db).length % COLORS.length] })}
        >
          <Plus size={16} /> {tr('Naya', 'नया', 'Add')}
        </button>
      }
    >
      <div className="section-title">
        {tr('Aaj ki haaziri', 'आज की हाज़िरी', "Today's attendance")} · {fmtDate(now)}
      </div>
      {barbersOf(db).map((b) => {
        const m = month.find((x) => x.barber.id === b.id);
        const att = b.attendance[today] ?? 'P';
        const monthDays = Object.entries(b.attendance).filter(([k]) => k.slice(0, 7) === today.slice(0, 7));
        const present = monthDays.filter(([, v]) => v === 'P').length + monthDays.filter(([, v]) => v === 'H').length / 2;
        return (
          <div key={b.id} className="card" style={{ opacity: b.active ? 1 : 0.55 }}>
            <div className="row">
              <Avatar name={b.name} photo={b.photo} color={b.color} size={52} />
              <div className="grow">
                <div className="bold" style={{ fontSize: 17 }}>{b.name}</div>
                <div className="small muted">
                  {b.commission}% {tr('commission', 'कमीशन', 'commission')} · {b.serviceIds.length} services
                </div>
                <div className="small">
                  {tr('Is mahine', 'इस महीने', 'This month')}: <b>{rupee(m?.revenue ?? 0)}</b> · <span className="good">{rupee(m?.commission ?? 0)}</span>
                </div>
              </div>
            </div>
            <Seg<'P' | 'A' | 'H'>
              value={att}
              onChange={(v) => setAtt(b.id, v)}
              options={[
                ['P', tr('Haazir', 'हाज़िर', 'Present')],
                ['H', tr('Aadha din', 'आधा दिन', 'Half day')],
                ['A', tr('Chhutti', 'छुट्टी', 'Absent')],
              ]}
            />
            <div className="tiny faint">
              {tr('Is mahine haazir', 'इस महीने हाज़िर', 'Present this month')}: {present} / {monthDays.length} {tr('din', 'दिन', 'days')}
            </div>
            <div className="row">
              <button className="btn sm" onClick={() => setEdit({ ...b, serviceIds: [...b.serviceIds], attendance: { ...b.attendance } })}>
                {tr('Badlo', 'बदलें', 'Edit')}
              </button>
              {b.email ? <span className="small muted">{b.email}</span> : <span className="small warn">{tr('', 'Gmail नहीं जोड़ा, इसलिए लॉगिन नहीं कर पाएँगे', 'No Gmail added, so they can’t log in')}</span>}
            </div>
          </div>
        );
      })}
      <BarberSheet value={edit} onClose={() => setEdit(null)} />
    </Page>
  );
}

function BarberSheet({ value, onClose }: { value: Barber | null; onClose: () => void }) {
  const db = useDB();
  const [x, setX] = useState<Barber | null>(value);
  const [last, setLast] = useState<Barber | null>(value);
  if (value !== last) {
    setLast(value);
    setX(value);
  }
  if (!x) return null;
  const services = servicesOf(db);
  return (
    <Sheet open={!!value} title={x.id ? tr('Barber badlo', 'बार्बर बदलें', 'Edit barber') : tr('Naya barber', 'नया बार्बर', 'New barber')} onClose={onClose}>
      <div className="row">
        <Avatar name={x.name || '?'} photo={x.photo} color={x.color} size={64} />
        <label className="btn sm soft">
          <Camera size={16} /> {tr('Photo', 'फ़ोटो', 'Photo')}
          <input
            type="file"
            accept="image/*"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setX({ ...x, photo: await resizeImage(f, 200) });
            }}
          />
        </label>
      </div>
      <Field label={tr('Naam', 'नाम', 'Name')}>
        <input className="input" value={x.name} onChange={(e) => setX({ ...x, name: e.target.value })} />
      </Field>
      <Field
        label={tr('', 'Gmail (लॉगिन के लिए)', 'Gmail (for login)')}
        hint={tr('', 'बार्बर इसी Gmail से "Google से जारी रखें" दबाकर लॉगिन करेगा और सिर्फ़ अपनी बुकिंग और कमाई देखेगा', 'The barber taps "Continue with Google" with this Gmail and sees only their own bookings and earnings')}
      >
        <input className="input" type="email" inputMode="email" autoCapitalize="none" placeholder="name@gmail.com" value={x.email ?? ''} onChange={(e) => setX({ ...x, email: e.target.value.trim().toLowerCase() })} />
      </Field>
      <Field label={tr('', 'मोबाइल नंबर (वैकल्पिक)', 'Mobile number (optional)')}>
        <div className="input-prefix">
          <b>+91</b>
          <input className="input" inputMode="numeric" maxLength={10} value={x.phone} onChange={(e) => setX({ ...x, phone: e.target.value.replace(/\D/g, '') })} />
        </div>
      </Field>
      <Field label={tr('Commission %', 'कमीशन %', 'Commission %')}>
        <input className="input" inputMode="numeric" value={x.commission} onChange={(e) => setX({ ...x, commission: Math.min(100, Number(e.target.value.replace(/\D/g, '')) || 0) })} />
      </Field>
      <div className="small bold muted">{tr('Kaun si services karte hain', 'कौन सी सर्विस करते हैं', 'Services they do')}</div>
      <div className="chips wrap">
        {services.map((s) => {
          const on = x.serviceIds.includes(s.id);
          return (
            <button key={s.id} className={`chip${on ? ' on' : ''}`} style={{ minHeight: 34, fontSize: 13.5 }} onClick={() => setX({ ...x, serviceIds: on ? x.serviceIds.filter((i) => i !== s.id) : [...x.serviceIds, s.id] })}>
              {s.name}
            </button>
          );
        })}
      </div>
      <ToggleRow title={tr('Kaam par hain', 'काम पर हैं', 'Active')} on={x.active} onChange={(v) => setX({ ...x, active: v })} />
      <button
        className="btn primary lg block"
        disabled={!x.name.trim() || (!!x.phone && !/^[6-9]\d{9}$/.test(x.phone)) || (!!x.email && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(x.email)) || barbersOf(db).some((b) => b.id !== x.id && !!x.email && b.email === x.email)}
        onClick={() => {
          mutate((d) => {
            if (!x.id) d.barbers.push({ ...x, id: uid('brb'), name: x.name.trim() });
            else {
              const i = d.barbers.findIndex((y) => y.id === x.id);
              if (i >= 0) d.barbers[i] = { ...x, name: x.name.trim() };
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
              const b = d.barbers.find((y) => y.id === x.id);
              if (b) b.active = false;
            });
            onClose();
            toast(tr('Barber band kar diya (purane bills safe hain)', 'बार्बर बंद कर दिया (पुराने बिल सुरक्षित हैं)', 'Barber deactivated (old bills kept)'));
          }}
        >
          <Trash2 size={18} /> {tr('Hatao', 'हटाएँ', 'Remove')}
        </button>
      )}
    </Sheet>
  );
}
