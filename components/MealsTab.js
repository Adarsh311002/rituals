'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { addDays, nice, parse } from '@/lib/dates';
import { NUTRIENTS } from '@/lib/nutrition';
import { Empty, Nav, toast, useToday } from './shared';
import { Icon } from './icons';

const MEAL_TYPES = [
  ['breakfast', 'Breakfast'],
  ['lunch', 'Lunch'],
  ['dinner', 'Dinner'],
  ['snack', 'Snack'],
];
const DEFAULT_TARGETS = { calories: 2000, protein: 100, carbs: 250, fat: 65, fiber: 30, sugar: 50, sodium: 2300 };

const guessType = () => {
  const h = new Date().getHours();
  return h < 11 ? 'breakfast' : h < 16 ? 'lunch' : h < 22 ? 'dinner' : 'snack';
};
const r0 = (n) => Math.round(Number(n) || 0);
const r1 = (n) => Math.round((Number(n) || 0) * 10) / 10;
const sum = (items, k) => items.reduce((s, it) => s + (Number(it[k]) || 0), 0);

// Shrink the photo in the browser so uploads are small and fast. The photo never gets stored.
async function compress(file) {
  const bmp = await createImageBitmap(file).catch(() => null);
  let w, h, draw;
  if (bmp) {
    w = bmp.width; h = bmp.height; draw = (ctx, W, H) => ctx.drawImage(bmp, 0, 0, W, H);
  } else {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('Could not read that image'));
      i.src = URL.createObjectURL(file);
    });
    w = img.naturalWidth; h = img.naturalHeight; draw = (ctx, W, H) => ctx.drawImage(img, 0, 0, W, H);
  }
  const scale = Math.min(1, 1280 / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  draw(canvas.getContext('2d'), canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.82);
}

export default function MealsTab() {
  const today = useToday();
  const [day, setDay] = useState(today);
  const [meals, setMeals] = useState(null);
  const [week, setWeek] = useState([]);
  const [targets, setTargets] = useState(DEFAULT_TARGETS);
  const [editing, setEditing] = useState(null); // draft meal being reviewed
  const [showTargets, setShowTargets] = useState(false);

  const load = useCallback(async () => {
    try {
      const [m, w] = await Promise.all([
        api('/api/meals?day=' + day),
        api(`/api/meals?from=${addDays(day, -6)}&to=${day}`),
      ]);
      setMeals(m);
      setWeek(w);
    } catch (e) {
      toast(e);
    }
  }, [day]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    api('/api/settings').then((s) => s.targets && setTargets({ ...DEFAULT_TARGETS, ...s.targets })).catch(() => {});
  }, []);

  const saveTargets = async (t) => {
    setTargets(t);
    setShowTargets(false);
    api('/api/settings', { method: 'POST', body: { key: 'targets', value: t } }).catch(toast);
  };

  const save = async (draft) => {
    const body = { ...draft, day };
    const saved = draft.id
      ? await api('/api/meals', { method: 'PATCH', body })
      : await api('/api/meals', { method: 'POST', body });
    setEditing(null);
    load();
    toast(draft.id ? 'Meal updated' : `Logged ${saved.title}`);
  };

  const remove = async (m) => {
    if (!confirm(`Delete "${m.title}"?`)) return;
    setMeals((ms) => ms.filter((x) => x.id !== m.id));
    api('/api/meals?id=' + m.id, { method: 'DELETE' }).then(load).catch((e) => (toast(e), load()));
  };

  const totals = Object.fromEntries(NUTRIENTS.map(([k]) => [k, sum(meals || [], k)]));
  const label = day === today ? 'Today' : day === addDays(today, -1) ? 'Yesterday' : nice(day);

  return (
    <div className="stack">
      <section className="card hero-card">
        <div className="card-head">
          <div>
            <p className="eyebrow">Nourishment</p>
            <h2>{label}</h2>
            <p className="muted">{nice(day, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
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
        <DayTotals totals={totals} targets={targets} count={meals?.length || 0} onTargets={() => setShowTargets(!showTargets)} />
        {showTargets && <TargetsForm targets={targets} onSave={saveTargets} onCancel={() => setShowTargets(false)} />}
      </section>

      {editing ? (
        <MealEditor draft={editing} onCancel={() => setEditing(null)} onSave={save} />
      ) : (
        <Analyzer onResult={(r) => setEditing(r)} />
      )}

      <section className="card">
        <div className="card-head">
          <h2>Meals</h2>
        </div>
        {!meals ? (
          <div className="loading">Loading…</div>
        ) : meals.length === 0 ? (
          <Empty>Nothing logged for {label.toLowerCase() === 'today' ? 'today' : 'this day'} yet.</Empty>
        ) : (
          MEAL_TYPES.filter(([t]) => meals.some((m) => m.meal_type === t)).map(([t, name]) => (
            <div key={t} className="meal-group">
              <h3 className="group-title">{name}</h3>
              {meals.filter((m) => m.meal_type === t).map((m) => (
                <MealCard key={m.id} m={m} onEdit={() => setEditing(m)} onDelete={() => remove(m)} />
              ))}
            </div>
          ))
        )}
      </section>

      <WeekChart week={week} day={day} target={targets.calories} onPick={setDay} />
    </div>
  );
}

function DayTotals({ totals, targets, count, onTargets }) {
  const pct = Math.min(1, totals.calories / (targets.calories || 1));
  const R = 54, C = 2 * Math.PI * R;
  const left = r0(targets.calories - totals.calories);
  return (
    <div className="totals">
      <div className="ring-wrap">
        <svg viewBox="0 0 128 128" className="ring">
          <circle cx="64" cy="64" r={R} className="ring-bg" />
          <circle cx="64" cy="64" r={R} className={`ring-fg ${totals.calories > targets.calories ? 'over' : ''}`}
            strokeDasharray={C} strokeDashoffset={C * (1 - pct)} />
        </svg>
        <div className="ring-text">
          <strong>{r0(totals.calories)}</strong>
          <span>of {r0(targets.calories)} kcal</span>
        </div>
      </div>
      <div className="macro-list">
        <p className="muted small-text">
          {count} meal{count === 1 ? '' : 's'} · {left >= 0 ? `${left} kcal left` : `${-left} kcal over`}
          <button className="link-btn" onClick={onTargets}>Edit targets</button>
        </p>
        {NUTRIENTS.slice(1).map(([k, name, unit]) => {
          const p = Math.min(100, (totals[k] / (targets[k] || 1)) * 100);
          return (
            <div key={k} className={`macro macro-${k}`}>
              <div className="macro-top">
                <span>{name}</span>
                <span className="muted">{r1(totals[k])} / {r0(targets[k])} {unit}</span>
              </div>
              <div className="bar thin"><div style={{ width: p + '%' }} /></div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TargetsForm({ targets, onSave, onCancel }) {
  const [t, setT] = useState(targets);
  return (
    <form className="targets-form" onSubmit={(e) => { e.preventDefault(); onSave(t); }}>
      {NUTRIENTS.map(([k, name, unit]) => (
        <label key={k} className="field">
          <span>{name} ({unit})</span>
          <input type="number" min="0" inputMode="numeric" value={t[k]} onChange={(e) => setT({ ...t, [k]: Number(e.target.value) })} />
        </label>
      ))}
      <div className="form-actions">
        <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>
        <button className="btn primary">Save targets</button>
      </div>
    </form>
  );
}

function Analyzer({ onResult }) {
  const [photo, setPhoto] = useState(null); // data URL, kept only in memory
  const [desc, setDesc] = useState('');
  const [type, setType] = useState(guessType);
  const [busy, setBusy] = useState(false);
  const camRef = useRef(null);
  const fileRef = useRef(null);

  const pick = async (file) => {
    if (!file) return;
    try {
      setPhoto(await compress(file));
    } catch (e) {
      toast(e);
    }
  };

  const analyze = async () => {
    setBusy(true);
    try {
      const r = await api('/api/meals/analyze', { method: 'POST', body: { image: photo, description: desc } });
      onResult({ ...r, meal_type: type, fromAI: true });
      setPhoto(null); // the photo is discarded once analysed
      setDesc('');
    } catch (e) {
      toast(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2>Log a meal</h2>
          <p className="muted">Snap a photo or describe it. The photo is only used for the estimate and is never saved.</p>
        </div>
      </div>
      <div className="segmented" role="radiogroup" aria-label="Meal type">
        {MEAL_TYPES.map(([v, n]) => (
          <button key={v} role="radio" aria-checked={type === v} className={type === v ? 'on' : ''} onClick={() => setType(v)}>{n}</button>
        ))}
      </div>
      {photo ? (
        <div className="photo-preview">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="Meal to analyse" />
          <button className="btn small photo-x" onClick={() => setPhoto(null)} disabled={busy}>Remove</button>
          {busy && <div className="scan"><span>Analysing…</span></div>}
        </div>
      ) : (
        <div className="photo-actions">
          <button className="photo-btn" onClick={() => camRef.current.click()}>
            <Icon name="camera" /> <span>Take photo</span>
          </button>
          <button className="photo-btn" onClick={() => fileRef.current.click()}>
            <Icon name="image" /> <span>Choose photo</span>
          </button>
        </div>
      )}
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      <textarea
        className="desc"
        rows={2}
        value={desc}
        onChange={(e) => setDesc(e.target.value)}
        placeholder={photo ? 'Optional details: “2 rotis, cooked in ghee”, “large glass of milk”…' : 'Or just describe it: “2 boiled eggs, toast with butter, black coffee”'}
        maxLength={1000}
      />
      <div className="form-actions">
        <button className="btn ghost" onClick={() => onResult({ title: '', items: [blankItem()], notes: '', meal_type: type })}>Enter manually</button>
        <button className="btn primary" disabled={busy || (!photo && !desc.trim())} onClick={analyze}>
          {busy ? 'Analysing…' : 'Estimate nutrition'}
        </button>
      </div>
    </section>
  );
}

const blankItem = () => ({ name: '', quantity: '', calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, sodium: 0 });

function MealEditor({ draft, onSave, onCancel }) {
  const [d, setD] = useState(() => ({ ...draft, items: draft.items.map((i) => ({ ...i })) }));
  const [busy, setBusy] = useState(false);
  const setItem = (i, k, v) => setD({ ...d, items: d.items.map((it, j) => (j === i ? { ...it, [k]: v } : it)) });
  const totals = Object.fromEntries(NUTRIENTS.map(([k]) => [k, sum(d.items, k)]));

  return (
    <section className="card editor">
      <div className="card-head">
        <div>
          <p className="eyebrow">{draft.id ? 'Edit meal' : draft.fromAI ? 'Estimate ready' : 'New meal'}</p>
          <h2>Review &amp; save</h2>
          {draft.fromAI && (
            <p className="muted">
              Confidence: <span className={`pill conf-${draft.confidence}`}>{draft.confidence}</span> · adjust anything that looks off.
            </p>
          )}
        </div>
      </div>
      <div className="editor-top">
        <label className="field grow">
          <span>Meal</span>
          <input value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} placeholder="e.g. Chicken salad" />
        </label>
        <label className="field">
          <span>Type</span>
          <select value={d.meal_type} onChange={(e) => setD({ ...d, meal_type: e.target.value })}>
            {MEAL_TYPES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
          </select>
        </label>
      </div>

      <div className="items">
        {d.items.map((it, i) => (
          <div key={i} className="item">
            <div className="item-head">
              <input className="item-name" value={it.name} onChange={(e) => setItem(i, 'name', e.target.value)} placeholder="Food" />
              <input className="item-qty" value={it.quantity} onChange={(e) => setItem(i, 'quantity', e.target.value)} placeholder="Portion" />
              <button className="btn ghost small danger" onClick={() => setD({ ...d, items: d.items.filter((_, j) => j !== i) })} aria-label="Remove item">✕</button>
            </div>
            <div className="item-nums">
              {NUTRIENTS.map(([k, name, unit]) => (
                <label key={k}>
                  <span>{k === 'calories' ? 'kcal' : `${name} (${unit})`}</span>
                  <input type="number" min="0" step="any" inputMode="decimal" value={it[k]}
                    onChange={(e) => setItem(i, k, e.target.value === '' ? '' : Number(e.target.value))} />
                </label>
              ))}
            </div>
          </div>
        ))}
        <button className="btn small" onClick={() => setD({ ...d, items: [...d.items, blankItem()] })}>+ Add item</button>
      </div>

      <div className="editor-total">
        {NUTRIENTS.map(([k, name, unit]) => (
          <div key={k}><strong>{k === 'calories' ? r0(totals[k]) : r1(totals[k])}</strong><span>{k === 'calories' ? 'kcal' : `${name} ${unit}`}</span></div>
        ))}
      </div>
      {d.notes && <p className="muted small-text">{d.notes}</p>}

      <div className="form-actions">
        <button className="btn ghost" onClick={onCancel} disabled={busy}>Discard</button>
        <button
          className="btn primary"
          disabled={busy || !d.title.trim() || !d.items.some((it) => it.name.trim())}
          onClick={async () => {
            setBusy(true);
            try {
              await onSave({ ...d, items: d.items.filter((it) => it.name.trim()) });
            } catch (e) {
              toast(e);
              setBusy(false);
            }
          }}
        >
          {draft.id ? 'Save changes' : 'Save meal'}
        </button>
      </div>
    </section>
  );
}

function MealCard({ m, onEdit, onDelete }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`meal ${open ? 'open' : ''}`}>
      <button className="meal-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <div className="meal-main">
          <div className="row-title">{m.title}</div>
          <div className="row-sub">
            P {r0(m.protein)}g · C {r0(m.carbs)}g · F {r0(m.fat)}g
          </div>
        </div>
        <div className="meal-kcal"><strong>{r0(m.calories)}</strong><span>kcal</span></div>
      </button>
      {open && (
        <div className="meal-body">
          <table className="mini-table">
            <thead><tr><th>Item</th><th>kcal</th><th>P</th><th>C</th><th>F</th></tr></thead>
            <tbody>
              {m.items.map((it, i) => (
                <tr key={i}>
                  <td>{it.name}<span className="muted"> · {it.quantity}</span></td>
                  <td>{r0(it.calories)}</td><td>{r0(it.protein)}</td><td>{r0(it.carbs)}</td><td>{r0(it.fat)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small-text">Fiber {r1(m.fiber)} g · Sugar {r1(m.sugar)} g · Sodium {r0(m.sodium)} mg</p>
          {m.notes && <p className="muted small-text">{m.notes}</p>}
          <div className="form-actions">
            <button className="btn ghost small danger" onClick={onDelete}>Delete</button>
            <button className="btn small" onClick={onEdit}>Edit</button>
          </div>
        </div>
      )}
    </div>
  );
}

function WeekChart({ week, day, target, onPick }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(day, i - 6));
  const map = Object.fromEntries(week.map((w) => [w.day, w]));
  const max = Math.max(target, ...week.map((w) => Number(w.calories) || 0)) * 1.1 || 1;
  const logged = week.filter((w) => Number(w.calories) > 0);
  const avg = logged.length ? logged.reduce((s, w) => s + Number(w.calories), 0) / logged.length : 0;
  const avgP = logged.length ? logged.reduce((s, w) => s + Number(w.protein), 0) / logged.length : 0;
  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2>Last 7 days</h2>
          <p className="muted">{logged.length ? `Avg ${r0(avg)} kcal · ${r0(avgP)} g protein on logged days` : 'No meals logged this week'}</p>
        </div>
      </div>
      <div className="week-chart">
        <div className="target-line" style={{ '--p': target / max }}><span>{r0(target)}</span></div>
        {days.map((d) => {
          const c = Number(map[d]?.calories) || 0;
          return (
            <button key={d} className={`wbar ${d === day ? 'sel' : ''}`} onClick={() => onPick(d)} title={`${nice(d)}: ${r0(c)} kcal`}>
              <div className="wbar-track"><div className={`wbar-fill ${c > target ? 'over' : ''}`} style={{ height: `${(c / max) * 100}%` }} /></div>
              <span className="wbar-val">{c ? r0(c) : ''}</span>
              <span className="wbar-day">{parse(d).toLocaleDateString(undefined, { weekday: 'short' })}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
