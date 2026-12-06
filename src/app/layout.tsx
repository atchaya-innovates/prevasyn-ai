import type { Metadata } from 'next';
import './globals.css';
import { ToastProvider } from '@/components/ui/primitives';

export const metadata: Metadata = {
  title: 'PREVASYN | AI Healthcare Supply Chain Intelligence',
  description:
    'Predict • Prevent • Preserve — AI-powered healthcare supply chain intelligence for stockout forecasting, FEFO expiry intelligence, and safe inventory redistribution.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-navy-950 font-sans text-slate-100 antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-teal-500 focus:px-4 focus:py-2 focus:font-semibold focus:text-navy-950"
        >
          Skip to main content
        </a>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
