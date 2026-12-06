'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import Link from 'next/link';
import { buildReview, defaultReviewDepth, type Depth } from '../lib/review/analyse-game';
import type { ImportedGame } from '../lib/import/pgn';
import { Summary, type Analysis } from './review-summary';
import { AnalysisChart } from './review-chart';
import type { Score } from '../lib/review/math';
import { MoveReview } from './move-review';
import { useBoardPreferences } from './board-preferences';
import { rankPracticeMoves } from '../lib/review/retry';
import { useAccount } from './use-account';
import { loadCloudReview, saveCloudReview } from '../lib/store/cloud';
import { compactReview, loadLocalReview, restoreReview, saveLocalReview, type ReviewDraft, type SavedReview } from '../lib/store/history';

type Draft = ReviewDraft & { game: ImportedGame };
export function ReviewScreen({ id, initialPly }: { id: string; initialPly?: number }) {
  const [draft, setDraft] = useState<Draft | null>();
  const [data, setData] = useState<Analysis>();
  const [depth, setDepth] = useState<Depth>(defaultReviewDepth);
  const [analysedDepth, setAnalysedDepth] = useState<Depth>(defaultReviewDepth);
  const [savedForOpen, setSavedForOpen] = useState<SavedReview>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState<{ scores: Score[]; total: number }>({ scores: [], total: 0 });
  const [ply, setPly] = useState<number | null>(null);
  const [practice, setPractice] = useState<{ plies: number[]; index: number; solved: number }>();
  const [practiceResult, setPracticeResult] = useState<{ solved: number; total: number }>();
  const controller = useRef<AbortController | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const account = useAccount();
  const uid = account.user?.uid;
  const boardPreferences = useBoardPreferences(uid);
  const accountReady = account.user !== undefined;
  const [saveError, setSaveError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [cloudLookup, setCloudLookup] = useState<{ id: string; uid: string; attempt: number; status: 'missing' | 'failed' }>();
  const cloudStatus = cloudLookup?.id === id && cloudLookup.uid === uid && cloudLookup.attempt === loadAttempt ? cloudLookup.status : undefined;
  const opening = draft === undefined || (draft === null && (!accountReady || Boolean(uid && !cloudStatus)));

  useEffect(() => {
    let active = true;
    async function load() {
      let saved: Draft | null = null;
      try {
        const item = sessionStorage.getItem('afterboard:import:' + id);
        const stored = await loadLocalReview(id).catch(() => undefined);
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
      if (!active) return;
      if (saved) { setDraft(saved); setDepth(saved.depth); setSavedForOpen(saved); }
      else setCloudLookup({ id, uid, attempt: loadAttempt, status: 'missing' });
    }).catch(() => {
      if (active) setCloudLookup({ id, uid, attempt: loadAttempt, status: 'failed' });
    });
    return () => { active = false; };
  }, [uid, id, draft, loadAttempt]);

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
    setProgress({ scores: [], total: 0 });
    setPly(null);
    setPracticeResult(undefined);
    try {
      const result = (saved && await restoreReview(saved, run.signal)) ??
        await buildReview(source.game.pgn, usingDepth, run.signal, (total, score) =>
          setProgress(previous => ({ scores: score ? [...previous.scores, score] : [], total })));
      setData(result);
      setAnalysedDepth(usingDepth);
      if (initialPly !== undefined && initialPly <= result.review.moves.length && !data) {
        setPly(initialPly);
        requestAnimationFrame(() => board.current?.focus());
      }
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

  const practiceMoves = draft && data ? rankPracticeMoves(data.review.moves, draft.side) : [];
  function openPosition(value: number) {
    setPractice(undefined);
    setPly(value);
    requestAnimationFrame(() => board.current?.focus());
  }

  return <main className={ply === null ? 'mx-auto max-w-6xl px-4 py-8' : 'mx-auto max-w-[80rem] px-4 py-5 sm:px-6'}>
    <nav className="flex flex-wrap items-center gap-3" aria-label="Primary">
      <Link className="underline" href="/">Import a game</Link>
      <Link className="underline" href="/history">History</Link>
    </nav>
    {opening ? <section role="status" className="panel mt-6 flex items-center gap-3 p-5">
      <span aria-hidden="true" className="size-5 shrink-0 rounded-full border-2 border-[var(--accent)] border-r-transparent motion-safe:animate-spin" />
      <span>Loading review…</span>
    </section> : !draft ? <section className="panel mt-6 grid justify-items-start gap-3 p-5">
      <div role={cloudStatus === 'failed' ? 'alert' : undefined}>
        <h1 className="section-title">{cloudStatus === 'failed' ? 'Couldn’t load this review' : 'Review not found'}</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">{cloudStatus === 'failed' ? 'Try loading the saved review again.' :
          uid ? 'This game isn’t saved on this device or in your Chesli profile.' :
            'This game isn’t saved on this device. Open Profile to sign in and check your saved reviews.'}</p>
      </div>
      {cloudStatus === 'failed' ? <button type="button" className="control" onClick={() => setLoadAttempt(value => value + 1)}>Retry review</button> :
        <Link className="primary" href={uid ? '/' : '/history'}>{uid ? 'Import a game' : 'Open Profile'}</Link>}
    </section> : <>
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
      {busy ? <AnalysisChart {...progress} status={progress.total ?
        (progress.scores.length === progress.total ? 'Preparing review…' : 'Analysing game…') :
        (savedForOpen && !data ? 'Opening saved review…' : 'Loading Stockfish…')} /> :
        data && ply === null && <AnalysisChart data={data} jump={openPosition} />}
      {error && <p role="alert">{error}</p>}
      {(saveError || account.error) && <p role="alert">{saveError || account.error}</p>}
      {data && !busy && ply === null && uid && <button className="control mb-4" onClick={() => persist(data, draft, analysedDepth)}>Save review</button>}
      {practice && <p role="status" className="mb-3 text-sm text-[var(--muted)]">Practice {practice.index + 1} of {practice.plies.length} · {practice.solved} solved</p>}
      {practiceResult && ply === null && <p role="status" className="panel mb-3 p-3">Practice complete · {practiceResult.solved} of {practiceResult.total} solved</p>}
      {data && (ply === null ? <Summary data={data} game={draft.game} jump={openPosition} practiceMoves={practiceMoves}
        practice={practiceMoves.length ? () => {
          const practicePlies = practiceMoves.map(row => row.ply);
          setPracticeResult(undefined);
          setPractice({ plies: practicePlies, index: 0, solved: 0 });
          setPly(practicePlies[0]);
        } : undefined} /> :
        <MoveReview key={practice ? 'practice-' + ply : 'review'} data={data} game={draft.game} ply={ply} depth={analysedDepth} boardPreferences={boardPreferences} boardRef={board}
          setPly={value => { setPractice(undefined); setPly(value); }} side={draft.side} summary={() => { setPractice(undefined); setPly(null); }}
          practice={practice ? solved => {
            const index = practice.index + 1;
            const totalSolved = practice.solved + Number(solved);
            if (index === practice.plies.length) {
              setPracticeResult({ solved: totalSolved, total: practice.plies.length });
              setPractice(undefined);
            } else setPractice({ ...practice, index, solved: totalSolved });
            setPly(practice.plies[index] ?? null);
          } : undefined} />)}
    </>}
  </main>;
}
