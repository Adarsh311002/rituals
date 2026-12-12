'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { nice, parse } from '@/lib/dates';
import { COLORS, MODULES, TEMPLATES } from '@/lib/projects';
import { Empty, toast, useToday } from './shared';

export const projectsChanged = () => window.dispatchEvent(new Event('projects-changed'));
const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);

export function dueLabel(target, today) {
  if (!target) return null;
  const n = daysBetween(today, target);
  if (n === 0) return 'Due today';
  return n > 0 ? `${n} day${n === 1 ? '' : 's'} left` : `${-n} day${n === -1 ? '' : 's'} overdue`;
}

export default function ProjectsTab({ onOpen }) {
  const today = useToday();
  const [list, setList] = useState(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(() => api('/api/projects?today=' + today).then(setList).catch(toast), [today]);
  useEffect(() => { load(); }, [load]);

  const groups = [
    ['active', 'In progress'],
    ['paused', 'Paused'],
    ['done', 'Completed'],
  ];

  return (
    <div className="stack">
      <section className="card hero-card">
        <div className="card-head">
          <div>
            <p className="eyebrow">Your pages</p>
            <h2>Projects</h2>
            <p className="muted">A dedicated page for each goal, with its own tasks, milestones, trackers, check-ins, work log and notes.</p>
          </div>
          {!creating && <button className="btn primary" onClick={() => setCreating(true)}>New project</button>}
        </div>
        {creating && (
          <NewProject
            onCancel={() => setCreating(false)}
            onCreated={(p) => { setCreating(false); projectsChanged(); onOpen(p.id); }}
          />
        )}
        {!creating && list?.length === 0 && <Empty>No projects yet. Create one for a goal like “Run a half marathon” or “Learn Spanish”.</Empty>}
      </section>

      {!list ? (
        <div className="loading">Loading…</div>
      ) : (
        groups.map(([status, label]) => {
          const items = list.filter((p) => p.status === status);
          if (!items.length) return null;
          return (
            <div key={status} className="stack">
              <h3 className="section-label">{label}</h3>
              <div className="project-grid">
                {items.map((p) => (
                  <button key={p.id} className="project-card" style={{ '--pc': COLORS[p.color] || COLORS.gold }} onClick={() => onOpen(p.id)}>
                    <div className="pc-top">
                      <span className="pc-dot" />
                      <strong>{p.title}</strong>
                    </div>
                    {p.description && <p className="pc-desc">{p.description}</p>}
                    <div className="pc-bar"><div style={{ width: p.pct + '%' }} /></div>
                    <div className="pc-meta">
                      <span>{p.pct}%</span>
                      {p.tasks_total > 0 && <span>{p.tasks_open} open task{p.tasks_open === 1 ? '' : 's'}</span>}
                      {p.target_date && <span className={daysBetween(today, p.target_date) < 0 && p.status !== 'done' ? 'late' : ''}>{p.status === 'done' ? nice(p.target_date) : dueLabel(p.target_date, today)}</span>}
                      {p.modules.includes('checkin') && <span>{p.checked_today ? '✓ checked in' : 'not checked in'}</span>}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}

export function ModulePicker({ value, onChange }) {
  return (
    <div className="module-grid">
      {MODULES.map((m) => {
        const on = value.includes(m.id);
        return (
          <button type="button" key={m.id} className={`module ${on ? 'on' : ''}`}
            onClick={() => onChange(on ? value.filter((x) => x !== m.id) : [...value, m.id])} aria-pressed={on}>
            <strong>{m.name}</strong>
            <span>{m.desc}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ColorPicker({ value, onChange }) {
  return (
    <div className="swatches">
      {Object.entries(COLORS).map(([k, c]) => (
        <button type="button" key={k} className={`swatch ${value === k ? 'on' : ''}`} style={{ background: c }} onClick={() => onChange(k)} aria-label={k} />
      ))}
    </div>
  );
}

function NewProject({ onCancel, onCreated }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [target, setTarget] = useState('');
  const [color, setColor] = useState('gold');
  const [template, setTemplate] = useState('custom');
  const [modules, setModules] = useState(TEMPLATES[0].modules);
  const [checkin, setCheckin] = useState('Worked on this today?');
  const [busy, setBusy] = useState(false);

  const pick = (t) => {
    setTemplate(t.id);
    setModules(t.modules);
    if (t.checkin) setCheckin(t.checkin);
  };

  return (
    <form
      className="new-project"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          const p = await api('/api/projects', {
            method: 'POST',
            body: { title, description, target_date: target || null, color, modules, checkin_label: checkin },
          });
          onCreated(p);
        } catch (err) {
          toast(err);
          setBusy(false);
        }
      }}
    >
      <label className="field"><span>Name</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Run a half marathon" maxLength={200} autoFocus />
      </label>
      <label className="field"><span>What does success look like? (optional)</span>
        <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Finish 21 km under 2 hours at the city marathon" />
      </label>
      <div className="date-row">
        <label className="field"><span>Target date (optional)</span>
          <input type="date" value={target} onChange={(e) => setTarget(e.target.value)} />
        </label>
        <div className="field"><span>Colour</span><ColorPicker value={color} onChange={setColor} /></div>
      </div>
      <div className="field">
        <span>Start from a template</span>
        <div className="chips">
          {TEMPLATES.map((t) => (
            <button type="button" key={t.id} className={`chip ${template === t.id ? 'on' : ''}`} onClick={() => pick(t)}>{t.name}</button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>Sections on this page (you can change these later)</span>
        <ModulePicker value={modules} onChange={(m) => { setModules(m); setTemplate(''); }} />
      </div>
      {modules.includes('checkin') && (
        <label className="field"><span>Daily check-in question</span>
          <input value={checkin} onChange={(e) => setCheckin(e.target.value)} maxLength={200} />
        </label>
      )}
      <div className="form-actions">
        <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>
        <button className="btn primary" disabled={busy || !title.trim() || !modules.length}>Create project</button>
      </div>
    </form>
  );
}
