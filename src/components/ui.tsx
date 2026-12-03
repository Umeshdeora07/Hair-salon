import { useEffect, useState, type ReactNode } from 'react';
import { ChevronLeft, Star, X } from 'lucide-react';
import { back } from '../lib/router';
import { initials } from '../lib/format';
import { tr } from '../lib/i18n';
import type { Salon } from '../lib/types';

export function Page({
  title,
  sub,
  backTo,
  actions,
  children,
  footer,
  hero,
  wide,
}: {
  title: ReactNode;
  sub?: ReactNode;
  backTo?: string;
  actions?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** Colourful header used on home screens (replaces the plain title bar). */
  hero?: ReactNode;
  /** On a computer screen, lay the cards out in two columns. */
  wide?: boolean;
}) {
  if (hero) {
    return (
      <>
        <header className="hero">
          <div className="hero-inner">
            <h1 className="sr-only">{title}</h1>
            {hero}
          </div>
        </header>
        <div className={`content lifted${wide ? ' dash' : ''}${footer ? ' with-footer' : ''}`}>{children}</div>
        {footer && <div className="footer-bar">{footer}</div>}
      </>
    );
  }
  return (
    <>
      <header className="page-head">
        {backTo && (
          <button className="icon-btn" aria-label="Back" onClick={() => back(backTo)} style={{ marginLeft: -10 }}>
            <ChevronLeft size={26} />
          </button>
        )}
        <div className="grow">
          <h1>{title}</h1>
          {sub && <div className="sub">{sub}</div>}
        </div>
        {actions}
      </header>
      <div className={`content${footer ? ' with-footer' : ''}`}>{children}</div>
      {footer && <div className="footer-bar">{footer}</div>}
    </>
  );
}

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, ReactNode][]; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="tablist">
      {options.map(([v, label]) => (
        <button key={v} role="tab" aria-selected={v === value} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className={`toggle${on ? ' on' : ''}`} onClick={() => onChange(!on)} />;
}

export function ToggleRow({ title, sub, on, onChange }: { title: ReactNode; sub?: ReactNode; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="row between">
      <div className="grow">
        <div className="bold">{title}</div>
        {sub && <div className="small muted">{sub}</div>}
      </div>
      <Toggle on={on} onChange={onChange} />
    </div>
  );
}

export function Field({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function Sheet({ open, title, onClose, children }: { open: boolean; title: ReactNode; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', k);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="grab" />
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            <X size={22} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Avatar({ name, photo, size = 40, color }: { name: string; photo?: string; size?: number; color?: string }) {
  return (
    <div className="avatar" style={{ width: size, height: size, fontSize: size * 0.38, background: color ?? 'var(--brand)' }}>
      {photo ? <img src={photo} alt="" /> : initials(name)}
    </div>
  );
}

export function SalonLogo({ salon, size = 44 }: { salon: Salon; size?: number }) {
  return (
    <div className="logo" style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {salon.logo ? <img src={salon.logo} alt="" /> : initials(salon.name)}
    </div>
  );
}

export function Badge({ tone, children }: { tone?: 'good' | 'warn' | 'bad' | 'brand' | 'dark'; children: ReactNode }) {
  return <span className={`badge${tone ? ' ' + tone : ''}`}>{children}</span>;
}

export function Empty({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <div className="empty">
      {icon}
      <div>{children}</div>
    </div>
  );
}

export function Stars({ value, onChange, size = 34 }: { value: number; onChange?: (n: number) => void; size?: number }) {
  return (
    <div className="stars" role={onChange ? 'radiogroup' : undefined}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" aria-label={`${n} star`} className={n <= value ? 'on' : ''} onClick={() => onChange?.(n)} disabled={!onChange}>
          <Star size={size} fill={n <= value ? 'currentColor' : 'none'} />
        </button>
      ))}
    </div>
  );
}

export function Delta({ pct, dark }: { pct: number | null; dark?: boolean }) {
  if (pct === null) return <span className="delta" style={{ opacity: 0.8 }}>{tr('naya', 'नया', 'New')}</span>;
  const up = pct >= 0;
  return (
    <span className="delta" style={dark ? undefined : { color: up ? 'var(--good)' : 'var(--bad)' }}>
      {up ? '▲' : '▼'} {Math.abs(pct).toFixed(0)}%
    </span>
  );
}

// ───────── toasts ─────────
type ToastT = { id: number; text: string; bad?: boolean };
let toasts: ToastT[] = [];
const toastSubs = new Set<(t: ToastT[]) => void>();
let toastId = 0;

export function toast(text: string, bad = false) {
  const t = { id: ++toastId, text, bad };
  toasts = [...toasts, t];
  toastSubs.forEach((f) => f(toasts));
  setTimeout(() => {
    toasts = toasts.filter((x) => x.id !== t.id);
    toastSubs.forEach((f) => f(toasts));
  }, 2600);
}

export function Toasts() {
  const [list, setList] = useState<ToastT[]>(toasts);
  useEffect(() => {
    toastSubs.add(setList);
    return () => void toastSubs.delete(setList);
  }, []);
  return (
    <div className="toasts" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={`toast${t.bad ? ' bad' : ''}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}

/** Run an action; show the rule message if the app refuses it. */
export function attempt(fn: () => void, ok?: string): boolean {
  try {
    fn();
    if (ok) toast(ok);
    return true;
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e), true);
    return false;
  }
}

export function ReasonSheet({
  open,
  title,
  confirmLabel,
  danger,
  withAmount,
  maxAmount,
  onClose,
  onConfirm,
  children,
}: {
  open: boolean;
  title: string;
  confirmLabel: string;
  danger?: boolean;
  withAmount?: boolean;
  maxAmount?: number;
  onClose: () => void;
  onConfirm: (reason: string, amount: number) => void;
  children?: ReactNode;
}) {
  const [reason, setReason] = useState('');
  const [amount, setAmount] = useState('');
  useEffect(() => {
    if (open) {
      setReason('');
      setAmount('');
    }
  }, [open]);
  const amt = Number(amount) || 0;
  const valid = reason.trim().length >= 3 && (!withAmount || (amt > 0 && (maxAmount === undefined || amt <= maxAmount)));
  return (
    <Sheet open={open} title={title} onClose={onClose}>
      {children}
      {withAmount && (
        <Field label="Amount" hint={maxAmount !== undefined ? `Max ₹${maxAmount}` : undefined}>
          <div className="input-prefix">
            <b>₹</b>
            <input className="input" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} autoFocus />
          </div>
        </Field>
      )}
      <Field label="Reason (zaroori)">
        <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Galat bill bana" autoFocus={!withAmount} />
      </Field>
      <button className={`btn lg block ${danger ? 'danger' : 'primary'}`} disabled={!valid} onClick={() => onConfirm(reason.trim(), amt)}>
        {confirmLabel}
      </button>
    </Sheet>
  );
}
