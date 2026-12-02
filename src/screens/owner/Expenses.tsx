import { useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { useDB, mutate } from '../../lib/store';
import { useNow } from '../../lib/hooks';
import { tr } from '../../lib/i18n';
import { addDays, addMonths, dayKey, endOfDay, fmtDate, monthName, rupee, startOfMonth } from '../../lib/format';
import { expensesBetween, monthProfit } from '../../lib/analytics';
import { salonOf } from '../../lib/selectors';
import { Field, Page, Sheet, toast } from '../../components/ui';
import { uid } from '../../lib/util';
import type { Expense } from '../../lib/types';

const CATS: Expense['category'][] = ['rent', 'salary', 'products', 'electricity', 'other'];
const CAT_LABEL = (c: Expense['category']) =>
  ({
    rent: tr('Kiraya', 'किराया', 'Rent'),
    salary: tr('Salary', 'सैलरी', 'Salaries'),
    products: tr('Saman (products)', 'सामान', 'Products'),
    electricity: tr('Bijli', 'बिजली', 'Electricity'),
    other: tr('Aur', 'अन्य', 'Other'),
  })[c];
const CAT_EMOJI: Record<Expense['category'], string> = { rent: '🏠', salary: '👥', products: '🧴', electricity: '💡', other: '📦' };

export default function OwnerExpenses() {
  const db = useDB();
  const now = useNow();
  const s = salonOf(db);
  const [month, setMonth] = useState(startOfMonth(now));
  const [open, setOpen] = useState(false);
  const [cat, setCat] = useState<Expense['category']>('products');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(dayKey(now));
  const [note, setNote] = useState('');
  const to = endOfDay(addDays(addMonths(month, 1), -1));
  const ex = expensesBetween(db, month, to);
  const isThisMonth = month.getTime() === startOfMonth(now).getTime();
  const profit = isThisMonth ? monthProfit(db, now) : null;

  return (
    <Page
      title={tr('Kharche', 'ख़र्चे', 'Expenses')}
      sub={s.name}
      backTo="/o/more"
      actions={
        <button className="btn sm primary" onClick={() => setOpen(true)}>
          <Plus size={16} /> {tr('Jodo', 'जोड़ें', 'Add')}
        </button>
      }
    >
      <div className="row between">
        <button className="icon-btn" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}>
          <ChevronLeft />
        </button>
        <div className="big">
          {monthName(month.getMonth())} {month.getFullYear()}
        </div>
        <button className="icon-btn" aria-label="Next month" disabled={isThisMonth} onClick={() => setMonth(addMonths(month, 1))}>
          <ChevronRight />
        </button>
      </div>
      <div className="card brand">
        <div className="small muted">{tr('Is mahine ka kul kharcha', 'इस महीने का कुल ख़र्च', 'Total this month')}</div>
        <div className="huge num">{rupee(ex.total)}</div>
        {profit && (
          <div className="small muted">
            {tr('Munafa (commission ke baad)', 'मुनाफ़ा (कमीशन के बाद)', 'Profit (after commission)')}: <b>{rupee(profit.profit)}</b>
          </div>
        )}
      </div>
      <div className="grid2">
        {CATS.map((c) => (
          <div key={c} className="stat">
            <span className="label">
              {CAT_EMOJI[c]} {CAT_LABEL(c)}
            </span>
            <span className="value" style={{ fontSize: 18 }}>{rupee(ex.byCategory[c] ?? 0)}</span>
          </div>
        ))}
      </div>
      <div className="list">
        {ex.rows.length === 0 && <div className="empty">{tr('Koi kharcha nahi', 'कोई ख़र्च नहीं', 'No expenses')}</div>}
        {ex.rows
          .slice()
          .sort((a, b) => b.date.localeCompare(a.date))
          .map((e) => (
            <div key={e.id} className="list-row">
              <div className="ico">{CAT_EMOJI[e.category]}</div>
              <div className="grow">
                <div className="title">{CAT_LABEL(e.category)}</div>
                <div className="sub">
                  {fmtDate(e.date)}
                  {e.note ? ` · ${e.note}` : ''}
                </div>
              </div>
              <span className="bold num">{rupee(e.amount)}</span>
              <button className="icon-btn" aria-label="Delete" onClick={() => mutate((d) => (d.expenses = d.expenses.filter((x) => x.id !== e.id)))}>
                <Trash2 size={18} />
              </button>
            </div>
          ))}
      </div>

      <Sheet open={open} title={tr('Kharcha jodo', 'ख़र्च जोड़ें', 'Add expense')} onClose={() => setOpen(false)}>
        <div className="chips wrap">
          {CATS.map((c) => (
            <button key={c} className={`chip${cat === c ? ' on' : ''}`} onClick={() => setCat(c)}>
              {CAT_EMOJI[c]} {CAT_LABEL(c)}
            </button>
          ))}
        </div>
        <Field label={tr('Rakam', 'राशि', 'Amount')}>
          <div className="input-prefix">
            <b>₹</b>
            <input className="input big" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} autoFocus />
          </div>
        </Field>
        <Field label={tr('Tareekh', 'तारीख़', 'Date')}>
          <input className="input" type="date" value={date} max={dayKey(now)} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label={tr('Note', 'नोट', 'Note')}>
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <button
          className="btn primary lg block"
          disabled={!Number(amount)}
          onClick={() => {
            mutate((d) => d.expenses.push({ id: uid('exp'), salonId: d.salonId, date, category: cat, amount: Number(amount), note: note.trim() }));
            setOpen(false);
            setAmount('');
            setNote('');
            toast(tr('Kharcha jud gaya', 'ख़र्च जुड़ गया', 'Expense added'));
          }}
        >
          {tr('Save karo', 'सेव करें', 'Save')}
        </button>
      </Sheet>
    </Page>
  );
}
