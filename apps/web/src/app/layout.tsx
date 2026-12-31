import '@fontsource/poppins/latin-400.css';
import '@fontsource/poppins/latin-500.css';
import '@fontsource/poppins/latin-600.css';
import '@fontsource/poppins/latin-ext-400.css';
import '@fontsource/poppins/latin-ext-600.css';
import './globals.css';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Toasts } from '@/components/ui';

export const metadata: Metadata = {
  title: { default: "Plateforme d'audit", template: '%s — Audit' },
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>
        {children}
        <Toasts />
      </body>
    </html>
  );
}
