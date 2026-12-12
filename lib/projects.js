// Shared between server and browser: project modules, templates, colours and progress maths.

export const MODULES = [
  { id: 'tasks', name: 'Tasks', desc: 'To-dos with due dates and priority' },
  { id: 'milestones', name: 'Milestones', desc: 'Key checkpoints on a timeline' },
  { id: 'metrics', name: 'Trackers', desc: 'Numbers toward a target: kg, pages, ₹, km…' },
  { id: 'checkin', name: 'Daily check-in', desc: 'Did I show up for this today?' },
  { id: 'worklog', name: 'Work log', desc: 'Time spent and what you did' },
  { id: 'notes', name: 'Notes', desc: 'Ideas, plans, reflections' },
];
export const MODULE_IDS = MODULES.map((m) => m.id);

export const TEMPLATES = [
  { id: 'custom', name: 'Blank', modules: ['tasks', 'notes'] },
  { id: 'fitness', name: 'Fitness', modules: ['metrics', 'checkin', 'milestones', 'notes'], checkin: 'Worked out today?' },
  { id: 'learning', name: 'Learning', modules: ['tasks', 'milestones', 'worklog', 'checkin', 'notes'], checkin: 'Practised today?' },
  { id: 'project', name: 'Build / launch', modules: ['tasks', 'milestones', 'worklog', 'notes'] },
  { id: 'savings', name: 'Savings', modules: ['metrics', 'milestones', 'notes'] },
  { id: 'everything', name: 'Everything', modules: MODULE_IDS, checkin: 'Worked on this today?' },
];

export const COLORS = {
  gold: '#b8924a',
  sage: '#5f8a6e',
  ocean: '#4f7fa0',
  plum: '#8a5f8a',
  clay: '#b5653f',
  slate: '#5f6b7a',
};

const clamp = (n) => Math.max(0, Math.min(1, n));

// metric item.data: { unit, mode: 'sum' | 'latest', start, target }
export function metricState(item, entries) {
  const d = item.data || {};
  const start = Number(d.start) || 0;
  const target = Number(d.target);
  const list = entries.filter((e) => e.item_id === item.id).sort((a, b) => (a.day + a.id).localeCompare(b.day + b.id));
  let current;
  if (d.mode === 'sum') current = start + list.reduce((s, e) => s + Number(e.value), 0);
  else current = list.length ? Number(list[list.length - 1].value) : start;
  const hasTarget = Number.isFinite(target) && target !== start;
  const progress = hasTarget ? clamp((current - start) / (target - start)) : null;
  return { start, target: hasTarget ? target : null, current: Math.round(current * 100) / 100, progress, entries: list };
}

// Auto progress = average of task completion, milestone completion and each tracker's progress.
export function projectProgress(project, items, entries) {
  if (project.progress_mode === 'manual') return clamp((Number(project.progress) || 0) / 100);
  const mods = project.modules || [];
  const parts = [];
  for (const kind of ['task', 'milestone']) {
    if (!mods.includes(kind === 'task' ? 'tasks' : 'milestones')) continue;
    const list = items.filter((i) => i.kind === kind);
    if (list.length) parts.push(list.filter((i) => i.done).length / list.length);
  }
  if (mods.includes('metrics')) {
    for (const m of items.filter((i) => i.kind === 'metric')) {
      const s = metricState(m, entries);
      if (s.progress != null) parts.push(s.progress);
    }
  }
  return parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : 0;
}
