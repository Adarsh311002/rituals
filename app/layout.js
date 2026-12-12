import './globals.css';

export const metadata = {
  title: 'Tracker',
  description: 'Daily habits, today’s tasks, and weekly / monthly / yearly goals',
  appleWebApp: { capable: true, title: 'Tracker', statusBarStyle: 'default' },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f6f7f9' },
    { media: '(prefers-color-scheme: dark)', color: '#111317' },
  ],
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
