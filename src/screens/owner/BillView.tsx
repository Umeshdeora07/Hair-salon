import { useState } from 'react';
import { CheckCircle2, Plus, Send, Trash2 } from 'lucide-react';
import { useDB, mutate } from '../../lib/store';
import { useNow } from '../../lib/hooks';
import { go } from '../../lib/router';
import { tr } from '../../lib/i18n';
import { getCustomer, salonOf, walletBalance } from '../../lib/selectors';
import { deleteBill } from '../../lib/actions';
import { BillReceipt } from '../../components/shared';
import { Page, ReasonSheet, attempt } from '../../components/ui';
import { rupee } from '../../lib/format';
import { waLink } from '../../lib/util';

export default function OwnerBillView({ id }: { id: string }) {
  const db = useDB();
  const now = useNow();
  const s = salonOf(db);
  const [del, setDel] = useState(false);
  const bill = db.bills.find((b) => b.id === id && b.salonId === db.salonId);
  const isNew = location.hash.includes('new=1');
  if (!bill) return <Page title="Bill" backTo="/o/billing"><div className="empty">Bill not found</div></Page>;
  const c = db.customers.find((x) => x.id === bill.customerId);
  const near = (iso: string, ms: number) => Math.abs(new Date(iso).getTime() - new Date(bill.at).getTime()) < ms;
  const msgs = db.messages.filter((m) => m.customerId === bill.customerId && ((m.kind === 'bill' && near(m.createdAt, 60000)) || (m.kind === 'welcome' && near(m.createdAt, 3600000))));
  const rewarded = db.referrals.find((r) => r.friendCustomerId === bill.customerId && r.status === 'rewarded' && r.rewardedAt && near(r.rewardedAt, 60000));
  const referrer = rewarded ? getCustomer(db, rewarded.referrerId) : undefined;
  const billMsg = msgs.find((m) => m.kind === 'bill');
  const live = getCustomer(db, bill.customerId);

  return (
    <Page title={`Bill ${bill.no}`} backTo="/o/bills">
      {isNew && (
        <div className="card goodbox row">
          <CheckCircle2 size={28} />
          <div className="grow">
            <div className="bold">{tr('Bill ban gaya!', 'बिल बन गया!', 'Bill created!')}</div>
            {live && walletBalance(live).total > 0 && (
              <div className="small">
                {tr('Wallet mein baaki', 'वॉलेट में बाक़ी', 'Wallet left')}: {rupee(walletBalance(live).total)}
              </div>
            )}
          </div>
        </div>
      )}
      <BillReceipt db={db} bill={bill} />
      {c && billMsg && (
        <a
          className="btn wa lg block"
          href={waLink(c.phone, billMsg.text)}
          target="_blank"
          rel="noreferrer"
          onClick={() =>
            mutate((d) => {
              for (const m of d.messages) if (msgs.some((x) => x.id === m.id) && m.kind === 'bill') m.status = 'sent';
            })
          }
        >
          <Send size={20} /> {tr('Bill WhatsApp par bhejo', 'बिल व्हाट्सऐप पर भेजें', 'Send bill on WhatsApp')}
        </a>
      )}
      {msgs.some((m) => m.kind === 'welcome') && (
        <div className="card soft small">👋 {tr('Naye customer ko welcome message + wallet offer outbox mein daal diya', 'नए ग्राहक को स्वागत संदेश + वॉलेट ऑफ़र आउटबॉक्स में डाल दिया', 'Welcome message with wallet offer queued for the new customer')}</div>
      )}
      {referrer && (
        <div className="card soft small">🎉 {tr(`Referral reward ₹${s.referral.reward} ${referrer.name} ke wallet mein gaya`, `रेफ़रल इनाम ₹${s.referral.reward} ${referrer.name} के वॉलेट में गया`, `Referral reward ₹${s.referral.reward} added to ${referrer.name}'s wallet`)}</div>
      )}
      <button className="btn primary lg block" onClick={() => go('/o/billing', true)}>
        <Plus size={20} /> {tr('Naya bill', 'नया बिल', 'New bill')}
      </button>
      {!bill.deleted && (
        <button className="btn danger block" onClick={() => setDel(true)}>
          <Trash2 size={18} /> {tr('Bill delete karo (sirf owner)', 'बिल डिलीट करें (सिर्फ़ मालिक)', 'Delete bill (owner only)')}
        </button>
      )}
      <ReasonSheet
        open={del}
        title={tr('Bill delete karein?', 'बिल डिलीट करें?', 'Delete this bill?')}
        confirmLabel={tr('Delete karo', 'डिलीट करें', 'Delete')}
        danger
        onClose={() => setDel(false)}
        onConfirm={(reason) => {
          if (attempt(() => mutate((d) => deleteBill(d, bill.id, reason, s.ownerName, now)), tr('Bill delete ho gaya', 'बिल डिलीट हो गया', 'Bill deleted'))) setDel(false);
        }}
      >
        <div className="small muted">
          {tr('Wallet se diya gaya paisa wapas wallet mein jayega. Yeh entry log mein rahegi.', 'वॉलेट से दिया पैसा वापस वॉलेट में जाएगा। यह एंट्री लॉग में रहेगी।', 'Any wallet money used goes back to the wallet. This stays in the log.')}
        </div>
      </ReasonSheet>
    </Page>
  );
}
