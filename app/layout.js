import { Fraunces, Inter, Tiro_Devanagari_Hindi } from 'next/font/google';
import './globals.css';

const display = Fraunces({ subsets: ['latin'], variable: '--font-display', axes: ['opsz', 'SOFT'], display: 'swap' });
const sans = Inter({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });
// Only downloaded when Hindi text is on screen (the Hanuman Chalisa reader).
const hindi = Tiro_Devanagari_Hindi({ subsets: ['devanagari'], weight: '400', variable: '--font-hindi', display: 'swap', preload: false });

export const metadata = {
  title: 'Ritual',
  description: 'Daily rituals, tasks, goals, streaks, meals and meditation in one calm place',
  appleWebApp: { capable: true, title: 'Ritual', statusBarStyle: 'default' },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f5f1ea' },
    { media: '(prefers-color-scheme: dark)', color: '#121110' },
  ],
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${hindi.variable}`}>
      <body>{children}</body>
    </html>
  );
}
