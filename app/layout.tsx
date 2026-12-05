import type { ReactNode } from 'react';
import Link from 'next/link';
import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';
import { appName } from '../lib/brand';
import { ProfileLink } from '../components/profile-link';
import './globals.css';

export const metadata = {
  title: appName,
  description: 'Review chess games with Stockfish in your browser.',
  verification: { google: '7QrmzGvyityU0C4OyiHuEnluq0wXCAYbFUgBh70S1ys' },
};
export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en" className={GeistSans.variable + ' ' + GeistMono.variable}>
    <body>
      <header className="site-header">
        <nav className="site-nav" aria-label="Site">
          <Link className="wordmark" href="/"><span className="brand-mark" aria-hidden="true">♞</span>{appName}</Link>
          <ProfileLink />
        </nav>
      </header>
      {children}
    </body>
  </html>;
}
