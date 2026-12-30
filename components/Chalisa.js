'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '@/lib/api';
import { addDays } from '@/lib/dates';
import { CHALISA_ID, CHAUPAI, CLOSING, OPENING } from '@/lib/chalisa';
import { toast } from './shared';
import { Icon } from './icons';

const SCRIPTS = [
  { id: 'hi', name: 'हिन्दी' },
  { id: 'en', name: 'English letters' },
  { id: 'both', name: 'Both' },
];
const SIZES = [0.85, 1, 1.15, 1.3, 1.5];
const read = (k, ok, d) => {
  try { const v = JSON.parse(localStorage.getItem('chalisa:' + k)); return ok(v) ? v : d; } catch { return d; }
};
const clock = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

export default function Chalisa({ days, today, onLogged }) {
  const [script, setScript] = useState('hi');
  const [size, setSize] = useState(1);
  const [meaning, setMeaning] = useState(true);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(null);

  useEffect(() => {
    setScript(read('script', (v) => SCRIPTS.some((s) => s.id === v), 'hi'));
    setSize(read('size', (v) => Number.isInteger(v) && v >= 0 && v < SIZES.length, 1));
    setMeaning(read('meaning', (v) => typeof v === 'boolean', true));
  }, []);
  const pickScript = (v) => { setScript(v); localStorage.setItem('chalisa:script', JSON.stringify(v)); };
  const pickSize = (v) => { setSize(v); localStorage.setItem('chalisa:size', JSON.stringify(v)); };

  const pickMeaning = (v) => { setMeaning(v); localStorage.setItem('chalisa:meaning', JSON.stringify(v)); };

  const map = Object.fromEntries((days || []).map((d) => [d.day, Number(d.sessions)]));
  let streak = 0;
  for (let d = map[today] ? today : addDays(today, -1); map[d]; d = addDays(d, -1)) streak++;
  const total = Object.values(map).reduce((a, b) => a + b, 0);
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));

  return (
    <section className="card chalisa-card">
      <p className="eyebrow">Devotion</p>
      <h2>Hanuman Chalisa</h2>
      <p className="muted">Read or recite all forty verses. Each completed reading counts as meditation and keeps your streak going.</p>
      {done !== null && <div className="done-banner">Chalisa complete · {done} min logged. Jai Shri Ram.</div>}
      <div className="chalisa-stats">
        <div><strong>{streak}</strong><span>day streak</span></div>
        <div><strong>{total}</strong><span>{total === 1 ? 'reading' : 'readings'}</span></div>
        <div className="chalisa-week" role="img" aria-label={`Read on ${last7.filter((d) => map[d]).length} of the last 7 days`}>
          {last7.map((d) => <i key={d} className={map[d] ? 'on' : ''} title={d} />)}
          <span>{map[today] ? 'Done today' : 'Not read today'}</span>
        </div>
      </div>
      <div className="chips chalisa-scripts">
        {SCRIPTS.map((s) => (
          <button key={s.id} className={`chip ${script === s.id ? 'on' : ''}`} aria-pressed={script === s.id} onClick={() => pickScript(s.id)}>{s.name}</button>
        ))}
      </div>
      <button className="btn primary big-btn" onClick={() => { setDone(null); setOpen(true); }}>
        <Icon name="play" size={18} /> {map[today] ? 'Read again' : 'Begin reading'}
      </button>
      {open && (
        <Reader script={script} pickScript={pickScript} size={size} pickSize={pickSize} meaning={meaning} pickMeaning={pickMeaning} today={today}
          onClose={() => setOpen(false)}
          onDone={(mins) => { setOpen(false); setDone(mins); onLogged(); }} />
      )}
    </section>
  );
}

function Reader({ script, pickScript, size, pickSize, meaning, pickMeaning, today, onClose, onDone }) {
  const [start] = useState(() => Date.now());
  const [now, setNow] = useState(start);
  const [pct, setPct] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [saving, setSaving] = useState(false);
  const box = useRef(null);
  const elapsed = Math.max(0, (now - start) / 1000);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  // Keep the screen on, and stop the page behind from scrolling.
  useEffect(() => {
    let lock = null, gone = false;
    const get = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const l = await navigator.wakeLock?.request('screen');
        if (gone) l?.release().catch(() => {}); else lock = l;
      } catch {}
    };
    get();
    document.addEventListener('visibilitychange', get);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    box.current?.focus();
    return () => {
      gone = true;
      document.removeEventListener('visibilitychange', get);
      lock?.release().catch(() => {});
      document.body.style.overflow = prev;
    };
  }, []);

  const leave = () => (Date.now() - start < 15000 ? onClose() : setLeaving(true));

  const complete = async () => {
    setSaving(true);
    const minutes = Math.max(0.5, Math.round((Date.now() - start) / 6000) / 10);
    try {
      const row = await api('/api/meditation', { method: 'POST', body: { day: today, minutes, sound: CHALISA_ID } });
      onDone(Number(row.minutes));
    } catch (e) {
      toast(e); // stay open so the reading isn't lost
      setSaving(false);
    }
  };

  // Long doha lines wrap at the comma, where the reciter pauses.
  const line = (t) => t.split(', ').map((h, i, a) => <span key={i}>{h}{i < a.length - 1 ? ', ' : ''}</span>);
  const verse = (v, n) => (
    <div className="cv" key={n ?? v.en[0]}>
      <div className="cv-text">
      {n && <span className="cv-n">{n}</span>}
      {script !== 'en' && <p className="cv-hi" lang="hi">{line(v.hi[0])}<br />{line(v.hi[1])}</p>}
      {script !== 'hi' && <p className="cv-en">{line(v.en[0])}<br />{line(v.en[1])}</p>}
      </div>
      {meaning && <p className="cv-mean">{v.mean}</p>}
    </div>
  );

  return createPortal(
    <div className="chalisa-reader" role="dialog" aria-modal="true" aria-label="Hanuman Chalisa" tabIndex={-1} ref={box}
      style={{ '--cs': SIZES[size] }}
      onKeyDown={(e) => e.key === 'Escape' && leave()}
      onScroll={(e) => { const t = e.currentTarget; setPct(Math.min(1, t.scrollTop / Math.max(1, t.scrollHeight - t.clientHeight))); }}>
      <header className="cr-bar">
        <button className="cr-btn" onClick={leave} aria-label="Close">✕</button>
        <span className="cr-time">{clock(elapsed)}</span>
        <div className="cr-tools">
          <button className={`cr-btn ${meaning ? 'on' : ''}`} aria-pressed={meaning} onClick={() => pickMeaning(!meaning)}>Meaning</button>
          <button className="cr-btn" onClick={() => pickScript(SCRIPTS[(SCRIPTS.findIndex((s) => s.id === script) + 1) % SCRIPTS.length].id)} aria-label="Change script">
            {script === 'hi' ? 'अ' : script === 'en' ? 'A' : 'अ A'}
          </button>
          <button className="cr-btn" disabled={size === 0} onClick={() => pickSize(size - 1)} aria-label="Smaller text">A−</button>
          <button className="cr-btn" disabled={size === SIZES.length - 1} onClick={() => pickSize(size + 1)} aria-label="Larger text">A+</button>
        </div>
        <div className="cr-progress" style={{ width: `${pct * 100}%` }} />
      </header>
      {leaving && (
        <div className="cr-leave" role="alert">
          <span>Leave without logging this reading?</span>
          <button className="cr-pill" onClick={() => setLeaving(false)}>Keep reading</button>
          <button className="cr-pill quiet" onClick={onClose}>Leave</button>
        </div>
      )}
      <article className={`cr-text ${meaning ? 'with-mean' : ''}`}>
        <h1 lang="hi">श्री हनुमान चालीसा</h1>
        <p className="cr-by">Goswami Tulsidas</p>
        <h2><span lang="hi">दोहा</span> · Doha</h2>
        {OPENING.map((v) => verse(v))}
        <h2><span lang="hi">चौपाई</span> · Chaupai</h2>
        {CHAUPAI.map((v, i) => verse(v, i + 1))}
        <h2><span lang="hi">दोहा</span> · Doha</h2>
        {CLOSING.map((v) => verse(v))}
        <button className="cr-done" onClick={complete} disabled={saving}>{saving ? 'Saving…' : 'Complete reading'}</button>
        <p className="cr-by">Counts as today’s meditation</p>
      </article>
    </div>,
    document.body
  );
}
