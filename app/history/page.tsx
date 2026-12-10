'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { useAccount } from '../../components/use-account';
import { GameSpeedFilter } from '../../components/game-speed-filter';
import { gameSpeed, type GameSpeed } from '../../lib/import/game-speed';
import { ProfileAnalytics } from '../../components/profile-analytics';
import { ProfilePractice } from '../../components/profile-practice';
import { deleteCloudReview, listCloudReviews, solveCloudPuzzle } from '../../lib/store/cloud';
import { deleteLocalReview, historyStats, listLocalReviews, mySummary, solveLocalPuzzle, type SavedReview } from '../../lib/store/history';

export default function History() {
  return <Suspense fallback={<p role="status" className="mx-auto max-w-4xl px-4 py-8">Loading profile…</p>}><Profile /></Suspense>;
}

function Profile() {
  const account = useAccount();
  const tab = useSearchParams().get('tab');
  const practice = tab === 'practice';
  const analytics = tab === 'analytics';
  const [library, setLibrary] = useState<{ uid: string | undefined; items: SavedReview[]; cloudIds: Set<string> }>();
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<string>();
  const [deleting, setDeleting] = useState(false);
  const [mode, setMode] = useState<GameSpeed | ''>('');
  const uid = account.user?.uid;
  const reviews = account.user !== undefined && library?.uid === uid ? library?.items : undefined;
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
        for (const review of entry.value) {
          const previous = merged.get(review.id);
          const latest = previous && previous.savedAt > review.savedAt ? previous : review;
          merged.set(review.id, { ...latest, solvedPuzzles: { ...previous?.solvedPuzzles, ...review.solvedPuzzles } });
        }
      }
      setLibrary({ uid, items: [...merged.values()].sort((a, b) => b.savedAt - a.savedAt),
        cloudIds: new Set(cloud.status === 'fulfilled' ? cloud.value.map(review => review.id) : []) });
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
      setLibrary(current => current?.uid === uid && current ? { ...current, items: current.items.filter(item => item.id !== id) } : current);
      setSelected(undefined);
    } catch { setError('Could not delete this review. Try again.'); }
    finally { setDeleting(false); }
  }
  async function saveSolution(id: string, ply: number) {
    if (uid && library?.cloudIds.has(id)) await solveCloudPuzzle(uid, id, ply);
    else await solveLocalPuzzle(id, ply);
    setLibrary(current => current?.uid === uid && current ? { ...current, items: current.items.map(review => review.id === id ?
      { ...review, solvedPuzzles: { ...review.solvedPuzzles, [ply]: true } } : review) } : current);
  }
  const stats = historyStats(reviews ?? []);
  const visibleReviews = reviews?.filter(review => !mode || gameSpeed(review.game) === mode) ?? [];
  const average = (value: number | null, suffix = '') => value === null ? '—' : value.toFixed(1) + suffix;
  return <main className={'mx-auto px-4 py-8 ' + (analytics ? 'max-w-6xl' : 'max-w-4xl')}>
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
    <nav aria-label="Profile sections" className="mb-5 flex flex-wrap gap-2">
      <Link href="/history" aria-current={!practice && !analytics ? 'page' : undefined} className="control inline-flex items-center">Review history</Link>
      <Link href="/history?tab=analytics" aria-current={analytics ? 'page' : undefined} className="control inline-flex items-center">Analytics</Link>
      <Link href="/history?tab=practice" aria-current={practice ? 'page' : undefined} className="control inline-flex items-center">Practice</Link>
    </nav>
    {analytics ? reviews ? <ProfileAnalytics key={uid ?? 'guest'} reviews={reviews} /> : <p role="status">Loading analytics…</p> :
      practice ? reviews ? <ProfilePractice key={uid ?? 'guest'} reviews={reviews} uid={uid} save={saveSolution} /> : <p role="status">Loading puzzles…</p> : <>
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
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          <GameSpeedFilter value={mode} change={setMode} />
          <p role="status" className="text-sm text-[var(--muted)]">{visibleReviews.length} {visibleReviews.length === 1 ? 'review' : 'reviews'}</p>
        </div>
        {visibleReviews.length ? <ul key={mode} tabIndex={0} aria-label="Saved reviews" className="panel profile-scroll-list mt-2 divide-y divide-[var(--line)] px-4">{visibleReviews.map(review => {
          const opponent = review.side === 'w' ? review.game.black.name : review.game.white.name;
          return <li key={review.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div><Link className="underline" href={'/review/' + review.id}>vs {opponent}</Link>
              <p className="text-sm text-[var(--muted)]">{gameSpeed(review.game)} · {review.game.result} · {average(mySummary(review).accuracy, '%')} accuracy · {mySummary(review).counts.Blunder ?? 0} blunders</p></div>
            {selected === review.id ? <div className="flex flex-wrap items-center gap-2">
              <span>Delete this review?</span>
              <button className="control" disabled={deleting} onClick={() => remove(review.id)}>Confirm deletion</button>
              <button className="control" disabled={deleting} onClick={() => setSelected(undefined)}>Cancel</button>
            </div> : <button className="control" onClick={() => setSelected(review.id)}>Delete review</button>}
          </li>;
        })}</ul> : <p className="panel mt-2 p-4">No saved reviews for this mode.</p>}
      </>}
    </>}
  </main>;
}
