'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { todayStr } from '@/lib/dates';
import { toast } from './shared';

const DAY = 86_400_000;
const pad = (n) => String(n).padStart(2, '0');
const num = (n) => Math.floor(n).toLocaleString();
const LS = 'time:birth';

// The moment `y` years and `m` months after `b` (day clamped to the month's length, so a 31st birthday stays in its month).
function shift(b, y, m) {
  const t = new Date(b.getFullYear() + y, b.getMonth() + m, 1, b.getHours(), b.getMinutes(), b.getSeconds());
  t.setDate(Math.min(b.getDate(), new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate()));
  return t;
}

// Whole calendar days from `from` until `to`, then the leftover h/m/s (calendar days, so DST changes don't skew it).
function daysAndClock(from, to) {
  let d = 0;
  const a = new Date(from);
  for (;;) {
    const next = new Date(a);
    next.setDate(next.getDate() + 1);
    if (next > to) break;
    a.setTime(next.getTime());
    d++;
  }
  const s = Math.floor((to - a) / 1000);
  return { d, h: Math.floor(s / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

function life(b, now) {
  let years = now.getFullYear() - b.getFullYear();
  if (shift(b, years, 0) > now) years--;
  let months = 0;
  while (months < 11 && shift(b, years, months + 1) <= now) months++;
  const last = shift(b, years, 0);
  const next = shift(b, years + 1, 0);
  const ms = now - b;
  return {
    years,
    months,
    ...daysAndClock(shift(b, years, months), now),
    exact: years + (now - last) / (next - last),
    totalDays: ms / DAY,
    next,
    nextAge: years + 1,
    toBirthday: daysAndClock(now, next),
    birthdayToday: last.toDateString() === now.toDateString(),
  };
}

function year(now) {
  const y = now.getFullYear();
  const start = new Date(y, 0, 1);
  const end = new Date(y + 1, 0, 1);
  const length = Math.round((end - start) / DAY);
  const dayNo = daysAndClock(start, now).d + 1;
  return {
    y,
    length,
    dayNo,
    pct: ((now - start) / (end - start)) * 100,
    left: daysAndClock(now, end),
  };
}

// A clock that re-renders ~20 times a second so the decimals visibly run.
function useNow() {
  const [now, setNow] = useState(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 50);
    return () => clearInterval(id);
  }, []);
  return now;
}

// "3d 12:24:41"
const countdown = (c) => `${c.d}d ${pad(c.h)}:${pad(c.m)}:${pad(c.s)}`;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

export default function TimeTab() {
  const now = useNow();
  const [birth, setBirth] = useState(null); // { date: 'YYYY-MM-DD', time: 'HH:MM' | '' }
  const [loaded, setLoaded] = useState(false);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    try {
      const cached = JSON.parse(localStorage.getItem(LS));
      if (cached?.date) setBirth(cached);
    } catch {}
    api('/api/settings')
      .then((s) => {
        if (s.birth?.date) {
          setBirth(s.birth);
          localStorage.setItem(LS, JSON.stringify(s.birth));
        }
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  const save = async (b) => {
    await api('/api/settings', { method: 'POST', body: { key: 'birth', value: b } });
    setBirth(b);
    localStorage.setItem(LS, JSON.stringify(b));
    setEditing(false);
  };

  if (!now) return <div className="loading">Loading…</div>;
  const yr = year(now);

  return (
    <div className="stack time-tab">
      <section className="card hero-card">
        <p className="eyebrow">The year {yr.y}</p>
        <h2>Day {yr.dayNo} of {yr.length}</h2>
        <div className="big-num">
          {yr.pct.toFixed(5)}<small>%</small>
        </div>
        <div className="bar year-bar"><div style={{ width: yr.pct + '%' }} /></div>
        <p className="time-line"><strong>{countdown(yr.left)}</strong> left until {yr.y + 1}</p>
      </section>

      <section className="card">
        {!birth || editing ? (
          loaded || birth ? (
            <BirthForm initial={birth} onSave={save} onCancel={birth ? () => setEditing(false) : null} />
          ) : (
            <div className="loading">Loading…</div>
          )
        ) : (
          <Life birth={birth} now={now} onEdit={() => setEditing(true)} />
        )}
      </section>
    </div>
  );
}

function Life({ birth, now, onEdit }) {
  const [y, m, d] = birth.date.split('-').map(Number);
  const [hh, mm] = (birth.time || '00:00').split(':').map(Number);
  const b = new Date(y, m - 1, d, hh, mm);
  if (b > now) {
    return (
      <>
        <p className="muted">That date of birth is in the future.</p>
        <button className="btn small" onClick={onEdit}>Change it</button>
      </>
    );
  }
  const L = life(b, now);
  const born = b.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) + (birth.time ? ', ' + birth.time : '');

  return (
    <>
      <div className="card-head">
        <div>
          <p className="eyebrow">Your life so far</p>
          <h2>You have lived</h2>
          <p className="muted">Born {born}</p>
        </div>
        <button className="btn ghost small" onClick={onEdit}>Edit</button>
      </div>
      <div className="big-num">
        {L.exact.toFixed(7)}<small>years</small>
      </div>
      <p className="time-line">
        <strong>{plural(L.years, 'year')}, {plural(L.months, 'month')}, {plural(L.d, 'day')}</strong> · {num(L.totalDays)} days in all
      </p>
      <p className="time-line">
        {L.birthdayToday ? 'Happy birthday! 🎉 ' : ''}Turning {L.nextAge} in <strong>{countdown(L.toBirthday)}</strong>
      </p>
    </>
  );
}

function BirthForm({ initial, onSave, onCancel }) {
  const [date, setDate] = useState(initial?.date || '');
  const [time, setTime] = useState(initial?.time || '');
  const [busy, setBusy] = useState(false);
  const future = date && date > todayStr();
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!date || future) return;
        setBusy(true);
        try {
          await onSave({ date, time });
        } catch (err) {
          toast(err);
        } finally {
          setBusy(false);
        }
      }}
    >
      <p className="eyebrow">Your life so far</p>
      <h2>When were you born?</h2>
      <p className="muted">Enter your date of birth to see exactly how long you have lived, counting live.</p>
      <div className="date-row birth-row">
        <label className="field">
          Date of birth
          <input type="date" value={date} max={todayStr()} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <label className="field">
          <span>Time of birth <span className="opt">(optional)</span></span>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
      </div>
      {future && <p className="error">Date of birth can’t be in the future.</p>}
      <div className="form-actions">
        {onCancel && <button type="button" className="btn" onClick={onCancel}>Cancel</button>}
        <button className="btn primary" disabled={!date || future || busy}>{busy ? 'Saving…' : 'Start counting'}</button>
      </div>
    </form>
  );
}
