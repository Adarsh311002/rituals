'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { addDays, addMonths, daysInMonth, monthKey, monthLabel, nice, parse } from '@/lib/dates';
import { AddForm, Check, Empty, Nav, Progress, RowMenu, toast, useToday } from './shared';

function streaks(days, today) {
  // current: consecutive days ending today (or yesterday, if today isn't ticked yet)
  let cur = 0;
  let d = days.has(today) ? today : addDays(today, -1);
  while (days.has(d)) {
    cur++;
    d = addDays(d, -1);
  }
  let best = 0, run = 0, prev = null;
  for (const day of [...days].sort()) {
    run = prev && addDays(prev, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    prev = day;
  }
  return { cur, best };
}

export default function DailyTab() {
  const today = useToday();
  const [habits, setHabits] = useState(null);
  const [logs, setLogs] = useState({}); // habitId -> Set(days)
  const [month, setMonth] = useState(() => monthKey(today));

  const load = useCallback(async () => {
    try {
      const data = await api('/api/habits');
      const map = {};
      for (const h of data.habits) map[h.id] = new Set();
      for (const l of data.logs) (map[l.habit_id] ||= new Set()).add(l.day);
      setHabits(data.habits);
      setLogs(map);
    } catch (e) {
      toast(e);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const toggle = async (habitId, day, done) => {
    setLogs((prev) => {
      const s = new Set(prev[habitId]);
      done ? s.add(day) : s.delete(day);
      return { ...prev, [habitId]: s };
    });
    setHabits((hs) => hs.map((h) => (h.id === habitId && done && day < h.created_on ? { ...h, created_on: day } : h)));
    try {
      await api('/api/habits/log', { method: 'POST', body: { habitId, day, done } });
    } catch (e) {
      toast(e);
      load();
    }
  };

  const add = async (title) => {
    const h = await api('/api/habits', { method: 'POST', body: { title, today } });
    setHabits((hs) => [...hs, h]);
    setLogs((l) => ({ ...l, [h.id]: new Set() }));
  };

  const rename = async (h) => {
    const title = prompt('Rename daily item', h.title);
    if (!title?.trim() || title.trim() === h.title) return;
    setHabits((hs) => hs.map((x) => (x.id === h.id ? { ...x, title: title.trim() } : x)));
    api('/api/habits', { method: 'PATCH', body: { id: h.id, title } }).catch((e) => (toast(e), load()));
  };

  const remove = async (h) => {
    if (!confirm(`Delete "${h.title}" and its whole history?`)) return;
    setHabits((hs) => hs.filter((x) => x.id !== h.id));
    api('/api/habits?id=' + h.id, { method: 'DELETE' }).catch((e) => (toast(e), load()));
  };

  const move = (i, dir) => {
    const next = [...habits];
    const j = i + dir;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    setHabits(next);
    api('/api/habits', { method: 'PATCH', body: { id: next[0].id, order: next.map((h) => h.id) } }).catch(toast);
  };

  if (!habits) return <div className="loading">Loading…</div>;

  const doneToday = habits.filter((h) => logs[h.id]?.has(today)).length;

  return (
    <div className="stack">
      <section className="card">
        <div className="card-head">
          <div>
            <p className="eyebrow">Rituals</p>
            <h2>Every day</h2>
            <p className="muted">The small things you return to daily.</p>
          </div>
        </div>
        {habits.length > 0 && <Progress done={doneToday} total={habits.length} />}
        <ul className="list">
          {habits.map((h, i) => {
            const s = streaks(logs[h.id] || new Set(), today);
            const on = !!logs[h.id]?.has(today);
            return (
              <li key={h.id} className={`row ${on ? 'is-done' : ''}`}>
                <Check big checked={on} onChange={(v) => toggle(h.id, today, v)} label={`Done today: ${h.title}`} />
                <div className="row-main">
                  <div className="row-title">{h.title}</div>
                  <div className="row-sub">
                    {s.cur > 0 ? <span className="streak">{s.cur}-day streak</span> : <span>No streak yet</span>}
                    {s.best > 1 && <span> · best {s.best}</span>}
                  </div>
                </div>
                <RowMenu
                  extra={
                    habits.length > 1 && (
                      <>
                        <button className="btn ghost small" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">↑</button>
                        <button className="btn ghost small" onClick={() => move(i, 1)} disabled={i === habits.length - 1} aria-label="Move down">↓</button>
                      </>
                    )
                  }
                  onEdit={() => rename(h)}
                  onDelete={() => remove(h)}
                />
              </li>
            );
          })}
        </ul>
        {habits.length === 0 && <Empty>Add something you want to do every day, like “Workout” or “Read 20 pages”.</Empty>}
        <AddForm placeholder="New daily item…" onAdd={add} />
      </section>

      {habits.length > 0 && (
        <History habits={habits} logs={logs} month={month} setMonth={setMonth} today={today} toggle={toggle} />
      )}
    </div>
  );
}

function History({ habits, logs, month, setMonth, today, toggle }) {
  const n = daysInMonth(month);
  const days = useMemo(() => Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`), [month, n]);
  const curMonth = monthKey(today);

  return (
    <section className="card">
      <div className="card-head">
        <div><p className="eyebrow">Consistency</p><h2>History</h2></div>
        <Nav
          label={monthLabel(month)}
          onPrev={() => setMonth(addMonths(month, -1))}
          onNext={() => setMonth(addMonths(month, 1))}
          onReset={() => setMonth(curMonth)}
          resetLabel="This month"
          showReset={month !== curMonth}
        />
      </div>
      <p className="muted small-text">Tap a square to fix a past day. Green = done, red = missed.</p>
      <div className="grid-wrap">
        <table className="grid">
          <thead>
            <tr>
              <th className="sticky" />
              {days.map((d) => (
                <th key={d} className={d === today ? 'today' : ''} title={nice(d)}>
                  <span className="dow">{parse(d).toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
                  {Number(d.slice(8))}
                </th>
              ))}
              <th className="pct">%</th>
            </tr>
          </thead>
          <tbody>
            {habits.map((h) => {
              const set = logs[h.id] || new Set();
              let counted = 0, done = 0;
              return (
                <tr key={h.id}>
                  <th className="sticky habit-name" title={h.title}>{h.title}</th>
                  {days.map((d) => {
                    const future = d > today;
                    const before = d < h.created_on;
                    const on = set.has(d);
                    if (!future && !before) {
                      counted++;
                      if (on) done++;
                    }
                    const state = on ? 'done' : future ? 'future' : before ? 'before' : d === today ? 'pending' : 'missed';
                    return (
                      <td key={d}>
                        <button
                          className={`cell ${state}`}
                          disabled={future}
                          title={`${h.title} · ${nice(d)} · ${on ? 'done' : future ? '' : 'not done'}`}
                          aria-label={`${h.title} ${d} ${on ? 'done' : 'not done'}`}
                          onClick={() => toggle(h.id, d, !on)}
                        />
                      </td>
                    );
                  })}
                  <td className="pct">{counted ? Math.round((done / counted) * 100) : '–'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
