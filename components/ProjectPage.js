'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { addDays, nice, parse, weekStart } from '@/lib/dates';
import { COLORS, MODULES, metricState, projectProgress } from '@/lib/projects';
import { Check, Empty, RowMenu, toast, useToday } from './shared';
import { ColorPicker, ModulePicker, dueLabel, projectsChanged } from './ProjectsTab';

const PRIORITIES = ['None', 'Low', 'Medium', 'High'];
const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
const fmtDur = (m) => {
  m = Math.round(m);
  const h = Math.floor(m / 60), r = m % 60;
  return h ? `${h}h${r ? ` ${r}m` : ''}` : `${r}m`;
};
const fmtNum = (n) => (Math.round(n * 100) / 100).toLocaleString();

export default function ProjectPage({ id, onDeleted }) {
  const today = useToday();
  const [data, setData] = useState(null);
  const [settings, setSettings] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api('/api/projects?id=' + id));
    } catch (e) {
      toast(e);
    }
  }, [id]);
  useEffect(() => { setData(null); load(); }, [load]);

  if (!data) return <div className="loading">Loading…</div>;
  const { project: p, items, entries } = data;
  const color = COLORS[p.color] || COLORS.gold;
  const has = (m) => p.modules.includes(m);

  // optimistic local updates
  const setItems = (fn) => setData((d) => ({ ...d, items: fn(d.items) }));
  const setEntries = (fn) => setData((d) => ({ ...d, entries: fn(d.entries) }));
  const run = (promise) => promise.then(() => projectsChanged()).catch((e) => { toast(e); load(); });

  const addItem = async (body) => {
    const it = await api('/api/projects/items', { method: 'POST', body: { project_id: p.id, ...body } });
    setItems((xs) => [...xs, it]);
    projectsChanged();
    return it;
  };
  const patchItem = (it, changes) => {
    setItems((xs) => xs.map((x) => (x.id === it.id ? { ...x, ...changes } : x)));
    run(api('/api/projects/items', { method: 'PATCH', body: { id: it.id, ...changes } }));
  };
  const removeItem = (it, what = 'this') => {
    if (!confirm(`Delete ${what}?`)) return;
    setItems((xs) => xs.filter((x) => x.id !== it.id));
    setEntries((es) => es.filter((e) => e.item_id !== it.id));
    run(api('/api/projects/items?id=' + it.id, { method: 'DELETE' }));
  };
  const addEntry = async (body) => {
    const e = await api('/api/projects/entries', { method: 'POST', body: { project_id: p.id, ...body } });
    setEntries((es) => [...es, e]);
    projectsChanged();
  };
  const removeEntry = (e) => {
    setEntries((es) => es.filter((x) => x.id !== e.id));
    run(api('/api/projects/entries?id=' + e.id, { method: 'DELETE' }));
  };
  const toggleCheckin = (day, done) => {
    setEntries((es) => [...es.filter((e) => !(e.kind === 'checkin' && e.day === day)), ...(done ? [{ id: 'tmp' + day, kind: 'checkin', day, value: 1 }] : [])]);
    run(api('/api/projects/entries', { method: 'POST', body: { project_id: p.id, kind: 'checkin', day, done } }));
  };
  const saveProject = async (changes) => {
    try {
      const np = await api('/api/projects', { method: 'PATCH', body: { id: p.id, ...changes } });
      setData((d) => ({ ...d, project: np }));
      projectsChanged();
      return true;
    } catch (e) {
      toast(e);
      return false;
    }
  };
  const deleteProject = async () => {
    if (!confirm(`Delete the project "${p.title}" and everything in it? This cannot be undone.`)) return;
    try {
      await api('/api/projects?id=' + p.id, { method: 'DELETE' });
      projectsChanged();
      onDeleted();
    } catch (e) {
      toast(e);
    }
  };

  const pct = Math.round(projectProgress(p, items, entries) * 100);
  const tasks = items.filter((i) => i.kind === 'task');
  const nextMilestone = items.filter((i) => i.kind === 'milestone' && !i.done).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'))[0];
  const workMin = entries.filter((e) => e.kind === 'work').reduce((s, e) => s + Number(e.value), 0);
  const checkDays = new Set(entries.filter((e) => e.kind === 'checkin').map((e) => e.day));

  return (
    <div className="stack project-page" style={{ '--pc': color }}>
      <section className="card project-hero">
        <div className="card-head">
          <div className="ph-text">
            <p className="eyebrow pc-eyebrow">Project{p.status !== 'active' ? ` · ${p.status === 'done' ? 'completed' : 'paused'}` : ''}</p>
            <h2>{p.title}</h2>
            {p.description && <p className="muted ph-desc">{p.description}</p>}
          </div>
          <div className="ph-actions">
            <button className="btn small" onClick={() => setSettings(!settings)}>{settings ? 'Close' : 'Customise'}</button>
          </div>
        </div>

        {settings && <Settings p={p} save={saveProject} onDelete={deleteProject} onClose={() => setSettings(false)} />}

        <div className="ph-body">
          <Ring pct={pct} label={p.progress_mode === 'manual' ? 'progress' : 'auto progress'} />
          <div className="ph-stats">
            {p.target_date && (
              <div className={daysBetween(today, p.target_date) < 0 && p.status !== 'done' ? 'late' : ''}>
                <strong>{p.status === 'done' ? 'Done' : dueLabel(p.target_date, today)}</strong>
                <span>target {nice(p.target_date, { month: 'short', day: 'numeric', year: 'numeric' })}</span>
              </div>
            )}
            {has('tasks') && <div><strong>{tasks.filter((t) => t.done).length}/{tasks.length}</strong><span>tasks done</span></div>}
            {has('milestones') && <div><strong className="clip">{nextMilestone ? nextMilestone.title : '—'}</strong><span>next milestone</span></div>}
            {has('worklog') && <div><strong>{fmtDur(workMin)}</strong><span>time invested</span></div>}
            {has('checkin') && <div><strong>{checkDays.size}</strong><span>days checked in</span></div>}
          </div>
        </div>
        {p.progress_mode === 'manual' && (
          <label className="field manual-progress">
            <span>Progress: {p.progress}%</span>
            <input type="range" min="0" max="100" step="5" defaultValue={p.progress}
              onPointerUp={(e) => saveProject({ progress: Number(e.target.value) })}
              onKeyUp={(e) => saveProject({ progress: Number(e.target.value) })} />
          </label>
        )}
      </section>

      {p.modules.length === 0 && <section className="card"><Empty>This page has no sections. Tap “Customise” to add some.</Empty></section>}
      {MODULES.filter((m) => has(m.id)).map((m) => {
        const props = { p, items, entries, today, addItem, patchItem, removeItem, addEntry, removeEntry };
        if (m.id === 'tasks') return <Tasks key={m.id} {...props} />;
        if (m.id === 'milestones') return <Milestones key={m.id} {...props} />;
        if (m.id === 'metrics') return <Metrics key={m.id} {...props} />;
        if (m.id === 'checkin') return <Checkin key={m.id} p={p} days={checkDays} today={today} toggle={toggleCheckin} />;
        if (m.id === 'worklog') return <WorkLog key={m.id} {...props} />;
        if (m.id === 'notes') return <Notes key={m.id} {...props} />;
        return null;
      })}
    </div>
  );
}

function Ring({ pct, label }) {
  const R = 46, C = 2 * Math.PI * R;
  return (
    <div className="score-ring">
      <svg viewBox="0 0 110 110">
        <circle cx="55" cy="55" r={R} className="ring-bg" />
        <circle cx="55" cy="55" r={R} className="ring-fg pc-stroke" strokeDasharray={C} strokeDashoffset={C * (1 - pct / 100)} />
      </svg>
      <div className="score-text"><strong>{pct}<small>%</small></strong><span>{label}</span></div>
    </div>
  );
}

function Settings({ p, save, onDelete, onClose }) {
  const [f, setF] = useState({
    title: p.title, description: p.description, target_date: p.target_date || '', color: p.color, modules: p.modules,
    progress_mode: p.progress_mode, checkin_label: p.checkin_label || 'Worked on this today?', status: p.status,
  });
  const set = (k, v) => setF({ ...f, [k]: v });
  return (
    <div className="edit-streak project-settings">
      <label className="field"><span>Name</span><input value={f.title} onChange={(e) => set('title', e.target.value)} /></label>
      <label className="field"><span>Description</span><textarea rows={2} value={f.description} onChange={(e) => set('description', e.target.value)} /></label>
      <div className="date-row">
        <label className="field"><span>Target date</span><input type="date" value={f.target_date} onChange={(e) => set('target_date', e.target.value)} /></label>
        <label className="field"><span>Status</span>
          <select value={f.status} onChange={(e) => set('status', e.target.value)}>
            <option value="active">In progress</option><option value="paused">Paused</option><option value="done">Completed</option>
          </select>
        </label>
      </div>
      <div className="field"><span>Colour</span><ColorPicker value={f.color} onChange={(v) => set('color', v)} /></div>
      <div className="field"><span>Sections</span><ModulePicker value={f.modules} onChange={(v) => set('modules', v)} /></div>
      {f.modules.includes('checkin') && (
        <label className="field"><span>Daily check-in question</span><input value={f.checkin_label} onChange={(e) => set('checkin_label', e.target.value)} /></label>
      )}
      <div className="field">
        <span>Progress</span>
        <div className="segmented">
          <button type="button" className={f.progress_mode === 'auto' ? 'on' : ''} onClick={() => set('progress_mode', 'auto')}>Automatic</button>
          <button type="button" className={f.progress_mode === 'manual' ? 'on' : ''} onClick={() => set('progress_mode', 'manual')}>Set it myself</button>
        </div>
        <p className="muted small-text">Automatic averages task and milestone completion and each tracker’s progress toward its target.</p>
      </div>
      <div className="form-actions spread">
        <button className="btn ghost danger" onClick={onDelete}>Delete project</button>
        <div className="form-actions">
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={!f.title.trim()} onClick={async () => { if (await save(f)) onClose(); }}>Save</button>
        </div>
      </div>
    </div>
  );
}

/* ───────── Tasks ───────── */
function Tasks({ items, today, addItem, patchItem, removeItem }) {
  const [title, setTitle] = useState('');
  const [due, setDue] = useState('');
  const [priority, setPriority] = useState(0);
  const [showDone, setShowDone] = useState(false);
  const tasks = items.filter((i) => i.kind === 'task');
  const open = tasks.filter((t) => !t.done).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999') || b.priority - a.priority || a.id - b.id);
  const done = tasks.filter((t) => t.done);

  const row = (t) => {
    const overdue = !t.done && t.due && t.due < today;
    return (
      <li key={t.id} className={`row ${t.done ? 'is-done' : ''}`}>
        <Check checked={t.done} onChange={(v) => patchItem(t, { done: v })} label={t.title} />
        <div className="row-main">
          <div className="row-title">{t.priority > 0 && <span className={`prio p${t.priority}`} title={PRIORITIES[t.priority] + ' priority'} />}{t.title}</div>
          {t.due && <div className={`row-sub ${overdue ? 'late' : ''}`}>{t.due === today ? 'Due today' : (overdue ? 'Overdue · ' : 'Due ') + nice(t.due)}</div>}
        </div>
        <RowMenu
          onEdit={() => { const v = prompt('Edit task', t.title); if (v?.trim()) patchItem(t, { title: v.trim() }); }}
          onDelete={() => removeItem(t, 'this task')}
        />
      </li>
    );
  };

  return (
    <section className="card">
      <div className="card-head"><div><p className="eyebrow pc-eyebrow">Tasks</p><h2>To do</h2></div>
        {tasks.length > 0 && <span className="muted">{done.length}/{tasks.length} done</span>}</div>
      <ul className="list">{open.map(row)}</ul>
      {open.length === 0 && <Empty>{tasks.length ? 'All tasks done. Nice.' : 'Break the goal into small, concrete tasks.'}</Empty>}
      <form className="add-form wrap" onSubmit={async (e) => {
        e.preventDefault();
        if (!title.trim()) return;
        try { await addItem({ kind: 'task', title, due: due || null, priority }); setTitle(''); setDue(''); setPriority(0); } catch (err) { toast(err); }
      }}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a task…" maxLength={300} />
        <input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due date" className="date-sm" />
        <select value={priority} onChange={(e) => setPriority(Number(e.target.value))} aria-label="Priority">
          {PRIORITIES.map((n, i) => <option key={n} value={i}>{i ? n : 'Priority'}</option>)}
        </select>
        <button className="btn primary" disabled={!title.trim()}>Add</button>
      </form>
      {done.length > 0 && (
        <>
          <button className="link-btn done-toggle" onClick={() => setShowDone(!showDone)}>{showDone ? 'Hide' : 'Show'} completed ({done.length})</button>
          {showDone && <ul className="list">{done.map(row)}</ul>}
        </>
      )}
    </section>
  );
}

/* ───────── Milestones ───────── */
function Milestones({ items, today, addItem, patchItem, removeItem }) {
  const [title, setTitle] = useState('');
  const [due, setDue] = useState('');
  const ms = items.filter((i) => i.kind === 'milestone').sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999') || a.id - b.id);
  return (
    <section className="card">
      <div className="card-head"><div><p className="eyebrow pc-eyebrow">Milestones</p><h2>Checkpoints</h2></div>
        {ms.length > 0 && <span className="muted">{ms.filter((m) => m.done).length}/{ms.length} reached</span>}</div>
      {ms.length === 0 ? <Empty>Add the big checkpoints between here and the finish line.</Empty> : (
        <ol className="timeline">
          {ms.map((m) => {
            const n = m.due ? daysBetween(today, m.due) : null;
            return (
              <li key={m.id} className={`tl-item ${m.done ? 'done' : ''} ${!m.done && n != null && n < 0 ? 'late' : ''}`}>
                <button className="tl-node" onClick={() => patchItem(m, { done: !m.done })} aria-label={m.done ? 'Mark not reached' : 'Mark reached'} />
                <div className="tl-body">
                  <div className="row-title">{m.title}</div>
                  <div className="row-sub">
                    {m.due ? nice(m.due, { month: 'short', day: 'numeric', year: 'numeric' }) : 'No date'}
                    {!m.done && n != null && <> · {n === 0 ? 'today' : n > 0 ? `in ${n} day${n === 1 ? '' : 's'}` : `${-n} days late`}</>}
                    {m.done && ' · reached'}
                  </div>
                </div>
                <RowMenu
                  onEdit={() => { const v = prompt('Edit milestone', m.title); if (v?.trim()) patchItem(m, { title: v.trim() }); }}
                  onDelete={() => removeItem(m, 'this milestone')}
                />
              </li>
            );
          })}
        </ol>
      )}
      <form className="add-form" onSubmit={async (e) => {
        e.preventDefault();
        if (!title.trim()) return;
        try { await addItem({ kind: 'milestone', title, due: due || null }); setTitle(''); setDue(''); } catch (err) { toast(err); }
      }}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a milestone…" maxLength={300} />
        <input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Milestone date" className="date-sm" />
        <button className="btn primary" disabled={!title.trim()}>Add</button>
      </form>
    </section>
  );
}

/* ───────── Trackers (metrics) ───────── */
function Metrics({ items, entries, today, addItem, removeItem, addEntry, removeEntry, patchItem }) {
  const [adding, setAdding] = useState(false);
  const metrics = items.filter((i) => i.kind === 'metric');
  return (
    <section className="card">
      <div className="card-head"><div><p className="eyebrow pc-eyebrow">Trackers</p><h2>Numbers</h2></div>
        {!adding && <button className="btn small" onClick={() => setAdding(true)}>+ New tracker</button>}</div>
      {adding && <NewMetric onCancel={() => setAdding(false)} onSave={async (b) => { await addItem(b); setAdding(false); }} />}
      {metrics.length === 0 && !adding && <Empty>Track a number toward a target: body weight, pages read, money saved, km run…</Empty>}
      <div className="metric-grid">
        {metrics.map((m) => (
          <MetricCard key={m.id} m={m} state={metricState(m, entries)} today={today} addEntry={addEntry} removeEntry={removeEntry}
            onDelete={() => removeItem(m, `the tracker "${m.title}" and its history`)}
            onEdit={() => {
              const t = prompt(`New target for ${m.title}${m.data.unit ? ` (${m.data.unit})` : ''}`, m.data.target ?? '');
              if (t !== null) patchItem(m, { data: { ...m.data, target: t } });
            }} />
        ))}
      </div>
    </section>
  );
}

function NewMetric({ onCancel, onSave }) {
  const [f, setF] = useState({ title: '', unit: '', mode: 'latest', start: '', target: '' });
  const set = (k, v) => setF({ ...f, [k]: v });
  return (
    <form className="metric-form" onSubmit={async (e) => {
      e.preventDefault();
      try { await onSave({ kind: 'metric', title: f.title, data: { unit: f.unit, mode: f.mode, start: f.start, target: f.target } }); } catch (err) { toast(err); }
    }}>
      <div className="segmented">
        <button type="button" className={f.mode === 'latest' ? 'on' : ''} onClick={() => set('mode', 'latest')}>Current value</button>
        <button type="button" className={f.mode === 'sum' ? 'on' : ''} onClick={() => set('mode', 'sum')}>Running total</button>
      </div>
      <p className="muted small-text">
        {f.mode === 'latest' ? 'Each entry replaces the last one, e.g. body weight 78 → 76 kg.' : 'Each entry adds up, e.g. +30 pages, +5 km, +₹2,000 saved.'}
      </p>
      <div className="metric-fields">
        <label className="field"><span>Name</span><input value={f.title} onChange={(e) => set('title', e.target.value)} placeholder={f.mode === 'latest' ? 'Body weight' : 'Pages read'} autoFocus /></label>
        <label className="field"><span>Unit</span><input value={f.unit} onChange={(e) => set('unit', e.target.value)} placeholder={f.mode === 'latest' ? 'kg' : 'pages'} maxLength={20} /></label>
        <label className="field"><span>{f.mode === 'latest' ? 'Starting value' : 'Already done'}</span><input type="number" step="any" value={f.start} onChange={(e) => set('start', e.target.value)} placeholder="0" /></label>
        <label className="field"><span>Target</span><input type="number" step="any" value={f.target} onChange={(e) => set('target', e.target.value)} placeholder={f.mode === 'latest' ? '70' : '1000'} /></label>
      </div>
      <div className="form-actions">
        <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>
        <button className="btn primary" disabled={!f.title.trim()}>Create tracker</button>
      </div>
    </form>
  );
}

function MetricCard({ m, state, today, addEntry, removeEntry, onDelete, onEdit }) {
  const [value, setValue] = useState('');
  const [day, setDay] = useState(today);
  const [showAll, setShowAll] = useState(false);
  const unit = m.data.unit ? ` ${m.data.unit}` : '';
  const delta = state.current - state.start;
  const recent = [...state.entries].reverse();

  return (
    <div className="metric">
      <div className="metric-head">
        <strong>{m.title}</strong>
        <RowMenu onEdit={onEdit} onDelete={onDelete} />
      </div>
      <div className="metric-value">
        <span className="big">{fmtNum(state.current)}</span><span className="unit">{unit}</span>
        {state.target != null && <span className="muted"> / {fmtNum(state.target)}{unit}</span>}
      </div>
      {state.progress != null && <div className="bar thin pc-bar"><div style={{ width: state.progress * 100 + '%' }} /></div>}
      <p className="muted small-text">
        {state.progress != null ? `${Math.round(state.progress * 100)}% · ` : ''}
        {m.data.mode === 'sum' ? `${state.entries.length} entr${state.entries.length === 1 ? 'y' : 'ies'}` : `${delta >= 0 ? '+' : ''}${fmtNum(delta)}${unit} since start`}
      </p>
      <Spark m={m} state={state} />
      <form className="add-form tight" onSubmit={async (e) => {
        e.preventDefault();
        if (value === '') return;
        try { await addEntry({ kind: 'metric', item_id: m.id, value: Number(value), day }); setValue(''); } catch (err) { toast(err); }
      }}>
        <input type="number" step="any" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)}
          placeholder={m.data.mode === 'sum' ? `+ add${unit}` : `today's value${unit}`} />
        <input type="date" value={day} max={today} onChange={(e) => setDay(e.target.value)} className="date-sm" aria-label="Entry date" />
        <button className="btn primary" disabled={value === ''}>Log</button>
      </form>
      {recent.length > 0 && (
        <ul className="entry-list">
          {(showAll ? recent : recent.slice(0, 3)).map((e) => (
            <li key={e.id}>
              <span>{nice(e.day, { month: 'short', day: 'numeric' })}</span>
              <span>{m.data.mode === 'sum' ? '+' : ''}{fmtNum(Number(e.value))}{unit}</span>
              <button className="btn ghost small danger" onClick={() => removeEntry(e)} aria-label="Delete entry">✕</button>
            </li>
          ))}
          {recent.length > 3 && <li><button className="link-btn" onClick={() => setShowAll(!showAll)}>{showAll ? 'Show less' : `Show all ${recent.length}`}</button></li>}
        </ul>
      )}
    </div>
  );
}

// Line of the tracked value over time (cumulative for running totals), with the target as a dashed line.
function Spark({ m, state }) {
  if (state.entries.length < 1) return null;
  let acc = state.start;
  const pts = [{ v: state.start }, ...state.entries.map((e) => ({ v: m.data.mode === 'sum' ? (acc += Number(e.value)) : Number(e.value) }))];
  const vals = pts.map((p) => p.v).concat(state.target != null ? [state.target] : []);
  const min = Math.min(...vals), max = Math.max(...vals);
  const W = 300, H = 70, pad = 6;
  const x = (i) => pad + (i / Math.max(1, pts.length - 1)) * (W - pad * 2);
  const y = (v) => (max === min ? H / 2 : H - pad - ((v - min) / (max - min)) * (H - pad * 2));
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.v).toFixed(1)}`).join(' ');
  return (
    <svg className="spark-line" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
      {state.target != null && <line x1="0" x2={W} y1={y(state.target)} y2={y(state.target)} className="target" />}
      <path d={d} className="line" vectorEffect="non-scaling-stroke" />
      <circle cx={x(pts.length - 1)} cy={y(pts[pts.length - 1].v)} r="3.5" className="end" />
    </svg>
  );
}

/* ───────── Daily check-in ───────── */
function Checkin({ p, days, today, toggle }) {
  const on = days.has(today);
  let streak = 0;
  let d = on ? today : addDays(today, -1);
  while (days.has(d)) { streak++; d = addDays(d, -1); }
  const start = weekStart(addDays(today, -7 * 17));
  const weeks = Array.from({ length: 18 }, (_, w) => Array.from({ length: 7 }, (_, i) => addDays(start, w * 7 + i)));
  const month = today.slice(0, 7);
  const thisMonth = [...days].filter((x) => x.startsWith(month)).length;

  return (
    <section className="card">
      <div className="card-head"><div><p className="eyebrow pc-eyebrow">Daily check-in</p><h2>{p.checkin_label || 'Worked on this today?'}</h2></div></div>
      <div className="checkin-row">
        <button className={`checkin-btn ${on ? 'on' : ''}`} onClick={() => toggle(today, !on)}>
          <span className={`check big ${on ? 'on' : ''}`} aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>
          <span>{on ? 'Done for today' : 'Check in for today'}</span>
        </button>
        <div className="mini-stats">
          <div><strong>{streak}</strong><span>day streak</span></div>
          <div><strong>{thisMonth}</strong><span>this month</span></div>
          <div><strong>{days.size}</strong><span>all time</span></div>
        </div>
      </div>
      <div className="heat-wrap">
        <div className="heat">
          {weeks.map((wk, i) => (
            <div key={i} className="heat-col">
              {wk.map((day) => (
                <button key={day} className={`heat-cell ${days.has(day) ? 'on' : ''} ${day === today ? 'today' : ''}`}
                  disabled={day > today} onClick={() => toggle(day, !days.has(day))} title={`${nice(day)}${days.has(day) ? ' · checked in' : ''}`} aria-label={day} />
              ))}
            </div>
          ))}
        </div>
      </div>
      <p className="muted small-text">Last 18 weeks · tap a square to fix a past day.</p>
    </section>
  );
}

/* ───────── Work log ───────── */
function WorkLog({ entries, today, addEntry, removeEntry }) {
  const [h, setH] = useState('');
  const [m, setM] = useState('');
  const [note, setNote] = useState('');
  const [day, setDay] = useState(today);
  const [showAll, setShowAll] = useState(false);
  const work = entries.filter((e) => e.kind === 'work');
  const total = work.reduce((s, e) => s + Number(e.value), 0);
  const ws = weekStart(today);
  const thisWeek = work.filter((e) => e.day >= ws).reduce((s, e) => s + Number(e.value), 0);
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(ws, -7 * (7 - i)));
  const perWeek = weeks.map((w) => work.filter((e) => e.day >= w && e.day < addDays(w, 7)).reduce((s, e) => s + Number(e.value), 0));
  const max = Math.max(60, ...perWeek);
  const recent = [...work].sort((a, b) => b.day.localeCompare(a.day) || b.id - a.id);
  const minutes = (Number(h) || 0) * 60 + (Number(m) || 0);

  return (
    <section className="card">
      <div className="card-head"><div><p className="eyebrow pc-eyebrow">Work log</p><h2>Time invested</h2></div></div>
      <div className="stat-row three">
        <div className="stat"><strong>{fmtDur(total)}</strong><span>total</span></div>
        <div className="stat"><strong>{fmtDur(thisWeek)}</strong><span>this week</span></div>
        <div className="stat"><strong>{work.length}</strong><span>sessions</span></div>
      </div>
      {work.length > 0 && (
        <div className="spark tall">
          {weeks.map((w, i) => (
            <div key={w} className="spark-col" title={`Week of ${nice(w)}: ${fmtDur(perWeek[i])}`}>
              <div className="spark-bar pc-fill" style={{ height: `${(perWeek[i] / max) * 100}%` }} />
              <span>{nice(w, { month: 'short', day: 'numeric' })}</span>
            </div>
          ))}
        </div>
      )}
      <form className="work-form" onSubmit={async (e) => {
        e.preventDefault();
        try { await addEntry({ kind: 'work', value: minutes, note, day }); setH(''); setM(''); setNote(''); } catch (err) { toast(err); }
      }}>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="What did you work on?" maxLength={1000} className="grow" />
        <div className="dur">
          <input type="number" min="0" max="24" inputMode="numeric" value={h} onChange={(e) => setH(e.target.value)} placeholder="0" aria-label="Hours" /><span>h</span>
          <input type="number" min="0" max="59" inputMode="numeric" value={m} onChange={(e) => setM(e.target.value)} placeholder="30" aria-label="Minutes" /><span>m</span>
        </div>
        <input type="date" value={day} max={today} onChange={(e) => setDay(e.target.value)} className="date-sm" aria-label="Date" />
        <button className="btn primary" disabled={minutes <= 0}>Log</button>
      </form>
      {recent.length > 0 && (
        <ul className="list">
          {(showAll ? recent : recent.slice(0, 5)).map((e) => (
            <li key={e.id} className="row">
              <div className="work-dur">{fmtDur(Number(e.value))}</div>
              <div className="row-main">
                <div className="row-title">{e.note || <span className="muted">No description</span>}</div>
                <div className="row-sub">{nice(e.day)}</div>
              </div>
              <RowMenu onDelete={() => confirm('Delete this entry?') && removeEntry(e)} />
            </li>
          ))}
        </ul>
      )}
      {recent.length > 5 && <button className="link-btn done-toggle" onClick={() => setShowAll(!showAll)}>{showAll ? 'Show less' : `Show all ${recent.length}`}</button>}
    </section>
  );
}

/* ───────── Notes ───────── */
function Notes({ items, addItem, patchItem, removeItem }) {
  const [body, setBody] = useState('');
  const [title, setTitle] = useState('');
  const [editing, setEditing] = useState(null);
  const notes = items.filter((i) => i.kind === 'note').sort((a, b) => b.id - a.id);
  return (
    <section className="card">
      <div className="card-head"><div><p className="eyebrow pc-eyebrow">Notes</p><h2>Journal &amp; ideas</h2></div></div>
      <form className="note-form" onSubmit={async (e) => {
        e.preventDefault();
        try { await addItem({ kind: 'note', title, body }); setBody(''); setTitle(''); } catch (err) { toast(err); }
      }}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title (optional)" maxLength={300} />
        <textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a note, plan or reflection…" />
        <div className="form-actions"><button className="btn primary" disabled={!body.trim()}>Save note</button></div>
      </form>
      {notes.length === 0 && <Empty>Nothing written yet.</Empty>}
      <div className="notes">
        {notes.map((n) => (
          <article key={n.id} className="note">
            {editing === n.id ? (
              <NoteEditor n={n} onSave={(c) => { patchItem(n, c); setEditing(null); }} onCancel={() => setEditing(null)} />
            ) : (
              <>
                <div className="note-head">
                  <div>
                    {n.title && <h3>{n.title}</h3>}
                    <span className="muted small-text">{new Date(n.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                  </div>
                  <RowMenu onEdit={() => setEditing(n.id)} onDelete={() => removeItem(n, 'this note')} />
                </div>
                <p className="note-body">{n.body}</p>
              </>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}

function NoteEditor({ n, onSave, onCancel }) {
  const [title, setTitle] = useState(n.title);
  const [body, setBody] = useState(n.body);
  return (
    <div className="note-form">
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title (optional)" />
      <textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} />
      <div className="form-actions">
        <button className="btn ghost" onClick={onCancel}>Cancel</button>
        <button className="btn primary" disabled={!body.trim()} onClick={() => onSave({ title, body })}>Save</button>
      </div>
    </div>
  );
}
