'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '@/lib/api';
import { addDays, parse } from '@/lib/dates';
import { Ambience, SOUNDS } from '@/lib/sound';
import { toast, useToday } from './shared';
import { Icon } from './icons';
import Chalisa from './Chalisa';

const PRESETS = [5, 10, 15, 20, 30, 45, 60];
const fmtTime = (s) => {
  s = Math.max(0, Math.ceil(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(sec).padStart(2, '0');
};
const load = (k, d) => {
  try { const v = JSON.parse(localStorage.getItem('med:' + k)); return v ?? d; } catch { return d; }
};

export default function MeditationTab() {
  const today = useToday();
  const [minutes, setMinutes] = useState(10);
  const [custom, setCustom] = useState('');
  const [sound, setSound] = useState('rain');
  const [volume, setVolume] = useState(0.7);
  const [breath, setBreath] = useState(true);
  const [stats, setStats] = useState(null);
  const [session, setSession] = useState(null); // {total, endAt, remaining, paused}
  const [done, setDone] = useState(null);
  const [view, setView] = useState('timer'); // 'timer' | 'chalisa'
  const [, tick] = useState(0);
  const audio = useRef(null);
  const wake = useRef(null);
  const preview = useRef(null);

  useEffect(() => {
    setMinutes(load('minutes', 10)); setSound(load('sound', 'rain')); setVolume(load('volume', 0.7)); setBreath(load('breath', true));
    setView(load('view', 'timer') === 'chalisa' ? 'chalisa' : 'timer');
  }, []);
  const remember = (k, v) => localStorage.setItem('med:' + k, JSON.stringify(v));

  const loadStats = useCallback(() => api('/api/meditation').then(setStats).catch(toast), []);
  useEffect(() => { loadStats(); }, [loadStats]);

  // stop everything if the tab is left mid-session
  useEffect(() => () => { audio.current?.close(); wake.current?.release?.().catch(() => {}); }, []);

  const remaining = session ? (session.paused ? session.remaining : (session.endAt - Date.now()) / 1000) : 0;

  const finish = useCallback(async (completed) => {
    const s = session;
    if (!s) return;
    const elapsedSec = s.total - Math.max(0, s.paused ? s.remaining : (s.endAt - Date.now()) / 1000);
    if (!completed) audio.current?.cancelScheduled();
    audio.current?.stopLayer();
    const a = audio.current;
    setTimeout(() => a?.close(), completed ? 9000 : 100);
    audio.current = null;
    wake.current?.release?.().catch(() => {});
    wake.current = null;
    setSession(null);
    const mins = Math.round((elapsedSec / 60) * 10) / 10;
    setDone({ minutes: mins, completed });
    if (mins >= 0.5) {
      await api('/api/meditation', { method: 'POST', body: { day: today, minutes: mins, sound } }).catch(toast);
      loadStats();
    }
  }, [session, today, sound, loadStats]);

  useEffect(() => {
    if (!session || session.paused) return;
    const id = setInterval(() => {
      if (Date.now() >= session.endAt) finish(true);
      else tick((n) => n + 1);
    }, 250);
    return () => clearInterval(id);
  }, [session, finish]);

  const start = async () => {
    const mins = custom ? Math.max(1, Math.min(240, Number(custom))) : minutes;
    if (!mins) return;
    stopPreview();
    const a = new Ambience();
    await a.resume();
    a.setVolume(volume);
    a.bell({ freq: 262, gain: 0.45 });
    setTimeout(() => a.play(sound), 1500);
    const total = mins * 60;
    a.scheduleBell(total);
    audio.current = a;
    try { wake.current = await navigator.wakeLock?.request('screen'); } catch {}
    setDone(null);
    setSession({ total, endAt: Date.now() + total * 1000, paused: false });
  };

  const pause = () => {
    audio.current?.cancelScheduled();
    audio.current?.stopLayer();
    setSession((s) => ({ ...s, paused: true, remaining: (s.endAt - Date.now()) / 1000 }));
  };
  const resume = async () => {
    await audio.current?.resume();
    audio.current?.play(sound);
    audio.current?.scheduleBell(session.remaining);
    setSession((s) => ({ ...s, paused: false, endAt: Date.now() + s.remaining * 1000 }));
  };

  const stopPreview = () => { preview.current?.close(); preview.current = null; };
  const choose = async (id) => {
    setSound(id); remember('sound', id);
    if (session && !session.paused) { audio.current?.play(id); return; }
    // short preview of the sound while choosing
    stopPreview();
    if (id === 'silence') return;
    const a = new Ambience();
    await a.resume();
    a.setVolume(volume);
    a.play(id);
    preview.current = a;
    setTimeout(() => { if (preview.current === a) stopPreview(); }, 4000);
  };
  useEffect(() => stopPreview, []);

  if (session) {
    const pct = 1 - remaining / session.total;
    const R = 140, C = 2 * Math.PI * R;
    return createPortal(
      <div className="zen">
        <div className="zen-inner">
          <p className="eyebrow light">{SOUNDS.find((s) => s.id === sound)?.name}</p>
          <div className="zen-ring">
            <svg viewBox="0 0 320 320">
              <circle cx="160" cy="160" r={R} className="zr-bg" />
              <circle cx="160" cy="160" r={R} className="zr-fg" strokeDasharray={C} strokeDashoffset={C * (1 - pct)} />
            </svg>
            {breath && !session.paused && <div className="breath" />}
            <div className="zen-time">
              <strong>{fmtTime(remaining)}</strong>
              <span>{session.paused ? 'Paused' : breath ? <BreathLabel /> : 'remaining'}</span>
            </div>
          </div>
          <div className="zen-controls">
            {session.paused ? (
              <button className="zbtn main" onClick={resume} aria-label="Resume"><Icon name="play" size={26} /></button>
            ) : (
              <button className="zbtn main" onClick={pause} aria-label="Pause"><Icon name="pause" size={26} /></button>
            )}
            <button className="zbtn" onClick={() => finish(false)} aria-label="End session"><Icon name="stop" size={20} /></button>
          </div>
          <label className="zen-vol">
            <Icon name="volume" size={18} />
            <input type="range" min="0" max="1" step="0.01" value={volume}
              onChange={(e) => { const v = Number(e.target.value); setVolume(v); remember('volume', v); audio.current?.setVolume(v); }} />
          </label>
          <div className="zen-sounds">
            {SOUNDS.map((s) => (
              <button key={s.id} className={sound === s.id ? 'on' : ''} onClick={() => choose(s.id)}>{s.name}</button>
            ))}
          </div>
        </div>
      </div>,
      document.body
    );
  }

  return (
    <div className="stack">
      <div className="segmented med-views">
        {[['timer', 'Meditate'], ['chalisa', 'Hanuman Chalisa']].map(([id, name]) => (
          <button key={id} className={view === id ? 'on' : ''} aria-pressed={view === id}
            onClick={() => { stopPreview(); setView(id); remember('view', id); }}>{name}</button>
        ))}
      </div>

      {view === 'timer' && <section className="card hero-card med-hero">
        <p className="eyebrow">Stillness</p>
        <h2>Meditate</h2>
        <p className="muted">Choose a length and a soundscape, then settle in. A soft bell marks the start and the end.</p>
        {done && (
          <div className="done-banner">
            {done.completed ? 'Session complete' : 'Session ended'} · {done.minutes} min
            {done.minutes >= 0.5 ? ' logged' : ''}. Well done.
          </div>
        )}

        <h3 className="label">Duration</h3>
        <div className="chips">
          {PRESETS.map((m) => (
            <button key={m} className={`chip ${!custom && minutes === m ? 'on' : ''}`}
              onClick={() => { setMinutes(m); setCustom(''); remember('minutes', m); }}>
              {m} min
            </button>
          ))}
          <label className={`chip custom ${custom ? 'on' : ''}`}>
            <input type="number" min="1" max="240" inputMode="numeric" placeholder="Custom" value={custom}
              onChange={(e) => setCustom(e.target.value)} aria-label="Custom minutes" />
            <span>min</span>
          </label>
        </div>

        <h3 className="label">Soundscape <span className="muted"> · tap to preview</span></h3>
        <div className="sound-grid">
          {SOUNDS.map((s) => (
            <button key={s.id} className={`sound ${sound === s.id ? 'on' : ''} snd-${s.id}`} onClick={() => choose(s.id)}>
              <strong>{s.name}</strong>
              <span>{s.desc}</span>
            </button>
          ))}
        </div>

        <div className="med-options">
          <label className="switch">
            <input type="checkbox" checked={breath} onChange={(e) => { setBreath(e.target.checked); remember('breath', e.target.checked); }} />
            <span>Breathing guide</span>
          </label>
          <label className="vol">
            <Icon name="volume" size={18} />
            <input type="range" min="0" max="1" step="0.01" value={volume}
              onChange={(e) => { const v = Number(e.target.value); setVolume(v); remember('volume', v); preview.current?.setVolume(v); }} aria-label="Volume" />
          </label>
        </div>

        <button className="btn primary big-btn" onClick={start} disabled={custom !== '' && !(Number(custom) >= 1)}>
          <Icon name="play" size={18} /> Begin {custom ? Number(custom) || '' : minutes} min
        </button>
      </section>}

      {view === 'chalisa' && <Chalisa days={stats?.chalisa} today={today} onLogged={loadStats} />}

      <Stats stats={stats} today={today} />
    </div>
  );
}

function BreathLabel() {
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    const t0 = Date.now();
    const id = setInterval(() => setPhase(Math.floor((Date.now() - t0) / 4000) % 2), 200);
    return () => clearInterval(id);
  }, []);
  return phase === 0 ? 'breathe in' : 'breathe out';
}

function Stats({ stats, today }) {
  if (!stats) return null;
  const map = Object.fromEntries(stats.days.map((d) => [d.day, Number(d.minutes)]));
  let streak = 0;
  let d = map[today] ? today : addDays(today, -1);
  while (map[d]) { streak++; d = addDays(d, -1); }
  const total = stats.days.reduce((s, x) => s + Number(x.minutes), 0);
  const sessions = stats.days.reduce((s, x) => s + Number(x.sessions), 0);
  const last = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  const max = Math.max(10, ...last.map((x) => map[x] || 0));
  const week = last.slice(7).reduce((s, x) => s + (map[x] || 0), 0);

  return (
    <section className="card">
      <div className="card-head"><h2>Your practice</h2></div>
      <div className="stat-row">
        <div className="stat"><strong>{streak}</strong><span>day streak</span></div>
        <div className="stat"><strong>{Math.round(week)}</strong><span>min this week</span></div>
        <div className="stat"><strong>{Math.round(total)}</strong><span>total minutes</span></div>
        <div className="stat"><strong>{sessions}</strong><span>sessions</span></div>
      </div>
      <div className="spark">
        {last.map((x) => (
          <div key={x} className="spark-col" title={`${x}: ${Math.round(map[x] || 0)} min`}>
            <div className="spark-bar" style={{ height: `${((map[x] || 0) / max) * 100}%` }} />
            <span>{parse(x).toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
