'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { useAccount } from './use-account';

export function ProfileLink() {
  const { user } = useAccount();
  const pathname = usePathname();
  const [failedPhoto, setFailedPhoto] = useState<string>();
  const name = user?.displayName?.trim();
  const photoURL = user?.photoURL;
  const photo = photoURL && /^https:\/\/lh\d+\.googleusercontent\.com\//i.test(photoURL) ? photoURL : undefined;
  const initials = name
    ? name.split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase()
    : user?.email?.slice(0, 1).toUpperCase();
  const status = user ? 'Signed in' : user === null ? 'Guest' : undefined;

  return <Link href="/history" className="profile-link" aria-current={pathname === '/history' ? 'page' : undefined}
    aria-label={['Profile', status, name].filter(Boolean).join(', ')}>
    <span aria-hidden="true" className="profile-avatar">
      {photo && photo !== failedPhoto ? (
        <Image src={photo} alt="" width={36} height={36} unoptimized className="size-full rounded-full object-cover"
          referrerPolicy="no-referrer" onError={() => setFailedPhoto(photo)} />
      ) : initials || <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <circle cx="12" cy="8" r="3.2" /><path d="M5 20v-1.5a4.5 4.5 0 0 1 4.5-4.5h5a4.5 4.5 0 0 1 4.5 4.5V20" />
      </svg>}
      {user && <span className="profile-status-dot" />}
    </span>
    <span className="profile-nav-label"><strong>Profile</strong>{status && <span>{status}</span>}</span>
  </Link>;
}
