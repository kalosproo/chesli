'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import Link from 'next/link';
import { buildReview, defaultReviewDepth, type Depth } from '../lib/review/analyse-game';
import type { ImportedGame } from '../lib/import/pgn';
import { Summary, type Analysis } from './review-summary';
import { MoveReview } from './move-review';
import { useBoardPreferences } from './board-preferences';
import { canRetry } from '../lib/review/retry';
import { useAccount } from './use-account';
import { loadCloudReview, saveCloudReview } from '../lib/store/cloud';
import { compactReview, loadLocalReview, restoreReview, saveLocalReview, type ReviewDraft, type SavedReview } from '../lib/store/history';

type Draft = ReviewDraft & { game: ImportedGame };
export function ReviewScreen({ id }: { id: string }) {
  const [draft, setDraft] = useState<Draft | null>();
  const [data, setData] = useState<Analysis>();
  const [depth, setDepth] = useState<Depth>(defaultReviewDepth);
  const [analysedDepth, setAnalysedDepth] = useState<Depth>(defaultReviewDepth);
  const [savedForOpen, setSavedForOpen] = useState<SavedReview>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [ply, setPly] = useState<number | null>(null);
  const [practice, setPractice] = useState<{ plies: number[]; index: number; solved: number }>();
  const controller = useRef<AbortController | null>(null);
  const account = useAccount();
  const uid = account.user?.uid;
  const boardPreferences = useBoardPreferences(uid);
  const accountReady = account.user !== undefined;
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      let saved: Draft | null = null;
      try {
        const item = sessionStorage.getItem('afterboard:import:' + id);
        const stored = await loadLocalReview(id);
        saved = stored ?? (item ? JSON.parse(item) : null);
        if (active && stored) setSavedForOpen(stored);
      } catch { /* Browser storage may be disabled. */ }
      if (active) {
        setDraft(saved);
        if (saved?.depth) setDepth(saved.depth);
      }
    }
    void load();
    return () => { active = false; controller.current?.abort(); };
  }, [id]);
  useEffect(() => {
    if (!uid || draft !== null) return;
    let active = true;
    void loadCloudReview(uid, id).then(saved => {
      if (active && saved) { setDraft(saved); setDepth(saved.depth); setSavedForOpen(saved); }
    }).catch(() => {
      if (active) setSaveError('Could not load the saved review from your account.');
    });
    return () => { active = false; };
  }, [uid, id, draft]);

  async function persist(result: Analysis, source: Draft, useDepth: Depth) {
    const saved = compactReview(id, source, useDepth, result);
    const [local, cloud] = await Promise.allSettled([
      uid ? Promise.resolve() : saveLocalReview(saved), uid ? saveCloudReview(uid, saved) : Promise.resolve(),
    ]);
    setSaveError(cloud.status === 'rejected' ? 'Could not save this review to your account. Try Save review again.' :
      local.status === 'rejected' ? 'Could not save this review on this device.' : '');
  }

  async function start(source = draft, usingDepth = depth, saved?: SavedReview) {
    if (!source || controller.current) return;
    const run = new AbortController();
    controller.current = run;
    setBusy(true);
    setError('');
    setProgress({ done: 0, total: 0 });
    setPly(null);
    try {
      const result = (saved && await restoreReview(saved, run.signal)) ??
        await buildReview(source.game.pgn, usingDepth, run.signal, (done, total) => setProgress({ done, total }));
      setData(result);
      setAnalysedDepth(usingDepth);
      if (!saved) void persist(result, source, usingDepth);
    } catch (problem) {
      if (!run.signal.aborted) setError(problem instanceof Error ? problem.message : 'Could not analyse this game.');
    } finally {
      controller.current = null;
      setBusy(false);
    }
  }
  const restore = useEffectEvent((saved: SavedReview) => { void start(saved, saved.depth, saved); });
  const startImported = useEffectEvent((game: Draft) => { void start(game, game.depth ?? defaultReviewDepth); });
  useEffect(() => {
    if (!savedForOpen) return;
    const frame = requestAnimationFrame(() => restore(savedForOpen));
    return () => cancelAnimationFrame(frame);
  }, [savedForOpen]);
  useEffect(() => {
    if (!draft || savedForOpen || !accountReady) return;
    const frame = requestAnimationFrame(() => startImported(draft));
    return () => cancelAnimationFrame(frame);
  }, [draft, savedForOpen, accountReady]);

  const practicePlies = draft && data ? data.review.moves
    .filter(row => row.move.color === draft.side && canRetry(row.classification)).map(row => row.ply) : [];

  return <main className={ply === null ? 'mx-auto max-w-6xl px-4 py-8' : 'mx-auto max-w-[80rem] px-4 py-5 sm:px-6'}>
    <nav className="flex flex-wrap items-center gap-3" aria-label="Primary">
      <Link className="underline" href="/">Import a game</Link>
      <Link className="underline" href="/history">History</Link>
      {account.user !== undefined && <button className="control" onClick={account.changeAccount}>
        {account.user ? 'Sign out' : 'Sign in to save your reviews across devices'}
      </button>}
    </nav>
    {draft === undefined ? <p>Loading review…</p> : !draft ? <p className="mt-4">No game found. Import a game to start.</p> : <>
      <h1 className={ply === null ? 'review-title my-6 break-words' : 'sr-only'}>{draft.game.white.name} <span className="text-[var(--accent)]">vs</span> {draft.game.black.name}</h1>
      {ply === null && <div className="mb-5 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2">Engine depth
          <select className="control" value={depth} disabled={busy} onChange={event => setDepth(Number(event.target.value) as Depth)}>
            <option value={12}>Fast (12)</option><option value={16}>Standard (16)</option><option value={20}>Deep (20)</option>
          </select>
        </label>
        {busy ? <button className="control" onClick={() => controller.current?.abort()}>Cancel</button> :
          <button className={data ? 'control' : 'primary'} onClick={() => start()}>{data ? 'Analyse again' : 'Analyse game'}</button>}
      </div>}
      {busy && <div className="panel review-enter grid gap-3 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span role="status">{progress.total && progress.done === progress.total ? 'Preparing review…' : progress.total ?
            'Analysing position ' + (progress.done + 1) + ' of ' + progress.total : savedForOpen && !data ? 'Opening saved review…' : 'Loading Stockfish…'}</span>
          <span className="font-semibold tabular-nums text-[var(--accent)]">{progress.total ? Math.floor(progress.done / progress.total * 100) : 0}%</span>
        </div>
        <div role="progressbar" aria-label="Analysis progress" aria-valuemin={0} aria-valuemax={100}
          aria-valuenow={progress.total ? Math.floor(progress.done / progress.total * 100) : undefined}
          className="analysis-track">
          <span style={{ transform: 'scaleX(' + (progress.total ? progress.done / progress.total : 0) + ')' }} />
        </div>
      </div>}
      {error && <p role="alert">{error}</p>}
      {(saveError || account.error) && <p role="alert">{saveError || account.error}</p>}
      {data && !busy && ply === null && uid && <button className="control mb-4" onClick={() => persist(data, draft, analysedDepth)}>Save review</button>}
      {practice && <p role="status" className="mb-3">Solved {practice.solved} of {practice.plies.length}</p>}
      {data && (ply === null ? <Summary data={data} game={draft.game} jump={value => { setPractice(undefined); setPly(value); }}
        practice={practicePlies.length ? () => {
          setPractice({ plies: practicePlies, index: 0, solved: 0 });
          setPly(practicePlies[0]);
        } : undefined} /> :
        <MoveReview key={practice ? 'practice-' + ply : 'review'} data={data} game={draft.game} ply={ply} depth={analysedDepth} boardPreferences={boardPreferences}
          setPly={value => { setPractice(undefined); setPly(value); }} side={draft.side} summary={() => { setPractice(undefined); setPly(null); }}
          practice={practice ? solved => {
            const index = practice.index + 1;
            setPractice({ ...practice, index, solved: practice.solved + Number(solved) });
            setPly(practice.plies[index] ?? null);
          } : undefined} />)}
    </>}
  </main>;
}
