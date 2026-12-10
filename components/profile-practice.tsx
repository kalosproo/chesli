import { Chess } from 'chess.js';
import { GameSpeedFilter } from './game-speed-filter';
import { gameSpeed, type GameSpeed } from '../lib/import/game-speed';
import { useEffect, useMemo, useRef, useState } from 'react';
import { canRetry } from '../lib/review/retry';
import { restoreReview, type SavedReview } from '../lib/store/history';
import { useBoardPreferences } from './board-preferences';
import { DailyPuzzle } from './daily-puzzle';
import { MoveGradeBadge } from './move-grade-badge';
import { MoveReview } from './move-review';
import type { Analysis } from './review-summary';

function buildPuzzles(reviews: SavedReview[]) {
  return reviews.flatMap(review => {
    if (!review.moves.some(move => canRetry(move.classification) && move.bestSan)) return [];
    const board = new Chess();
    try { board.loadPgn(review.game.pgn); } catch { return []; }
    return board.history({ verbose: true }).flatMap((move, index) => {
      const saved = review.moves[index];
      if (move.color !== review.side || !saved?.bestSan || saved.san !== move.san || !canRetry(saved.classification)) return [];
      return [{
        review, ply: index + 1, turn: Number(move.before.split(' ').at(-1)), grade: saved.classification,
        solved: review.solvedPuzzles?.[index + 1] === true,
      }];
    });
  });
}

type Puzzle = ReturnType<typeof buildPuzzles>[number];
type Save = (id: string, ply: number) => Promise<void>;

function PuzzleBoard({ puzzle, uid, save, finish }: {
  puzzle: Puzzle; uid?: string; save: Save; finish: () => void;
}) {
  const { review, ply } = puzzle;
  const boardRef = useRef<HTMLDivElement>(null);
  const boardPreferences = useBoardPreferences(uid);
  const [data, setData] = useState<Analysis>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [progress, setProgress] = useState<'saving' | 'saved' | 'failed'>();
  useEffect(() => {
    const controller = new AbortController();
    void restoreReview(review, controller.signal).then(result => {
      if (!controller.signal.aborted) {
        if (result) setData(result);
        else setLoadFailed(true);
      }
    }).catch(() => { if (!controller.signal.aborted) setLoadFailed(true); });
    return () => controller.abort();
  }, [review, attempt]);

  async function recordSolution() {
    if (progress === 'saving' || progress === 'saved') return;
    if (puzzle.solved) { setProgress('saved'); return; }
    setProgress('saving');
    try { await save(review.id, ply); setProgress('saved'); }
    catch { setProgress('failed'); }
  }

  if (!data) return <div className="panel p-4">
    {loadFailed ? <>
      <p role="alert">Couldn’t open this puzzle.</p>
      <button className="control mt-2" onClick={() => { setLoadFailed(false); setAttempt(value => value + 1); }}>Retry puzzle</button>
    </> : <p role="status">Loading puzzle…</p>}
  </div>;
  return <>
    {progress === 'saved' && <p role="status" className="mt-3 text-sm text-[var(--accent)]">Solved · Progress saved</p>}
    {progress === 'failed' && <p role="alert" className="mt-3 text-sm text-[#ffb9ac]">Couldn’t save your solution. Select Continue to retry.</p>}
    <MoveReview data={data} game={review.game} ply={ply} depth={review.depth} side={review.side}
      setPly={finish} summary={finish} boardPreferences={boardPreferences} boardRef={boardRef}
      onPuzzleSolved={recordSolution} puzzleSaving={progress === 'saving'}
      practice={solved => { if (solved && progress !== 'saved') void recordSolution(); else finish(); }} />
  </>;
}

export function ProfilePractice({ reviews, uid, save }: { reviews: SavedReview[]; uid?: string; save: Save }) {
  const [filter, setFilter] = useState<'unsolved' | 'solved' | 'all'>('unsolved');
  const [mode, setMode] = useState<GameSpeed | ''>('');
  const [active, setActive] = useState<Puzzle>();
  const puzzles = useMemo(() => buildPuzzles(reviews), [reviews]);
  const solved = puzzles.filter(puzzle => puzzle.solved).length;
  const visible = puzzles.filter(puzzle => (!mode || gameSpeed(puzzle.review.game) === mode) &&
    (filter === 'all' || puzzle.solved === (filter === 'solved')));
  const opponent = (review: SavedReview) => (review.side === 'w' ? review.game.black : review.game.white).name;

  if (active) return <section aria-labelledby="practice-board-title">
    <div className="panel flex flex-wrap items-center justify-between gap-3 p-4">
      <div><h2 id="practice-board-title" className="section-title">Find the better move</h2>
        <p className="text-sm text-[var(--muted)]">Move {active.turn} vs {opponent(active.review)} · {active.review.side === 'w' ? 'White' : 'Black'} to play</p></div>
      <button className="control" onClick={() => setActive(undefined)}>Back to puzzles</button>
    </div>
    <PuzzleBoard key={active.review.id + ':' + active.ply} puzzle={active} uid={uid} save={save} finish={() => setActive(undefined)} />
  </section>;

  return <section aria-labelledby="practice-title" className="grid gap-4">
    <DailyPuzzle key={uid ?? 'guest'} uid={uid} />
    <header className="panel review-priorities">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h2 id="practice-title" className="section-title">Practice your mistakes</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">Find a better move in positions from your saved games.</p></div>
        <strong className="text-[var(--accent)]">{solved} of {puzzles.length} solved</strong>
      </div>
      {puzzles.length > 0 && <progress className="h-2 w-full accent-[var(--accent)]" aria-label="Puzzles solved" value={solved} max={puzzles.length} />}
    </header>
    {puzzles.length > 0 && <div className="flex flex-wrap items-center justify-between gap-2"><div className="review-filters max-w-sm" role="group" aria-label="Puzzle status">
      {([['unsolved', 'Unsolved'], ['solved', 'Solved'], ['all', 'All puzzles']] as const).map(([key, label]) =>
        <button key={key} type="button" className="control" aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>)}
    </div><GameSpeedFilter value={mode} change={setMode} /></div>}
    {visible.length > 0 ? <ul key={mode + ':' + filter} tabIndex={0} className="panel profile-scroll-list divide-y divide-[var(--line)] px-4" aria-label="Practice puzzles">
      {visible.map(puzzle => <li key={puzzle.review.id + ':' + puzzle.ply} className="py-2">
        <button type="button" className="review-priority" onClick={() => setActive(puzzle)}>
          <MoveGradeBadge grade={puzzle.grade} /><span><strong>vs {opponent(puzzle.review)}</strong>
            <small>{gameSpeed(puzzle.review.game)} · Move {puzzle.turn} · {puzzle.grade}</small></span>
          <span className="review-priority-impact">{puzzle.solved ? 'Replay' : 'Solve'} <span aria-hidden="true">→</span></span>
        </button>
      </li>)}
    </ul> : <p className="panel p-5 text-sm text-[var(--muted)]">{!puzzles.length ? 'Save a game with a mistake, blunder, or missed chance to start practising.' :
      mode ? 'No puzzles match this game mode and status.' :
        filter === 'solved' ? 'Your solved puzzles will appear here.' : 'You’ve solved every puzzle in your queue.'}</p>}
  </section>;
}
