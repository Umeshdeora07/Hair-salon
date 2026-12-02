import { Lock } from 'lucide-react';
import { useDB } from '../../lib/store';
import { useNow } from '../../lib/hooks';
import { tr } from '../../lib/i18n';
import { fmtDay, rupee } from '../../lib/format';
import { bonusExpiringSoon, getCustomer, salonOf, walletBalance, walletSaved } from '../../lib/selectors';
import { Badge, Page } from '../../components/ui';
import { WalletHistory } from '../../components/shared';
import type { WalletPack } from '../../lib/types';

export default function CustomerWallet() {
  const db = useDB();
  const now = useNow();
  const s = salonOf(db);
  const me = getCustomer(db, db.ui.customerId)!;
  const bal = walletBalance(me);
  const saved = walletSaved(db, me.id);
  const expiring = bonusExpiringSoon(me, now);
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
          <div key={p.id} className="card" style={{ borderColor: p === best ? 'var(--brand)' : undefined, borderWidth: p === best ? 2 : 1 }}>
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
          </div>
        ))}
      </div>
      <div className="card soft small">
        💳 {tr(
          'Top-up kaise karein: salon counter par cash ya UPI se pay kijiye — owner usi waqt aapke wallet mein daal dega aur WhatsApp par confirmation aayega.',
          'टॉप-अप कैसे करें: सैलून काउंटर पर कैश या UPI से भुगतान करें — मालिक उसी समय आपके वॉलेट में डाल देगा और व्हाट्सऐप पर पुष्टि आएगी।',
          'How to top up: pay at the salon counter by cash or UPI — the owner adds it to your wallet right away and you get a WhatsApp confirmation.',
        )}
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

    </Page>
  );
}
