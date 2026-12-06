import { collection, deleteDoc, doc, FieldPath, getDoc, getDocs, runTransaction, setDoc, updateDoc } from 'firebase/firestore/lite';
import { firebase } from '../firebase';
import type { SavedReview } from './history';

export type ImportDefaults = { chesscom: string; lichess: string };
function importSettings(uid: string) {
  const services = firebase();
  if (!services) throw new Error('Firebase is unavailable.');
  return doc(services.db, 'users', uid, 'settings', 'imports');
}
export async function loadImportDefaults(uid: string): Promise<ImportDefaults> {
  const data = (await getDoc(importSettings(uid))).data();
  return {
    chesscom: typeof data?.chesscom === 'string' ? data.chesscom : '',
    lichess: typeof data?.lichess === 'string' ? data.lichess : '',
  };
}
export function saveImportDefaults(uid: string, defaults: ImportDefaults) {
  return setDoc(importSettings(uid), defaults);
}

function boardSettings(uid: string) {
  const services = firebase();
  if (!services) throw new Error('Firebase is unavailable.');
  return doc(services.db, 'users', uid, 'settings', 'board');
}

export async function loadBoardSettings(uid: string, initial?: Record<string, string | boolean>) {
  const ref = boardSettings(uid);
  const data = (await getDoc(ref)).data();
  if (data || !initial) return data;
  return runTransaction(ref.firestore, async transaction => {
    const current = (await transaction.get(ref)).data();
    if (current) return current;
    transaction.set(ref, initial);
    return initial;
  });
}

export function saveBoardSettings(uid: string, settings: Record<string, string | boolean>) {
  return setDoc(boardSettings(uid), settings, { merge: true });
}

function dailyPuzzles(uid: string) {
  const services = firebase();
  if (!services) throw new Error('Firebase is unavailable.');
  return collection(services.db, 'users', uid, 'dailyPuzzles');
}

export async function loadDailySolves(uid: string) {
  return (await getDocs(dailyPuzzles(uid))).docs.map(snapshot => snapshot.id);
}

export function saveDailySolve(uid: string, day: string) {
  return setDoc(doc(dailyPuzzles(uid), day), { solved: true });
}

function reviews(uid: string) {
  const services = firebase();
  if (!services) throw new Error('Firebase is unavailable.');
  return collection(services.db, 'users', uid, 'reviews');
}
export async function loadCloudReview(uid: string, id: string) {
  const snapshot = await getDoc(doc(reviews(uid), id));
  return snapshot.exists() ? snapshot.data() as SavedReview : undefined;
}
export async function listCloudReviews(uid: string) {
  return (await getDocs(reviews(uid))).docs.map(snapshot => snapshot.data() as SavedReview);
}
export function saveCloudReview(uid: string, review: SavedReview) {
  const payload = JSON.parse(JSON.stringify(review));
  return setDoc(doc(reviews(uid), review.id), payload, { mergeFields: Object.keys(payload) });
}
export function solveCloudPuzzle(uid: string, id: string, ply: number) {
  return updateDoc(doc(reviews(uid), id), new FieldPath('solvedPuzzles', String(ply)), true);
}
export function deleteCloudReview(uid: string, id: string) {
  return deleteDoc(doc(reviews(uid), id));
}
