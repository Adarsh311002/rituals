'use client';
import { useEffect, useRef, useState } from 'react';
import { api, setUnauthorizedHandler } from '@/lib/api';
import { todayStr } from '@/lib/dates';
import DailyTab from './DailyTab';
import TodayTab from './TodayTab';
import GoalsTab from './GoalsTab';
import { toast } from './shared';

const TABS = [
  { id: 'daily', label: 'Daily', icon: '🔁' },
  { id: 'today', label: 'Today', icon: '✅' },
  { id: 'weekly', label: 'Week', icon: '📅' },
  { id: 'monthly', label: 'Month', icon: '🗓️' },
  { id: 'yearly', label: 'Year', icon: '🎯' },
];

export default function App() {
  const [auth, setAuth] = useState(null); // null = checking
  const [tab, setTab] = useState('daily');
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    const saved = localStorage.getItem('tab');
    if (TABS.some((t) => t.id === saved)) setTab(saved);
    setUnauthorizedHandler(() => setAuth((a) => (a ? { ...a, authed: false } : a)));
    api('/api/login').then(setAuth).catch(() => setAuth({ authed: false, passwordRequired: true }));
    let timer;
    const onToast = (e) => {
      setMsg(e.detail);
      clearTimeout(timer);
      timer = setTimeout(() => setMsg(null), 4000);
    };
    window.addEventListener('app-toast', onToast);
    return () => window.removeEventListener('app-toast', onToast);
  }, []);

  const choose = (id) => {
    setTab(id);
    localStorage.setItem('tab', id);
    window.scrollTo({ top: 0 });
  };

  let body;
  if (!auth) body = <div className="loading">Loading…</div>;
  else if (!auth.authed) body = <Login onDone={() => setAuth({ ...auth, authed: true })} />;
  else
    body = (
      <>
        {tab === 'daily' && <DailyTab />}
        {tab === 'today' && <TodayTab />}
        {tab === 'weekly' && <GoalsTab key="weekly" kind="weekly" />}
        {tab === 'monthly' && <GoalsTab key="monthly" kind="monthly" />}
        {tab === 'yearly' && <GoalsTab key="yearly" kind="yearly" />}
      </>
    );

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <span className="logo" aria-hidden="true">✓</span> Tracker
        </div>
        {auth?.authed && (
          <nav className="tabs" role="tablist">
            {TABS.map((t) => (
              <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'active' : ''} onClick={() => choose(t.id)}>
                <span className="tab-icon" aria-hidden="true">{t.icon}</span>
                <span>{t.label}</span>
              </button>
            ))}
          </nav>
        )}
        {auth?.authed && <Menu passwordRequired={auth.passwordRequired} onLogout={() => setAuth({ ...auth, authed: false })} />}
      </header>
      <main>{body}</main>
      {msg && <div className="toast" role="status" onClick={() => setMsg(null)}>{msg}</div>}
    </div>
  );
}

function Login({ onDone }) {
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="card login"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr('');
        try {
          await api('/api/login', { method: 'POST', body: { password: pw } });
          onDone();
        } catch (e2) {
          setErr(e2.message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2>Welcome back</h2>
      <p className="muted">Enter your password to open your tracker.</p>
      <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Password" autoFocus autoComplete="current-password" />
      {err && <p className="error">{err}</p>}
      <button className="btn primary" disabled={busy || !pw}>Open</button>
    </form>
  );
}

function Menu({ passwordRequired, onLogout }) {
  const [open, setOpen] = useState(false);
  const fileRef = useRef(null);
  const ref = useRef(null);
  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);

  const exportData = async () => {
    try {
      const data = await api('/api/backup');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `tracker-backup-${todayStr()}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      toast(e);
    }
    setOpen(false);
  };

  const importData = async (file) => {
    try {
      const data = JSON.parse(await file.text());
      if (!confirm('Restore this backup? It will REPLACE everything currently in the app.')) return;
      const r = await api('/api/backup', { method: 'POST', body: data });
      toast(`Restored ${r.counts.habits} daily items, ${r.counts.todos} tasks, ${r.counts.goals} goals`);
      setTimeout(() => location.reload(), 800);
    } catch (e) {
      toast(e);
    }
  };

  return (
    <div className="menu" ref={ref}>
      <button className="btn icon ghost" onClick={() => setOpen(!open)} aria-label="Menu">⋯</button>
      {open && (
        <div className="menu-pop">
          <button onClick={exportData}>Download backup</button>
          <button onClick={() => fileRef.current.click()}>Restore from backup…</button>
          {passwordRequired && (
            <button
              onClick={async () => {
                await api('/api/login', { method: 'DELETE' }).catch(() => {});
                onLogout();
              }}
            >
              Log out
            </button>
          )}
        </div>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          setOpen(false);
          if (f) importData(f);
        }}
      />
    </div>
  );
}
