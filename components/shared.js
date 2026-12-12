'use client';
import { useEffect, useState } from 'react';
import { todayStr } from '@/lib/dates';

export function toast(msg) {
  window.dispatchEvent(new CustomEvent('app-toast', { detail: String(msg?.message || msg) }));
}

// Current local date; updates after midnight and when the app is reopened.
export function useToday() {
  const [today, setToday] = useState(todayStr);
  useEffect(() => {
    const tick = () => setToday(todayStr());
    const id = setInterval(tick, 30_000);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('focus', tick);
    };
  }, []);
  return today;
}

export function AddForm({ placeholder, onAdd, children, button = 'Add' }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="add-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const t = text.trim();
        if (!t || busy) return;
        setBusy(true);
        try {
          await onAdd(t);
          setText('');
        } catch (err) {
          toast(err);
        } finally {
          setBusy(false);
        }
      }}
    >
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} maxLength={500} />
      {children}
      <button type="submit" className="btn primary" disabled={busy || !text.trim()}>
        {button}
      </button>
    </form>
  );
}

export function Check({ checked, onChange, label, big }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      className={`check ${checked ? 'on' : ''} ${big ? 'big' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    </button>
  );
}

export function Nav({ label, onPrev, onNext, onReset, resetLabel, showReset }) {
  return (
    <div className="nav">
      <button className="btn icon" onClick={onPrev} aria-label="Previous">‹</button>
      <div className="nav-label">{label}</div>
      <button className="btn icon" onClick={onNext} aria-label="Next">›</button>
      {showReset && (
        <button className="btn small" onClick={onReset}>
          {resetLabel}
        </button>
      )}
    </div>
  );
}

export function Progress({ done, total }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="progress-row">
      <div className="bar"><div style={{ width: pct + '%' }} /></div>
      <span className="muted">{done}/{total} done</span>
    </div>
  );
}

export function RowMenu({ onEdit, onDelete, extra }) {
  return (
    <div className="row-actions">
      {extra}
      {onEdit && <button className="btn ghost small" onClick={onEdit} aria-label="Edit">Edit</button>}
      {onDelete && <button className="btn ghost small danger" onClick={onDelete} aria-label="Delete">✕</button>}
    </div>
  );
}

export function Empty({ children }) {
  return <p className="empty">{children}</p>;
}
