// Minimal line icons (24x24, stroke = currentColor).
const P = {
  daily: <><path d="M4 12a8 8 0 0 1 13.66-5.66L20 8.5" /><path d="M20 4v4.5h-4.5" /><path d="M20 12a8 8 0 0 1-13.66 5.66L4 15.5" /><path d="M4 20v-4.5h4.5" /></>,
  today: <><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M8.5 12.2l2.4 2.4 4.6-4.8" /></>,
  week: <><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /><path d="M7.5 14h9" /></>,
  month: <><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /><circle cx="8.5" cy="14" r=".6" /><circle cx="12" cy="14" r=".6" /><circle cx="15.5" cy="14" r=".6" /><circle cx="8.5" cy="17" r=".6" /><circle cx="12" cy="17" r=".6" /></>,
  year: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r=".8" /></>,
  meals: <><path d="M7 3v8a2 2 0 0 0 2 2v8M5 3v6M9 3v6" /><path d="M17 21V3c-2.2 1.2-3.5 3.6-3.5 7v4H17" /></>,
  meditate: <><circle cx="12" cy="5.5" r="2" /><path d="M12 8.5v5" /><path d="M7 11.5c1.6 1.5 3.2 2 5 2s3.4-.5 5-2" /><path d="M4.5 19c2-1.6 4.5-2.5 7.5-2.5s5.5.9 7.5 2.5" /><path d="M8 16.8l-1.5-3M16 16.8l1.5-3" /></>,
  flame: <path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.3 2.3-5.4 3.6-7.6.4 1.6 1.2 2.7 2.3 3.3.2-2.9 1.6-5.6 3.6-7.5.3 3 3.5 5.6 3.5 10.1 0 4.4-2.7 7.9-6.5 7.9z" />,
  grid: <><rect x="4" y="4" width="6.5" height="6.5" rx="1.8" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8" /></>,
  folder: <><path d="M3.5 7.5A2.5 2.5 0 0 1 6 5h3.6l2 2.2H18a2.5 2.5 0 0 1 2.5 2.5v7.8A2.5 2.5 0 0 1 18 20H6a2.5 2.5 0 0 1-2.5-2.5z" /></>,
  plus: <><path d="M12 5v14M5 12h14" /></>,
  camera: <><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.7l1.3-2h5l1.3 2h1.7A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z" /><circle cx="12" cy="12.5" r="3.5" /></>,
  image: <><rect x="3.5" y="4.5" width="17" height="15" rx="3" /><circle cx="9" cy="10" r="1.7" /><path d="M20 16l-4.5-4.5L7 19.5" /></>,
  play: <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none" />,
  pause: <><rect x="7" y="5.5" width="3.5" height="13" rx="1" fill="currentColor" stroke="none" /><rect x="13.5" y="5.5" width="3.5" height="13" rx="1" fill="currentColor" stroke="none" /></>,
  stop: <rect x="6.5" y="6.5" width="11" height="11" rx="2" fill="currentColor" stroke="none" />,
  volume: <><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" /><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" /></>,
  hourglass: <><path d="M6.5 3.5h11M6.5 20.5h11" /><path d="M7.5 3.5c0 4.2 4.5 5.6 4.5 8.5s-4.5 4.3-4.5 8.5M16.5 3.5c0 4.2-4.5 5.6-4.5 8.5s4.5 4.3 4.5 8.5" /><path d="M9.5 18.5c.8-1.2 1.6-1.8 2.5-1.8s1.7.6 2.5 1.8z" fill="currentColor" stroke="none" /></>,
  note: <><path d="M5.5 4.5h9l4 4v11h-13z" /><path d="M14.5 4.5v4h4" /><path d="M8.5 12.5h7M8.5 16h5" /></>,
  more: <><circle cx="5.5" cy="12" r="1.2" fill="currentColor" /><circle cx="12" cy="12" r="1.2" fill="currentColor" /><circle cx="18.5" cy="12" r="1.2" fill="currentColor" /></>,
};

export function Icon({ name, size = 20, className = '' }) {
  return (
    <svg className={`icon ${className}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {P[name]}
    </svg>
  );
}
