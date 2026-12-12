export default function manifest() {
  return {
    name: 'Ritual',
    short_name: 'Ritual',
    description: 'Daily rituals, goals, streaks, meals and meditation',
    start_url: '/',
    display: 'standalone',
    background_color: '#f5f1ea',
    theme_color: '#1d1b18',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
