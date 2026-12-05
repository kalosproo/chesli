'use client';
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { firebase } from '../lib/firebase';

export function useAccount() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [error, setError] = useState('');
  useEffect(() => {
    try {
      const services = firebase();
      if (services) return onAuthStateChanged(services.auth, setUser, () => setUser(null));
    } catch { /* Guest review is available without Firebase. */ }
    const frame = requestAnimationFrame(() => setUser(null));
    return () => cancelAnimationFrame(frame);
  }, []);
  async function changeAccount() {
    setError('');
    try {
      const services = firebase();
      if (!services) { setError('Sign-in is unavailable on this installation. Reviews are saved on this device.'); return; }
      if (user) await signOut(services.auth);
      else await signInWithPopup(services.auth, new GoogleAuthProvider());
    } catch { setError('Could not change your sign-in. Try again.'); }
  }
  return { user, error, changeAccount };
}
