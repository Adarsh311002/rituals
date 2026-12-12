'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { addDays, addMonths, monthKey, monthLabel, weekLabel, weekStart } from '@/lib/dates';
import { AddForm, Check, Empty, Nav, Progress, RowMenu, toast, useToday } from './shared';

const TITLES = { weekly: 'Weekly goals', monthly: 'Monthly goals', yearly: 'Yearly goals' };

export default function GoalsTab({ kind }) {
  const today = useToday();
  const current = kind === 'weekly' ? weekStart(today) : kind === 'monthly' ? monthKey(today) : null;
  const [period, setPeriod] = useState(current);
  const [goals, setGoals] = useState(null);
  const thisYear = Number(today.slice(0, 4));
  const [targetYear, setTargetYear] = useState(String(thisYear));

  const load = useCallback(async () => {
    try {
      setGoals(await api(`/api/goals?kind=${kind}${period ? '&period=' + period : ''}`));
    } catch (e) {
      toast(e);
    }
  }, [kind, period]);
  useEffect(() => { load(); }, [load]);

  const patch = async (g, changes) => {
    setGoals((gs) => gs.map((x) => (x.id === g.id ? { ...x, ...changes } : x)));
    try {
      await api('/api/goals', { method: 'PATCH', body: { id: g.id, ...changes } });
      if (changes.period) load();
    } catch (e) {
      toast(e);
      load();
    }
  };

  const remove = (g) => {
    if (!confirm(`Delete goal "${g.title}"?`)) return;
    setGoals((gs) => gs.filter((x) => x.id !== g.id));
    api('/api/goals?id=' + g.id, { method: 'DELETE' }).catch((e) => (toast(e), load()));
  };

  const add = async (title) => {
    const g = await api('/api/goals', { method: 'POST', body: { kind, title, period: period || targetYear } });
    setGoals((gs) => [...gs, g].sort((a, b) => a.period.localeCompare(b.period) || a.id - b.id));
  };

  const shift = (n) =>
    setPeriod(kind === 'weekly' ? addDays(period, 7 * n) : addMonths(period, n));
  const label = kind === 'weekly' ? weekLabel(period) : kind === 'monthly' ? monthLabel(period) : null;
  const relative =
    kind === 'weekly'
      ? period === current ? 'This week' : period === addDays(current, -7) ? 'Last week' : period === addDays(current, 7) ? 'Next week' : null
      : kind === 'monthly'
        ? period === current ? 'This month' : period === addMonths(current, -1) ? 'Last month' : period === addMonths(current, 1) ? 'Next month' : null
        : null;

  const years = Array.from({ length: 31 }, (_, i) => String(thisYear + i));

  // yearly: group by target year
  const groups = {};
  if (kind === 'yearly' && goals) for (const g of goals) (groups[g.period] ||= []).push(g);

  return (
    <div className="stack">
      <section className="card">
        <div className="card-head">
          <div>
            <p className="eyebrow">Goals</p>
            <h2>{TITLES[kind]}</h2>
            <p className="muted">{kind === 'yearly' ? 'Big goals, and the year you want to reach them by' : relative || label}</p>
          </div>
          {kind !== 'yearly' && (
            <Nav
              label={label}
              onPrev={() => shift(-1)}
              onNext={() => shift(1)}
              onReset={() => setPeriod(current)}
              resetLabel={kind === 'weekly' ? 'This week' : 'This month'}
              showReset={period !== current}
            />
          )}
        </div>

        {!goals ? (
          <div className="loading">Loading…</div>
        ) : kind === 'yearly' ? (
          <>
            {Object.keys(groups).length === 0 && <Empty>No yearly goals yet. Add one and pick the year you want it done by.</Empty>}
            {Object.entries(groups).map(([year, list]) => {
              const left = Number(year) - thisYear;
              return (
                <div key={year} className="year-group">
                  <div className="year-head">
                    <h3>By {year}</h3>
                    <span className={`pill ${left < 0 ? 'late' : ''}`}>
                      {left < 0 ? `${-left} yr overdue` : left === 0 ? 'this year' : `${left} yr${left > 1 ? 's' : ''} left`}
                    </span>
                    <span className="muted">{list.filter((g) => g.done).length}/{list.length} done</span>
                  </div>
                  <ul className="list">
                    {list.map((g) => (
                      <GoalRow key={g.id} g={g} patch={patch} remove={remove} showProgress years={years} />
                    ))}
                  </ul>
                </div>
              );
            })}
            <AddForm placeholder="New yearly goal…" onAdd={add}>
              <select value={targetYear} onChange={(e) => setTargetYear(e.target.value)} aria-label="Target year">
                {years.map((y) => (
                  <option key={y} value={y}>by {y}</option>
                ))}
              </select>
            </AddForm>
          </>
        ) : (
          <>
            {goals.length > 0 && <Progress done={goals.filter((g) => g.done).length} total={goals.length} />}
            <ul className="list">
              {goals.map((g) => (
                <GoalRow
                  key={g.id}
                  g={g}
                  patch={patch}
                  remove={remove}
                  showProgress={kind === 'monthly'}
                  carry={
                    !g.done && period < current
                      ? () => patch(g, { period: current })
                      : null
                  }
                  carryLabel={kind === 'weekly' ? '→ This week' : '→ This month'}
                />
              ))}
            </ul>
            {goals.length === 0 && <Empty>No goals for this {kind === 'weekly' ? 'week' : 'month'} yet.</Empty>}
            <AddForm placeholder={`New goal for ${relative ? relative.toLowerCase() : label}…`} onAdd={add} />
          </>
        )}
      </section>
    </div>
  );
}

function GoalRow({ g, patch, remove, showProgress, years, carry, carryLabel }) {
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState(g.notes);
  const [progress, setProgress] = useState(g.progress);
  useEffect(() => setNotes(g.notes), [g.notes]);
  useEffect(() => setProgress(g.progress), [g.progress]);

  return (
    <li className={`row goal ${g.done ? 'is-done' : ''}`}>
      <div className="row-line">
        <Check checked={g.done} onChange={(v) => patch(g, v ? { done: true, progress: 100 } : { done: false })} label={g.title} />
        <div className="row-main">
          <div className="row-title">{g.title}</div>
          {(showProgress || g.notes) && (
            <div className="row-sub">
              {showProgress && <span>{g.done ? 100 : progress}%</span>}
              {g.notes && <span className="note-preview"> · {g.notes.split('\n')[0]}</span>}
            </div>
          )}
        </div>
        <RowMenu
          extra={
            <>
              {carry && <button className="btn ghost small" onClick={carry}>{carryLabel}</button>}
              <button className="btn ghost small" onClick={() => setOpen(!open)}>{open ? 'Close' : 'Details'}</button>
            </>
          }
          onDelete={() => remove(g)}
        />
      </div>
      {open && (
        <div className="details">
          <label className="field">
            <span>Title</span>
            <input
              defaultValue={g.title}
              onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== g.title && patch(g, { title: e.target.value.trim() })}
            />
          </label>
          {years && (
            <label className="field">
              <span>Achieve by</span>
              <select value={g.period} onChange={(e) => patch(g, { period: e.target.value })}>
                {[...new Set([g.period, ...years])].sort().map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </label>
          )}
          {showProgress && (
            <label className="field">
              <span>Progress: {progress}%</span>
              <input
                type="range"
                min="0"
                max="100"
                step="5"
                value={progress}
                onChange={(e) => setProgress(Number(e.target.value))}
                onPointerUp={() => progress !== g.progress && patch(g, { progress, done: progress === 100 })}
                onKeyUp={() => progress !== g.progress && patch(g, { progress, done: progress === 100 })}
              />
            </label>
          )}
          <label className="field">
            <span>Notes / plan</span>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={() => notes !== g.notes && patch(g, { notes })}
              placeholder="Steps, why it matters, milestones…"
            />
          </label>
        </div>
      )}
    </li>
  );
}
