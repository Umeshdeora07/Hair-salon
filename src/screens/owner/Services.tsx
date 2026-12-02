import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useDB, mutate } from '../../lib/store';
import { tr } from '../../lib/i18n';
import { rupee } from '../../lib/format';
import { combosOf, salonOf, serviceMap, servicesOf } from '../../lib/selectors';
import { CATEGORIES } from '../../lib/defaults';
import { Badge, Field, Page, Seg, Sheet, Toggle, ToggleRow, toast } from '../../components/ui';
import { sum, uid } from '../../lib/util';
import type { Combo, Gender, Service } from '../../lib/types';

const blankService = (salonId: string): Service => ({
  id: '',
  salonId,
  name: '',
  category: 'Hair',
  price: 0,
  minutes: 30,
  gender: 'U',
  active: true,
  returnDays: 0,
  isAddon: false,
  emoji: '✂️',
});

export default function OwnerServices() {
  const db = useDB();
  const s = salonOf(db);
  const [tab, setTab] = useState<'services' | 'combos'>('services');
  const [edit, setEdit] = useState<Service | null>(null);
  const [cEdit, setCEdit] = useState<Combo | null>(null);
  const svc = serviceMap(db);
  const all = servicesOf(db);

  const saveService = (x: Service) => {
    mutate((d) => {
      if (!x.id) d.services.push({ ...x, id: uid('svc') });
      else {
        const i = d.services.findIndex((y) => y.id === x.id);
        if (i >= 0) d.services[i] = x;
      }
    });
    setEdit(null);
    toast(tr('Save ho gaya', 'सेव हो गया', 'Saved'));
  };

  const saveCombo = (x: Combo) => {
    mutate((d) => {
      if (!x.id) d.combos.push({ ...x, id: uid('cmb') });
      else {
        const i = d.combos.findIndex((y) => y.id === x.id);
        if (i >= 0) d.combos[i] = x;
      }
    });
    setCEdit(null);
    toast(tr('Save ho gaya', 'सेव हो गया', 'Saved'));
  };

  return (
    <Page
      title={tr('Services aur rate', 'सर्विस और रेट', 'Services & prices')}
      sub={`${all.length} services · ${s.name}`}
      actions={
        <button className="btn sm primary" onClick={() => (tab === 'services' ? setEdit(blankService(s.id)) : setCEdit({ id: '', salonId: s.id, name: '', serviceIds: [], price: 0, active: true }))}>
          <Plus size={16} /> {tr('Naya', 'नया', 'New')}
        </button>
      }
    >
      <Seg
        value={tab}
        onChange={setTab}
        options={[
          ['services', tr('Services', 'सर्विस', 'Services')],
          ['combos', tr('Combos', 'कॉम्बो', 'Combos')],
        ]}
      />

      {tab === 'services' &&
        [...CATEGORIES, ...new Set(all.map((x) => x.category).filter((c) => !CATEGORIES.includes(c)))].map((cat) => {
          const rows = all.filter((x) => x.category === cat);
          if (!rows.length) return null;
          return (
            <div key={cat} className="col" style={{ gap: 8 }}>
              <div className="section-title">{cat}</div>
              <div className="list">
                {rows.map((x) => (
                  <div key={x.id} className="list-row" style={{ opacity: x.active ? 1 : 0.5 }}>
                    <button className="row grow" style={{ border: 0, background: 'none', padding: 0, textAlign: 'left' }} onClick={() => setEdit({ ...x })}>
                      <div className="emoji" style={{ width: 40, height: 40, fontSize: 20 }} aria-hidden>
                        {x.emoji}
                      </div>
                      <div className="grow">
                        <div className="title">{x.name}</div>
                        <div className="sub">
                          <b className="num" style={{ color: 'var(--ink)' }}>{rupee(x.price)}</b> · {x.minutes} min · {x.gender === 'M' ? 'Men' : x.gender === 'F' ? 'Women' : 'Both'}
                          {x.returnDays > 0 && ` · ${x.returnDays} ${tr('din baad', 'दिन बाद', 'days return')}`}
                        </div>
                        {x.isAddon && <Badge tone="brand">add-on</Badge>}
                      </div>
                    </button>
                    <Toggle
                      on={x.active}
                      label={x.name}
                      onChange={(v) =>
                        mutate((d) => {
                          const y = d.services.find((z) => z.id === x.id);
                          if (y) y.active = v;
                        })
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          );
        })}

      {tab === 'combos' && (
        <div className="list">
          {combosOf(db).map((cb) => {
            const list = sum(cb.serviceIds, (id) => svc.get(id)?.price ?? 0);
            return (
              <div key={cb.id} className="list-row" style={{ opacity: cb.active ? 1 : 0.5 }}>
                <button className="grow" style={{ border: 0, background: 'none', padding: 0, textAlign: 'left' }} onClick={() => setCEdit({ ...cb, serviceIds: [...cb.serviceIds] })}>
                  <div className="title">{cb.name}</div>
                  <div className="sub">
                    <b className="num" style={{ color: 'var(--ink)' }}>{rupee(cb.price)}</b> <s>{rupee(list)}</s> · <span className="good">{tr('bachat', 'बचत', 'save')} {rupee(list - cb.price)}</span>
                  </div>
                </button>
                <Toggle
                  on={cb.active}
                  label={cb.name}
                  onChange={(v) =>
                    mutate((d) => {
                      const y = d.combos.find((z) => z.id === cb.id);
                      if (y) y.active = v;
                    })
                  }
                />
              </div>
            );
          })}
        </div>
      )}

      <ServiceSheet value={edit} onClose={() => setEdit(null)} onSave={saveService} />
      <ComboSheet value={cEdit} services={all} onClose={() => setCEdit(null)} onSave={saveCombo} />
    </Page>
  );
}

function ServiceSheet({ value, onClose, onSave }: { value: Service | null; onClose: () => void; onSave: (s: Service) => void }) {
  const [x, setX] = useState<Service | null>(value);
  const [last, setLast] = useState<Service | null>(value);
  if (value !== last) {
    setLast(value);
    setX(value);
  }
  if (!x) return null;
  const set = <K extends keyof Service>(k: K, v: Service[K]) => setX({ ...x, [k]: v });
  return (
    <Sheet open={!!value} title={x.id ? tr('Service badlo', 'सर्विस बदलें', 'Edit service') : tr('Nayi service', 'नई सर्विस', 'New service')} onClose={onClose}>
      <div className="row">
        <Field label="Emoji">
          <input className="input center" style={{ width: 70, fontSize: 24 }} value={x.emoji} onChange={(e) => set('emoji', e.target.value)} />
        </Field>
        <div className="grow">
          <Field label={tr('Naam', 'नाम', 'Name')}>
            <input className="input" value={x.name} onChange={(e) => set('name', e.target.value)} />
          </Field>
        </div>
      </div>
      <Field label={tr('Category', 'कैटेगरी', 'Category')}>
        <select className="input" value={x.category} onChange={(e) => set('category', e.target.value)}>
          {CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </Field>
      <div className="grid2">
        <Field label={tr('Rate (₹)', 'रेट (₹)', 'Price (₹)')}>
          <input className="input" inputMode="numeric" value={x.price || ''} onChange={(e) => set('price', Number(e.target.value.replace(/\D/g, '')) || 0)} />
        </Field>
        <Field label={tr('Time (min)', 'समय (मिनट)', 'Time (min)')}>
          <input className="input" inputMode="numeric" value={x.minutes || ''} onChange={(e) => set('minutes', Number(e.target.value.replace(/\D/g, '')) || 0)} />
        </Field>
      </div>
      <Seg<Gender>
        value={x.gender}
        onChange={(v) => set('gender', v)}
        options={[
          ['M', 'Men'],
          ['F', 'Women'],
          ['U', 'Both'],
        ]}
      />
      <Field label={tr('Kitne din baad wapas aaye? (reminder)', 'कितने दिन बाद वापस आए? (रिमाइंडर)', 'Come back after how many days? (reminder)')} hint={tr('0 = reminder nahi', '0 = रिमाइंडर नहीं', '0 = no reminder')}>
        <input className="input" inputMode="numeric" value={x.returnDays} onChange={(e) => set('returnDays', Number(e.target.value.replace(/\D/g, '')) || 0)} />
      </Field>
      <ToggleRow title={tr('Add-on ki tarah dikhao', 'ऐड-ऑन की तरह दिखाएँ', 'Show as add-on')} sub={tr('Booking aur billing par "+ Add" card', 'बुकिंग और बिलिंग पर "+ Add" कार्ड', '"+ Add" card at booking and billing')} on={x.isAddon} onChange={(v) => set('isAddon', v)} />
      <ToggleRow title={tr('Chalu hai', 'चालू है', 'Active')} on={x.active} onChange={(v) => set('active', v)} />
      <button className="btn primary lg block" disabled={!x.name.trim() || x.price <= 0} onClick={() => onSave({ ...x, name: x.name.trim() })}>
        {tr('Save karo', 'सेव करें', 'Save')}
      </button>
      {x.id && (
        <button
          className="btn danger block"
          onClick={() => {
            mutate((d) => {
              d.services = d.services.filter((y) => y.id !== x.id);
              d.combos = d.combos.filter((cb) => !cb.serviceIds.includes(x.id));
            });
            onClose();
            toast(tr('Delete ho gayi', 'डिलीट हो गई', 'Deleted'));
          }}
        >
          <Trash2 size={18} /> {tr('Delete karo', 'डिलीट करें', 'Delete')}
        </button>
      )}
    </Sheet>
  );
}

function ComboSheet({ value, services, onClose, onSave }: { value: Combo | null; services: Service[]; onClose: () => void; onSave: (c: Combo) => void }) {
  const [x, setX] = useState<Combo | null>(value);
  const [last, setLast] = useState<Combo | null>(value);
  if (value !== last) {
    setLast(value);
    setX(value);
  }
  if (!x) return null;
  const list = sum(x.serviceIds, (id) => services.find((s) => s.id === id)?.price ?? 0);
  return (
    <Sheet open={!!value} title={x.id ? tr('Combo badlo', 'कॉम्बो बदलें', 'Edit combo') : tr('Naya combo', 'नया कॉम्बो', 'New combo')} onClose={onClose}>
      <div className="small bold muted">{tr('Services chuno', 'सर्विस चुनें', 'Pick services')}</div>
      <div className="chips wrap">
        {services
          .filter((s) => s.active)
          .map((s) => {
            const on = x.serviceIds.includes(s.id);
            return (
              <button
                key={s.id}
                className={`chip${on ? ' on' : ''}`}
                onClick={() => {
                  const ids = on ? x.serviceIds.filter((i) => i !== s.id) : [...x.serviceIds, s.id];
                  const autoName = ids.map((i) => services.find((y) => y.id === i)?.name).join(' + ');
                  setX({ ...x, serviceIds: ids, name: !x.name || x.name === x.serviceIds.map((i) => services.find((y) => y.id === i)?.name).join(' + ') ? autoName : x.name });
                }}
              >
                {s.name}
              </button>
            );
          })}
      </div>
      <Field label={tr('Naam', 'नाम', 'Name')}>
        <input className="input" value={x.name} onChange={(e) => setX({ ...x, name: e.target.value })} />
      </Field>
      <Field label={tr('Combo rate (₹)', 'कॉम्बो रेट (₹)', 'Combo price (₹)')} hint={`${tr('Alag alag', 'अलग-अलग', 'Separately')}: ${rupee(list)}${x.price && x.price < list ? ` · ${tr('bachat', 'बचत', 'save')} ${rupee(list - x.price)}` : ''}`}>
        <input className="input" inputMode="numeric" value={x.price || ''} onChange={(e) => setX({ ...x, price: Number(e.target.value.replace(/\D/g, '')) || 0 })} />
      </Field>
      <button className="btn primary lg block" disabled={x.serviceIds.length < 2 || !x.price || !x.name.trim()} onClick={() => onSave(x)}>
        {tr('Save karo', 'सेव करें', 'Save')}
      </button>
      {x.id && (
        <button
          className="btn danger block"
          onClick={() => {
            mutate((d) => {
              d.combos = d.combos.filter((y) => y.id !== x.id);
            });
            onClose();
          }}
        >
          <Trash2 size={18} /> {tr('Delete karo', 'डिलीट करें', 'Delete')}
        </button>
      )}
    </Sheet>
  );
}
