'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { addDays, nice, parse } from '@/lib/dates';
import { Check, Empty, RowMenu, toast, useToday } from './shared';

const LENGTHS = [7, 21, 30, 40, 75, 100];
const diff = (a, b) => Math.round((parse(b) - parse(a)) / 86400000); // days from a to b
const shortDate = (d) => nice(d, { month: 'short', day: 'numeric', year: 'numeric' });

export default function StreaksTab() {
  const today = useToday();
  const [data, setData] = useState(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api('/api/streaks');
      const logs = {};
      for (const l of r.logs) (logs[l.task_id] ||= new Set()).add(l.day);
      setData({ ...r, logs });
    } catch (e) {
      toast(e);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const toggle = async (taskId, day, done) => {
    setData((d) => {
      const s = new Set(d.logs[taskId]);
      done ? s.add(day) : s.delete(day);
      return { ...d, logs: { ...d.logs, [taskId]: s } };
    });
    api('/api/streaks/log', { method: 'POST', body: { taskId, day, done } }).catch((e) => (toast(e), load()));
  };

  if (!data) return <div className="loading">Loading…</div>;
  const active = data.streaks.filter((s) => !s.end_day || s.end_day >= today);
  const finished = data.streaks.filter((s) => s.end_day && s.end_day < today);

  return (
    <div className="stack">
      <section className="card hero-card">
        <div className="card-head">
          <div>
            <p className="eyebrow">Commitments</p>
            <h2>Streaks</h2>
            <p className="muted">Commit to one or more tasks for a stretch of days and tick them off daily.</p>
          </div>
          {!creating && <button className="btn primary" onClick={() => setCreating(true)}>New streak</button>}
        </div>
        {creating && <NewStreak today={today} onCancel={() => setCreating(false)} onCreated={() => { setCreating(false); load(); }} />}
        {!creating && data.streaks.length === 0 && <Empty>No streaks yet. Start one, for example “40 days of morning walks”.</Empty>}
      </section>

      {active.map((s) => (
        <StreakCard key={s.id} s={s} tasks={data.tasks.filter((t) => t.streak_id === s.id)} logs={data.logs} today={today} toggle={toggle} reload={load} />
      ))}
      {finished.length > 0 && <h3 className="section-label">Finished</h3>}
      {finished.map((s) => (
        <StreakCard key={s.id} s={s} tasks={data.tasks.filter((t) => t.streak_id === s.id)} logs={data.logs} today={today} toggle={toggle} reload={load} />
      ))}
    </div>
  );
}

function NewStreak({ today, onCancel, onCreated }) {
  const [title, setTitle] = useState('');
  const [tasks, setTasks] = useState(['']);
  const [start, setStart] = useState(today);
  const [hasEnd, setHasEnd] = useState(true);
  const [end, setEnd] = useState(addDays(today, 29));
  const [busy, setBusy] = useState(false);
  const len = hasEnd && end >= start ? diff(start, end) + 1 : null;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api('/api/streaks', {
        method: 'POST',
        body: { title: title || tasks.find((t) => t.trim()) || '', start_day: start, end_day: hasEnd ? end : null, tasks },
      });
      onCreated();
    } catch (err) {
      toast(err);
      setBusy(false);
    }
  };

  return (
    <form className="new-streak" onSubmit={submit}>
      <label className="field">
        <span>Name</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. 40-day reset" maxLength={200} autoFocus />
      </label>
      <div className="field">
        <span>Tasks to do every day</span>
        {tasks.map((t, i) => (
          <div key={i} className="task-input">
            <input value={t} onChange={(e) => setTasks(tasks.map((x, j) => (j === i ? e.target.value : x)))} placeholder={i === 0 ? 'e.g. Walk 10,000 steps' : 'Another task'} maxLength={300} />
            {tasks.length > 1 && <button type="button" className="btn ghost small danger" onClick={() => setTasks(tasks.filter((_, j) => j !== i))} aria-label="Remove task">✕</button>}
          </div>
        ))}
        <button type="button" className="btn small" onClick={() => setTasks([...tasks, ''])}>+ Add task</button>
      </div>
      <div className="date-row">
        <label className="field">
          <span>Start date</span>
          <input type="date" value={start} onChange={(e) => setStart(e.target.value)} required />
        </label>
        <label className="field">
          <span>End date</span>
          <input type="date" value={hasEnd ? end : ''} min={start} disabled={!hasEnd} onChange={(e) => setEnd(e.target.value)} />
        </label>
      </div>
      <div className="chips">
        {LENGTHS.map((n) => (
          <button type="button" key={n} className={`chip ${hasEnd && len === n ? 'on' : ''}`} onClick={() => { setHasEnd(true); setEnd(addDays(start, n - 1)); }}>
            {n} days
          </button>
        ))}
        <button type="button" className={`chip ${!hasEnd ? 'on' : ''}`} onClick={() => setHasEnd(!hasEnd)}>No end date</button>
      </div>
      <p className="muted small-text">{hasEnd ? (len ? `${len} days · ends ${shortDate(end)}` : 'End date must be after the start') : 'Open-ended: runs until you stop it'}</p>
      <div className="form-actions">
        <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>
        <button className="btn primary" disabled={busy || !tasks.some((t) => t.trim()) || (hasEnd && !len)}>Start streak</button>
      </div>
    </form>
  );
}

function StreakCard({ s, tasks, logs, today, toggle, reload }) {
  const [sel, setSel] = useState(null);
  const [editing, setEditing] = useState(false);
  const last = s.end_day && s.end_day < today ? s.end_day : today; // last day that can count so far
  const upcoming = s.start_day > today;
  const selected = sel || (upcoming ? s.start_day : last);

  const isDone = (d) => tasks.length > 0 && tasks.every((t) => logs[t.id]?.has(d));
  const partial = (d) => tasks.some((t) => logs[t.id]?.has(d));

  const totalDays = s.end_day ? diff(s.start_day, s.end_day) + 1 : null;
  const elapsed = upcoming ? 0 : diff(s.start_day, last) + 1;
  const days = Array.from({ length: totalDays ?? Math.max(elapsed, 7) }, (_, i) => addDays(s.start_day, i));
  let doneCount = 0;
  for (let i = 0; i < elapsed; i++) if (isDone(addDays(s.start_day, i))) doneCount++;

  // current streak (today counts once done; an unticked today doesn't break it yet)
  let cur = 0;
  let d = isDone(last) || last !== today ? last : addDays(last, -1);
  while (d >= s.start_day && isDone(d)) { cur++; d = addDays(d, -1); }
  let best = 0, run = 0;
  for (let i = 0; i < elapsed; i++) { run = isDone(addDays(s.start_day, i)) ? run + 1 : 0; best = Math.max(best, run); }

  const denom = totalDays ?? elapsed;
  const status = upcoming ? `Starts ${shortDate(s.start_day)}` : s.end_day && s.end_day < today ? 'Finished' : totalDays ? `Day ${elapsed} of ${totalDays}` : `Day ${elapsed}`;
  const canEdit = selected <= today && selected >= s.start_day;

  const remove = async () => {
    if (!confirm(`Delete the streak "${s.title}" and all its history?`)) return;
    await api('/api/streaks?id=' + s.id, { method: 'DELETE' }).catch(toast);
    reload();
  };
  const patch = async (body) => {
    try {
      await api('/api/streaks', { method: 'PATCH', body: { id: s.id, ...body } });
      reload();
    } catch (e) {
      toast(e);
    }
  };

  return (
    <section className="card streak-card">
      <div className="card-head">
        <div>
          <h2>{s.title}</h2>
          <p className="muted">
            {shortDate(s.start_day)} → {s.end_day ? shortDate(s.end_day) : 'no end date'} · <span className="status">{status}</span>
          </p>
        </div>
        <RowMenu onEdit={() => setEditing(!editing)} onDelete={remove} />
      </div>

      {editing && <EditStreak s={s} tasks={tasks} patch={patch} onClose={() => setEditing(false)} />}

      <div className="streak-body">
        <div className="streak-score">
          <ScoreRing done={doneCount} total={denom} />
          <div className="mini-stats">
            <div><strong>{cur}</strong><span>current streak</span></div>
            <div><strong>{best}</strong><span>best streak</span></div>
            {totalDays && !upcoming && <div><strong>{Math.max(0, totalDays - elapsed)}</strong><span>days left</span></div>}
          </div>
        </div>

        <div className="streak-day">
          <p className="day-label">
            {selected === today ? 'Today' : nice(selected, { weekday: 'long', month: 'short', day: 'numeric' })}
            {sel && sel !== last && <button className="link-btn" onClick={() => setSel(null)}>back to {last === today ? 'today' : 'last day'}</button>}
          </p>
          {upcoming && !sel ? (
            <p className="muted small-text">This streak hasn’t started yet.</p>
          ) : (
            <ul className="list">
              {tasks.map((t) => {
                const on = !!logs[t.id]?.has(selected);
                return (
                  <li key={t.id} className={`row ${on ? 'is-done' : ''}`}>
                    <Check big checked={on} onChange={(v) => canEdit ? toggle(t.id, selected, v) : toast('You can only mark days that have started')} label={t.title} />
                    <div className="row-main"><div className="row-title">{t.title}</div></div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <h3 className="label">Progress <span className="muted">· tap a day to change it</span></h3>
      <div className="dots">
        {days.map((day, i) => {
          const future = day > today || (s.end_day && day > s.end_day);
          const st = isDone(day) ? 'done' : future ? 'future' : partial(day) ? 'partial' : day === today ? 'today' : 'missed';
          return (
            <button key={day} className={`dot ${st} ${day === selected ? 'sel' : ''}`} disabled={future}
              onClick={() => setSel(day)} title={`Day ${i + 1} · ${nice(day)}`} aria-label={`Day ${i + 1}, ${day}, ${st}`}>
              {i + 1}
            </button>
          );
        })}
      </div>
      {!upcoming && <ProgressChart s={s} totalDays={totalDays} elapsed={elapsed} isDone={isDone} />}
    </section>
  );
}

function ScoreRing({ done, total }) {
  const R = 46, C = 2 * Math.PI * R;
  const pct = total ? done / total : 0;
  return (
    <div className="score-ring">
      <svg viewBox="0 0 110 110">
        <circle cx="55" cy="55" r={R} className="ring-bg" />
        <circle cx="55" cy="55" r={R} className="ring-fg" strokeDasharray={C} strokeDashoffset={C * (1 - pct)} />
      </svg>
      <div className="score-text"><strong>{done}<small>/{total}</small></strong><span>days done</span></div>
    </div>
  );
}

// Cumulative days completed vs. a perfect run.
function ProgressChart({ s, totalDays, elapsed, isDone }) {
  const span = totalDays ?? elapsed;
  if (span < 2) return null;
  const W = 600, H = 160, pad = { l: 34, r: 12, t: 12, b: 24 };
  const x = (i) => pad.l + (i / (span - 1)) * (W - pad.l - pad.r);
  const y = (v) => H - pad.b - (v / span) * (H - pad.t - pad.b);
  let c = 0;
  const pts = [];
  for (let i = 0; i < elapsed; i++) {
    if (isDone(addDays(s.start_day, i))) c++;
    pts.push([x(i), y(c)]);
  }
  const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const area = pts.length ? `${line} L${pts[pts.length - 1][0].toFixed(1)} ${y(0)} L${x(0)} ${y(0)} Z` : '';
  const ticks = [0, Math.round(span / 2), span];
  return (
    <svg className="pchart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${c} of ${span} days completed`}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="grid-line" />
          <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" className="axis">{t}</text>
        </g>
      ))}
      <line x1={x(0)} y1={y(1)} x2={x(span - 1)} y2={y(span)} className="ideal" />
      <path d={area} className="area" />
      <path d={line} className="line" />
      {pts.length > 0 && <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="4" className="end-dot" />}
      <text x={x(0)} y={H - 6} className="axis">Day 1</text>
      <text x={x(span - 1)} y={H - 6} textAnchor="end" className="axis">Day {span}</text>
    </svg>
  );
}

function EditStreak({ s, tasks, patch, onClose }) {
  const [title, setTitle] = useState(s.title);
  const [start, setStart] = useState(s.start_day);
  const [end, setEnd] = useState(s.end_day || '');
  const [newTask, setNewTask] = useState('');
  return (
    <div className="edit-streak">
      <label className="field"><span>Name</span><input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <div className="date-row">
        <label className="field"><span>Start date</span><input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></label>
        <label className="field"><span>End date (blank = none)</span><input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} /></label>
      </div>
      <div className="field">
        <span>Tasks</span>
        {tasks.map((t) => (
          <div key={t.id} className="task-input">
            <input defaultValue={t.title} onBlur={(e) => e.target.value.trim() && e.target.value !== t.title && patch({ renameTask: { id: t.id, title: e.target.value } })} />
            <button className="btn ghost small danger" onClick={() => confirm(`Remove "${t.title}" and its ticks?`) && patch({ removeTask: t.id })} aria-label="Remove task">✕</button>
          </div>
        ))}
        <div className="task-input">
          <input value={newTask} onChange={(e) => setNewTask(e.target.value)} placeholder="Add a task" />
          <button className="btn small" disabled={!newTask.trim()} onClick={() => { patch({ addTask: newTask }); setNewTask(''); }}>Add</button>
        </div>
      </div>
      <div className="form-actions">
        <button className="btn ghost" onClick={onClose}>Close</button>
        <button className="btn primary" onClick={async () => { await patch({ title, start_day: start, end_day: end || null }); onClose(); }}>Save</button>
      </div>
    </div>
  );
}
