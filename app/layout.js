import './globals.css';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import ReferralCapture from '@/components/ReferralCapture';
import AppNav from '@/components/AppNav';
import GlobalTutor from '@/components/GlobalTutor';
import AnnouncementBanner from '@/components/AnnouncementBanner';

const sans = Inter({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });
const display = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-display', display: 'swap', weight: ['600', '700', '800'] });

export const metadata = {
  title: 'RévisIA — Apprendre et réviser avec l’IA',
  description: 'Votre espace intelligent pour apprendre, réviser et préparer vos examens avec l’IA.',
  manifest: '/manifest.json',
  applicationName: 'RévisIA',
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'RévisIA' },
  icons: { icon: [{ url: '/favicon.png', type: 'image/png' }, { url: '/icon-192.png', sizes: '192x192', type: 'image/png' }], apple: '/apple-touch-icon.png' }
};

export const viewport = {
  themeColor: '#5b4bff',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover'
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr" className={`${sans.variable} ${display.variable}`}>
      <body>
        <ReferralCapture />
        <AnnouncementBanner />
        {children}
        <AppNav />
        <GlobalTutor />
        <script
          dangerouslySetInnerHTML={{
            __html: "if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));"
          }}
        />
      </body>
    </html>
  );
}
