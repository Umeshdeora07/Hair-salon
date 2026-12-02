import { useState } from 'react';
import { useDB } from '../../lib/store';
import { useNow } from '../../lib/hooks';
import { tr } from '../../lib/i18n';
import { Page } from '../../components/ui';
import { MessageCard, kindLabel } from '../../components/shared';
import type { Message } from '../../lib/types';

type F = 'queued' | 'scheduled' | 'sent' | 'all';

export default function OwnerOutbox() {
  const db = useDB();
  const now = useNow();
  const [f, setF] = useState<F>('queued');
  const [kind, setKind] = useState<Message['kind'] | ''>('');
  const all = db.messages.filter((m) => m.salonId === db.salonId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const counts: Record<F, number> = {
    queued: all.filter((m) => m.status === 'queued').length,
    scheduled: all.filter((m) => m.status === 'scheduled').length,
    sent: all.filter((m) => m.status === 'sent').length,
    all: all.length,
  };
  const list = all.filter((m) => (f === 'all' || m.status === f) && (!kind || m.kind === kind)).slice(0, 80);
  const kinds = [...new Set(all.map((m) => m.kind))];

  return (
    <Page title={tr('WhatsApp outbox', 'व्हाट्सऐप आउटबॉक्स', 'WhatsApp outbox')} backTo="/o/more">
      <div className="card flat small">
        {tr(
          'Abhi har message "WhatsApp par bhejo" button se aapke WhatsApp mein khulta hai. Follow-up 3 ke baad yeh WhatsApp Business API (AiSensy / Interakt / Gupshup / WATI) se apne aap jayenge.',
          'अभी हर संदेश "व्हाट्सऐप पर भेजें" बटन से आपके व्हाट्सऐप में खुलता है। फ़ॉलो-अप 3 के बाद ये WhatsApp Business API (AiSensy / Interakt / Gupshup / WATI) से अपने आप जाएँगे।',
          'For now each message opens in your WhatsApp via "Send on WhatsApp". After follow-up 3 they go out automatically through the WhatsApp Business API (AiSensy / Interakt / Gupshup / WATI).',
        )}
      </div>
      <div className="chips">
        {(
          [
            ['queued', tr('Bhejna hai', 'भेजना है', 'To send')],
            ['scheduled', tr('Scheduled', 'तय', 'Scheduled')],
            ['sent', tr('Bheje gaye', 'भेजे गए', 'Sent')],
            ['all', tr('Sab', 'सभी', 'All')],
          ] as [F, string][]
        ).map(([k, label]) => (
          <button key={k} className={`chip${f === k ? ' on' : ''}`} onClick={() => setF(k)}>
            {label} <span className="count">{counts[k]}</span>
          </button>
        ))}
      </div>
      <div className="chips">
        <button className={`chip${!kind ? ' on' : ''}`} onClick={() => setKind('')} style={{ minHeight: 34, fontSize: 13.5 }}>
          {tr('Har type', 'हर प्रकार', 'Any type')}
        </button>
        {kinds.map((k) => (
          <button key={k} className={`chip${kind === k ? ' on' : ''}`} onClick={() => setKind(k)} style={{ minHeight: 34, fontSize: 13.5 }}>
            {kindLabel(k)}
          </button>
        ))}
      </div>
      {list.length === 0 && <div className="card flat center muted">{tr('Yahan koi message nahi', 'यहाँ कोई संदेश नहीं', 'No messages here')}</div>}
      {list.map((m) => (
        <MessageCard key={m.id} m={m} showTo now={now} />
      ))}
    </Page>
  );
}
