'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { addDays, nice } from '@/lib/dates';
import { AddForm, Check, Empty, Nav, Progress, RowMenu, toast, useToday } from './shared';

export default function TodayTab() {
  const today = useToday();
  const [day, setDay] = useState(today);
  const [data, setData] = useState(null);

  const load = useCallback(async () => {
    try {
      setData(await api(`/api/todos?day=${day}&today=${today}`));
    } catch (e) {
      toast(e);
    }
  }, [day, today]);
  useEffect(() => { load(); }, [load]);

  const patch = async (t, changes) => {
    setData((d) => ({
      todos: d.todos.map((x) => (x.id === t.id ? { ...x, ...changes } : x)).filter((x) => x.day === day),
      overdue: d.overdue.map((x) => (x.id === t.id ? { ...x, ...changes } : x)).filter((x) => !x.done && x.day < today),
    }));
    try {
      await api('/api/todos', { method: 'PATCH', body: { id: t.id, ...changes } });
      if (changes.day) load();
    } catch (e) {
      toast(e);
      load();
    }
  };

  const remove = async (t) => {
    setData((d) => ({ todos: d.todos.filter((x) => x.id !== t.id), overdue: d.overdue.filter((x) => x.id !== t.id) }));
    api('/api/todos?id=' + t.id, { method: 'DELETE' }).catch((e) => (toast(e), load()));
  };

  const edit = (t) => {
    const title = prompt('Edit task', t.title);
    if (title?.trim() && title.trim() !== t.title) patch(t, { title: title.trim() });
  };

  const add = async (title) => {
    const t = await api('/api/todos', { method: 'POST', body: { title, day } });
    setData((d) => ({ ...d, todos: [...d.todos, t] }));
  };

  const label =
    day === today ? 'Today' : day === addDays(today, -1) ? 'Yesterday' : day === addDays(today, 1) ? 'Tomorrow' : nice(day);
  const todos = data ? [...data.todos].sort((a, b) => a.done - b.done || a.id - b.id) : [];

  return (
    <div className="stack">
      <section className="card">
        <div className="card-head">
          <div>
            <p className="eyebrow">Tasks</p>
            <h2>{label}</h2>
            <p className="muted">{nice(day, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</p>
          </div>
          <Nav
            label=""
            onPrev={() => setDay(addDays(day, -1))}
            onNext={() => setDay(addDays(day, 1))}
            onReset={() => setDay(today)}
            resetLabel="Today"
            showReset={day !== today}
          />
        </div>
        {!data ? (
          <div className="loading">Loading…</div>
        ) : (
          <>
            {todos.length > 0 && <Progress done={todos.filter((t) => t.done).length} total={todos.length} />}
            <ul className="list">
              {todos.map((t) => (
                <li key={t.id} className={`row ${t.done ? 'is-done' : ''}`}>
                  <Check checked={t.done} onChange={(v) => patch(t, { done: v })} label={t.title} />
                  <div className="row-main"><div className="row-title">{t.title}</div></div>
                  <RowMenu
                    extra={
                      !t.done && day <= today && (
                        <button className="btn ghost small" onClick={() => patch(t, { day: addDays(today, 1) })} title="Move to tomorrow">
                          → Tmrw
                        </button>
                      )
                    }
                    onEdit={() => edit(t)}
                    onDelete={() => remove(t)}
                  />
                </li>
              ))}
            </ul>
            {todos.length === 0 && <Empty>No tasks for this day yet.</Empty>}
            <AddForm placeholder={`Add a task for ${label.toLowerCase() === 'today' ? 'today' : nice(day)}…`} onAdd={add} />
          </>
        )}
      </section>

      {data?.overdue?.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>Unfinished from earlier</h2>
            <button
              className="btn small"
              onClick={async () => {
                for (const t of data.overdue) await api('/api/todos', { method: 'PATCH', body: { id: t.id, day: today } }).catch(toast);
                load();
              }}
            >
              Move all to today
            </button>
          </div>
          <ul className="list">
            {data.overdue.map((t) => (
              <li key={t.id} className="row">
                <Check checked={t.done} onChange={(v) => patch(t, { done: v })} label={t.title} />
                <div className="row-main">
                  <div className="row-title">{t.title}</div>
                  <div className="row-sub">{nice(t.day)}</div>
                </div>
                <RowMenu
                  extra={<button className="btn ghost small" onClick={() => patch(t, { day: today })}>→ Today</button>}
                  onDelete={() => remove(t)}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
