'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, setUnauthorizedHandler } from '@/lib/api';
import { todayStr } from '@/lib/dates';
import DailyTab from './DailyTab';
import TodayTab from './TodayTab';
import GoalsTab from './GoalsTab';
import MealsTab from './MealsTab';
import MeditationTab from './MeditationTab';
import StreaksTab from './StreaksTab';
import ProjectsTab from './ProjectsTab';
import ProjectPage from './ProjectPage';
import TimeTab from './TimeTab';
import ScrapTab from './ScrapTab';
import { COLORS } from '@/lib/projects';
import { Icon } from './icons';
import { toast } from './shared';

const TABS = [
  { id: 'today', label: 'Today', title: 'Today’s tasks', icon: 'today', group: 'Plan' },
  { id: 'daily', label: 'Daily', title: 'Daily rituals', icon: 'daily', group: 'Plan' },
  { id: 'streaks', label: 'Streaks', title: 'Streaks', icon: 'flame', group: 'Plan' },
  { id: 'scrap', label: 'Scrap', title: 'Scrap pad', icon: 'note', group: 'Plan' },
  { id: 'projects', label: 'Projects', title: 'All projects', icon: 'folder', group: 'Projects' },
  { id: 'weekly', label: 'Week', title: 'Weekly goals', icon: 'week', group: 'Goals' },
  { id: 'monthly', label: 'Month', title: 'Monthly goals', icon: 'month', group: 'Goals' },
  { id: 'yearly', label: 'Year', title: 'Yearly goals', icon: 'year', group: 'Goals' },
  { id: 'meals', label: 'Meals', title: 'Meals', icon: 'meals', group: 'Wellbeing' },
  { id: 'meditate', label: 'Meditate', title: 'Meditation', icon: 'meditate', group: 'Wellbeing' },
  { id: 'time', label: 'Time', title: 'Life & year', icon: 'hourglass', group: 'Wellbeing' },
];
const MOBILE_MAIN = ['today', 'daily', 'streaks', 'meals'];
const GROUPS = ['Plan', 'Projects', 'Goals', 'Wellbeing'];

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export default function App() {
  const [auth, setAuth] = useState(null); // null = checking
  const [tab, setTab] = useState('today');
  const [msg, setMsg] = useState(null);
  const [more, setMore] = useState(false);
  const [hello, setHello] = useState('');
  const [dateLine, setDateLine] = useState('');
  const [projects, setProjects] = useState([]);

  useEffect(() => {
    setHello(greeting());
    setDateLine(new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }));
    const saved = localStorage.getItem('tab');
    if (TABS.some((t) => t.id === saved) || /^project:\d+$/.test(saved || '')) setTab(saved);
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

  const authedNow = auth?.authed;
  useEffect(() => {
    if (!authedNow) return;
    const loadProjects = () => api('/api/projects').then(setProjects).catch(() => {});
    loadProjects();
    window.addEventListener('projects-changed', loadProjects);
    return () => window.removeEventListener('projects-changed', loadProjects);
  }, [authedNow]);

  const choose = (id) => {
    setTab(id);
    setMore(false);
    localStorage.setItem('tab', id);
    window.scrollTo({ top: 0 });
  };

  const authed = auth?.authed;
  let body;
  if (!auth) body = <div className="loading">Loading…</div>;
  else if (!authed) body = <Login onDone={() => setAuth({ ...auth, authed: true })} />;
  else
    body = (
      <>
        {tab === 'daily' && <DailyTab />}
        {tab === 'today' && <TodayTab />}
        {tab === 'streaks' && <StreaksTab />}
        {tab === 'weekly' && <GoalsTab key="weekly" kind="weekly" />}
        {tab === 'monthly' && <GoalsTab key="monthly" kind="monthly" />}
        {tab === 'yearly' && <GoalsTab key="yearly" kind="yearly" />}
        {tab === 'meals' && <MealsTab />}
        {tab === 'meditate' && <MeditationTab />}
        {tab === 'time' && <TimeTab />}
        {tab === 'scrap' && <ScrapTab />}
        {tab === 'projects' && <ProjectsTab onOpen={(id) => choose('project:' + id)} />}
        {tab.startsWith('project:') && <ProjectPage key={tab} id={Number(tab.slice(8))} onDeleted={() => choose('projects')} />}
      </>
    );

  const projectTab = tab.startsWith('project:') ? projects.find((p) => 'project:' + p.id === tab) : null;
  const current = TABS.find((t) => t.id === tab) || { id: tab, label: projectTab?.title?.slice(0, 10) || 'Project', title: projectTab?.title || 'Project', icon: 'folder' };
  const navProjects = projects.filter((p) => p.status !== 'done');
  const inMore = !MOBILE_MAIN.includes(tab);
  const logout = () => setAuth({ ...auth, authed: false });

  return (
    <div className={`shell ${authed ? 'with-nav' : ''}`}>
      {authed && (
        <aside className="sidebar">
          <div className="brand"><Logo /> <span>Ritual</span></div>
          <nav>
            {GROUPS.map((g) => (
              <div key={g} className="nav-group">
                <p className="nav-title">{g}</p>
                {TABS.filter((t) => t.group === g).map((t) => (
                  <button key={t.id} className={`nav-item ${tab === t.id ? 'active' : ''}`} onClick={() => choose(t.id)} aria-current={tab === t.id ? 'page' : undefined}>
                    <Icon name={t.icon} /> <span>{t.title}</span>
                  </button>
                ))}
                {g === 'Projects' && navProjects.map((p) => (
                  <button key={p.id} className={`nav-item sub ${tab === 'project:' + p.id ? 'active' : ''}`} onClick={() => choose('project:' + p.id)}>
                    <span className="nav-dot" style={{ background: COLORS[p.color] || COLORS.gold }} /> <span className="clip">{p.title}</span>
                  </button>
                ))}
              </div>
            ))}
          </nav>
          <div className="sidebar-foot">
            <Menu passwordRequired={auth.passwordRequired} onLogout={logout} up />
          </div>
        </aside>
      )}

      <div className="content">
        <header className="topbar">
          <div className="brand mobile-only"><Logo /> <span>Ritual</span></div>
          {authed && (
            <div className="greet">
              <p className="eyebrow">{dateLine}</p>
              <h1>{hello}<span className="dot-accent">.</span></h1>
            </div>
          )}
          {authed && <div className="mobile-only topbar-menu"><Menu passwordRequired={auth.passwordRequired} onLogout={logout} /></div>}
        </header>
        <main key={tab} className="fade-in">{body}</main>
      </div>

      {authed && (
        <nav className="bottombar">
          {MOBILE_MAIN.map((id) => {
            const t = TABS.find((x) => x.id === id);
            return (
              <button key={id} className={tab === id ? 'active' : ''} onClick={() => choose(id)}>
                <Icon name={t.icon} size={22} /><span>{t.label}</span>
              </button>
            );
          })}
          <button className={inMore ? 'active' : ''} onClick={() => setMore(!more)}>
            <Icon name={inMore ? current.icon : 'grid'} size={22} />
            <span>{inMore ? current.label : 'More'}</span>
          </button>
        </nav>
      )}
      {more && (
        <div className="sheet-backdrop" onClick={() => setMore(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            {TABS.filter((t) => !MOBILE_MAIN.includes(t.id)).map((t) => (
              <button key={t.id} className={`sheet-item ${tab === t.id ? 'active' : ''}`} onClick={() => choose(t.id)}>
                <Icon name={t.icon} size={22} /> <span>{t.title}</span>
              </button>
            ))}
            {navProjects.length > 0 && <p className="nav-title sheet-title">Your projects</p>}
            {navProjects.map((p) => (
              <button key={p.id} className={`sheet-item ${tab === 'project:' + p.id ? 'active' : ''}`} onClick={() => choose('project:' + p.id)}>
                <span className="nav-dot big" style={{ background: COLORS[p.color] || COLORS.gold }} /> <span className="clip">{p.title}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {msg && <div className="toast" role="status" onClick={() => setMsg(null)}>{msg}</div>}
    </div>
  );
}

function Logo() {
  return (
    <svg className="logo" viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="10.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="16" cy="16" r="3.6" fill="currentColor" />
    </svg>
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
      <div className="brand center"><Logo /> <span>Ritual</span></div>
      <h2>Welcome back</h2>
      <p className="muted">Enter your password to continue.</p>
      <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Password" autoFocus autoComplete="current-password" />
      {err && <p className="error">{err}</p>}
      <button className="btn primary" disabled={busy || !pw}>Enter</button>
    </form>
  );
}

function Menu({ passwordRequired, onLogout, up }) {
  const [open, setOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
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
      a.download = `ritual-backup-${todayStr()}.json`;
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
      toast(`Restored ${r.counts.habits} rituals, ${r.counts.todos} tasks, ${r.counts.goals} goals, ${r.counts.meals} meals`);
      setTimeout(() => location.reload(), 800);
    } catch (e) {
      toast(e);
    }
  };

  return (
    <div className="menu" ref={ref}>
      <button className={up ? 'nav-item' : 'btn icon ghost'} onClick={() => setOpen(!open)} aria-label="Backup and settings">
        <Icon name="more" />{up && <span>Backup &amp; settings</span>}
      </button>
      {open && (
        <div className={`menu-pop ${up ? 'up' : ''}`}>
          <button onClick={exportData}>Download backup</button>
          <button onClick={() => fileRef.current.click()}>Restore from backup…</button>
          <button className="danger-item" onClick={() => { setOpen(false); setResetting(true); }}>Delete all data…</button>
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
      {resetting && <ResetDialog onClose={() => setResetting(false)} onBackup={exportData} />}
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

function ResetDialog({ onClose, onBackup }) {
  const [step, setStep] = useState(1);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && !busy && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [busy, onClose]);

  const erase = async () => {
    setBusy(true);
    try {
      await api('/api/backup', { method: 'DELETE', body: { confirm: 'DELETE' } });
      localStorage.clear();
      setStep(3);
      setTimeout(() => location.reload(), 1600);
    } catch (e) {
      toast(e);
      setBusy(false);
    }
  };

  return createPortal(
    <div className="modal-backdrop" onClick={() => !busy && step !== 3 && onClose()}>
      <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="reset-title" onClick={(e) => e.stopPropagation()}>
        {step === 1 && (
          <>
            <div className="modal-icon warn">!</div>
            <h2 id="reset-title">Delete all your data?</h2>
            <p className="muted">
              This permanently erases <strong>everything</strong>: daily rituals and their history, tasks, goals, streaks,
              projects, scrap notes, meals, meditation sessions and your settings. The app will start again from zero.
            </p>
            <p className="muted">It cannot be undone. If you might want any of it later, download a backup first.</p>
            <div className="modal-actions">
              <button className="btn" onClick={onBackup}>Download backup first</button>
              <button className="btn danger-fill" onClick={() => setStep(2)}>Continue</button>
            </div>
            <button className="link-btn modal-cancel" onClick={onClose}>Cancel, keep my data</button>
          </>
        )}
        {step === 2 && (
          <>
            <div className="modal-icon warn">!</div>
            <h2 id="reset-title">Are you absolutely sure?</h2>
            <p className="muted">Type <strong>DELETE</strong> below to confirm you want to erase all of your data.</p>
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="DELETE" autoFocus autoComplete="off" aria-label="Type DELETE to confirm" />
            <div className="modal-actions">
              <button className="btn" onClick={onClose} disabled={busy}>Cancel</button>
              <button className="btn danger-fill" disabled={text !== 'DELETE' || busy} onClick={erase}>
                {busy ? 'Deleting…' : 'Delete everything'}
              </button>
            </div>
          </>
        )}
        {step === 3 && (
          <>
            <div className="modal-icon ok">✓</div>
            <h2 id="reset-title">All data deleted</h2>
            <p className="muted">Starting fresh…</p>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}
