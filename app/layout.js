import './globals.css';
import AppNav from '@/components/AppNav';
import GlobalTutor from '@/components/GlobalTutor';
import AnnouncementBanner from '@/components/AnnouncementBanner';

export const metadata = {
  title: 'RévisIA 2.0 — Apprenez plus intelligemment',
  description: 'Votre espace intelligent pour apprendre, réviser et préparer vos examens avec l’IA.',
  manifest: '/manifest.json',
  applicationName: 'RévisIA',
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'RévisIA' },
  icons: { icon: [{ url: '/favicon.png', type: 'image/png' }, { url: '/icon-192.png', sizes: '192x192', type: 'image/png' }], apple: '/apple-touch-icon.png' }
};

export const viewport = {
  themeColor: '#0a5cf5',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover'
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <body>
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
