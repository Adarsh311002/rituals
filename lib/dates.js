// All dates are plain 'YYYY-MM-DD' strings in the user's local time zone.
const pad = (n) => String(n).padStart(2, '0');
export const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};
export const todayStr = () => fmt(new Date());
export const addDays = (s, n) => {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return fmt(d);
};
export const weekStart = (s) => {
  const d = parse(s);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // Monday
  return fmt(d);
};
export const monthKey = (s) => s.slice(0, 7);
export const addMonths = (key, n) => {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
export const daysInMonth = (key) => {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m, 0).getDate();
};
export const nice = (s, opts = { weekday: 'short', month: 'short', day: 'numeric' }) =>
  parse(s).toLocaleDateString(undefined, opts);
export const monthLabel = (key) => parse(key + '-01').toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
export const weekLabel = (start) => {
  const end = addDays(start, 6);
  const o = { month: 'short', day: 'numeric' };
  return `${nice(start, o)} – ${nice(end, o)}, ${end.slice(0, 4)}`;
};
