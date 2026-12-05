import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore/lite';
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
  return setDoc(doc(reviews(uid), review.id), JSON.parse(JSON.stringify(review)));
}
export function deleteCloudReview(uid: string, id: string) {
  return deleteDoc(doc(reviews(uid), id));
}
