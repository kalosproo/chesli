'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAccount } from '../../components/use-account';
import { deleteCloudReview, listCloudReviews } from '../../lib/store/cloud';
import { deleteLocalReview, historyStats, listLocalReviews, mySummary, type SavedReview } from '../../lib/store/history';

export default function History() {
  const account = useAccount();
  const [reviews, setReviews] = useState<SavedReview[]>();
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<string>();
  const [deleting, setDeleting] = useState(false);
  const uid = account.user?.uid;
  const accountName = account.user?.displayName?.trim();
  const accountEmail = account.user?.email;
  useEffect(() => {
    if (account.user === undefined) return;
    let active = true;
    async function load() {
      const [local, cloud] = await Promise.allSettled([listLocalReviews(), uid ? listCloudReviews(uid) : Promise.resolve([])]);
      if (!active) return;
      const merged = new Map<string, SavedReview>();
      for (const entry of [local, cloud]) if (entry.status === 'fulfilled') {
        for (const review of entry.value) if ((merged.get(review.id)?.savedAt ?? 0) <= review.savedAt) merged.set(review.id, review);
      }
      setReviews([...merged.values()].sort((a, b) => b.savedAt - a.savedAt));
      setError(local.status === 'rejected' || cloud.status === 'rejected' ? 'Some saved reviews could not be loaded.' : '');
    }
    void load();
    return () => { active = false; };
  }, [uid, account.user]);
  async function remove(id: string) {
    setDeleting(true);
    setError('');
    try {
      if (uid) await deleteCloudReview(uid, id);
      await deleteLocalReview(id);
      setReviews(items => items?.filter(item => item.id !== id));
      setSelected(undefined);
    } catch { setError('Could not delete this review. Try again.'); }
    finally { setDeleting(false); }
  }
  const stats = historyStats(reviews ?? []);
  const average = (value: number | null, suffix = '') => value === null ? '—' : value.toFixed(1) + suffix;
  return <main className="mx-auto max-w-4xl px-4 py-8">
    <h1 className="review-title my-5">Profile</h1>
    {account.user ? (
      <section aria-label="Signed-in account" className="panel mb-4 flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="text-sm text-[var(--muted)]">Signed in as</p>
          <p className="break-words text-lg font-semibold text-[var(--accent)]">{accountName || accountEmail || 'Google account'}</p>
          {accountName && accountEmail && <p className="break-words text-sm text-[var(--muted)]">{accountEmail}</p>}
        </div>
        <button type="button" className="control shrink-0" onClick={account.changeAccount}>Sign out</button>
      </section>
    ) : (
      <button type="button" className="control mb-4" disabled={account.user === undefined} onClick={account.changeAccount}>
        Sign in to save your reviews across devices
      </button>
    )}
    {(error || account.error) && <p role="alert">{error || account.error}</p>}
    <h2 className="section-title mb-4 mt-8">Review history</h2>
    {reviews === undefined ? <p>Loading reviews…</p> : !reviews.length ?
      <div className="panel p-6"><p className="mb-4 text-[var(--muted)]">No reviews yet.</p><Link className="primary inline-flex items-center" href="/">Import a game</Link></div> : <>
        <div className="panel grid gap-3 p-4 sm:grid-cols-3">
          <p>Average accuracy (last 20) <strong className="block">{average(stats.accuracy, '%')}</strong></p>
          <p>Blunders per game <strong className="block">{average(stats.blunders)}</strong></p>
          <p>Mistakes per game <strong className="block">{average(stats.mistakes)}</strong></p>
          {stats.trend.length > 0 && <svg viewBox="0 0 100 22" role="img"
            aria-label={'Accuracy trend, oldest first: ' + stats.trend.map(value => value.toFixed(1) + '%').join(', ')}
            className="h-14 w-full sm:col-span-3">
            <polyline points={stats.trend.map((value, i) => [i / Math.max(1, stats.trend.length - 1) * 98 + 1, 21 - value / 5].join(',')).join(' ')}
              fill="none" stroke="currentColor" strokeWidth="1" />
          </svg>}
        </div>
        {stats.openings.length > 0 && <section className="my-5">
          <h2 className="font-semibold">Most played openings</h2>
          <ul>{stats.openings.map(opening => <li key={opening.name}>{opening.name} · {opening.games} games · {opening.finished ? average(opening.wins / opening.finished * 100, '% wins') : 'No completed games'}</li>)}</ul>
        </section>}
        <ul className="panel mt-5 divide-y divide-[var(--line)] px-4">{reviews.map(review => {
          const opponent = review.side === 'w' ? review.game.black.name : review.game.white.name;
          return <li key={review.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div><Link className="underline" href={'/review/' + review.id}>vs {opponent}</Link>
              <p>{review.game.result} · {average(mySummary(review).accuracy, '%')} accuracy · {mySummary(review).counts.Blunder ?? 0} blunders</p></div>
            {selected === review.id ? <div className="flex flex-wrap items-center gap-2">
              <span>Delete this review?</span>
              <button className="control" disabled={deleting} onClick={() => remove(review.id)}>Confirm deletion</button>
              <button className="control" disabled={deleting} onClick={() => setSelected(undefined)}>Cancel</button>
            </div> : <button className="control" onClick={() => setSelected(review.id)}>Delete review</button>}
          </li>;
        })}</ul>
      </>}
  </main>;
}
