import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { Suspense, type ReactNode } from 'react';
import { WebAuthProvider } from '@/components/WebAuthProvider';
import { WebNav } from '@/components/WebNav';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: {
    default: 'FitnessTrek — Calorie, Nutrition & Workout Tracker',
    template: '%s | FitnessTrek',
  },
  description:
    'Track food, water, weight, recipes, and workouts across phone and web with daily calorie and macro budgets.',
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-slate-950 text-slate-100">
        <WebAuthProvider>
          <Suspense fallback={<div className="h-14 border-b border-slate-800 bg-slate-950" />}>
            <WebNav />
          </Suspense>
          {children}
        </WebAuthProvider>
      </body>
    </html>
  );
}
