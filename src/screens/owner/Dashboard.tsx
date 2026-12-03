import { useMemo, useState, type ReactNode } from 'react';
import { BellRing, Download, FileText, Gift, Receipt, Send, Sheet as SheetIcon, TrendingUp, UserPlus, Users, Wallet } from 'lucide-react';
import { useDB, mutate } from '../../lib/store';
import { useNow } from '../../lib/hooks';
import { go, isEmbedded } from '../../lib/router';
import { tr } from '../../lib/i18n';
import { addDays, addMonths, dayKey, endOfDay, fmtDate, fmtHour, fromDayKey, num, rupee, startOfDay, startOfMonth, weekdayName } from '../../lib/format';
import {
  addonIncome,
  barberStats,
  billsBetween,
  billsCsv,
  busyHours,
  customerSegments,
  dailySeries,
  earningsCards,
  monthProfit,
  paymentSplit,
  quietestWindow,
  referralStats,
  topServices,
  walletStats,
} from '../../lib/analytics';
import { barbersOf, salonOf, serviceMap } from '../../lib/selectors';
import { closingSummaryText, sendClosingSummary } from '../../lib/actions';
import { Avatar, Delta, Page, SalonLogo, Sheet, toast } from '../../components/ui';
import { downloadFile, tint, waLink } from '../../lib/util';
import type { PayMode } from '../../lib/types';

type Preset = 'today' | '7d' | '30d' | 'month' | 'lastmonth' | '3m' | 'custom';

const PAY_COLORS: Record<PayMode, string> = { upi: 'var(--s1)', cash: 'var(--s2)', card: 'var(--s3)', wallet: 'var(--s4)' };
const PAY_ORDER: PayMode[] = ['upi', 'cash', 'card', 'wallet'];
const PAY_LABEL: Record<PayMode, string> = { upi: 'UPI', cash: 'Cash', card: 'Card', wallet: 'Wallet' };

export default function OwnerDashboard() {
  const db = useDB();
  const now = useNow();
  const s = salonOf(db);
  const [preset, setPreset] = useState<Preset>('30d');
  const [cFrom, setCFrom] = useState(dayKey(addDays(now, -30)));
  const [cTo, setCTo] = useState(dayKey(now));
  const [dlOpen, setDlOpen] = useState(false);
  const [selDay, setSelDay] = useState<number | null>(null);
  const [selCell, setSelCell] = useState<[number, number] | null>(null);

  const range = useMemo(() => {
    switch (preset) {
      case 'today':
        return { from: startOfDay(now), to: now };
      case '7d':
        return { from: startOfDay(addDays(now, -6)), to: now };
      case '30d':
        return { from: startOfDay(addDays(now, -29)), to: now };
      case 'lastmonth': {
        const from = startOfMonth(addMonths(now, -1));
        return { from, to: endOfDay(addDays(startOfMonth(now), -1)) };
      }
      case '3m':
        return { from: startOfDay(addDays(now, -90)), to: now };
      case 'custom':
        return { from: fromDayKey(cFrom), to: endOfDay(fromDayKey(cTo)) };
      default:
        return { from: startOfMonth(now), to: now };
    }
  }, [preset, cFrom, cTo, now]);

  const cards = earningsCards(db, now);
  const todayBills = billsBetween(db, startOfDay(now), now);
  const bills = billsBetween(db, range.from, range.to);
  const revenue = bills.reduce((a, b) => a + b.total, 0);
  const split = paymentSplit(bills);
  const splitTotal = PAY_ORDER.reduce((a, m) => a + split[m], 0) || 1;
  const svc = serviceMap(db);
  const top = topServices(bills, svc, 5);
  const topMax = Math.max(1, ...top.map((t) => t.count));
  const barbers = barberStats(bills, barbersOf(db));
  const seg = customerSegments(db, range.from, range.to, now);
  const wallet = walletStats(db, range.from, range.to);
  const refs = referralStats(db, range.from, range.to);
  const profit = monthProfit(db, now);
  const lastProfit = monthProfit(db, endOfDay(addDays(startOfMonth(now), -1)), startOfMonth(addMonths(now, -1)));
  const bh = busyHours(db, bills);
  const quiet = quietestWindow(bh);
  const series = dailySeries(db, range.from, range.to);
  const seriesMax = Math.max(1, ...series.map((x) => x.total));
  const summary = closingSummaryText(db, now);

  const presets: [Preset, string][] = [
    ['today', tr('Aaj', 'आज', 'Today')],
    ['7d', tr('7 din', '7 दिन', '7 days')],
    ['30d', tr('30 din', '30 दिन', '30 days')],
    ['month', tr('Is mahine', 'इस महीने', 'This month')],
    ['lastmonth', tr('Pichhla mahina', 'पिछला महीना', 'Last month')],
    ['3m', tr('3 mahine', '3 महीने', '3 months')],
    ['custom', tr('Tareekh chuno', 'तारीख़ चुनें', 'Custom')],
  ];

  return (
    <Page
      wide
      title={tr('Dashboard', 'डैशबोर्ड', 'Dashboard')}
      hero={
        <>
          <div className="hero-top">
            <SalonLogo salon={s} size={44} />
            <div className="grow">
              <div className="hero-title">{s.name}</div>
              <div className="hero-sub">{fmtDate(now, true)}</div>
            </div>
            {!isEmbedded && (
              <button className="icon-btn" aria-label="Download" onClick={() => setDlOpen(true)}>
                <Download size={22} />
              </button>
            )}
          </div>
          <div className="hero-label">{tr('', 'आज की कमाई', "Today's earnings")}</div>
          <div className="hero-amount">{rupee(cards.today.value)}</div>
          <div className="hero-meta">
            <span>
              {todayBills.length} {tr('', 'बिल', 'bills')} · {new Set(todayBills.map((b) => b.customerId)).size} {tr('', 'ग्राहक', 'customers')}
            </span>
            {cards.today.pct !== null && (
              <span className="hero-pill">
                {cards.today.pct >= 0 ? '▲' : '▼'} {Math.abs(cards.today.pct).toFixed(0)}% {tr('', 'कल से', 'vs yesterday')}
              </span>
            )}
          </div>
        </>
      }
    >
      <div className="quick full">
        <button onClick={() => go('/o/billing')}>
          <span className="qi">
            <Receipt size={24} />
          </span>
          {tr('', 'नया बिल', 'New bill')}
        </button>
        <button onClick={() => go('/o/billing?tab=queue')}>
          <span className="qi green">
            <UserPlus size={24} />
          </span>
          {tr('', 'वॉक-इन', 'Walk-in')}
        </button>
        <button onClick={() => go('/o/customers')}>
          <span className="qi saffron">
            <Users size={24} />
          </span>
          {tr('', 'ग्राहक', 'Customers')}
        </button>
        <button onClick={() => go('/o/reminders')}>
          <span className="qi pink">
            <BellRing size={24} />
          </span>
          {tr('', 'रिमाइंडर', 'Reminders')}
        </button>
      </div>

      <div className="grid2">
        <div className="stat">
          <span className="label">{tr('Is mahine', 'इस महीने', 'This month')}</span>
          <span className="value">{rupee(cards.month.value)}</span>
          <Delta pct={cards.month.pct} />
        </div>
        <div className="stat">
          <span className="label">{tr('Is saal', 'इस साल', 'This year')}</span>
          <span className="value">{rupee(cards.year.value)}</span>
          <Delta pct={cards.year.pct} />
        </div>
      </div>

      <div className="card goodbox">
        <div className="small bold">{tr('Aaj band karte waqt WhatsApp summary', 'आज बंद करते समय व्हाट्सऐप सारांश', 'Closing-time WhatsApp summary')}</div>
        <div className="bold" style={{ fontSize: 17 }}>{summary}</div>
        <a
          className="btn wa sm"
          style={{ alignSelf: 'flex-start' }}
          href={waLink(s.ownerWhatsApp, summary)}
          target="_blank"
          rel="noreferrer"
          onClick={() => {
            mutate((d) => {
              const m = sendClosingSummary(d, new Date());
              m.status = 'sent';
            });
          }}
        >
          <Send size={16} /> {tr('Mujhe WhatsApp karo', 'मुझे व्हाट्सऐप करें', 'Send to my WhatsApp')}
        </a>
      </div>

      {/* filters: one row above the charts */}
      <div className="tiny faint full" style={{ marginTop: -6 }}>
        {tr('% badlav: pichhle din / mahine / saal ke isi samay tak se', '% बदलाव: पिछले महीने / साल के इसी समय तक से', '% change vs the same point of last month / year')}
      </div>

      <div className="chips no-print full">
        {presets.map(([p, label]) => (
          <button key={p} className={`chip${preset === p ? ' on' : ''}`} onClick={() => setPreset(p)}>
            {label}
          </button>
        ))}
      </div>
      {preset === 'custom' && (
        <div className="grid2 no-print full">
          <input className="input" type="date" value={cFrom} max={cTo} onChange={(e) => setCFrom(e.target.value)} />
          <input className="input" type="date" value={cTo} min={cFrom} max={dayKey(now)} onChange={(e) => setCTo(e.target.value)} />
        </div>
      )}
      <div className="small muted full" style={{ marginTop: -6 }}>
        {fmtDate(range.from, true)} – {fmtDate(range.to, true)}
      </div>

      <div className="grid2 full">
        <div className="stat">
          <span className="label">{tr('Kamai', 'कमाई', 'Earnings')}</span>
          <span className="value">{rupee(revenue)}</span>
        </div>
        <div className="stat">
          <span className="label">{tr('Bills', 'बिल', 'Bills')}</span>
          <span className="value">{num(bills.length)}</span>
        </div>
        <div className="stat">
          <span className="label">{tr('Average bill', 'औसत बिल', 'Average bill')}</span>
          <span className="value">{rupee(bills.length ? revenue / bills.length : 0)}</span>
        </div>
        <div className="stat">
          <span className="label">{tr('Add-ons se kamai', 'ऐड-ऑन से कमाई', 'Add-on income')}</span>
          <span className="value">{rupee(addonIncome(bills))}</span>
        </div>
      </div>

      {series.length > 1 && (
        <div className="card full">
          <div className="card-head">
            <h3>{tr('Roz ki kamai', 'रोज़ की कमाई', 'Daily earnings')}</h3>
            {selDay !== null && series[selDay] && (
              <span className="tip">
                {fmtDate(series[selDay].day)}: {rupee(series[selDay].total)}
              </span>
            )}
          </div>
          <div className="bars" role="img" aria-label={tr('Roz ki kamai ka chart', 'रोज़ की कमाई का चार्ट', 'Daily earnings chart')}>
            {series.map((x, i) => (
              <button
                key={i}
                className={selDay === i ? 'sel' : selDay !== null ? 'dim' : ''}
                title={`${fmtDate(x.day)}: ${rupee(x.total)}`}
                onClick={() => setSelDay(selDay === i ? null : i)}
                onMouseEnter={() => setSelDay(i)}
              >
                <span style={{ height: `${(x.total / seriesMax) * 100}%` }} />
              </button>
            ))}
          </div>
          <div className="row between tiny faint">
            <span>{fmtDate(series[0].day)}</span>
            <span>
              {tr('Sabse zyada', 'सबसे ज़्यादा', 'Max')} {rupee(seriesMax)}
            </span>
            <span>{fmtDate(series[series.length - 1].day)}</span>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-head">
          <h3>{tr('Payment kaise aaya', 'भुगतान कैसे आया', 'Payment split')}</h3>
        </div>
        <div className="stackbar" role="img" aria-label="Payment split">
          {PAY_ORDER.filter((m) => split[m] > 0).map((m) => (
            <div key={m} style={{ flex: split[m], background: PAY_COLORS[m] }} title={`${PAY_LABEL[m]} ${rupee(split[m])}`} />
          ))}
        </div>
        <div className="legend">
          {PAY_ORDER.map((m) => (
            <div key={m} className="key">
              <span className="sw" style={{ background: PAY_COLORS[m] }} />
              <span className="grow">{PAY_LABEL[m]}</span>
              <span className="bold num">{rupee(split[m])}</span>
              <span className="tiny faint num">{Math.round((split[m] / splitTotal) * 100)}%</span>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h3>{tr('Top 5 services', 'टॉप 5 सर्विस', 'Top 5 services')}</h3>
        </div>
        {top.length === 0 && <div className="small faint">{tr('Is range mein koi bill nahi', 'इस अवधि में कोई बिल नहीं', 'No bills in this range')}</div>}
        {top.map((t) => (
          <div key={t.id} className="hbar">
            <div className="row between small">
              <span>
                {t.emoji} {t.name}
              </span>
              <span className="num">
                <b>{t.count}</b> <span className="faint">· {rupee(t.revenue)}</span>
              </span>
            </div>
            <div className="track">
              <div className="fill" style={{ width: `${(t.count / topMax) * 100}%` }} />
            </div>
          </div>
        ))}
      </div>

      <div className="card">
        <div className="card-head">
          <h3>{tr('Barbers ki kamai', 'बार्बर की कमाई', 'Barber earnings')}</h3>
        </div>
        {barbers.map((b) => (
          <div key={b.barber.id} className="row">
            <Avatar name={b.barber.name} photo={b.barber.photo} color={b.barber.color} size={38} />
            <div className="grow">
              <div className="bold">{b.barber.name}</div>
              <div className="tiny muted">
                {b.bills} bills · {b.barber.commission}% {tr('commission', 'कमीशन', 'commission')}
              </div>
            </div>
            <div className="right">
              <div className="bold num">{rupee(b.revenue)}</div>
              <div className="tiny good num">
                {tr('Commission', 'कमीशन', 'Commission')} {rupee(b.commission)}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="card">
        <div className="card-head">
          <h3>{tr('Customers', 'ग्राहक', 'Customers')}</h3>
        </div>
        <div className="grid2">
          <div className="stat">
            <span className="label">{tr('Naye', 'नए', 'New')}</span>
            <span className="value">{seg.newCount}</span>
          </div>
          <div className="stat">
            <span className="label">{tr('Repeat', 'दोबारा आए', 'Repeat')}</span>
            <span className="value">{seg.repeatCount}</span>
          </div>
          <button className="stat tap" style={{ textAlign: 'left' }} onClick={() => go('/o/customers?filter=due')}>
            <span className="label">{tr('Is hafte due', 'इस हफ़्ते ड्यू', 'Due this week')}</span>
            <span className="value">{seg.dueThisWeek.length}</span>
            <span className="tiny" style={{ color: 'var(--brand)' }}>{tr('Dekho →', 'देखें →', 'View →')}</span>
          </button>
          <button className="stat tap" style={{ textAlign: 'left' }} onClick={() => go('/o/customers?filter=lost60')}>
            <span className="label">{tr('60+ din se nahi aaye', '60+ दिन से नहीं आए', 'Not seen 60+ days')}</span>
            <span className="value bad">{seg.notSeen60.length}</span>
            <span className="tiny" style={{ color: 'var(--brand)' }}>{tr('Wapas bulao →', 'वापस बुलाएँ →', 'Win back →')}</span>
          </button>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h3 className="row" style={{ gap: 6 }}>
            <Wallet size={18} /> {tr('Wallet', 'वॉलेट', 'Wallet')}
          </h3>
          <span className="tiny faint">{wallet.holders} {tr('customers ke paas balance', 'ग्राहकों के पास बैलेंस', 'customers hold a balance')}</span>
        </div>
        <div className="grid3">
          <div>
            <div className="tiny muted">{tr('Jama hua (top-up)', 'जमा हुआ (टॉप-अप)', 'Added (top-ups)')}</div>
            <div className="bold num">{rupee(wallet.added)}</div>
          </div>
          <div>
            <div className="tiny muted">{tr('Use hua', 'इस्तेमाल हुआ', 'Used')}</div>
            <div className="bold num">{rupee(wallet.used)}</div>
          </div>
          <div>
            <div className="tiny muted">{tr('Customers ka baaki', 'ग्राहकों का बाक़ी', 'Still owed')}</div>
            <div className="bold num">{rupee(wallet.owedPaid + wallet.owedBonus)}</div>
          </div>
        </div>
        <div className="tiny faint">
          {tr('Baaki mein', 'बाक़ी में', 'Of which')} {rupee(wallet.owedPaid)} {tr('jama paisa', 'जमा पैसा', 'paid money')} + {rupee(wallet.owedBonus)} bonus · {tr('Is range mein bonus diya', 'इस अवधि में बोनस दिया', 'Bonus given in range')}: {rupee(wallet.bonusGiven)}
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h3 className="row" style={{ gap: 6 }}>
            <Gift size={18} /> {tr('Referral', 'रेफ़रल', 'Referrals')}
          </h3>
        </div>
        <div className="grid3">
          <div>
            <div className="tiny muted">{tr('Invite bheje', 'इनवाइट भेजे', 'Invites sent')}</div>
            <div className="bold num">{refs.invites}</div>
          </div>
          <div>
            <div className="tiny muted">{tr('Naye customer', 'नए ग्राहक', 'New customers')}</div>
            <div className="bold num">{refs.newCustomers}</div>
          </div>
          <div>
            <div className="tiny muted">{tr('Rewards diye', 'इनाम दिए', 'Rewards given')}</div>
            <div className="bold num">
              {refs.rewards} <span className="tiny faint">({rupee(refs.rewardAmount)})</span>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h3 className="row" style={{ gap: 6 }}>
            <TrendingUp size={18} /> {tr('Is mahine ka munafa', 'इस महीने का मुनाफ़ा', "This month's profit")}
          </h3>
          <button className="btn sm ghost" onClick={() => go('/o/expenses')}>
            {tr('Kharche →', 'ख़र्चे →', 'Expenses →')}
          </button>
        </div>
        <div className="receipt">
          <div className="line tiny faint">
            <span />
            <span style={{ display: 'flex', gap: 12 }}>
              <span style={{ width: 84, textAlign: 'right' }}>{tr('Is mahine', 'इस महीने', 'This month')}</span>
              <span style={{ width: 84, textAlign: 'right' }}>{tr('Pichhla', 'पिछला', 'Last month')}</span>
            </span>
          </div>
          {(
            [
              [tr('Kamai', 'कमाई', 'Earnings'), profit.revenue, lastProfit.revenue, false],
              [tr('Barber commission', 'बार्बर कमीशन', 'Barber commission'), profit.commission, lastProfit.commission, true],
              [tr('Kharche', 'ख़र्चे', 'Expenses'), profit.expenses, lastProfit.expenses, true],
            ] as [string, number, number, boolean][]
          ).map(([label, a, b, minus]) => (
            <div key={label} className={`line${minus ? ' muted' : ''}`}>
              <span>{label}</span>
              <span style={{ display: 'flex', gap: 12 }}>
                <span style={{ width: 84, textAlign: 'right' }}>{minus ? '−' : ''}{rupee(a)}</span>
                <span style={{ width: 84, textAlign: 'right' }}>{minus ? '−' : ''}{rupee(b)}</span>
              </span>
            </div>
          ))}
          <div className="hr-dashed" />
          <div className="line bold" style={{ fontSize: 18 }}>
            <span>{tr('Munafa', 'मुनाफ़ा', 'Profit')}</span>
            <span style={{ display: 'flex', gap: 12 }}>
              <span style={{ width: 84, textAlign: 'right' }} className={profit.profit >= 0 ? 'good' : 'bad'}>{rupee(profit.profit)}</span>
              <span style={{ width: 84, textAlign: 'right' }} className={lastProfit.profit >= 0 ? 'good' : 'bad'}>{rupee(lastProfit.profit)}</span>
            </span>
          </div>
          {now.getDate() <= 7 && <div className="tiny faint">{tr('Mahina abhi shuru hua hai. Kiraya pehle din jud jata hai', 'महीना अभी शुरू हुआ है, किराया पहले दिन जुड़ जाता है', 'The month has just started and rent is added on the 1st.')}</div>}
        </div>
      </div>

      <div className="card full">
        <div className="card-head">
          <h3>{tr('Kab bheed hoti hai', 'कब भीड़ होती है', 'Busy hours')}</h3>
          {selCell && (
            <span className="tip">
              {weekdayName(bh.days[selCell[0]])} {fmtHour(bh.hours[selCell[1]])}: {bh.grid[selCell[0]][selCell[1]]} bills
            </span>
          )}
        </div>
        <div className="heat" style={{ gridTemplateColumns: `34px repeat(${bh.hours.length}, 1fr)` }} role="img" aria-label="Busy hours heatmap">
          <span />
          {bh.hours.map((h) => (
            <span key={h} className="lab">
              {h % 2 === 0 ? fmtHour(h).replace('am', 'a').replace('pm', 'p') : ''}
            </span>
          ))}
          {bh.grid.map((row, r) => (
            <FragmentRow key={r} label={weekdayName(bh.days[r])}>
              {row.map((v, c) => (
                <button
                  key={c}
                  className={`cell${selCell && selCell[0] === r && selCell[1] === c ? ' sel' : ''}`}
                  style={{ background: v === 0 ? 'var(--bg-2)' : tint(s.color, 0.12 + 0.88 * (v / bh.max)) }}
                  title={`${weekdayName(bh.days[r])} ${fmtHour(bh.hours[c])}: ${v} bills`}
                  aria-label={`${weekdayName(bh.days[r])} ${fmtHour(bh.hours[c])}: ${v}`}
                  onClick={() => setSelCell(selCell && selCell[0] === r && selCell[1] === c ? null : [r, c])}
                />
              ))}
            </FragmentRow>
          ))}
        </div>
        <div className="row tiny faint" style={{ gap: 6 }}>
          <span>{tr('Kam', 'कम', 'Fewer')}</span>
          <span style={{ flex: 1, height: 8, borderRadius: 4, background: `linear-gradient(90deg, ${tint(s.color, 0.12)}, ${s.color})` }} />
          <span>{tr('Zyada bills', 'ज़्यादा बिल', 'More bills')}</span>
        </div>
        {bills.length > 0 && (
          <div className="card soft small" style={{ padding: 10 }}>
            💡 {tr(
              `Sabse khaali: ${weekdayName(quiet.day)} ${fmtHour(quiet.start)}–${fmtHour(quiet.start + 3)}. Yahan happy hour offer lagao.`,
              `सबसे ख़ाली: ${weekdayName(quiet.day)} ${fmtHour(quiet.start)}–${fmtHour(quiet.start + 3)}। यहाँ हैप्पी ऑवर ऑफ़र लगाएँ।`,
              `Quietest: ${weekdayName(quiet.day)} ${fmtHour(quiet.start)}–${fmtHour(quiet.start + 3)}. Put a happy-hour offer here.`,
            )}{' '}
            <button className="btn sm ghost" style={{ padding: 0, minHeight: 0 }} onClick={() => go('/o/offers')}>
              {tr('Offer lagao →', 'ऑफ़र लगाएँ →', 'Set offer →')}
            </button>
          </div>
        )}
      </div>

      <Sheet open={dlOpen} title={tr('Download report', 'रिपोर्ट डाउनलोड', 'Download report')} onClose={() => setDlOpen(false)}>
        <div className="small muted">
          {fmtDate(range.from, true)} – {fmtDate(range.to, true)} · {bills.length} bills
        </div>
        <button
          className="btn block lg"
          onClick={() => {
            downloadFile(`${s.slug}-bills-${dayKey(range.from)}-to-${dayKey(range.to)}.csv`, billsCsv(db, bills));
            toast(tr('Excel file download ho gayi', 'Excel फ़ाइल डाउनलोड हो गई', 'Excel file downloaded'));
            setDlOpen(false);
          }}
        >
          <SheetIcon size={20} /> Excel (CSV)
        </button>
        <button
          className="btn block lg"
          onClick={() => {
            setDlOpen(false);
            setTimeout(() => window.print(), 250);
          }}
        >
          <FileText size={20} /> PDF ({tr('Print → Save as PDF', 'प्रिंट → PDF सेव', 'Print → Save as PDF')})
        </button>
      </Sheet>
    </Page>
  );
}

function FragmentRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <span className="lab" style={{ justifyContent: 'flex-start' }}>
        {label}
      </span>
      {children}
    </>
  );
}
