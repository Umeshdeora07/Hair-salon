import { useState } from 'react';
import { CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { useDB, mutate } from '../../lib/store';
import { useNow } from '../../lib/hooks';
import { tr } from '../../lib/i18n';
import { fmtDay, rupee } from '../../lib/format';
import { bonusExpiringSoon, getCustomer, salonOf, walletBalance, walletSaved } from '../../lib/selectors';
import { topUp } from '../../lib/actions';
import { Badge, Page, Sheet, attempt } from '../../components/ui';
import { WalletHistory } from '../../components/shared';
import type { WalletPack } from '../../lib/types';

/** Placeholder until Razorpay / Cashfree is connected (follow-up prompt 2). */
export function TestPaySheet({
  open,
  amount,
  title,
  onClose,
  onPaid,
}: {
  open: boolean;
  amount: number;
  title: string;
  onClose: () => void;
  onPaid: () => void;
}) {
  const [state, setState] = useState<'idle' | 'paying' | 'done'>('idle');
  const close = () => {
    setState('idle');
    onClose();
  };
  return (
    <Sheet open={open} title={title} onClose={close}>
      {state === 'done' ? (
        <div className="col center" style={{ alignItems: 'center', padding: '12px 0' }}>
          <CheckCircle2 size={64} color="var(--good)" />
          <div className="big">{tr('Payment ho gaya!', 'पेमेंट हो गया!', 'Payment done!')}</div>
          <button className="btn primary block lg" onClick={close}>
            {tr('Theek hai', 'ठीक है', 'OK')}
          </button>
        </div>
      ) : (
        <>
          <div className="card flat center" style={{ alignItems: 'center' }}>
            <div className="small muted">{tr('Dena hai', 'देना है', 'To pay')}</div>
            <div className="huge num">{rupee(amount)}</div>
          </div>
          <div className="grid3">
            {['GPay', 'PhonePe', 'Paytm'].map((a) => (
              <div key={a} className="card flat center small bold" style={{ padding: 10 }}>
                {a}
              </div>
            ))}
          </div>
          <div className="small muted row" style={{ gap: 6 }}>
            <ShieldCheck size={16} /> {tr('Paisa seedha salon ke account mein jata hai', 'पैसा सीधे सैलून के खाते में जाता है', 'Money goes straight to the salon’s account')}
          </div>
          <button
            className="btn primary lg block"
            disabled={state === 'paying'}
            onClick={() => {
              setState('paying');
              setTimeout(() => {
                onPaid();
                setState('done');
              }, 900);
            }}
          >
            {state === 'paying' ? <span className="pulse">{tr('Ho raha hai…', 'हो रहा है…', 'Processing…')}</span> : tr(`Test Pay ${rupee(amount)} (UPI)`, `टेस्ट पे ${rupee(amount)} (UPI)`, `Test Pay ${rupee(amount)} (UPI)`)}
          </button>
          <div className="tiny faint center">{tr('Demo: asli paisa nahi katega', 'डेमो: असली पैसा नहीं कटेगा', 'Demo: no real money is charged')}</div>
        </>
      )}
    </Sheet>
  );
}

export default function CustomerWallet() {
  const db = useDB();
  const now = useNow();
  const s = salonOf(db);
  const me = getCustomer(db, db.ui.customerId)!;
  const bal = walletBalance(me);
  const saved = walletSaved(db, me.id);
  const expiring = bonusExpiringSoon(me, now);
  const [pack, setPack] = useState<WalletPack | null>(null);
  const best = s.walletPacks.reduce<WalletPack | null>((b, p) => (!b || (p.get - p.pay) / p.pay > (b.get - b.pay) / b.pay ? p : b), null);

  return (
    <Page title={tr('Mera wallet', 'मेरा वॉलेट', 'My wallet')} sub={s.name}>
      <div className="card brand">
        <div className="small muted">{tr('Kul balance', 'कुल बैलेंस', 'Total balance')}</div>
        <div className="huge num">{rupee(bal.total)}</div>
        <div className="grid2">
          <div style={{ background: 'rgba(255,255,255,.14)', borderRadius: 12, padding: '8px 12px' }}>
            <div className="tiny muted">{tr('Jama paisa', 'जमा पैसा', 'Paid money')}</div>
            <div className="bold num">{rupee(bal.paid)}</div>
            <div className="tiny muted">{tr('Kabhi expire nahi', 'कभी एक्सपायर नहीं', 'Never expires')}</div>
          </div>
          <div style={{ background: 'rgba(255,255,255,.14)', borderRadius: 12, padding: '8px 12px' }}>
            <div className="tiny muted">Bonus</div>
            <div className="bold num">{rupee(bal.bonus)}</div>
            <div className="tiny muted">{s.bonusExpiry.enabled ? tr(`${s.bonusExpiry.months} mahine mein expire`, `${s.bonusExpiry.months} महीने में एक्सपायर`, `Expires in ${s.bonusExpiry.months} months`) : tr('Expire nahi hota', 'एक्सपायर नहीं होता', 'No expiry')}</div>
          </div>
        </div>
      </div>

      {expiring && (
        <div className="card warnbox">
          <div className="bold">
            ⏳ {tr(`${rupee(expiring.amount)} bonus ${fmtDay(expiring.date, now)} expire ho jayega`, `${rupee(expiring.amount)} बोनस ${fmtDay(expiring.date, now)} ख़त्म हो जाएगा`, `${rupee(expiring.amount)} bonus expires ${fmtDay(expiring.date, now)}`)}
          </div>
          <div className="small">{tr('Usse pehle salon aaiye, bill mein apne aap lag jayega.', 'उससे पहले सैलून आइए, बिल में अपने आप लग जाएगा।', 'Visit before then — it is used on your bill automatically.')}</div>
        </div>
      )}

      {saved > 0 && (
        <div className="card goodbox">
          <div className="bold" style={{ fontSize: 18 }}>
            🎉 {tr(`Aapne wallet se ${rupee(saved)} bachaye`, `आपने वॉलेट से ${rupee(saved)} बचाए`, `You saved ${rupee(saved)} with your wallet`)}
          </div>
        </div>
      )}

      <div className="section-title">{tr('Top-up karo, bonus pao', 'टॉप-अप करें, बोनस पाएँ', 'Top up, get bonus')}</div>
      <div className="col">
        {s.walletPacks.map((p) => (
          <button key={p.id} className="card tap" style={{ textAlign: 'left', borderColor: p === best ? 'var(--brand)' : undefined, borderWidth: p === best ? 2 : 1 }} onClick={() => setPack(p)}>
            <div className="row between">
              <div>
                <div className="small muted">{tr('Do', 'दें', 'Pay')} {rupee(p.pay)}</div>
                <div className="big num">
                  {tr('Pao', 'पाएँ', 'Get')} {rupee(p.get)}
                </div>
              </div>
              <div className="col" style={{ alignItems: 'flex-end', gap: 6 }}>
                <Badge tone="good">+{rupee(p.get - p.pay)} bonus</Badge>
                {p === best && <Badge tone="brand">{tr('Best value', 'सबसे फ़ायदेमंद', 'Best value')}</Badge>}
              </div>
            </div>
          </button>
        ))}
      </div>
      <div className="small muted row top" style={{ gap: 8 }}>
        <Lock size={16} style={{ flex: 'none', marginTop: 2 }} />
        <span>
          {tr(
            `Yeh wallet sirf ${s.name} mein chalega. Cash nikalna ya transfer nahi hota. Bill par poora ya thoda wallet se, baaki UPI/cash se.`,
            `यह वॉलेट सिर्फ़ ${s.name} में चलेगा। कैश निकालना या ट्रांसफ़र नहीं होता। बिल पर पूरा या थोड़ा वॉलेट से, बाक़ी UPI/कैश से।`,
            `This wallet works only at ${s.name}. No cash withdrawal or transfer. Pay a bill fully or partly from the wallet, rest by UPI or cash.`,
          )}
        </span>
      </div>

      <div className="section-title">{tr('History', 'हिस्ट्री', 'History')}</div>
      <WalletHistory db={db} customerId={me.id} />

      <TestPaySheet
        open={!!pack}
        amount={pack?.pay ?? 0}
        title={pack ? tr(`${rupee(pack.pay)} do, ${rupee(pack.get)} pao`, `${rupee(pack.pay)} दें, ${rupee(pack.get)} पाएँ`, `Pay ${rupee(pack.pay)}, get ${rupee(pack.get)}`) : ''}
        onClose={() => setPack(null)}
        onPaid={() => {
          if (!pack) return;
          attempt(() => mutate((d) => topUp(d, me.id, pack.pay, pack.get, { byRole: 'customer', byName: me.name, payMode: 'upi', at: new Date() })), tr('Wallet mein add ho gaya ✅ WhatsApp par confirmation gaya', 'वॉलेट में जुड़ गया ✅ व्हाट्सऐप पर कन्फ़र्मेशन गया', 'Added to wallet ✅ WhatsApp confirmation sent'));
        }}
      />
    </Page>
  );
}
