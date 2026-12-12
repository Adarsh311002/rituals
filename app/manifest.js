export default function manifest() {
  return {
    name: 'Tracker',
    short_name: 'Tracker',
    start_url: '/',
    display: 'standalone',
    background_color: '#f6f7f9',
    theme_color: '#2f6f5e',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
