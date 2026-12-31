import type { Metadata, Viewport } from 'next';
import { JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import { Navbar } from '@/components/Navbar';
import { ToastProvider } from '@/components/ToastProvider';
import { AppProvider } from '@/context/AppContext';
import './globals.css';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  weight: ['400', '500', '600', '700', '800'],
});

const jetbrains = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains',
  weight: ['400', '500', '600', '700'],
});

export const metadata: Metadata = {
  title: 'CashSwap P2P — Zero-Fee Hyperlocal Cash ↔ UPI Exchange',
  description:
    'Direct 1:1 peer-to-peer matching connecting the two nearest individuals with complementary cash and UPI needs. Eliminate 1% shopkeeper commissions and hidden MDR markups.',
  manifest: '/manifest.json',
  icons: { icon: '/icon.svg', apple: '/icon.svg' },
};

export const viewport: Viewport = {
  themeColor: '#059669',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${jakarta.variable} ${jetbrains.variable}`}>
      <body className="min-h-screen bg-[#f6f8fa] font-sans text-slate-900 antialiased">
        <AppProvider>
          <div className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-center text-xs leading-relaxed text-amber-950">
            <strong>Public demo only:</strong> OTP codes are displayed in-app and phone numbers are not
            SMS-verified. Do not arrange real-money swaps or enter sensitive information.
          </div>
          <Navbar />
          <main className="mx-auto max-w-6xl px-4 pb-24 pt-6 sm:px-6 md:pb-12">{children}</main>
          <ToastProvider />
        </AppProvider>
      </body>
    </html>
  );
}
