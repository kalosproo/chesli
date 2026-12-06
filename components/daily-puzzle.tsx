import { Chess, type Square } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import { useEffect, useState } from 'react';
import { dailyPosition, dailyStreak, offsetDay, utcDay } from '../lib/review/daily';
import { loadDailySolves, saveDailySolve } from '../lib/store/cloud';

const guestKey = 'chesli:daily-solves';
const calendar = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const formatDay = (day: string) => calendar.format(new Date(day + 'T00:00:00Z'));
const formatStreak = (days: number) => days + (days === 1 ? ' day' : ' days');

function guestSolves(): string[] {
  try {
    const days: unknown = JSON.parse(localStorage.getItem(guestKey) ?? '[]');
    return Array.isArray(days) ? days.filter((day): day is string => typeof day === 'string') : [];
  } catch { return []; }
}

export function DailyPuzzle({ uid }: { uid?: string }) {
  const [today, setToday] = useState(utcDay);
  const [days, setDays] = useState<string[]>(() => uid ? [] : guestSolves());
  const [loadState, setLoadState] = useState<'loading' | 'failed' | 'ready'>(uid ? 'loading' : 'ready');
  const [loadAttempt, setLoadAttempt] = useState(0);
  useEffect(() => {
    const refreshDay = () => setToday(utcDay());
    const timer = setInterval(refreshDay, 30_000);
    window.addEventListener('focus', refreshDay);
    return () => { clearInterval(timer); window.removeEventListener('focus', refreshDay); };
  }, []);
  useEffect(() => {
    if (!uid) return;
    const account = uid;
    let active = true;
    async function load() {
      try {
        const saved = await loadDailySolves(account);
        if (!active) return;
        setDays(days => [...new Set([...days, ...saved])]);
        setLoadState('ready');
      } catch { if (active) setLoadState('failed'); }
    }
    void load();
    window.addEventListener('focus', load);
    return () => { active = false; window.removeEventListener('focus', load); };
  }, [uid, today, loadAttempt]);

  async function save(day: string) {
    if (uid) await saveDailySolve(uid, day);
    else localStorage.setItem(guestKey, JSON.stringify([...new Set([...guestSolves(), day])]));
    setDays(days => days.includes(day) ? days : [...days, day]);
  }

  const streak = dailyStreak(days, today);
  const solved = days.includes(today);
  return <section className="panel daily-puzzle" aria-labelledby="daily-title">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 id="daily-title" className="section-title">Daily Puzzle</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">{formatDay(today)} · New puzzle at 00:00 UTC</p></div>
      {solved && <span className="daily-solved">✓ Solved today</span>}
    </header>
    <div className="daily-streak">
      <div><span>Current streak</span><strong>{loadState === 'ready' ? formatStreak(streak.current) : '—'}</strong></div>
      <div><span>Best streak</span><strong>{loadState === 'ready' ? formatStreak(streak.best) : '—'}</strong></div>
    </div>
    {loadState === 'loading' && <p role="status" className="text-sm text-[var(--muted)]">Loading your streak…</p>}
    {loadState === 'failed' && <div className="flex flex-wrap items-center gap-2">
      <p role="alert" className="text-sm text-[#ffb9ac]">Couldn’t load your streak.</p>
      <button type="button" className="control" onClick={() => { setLoadState('loading'); setLoadAttempt(attempt => attempt + 1); }}>Retry streak</button>
    </div>}
    {loadState === 'ready' && <ol className="daily-calendar" aria-label="Last seven puzzle days">
      {Array.from({ length: 7 }, (_, index) => {
        const day = offsetDay(today, index - 6);
        const complete = days.includes(day);
        return <li key={day} data-complete={complete || undefined} aria-current={day === today ? 'date' : undefined}>
          <span aria-hidden="true">{complete ? '✓' : day.slice(-2)}</span>
          <span className="sr-only">{formatDay(day)} {complete ? 'solved' : 'unsolved'}</span>
        </li>;
      })}
    </ol>}
    <DailyBoard key={today} day={today} alreadySolved={solved} save={() => save(today)} />
    {!uid && <p className="text-sm text-[var(--muted)]">Guest streaks stay on this device. Sign in to sync future solves.</p>}
  </section>;
}

function DailyBoard({ day, alreadySolved, save }: { day: string; alreadySolved: boolean; save: () => Promise<void> }) {
  const start = dailyPosition(day);
  const initial = new Chess(start);
  const answer = initial.moves({ verbose: true }).find(move => move.san.endsWith('#'));
  const [fen, setFen] = useState(start);
  const [selection, setSelection] = useState<Square>();
  const [hint, setHint] = useState(false);
  const [result, setResult] = useState<'wrong' | 'revealed' | 'solved'>();
  const [sync, setSync] = useState<'saving' | 'saved' | 'failed'>();
  const [replaying, setReplaying] = useState(false);
  const board = new Chess(fen);
  const turn = initial.turn();
  const locked = (alreadySolved && !replaying) || result === 'solved' || result === 'revealed';
  const legal = selection && !locked ? new Set(board.moves({ square: selection, verbose: true }).map(move => move.to)) : undefined;
  const mated = board.isCheckmate() ? board.board().flat().find(piece => piece?.type === 'k' && piece.color === board.turn())?.square : undefined;

  async function record() {
    if (sync === 'saving' || sync === 'saved') return;
    if (alreadySolved) { setSync('saved'); return; }
    setSync('saving');
    try { await save(); setSync('saved'); } catch { setSync('failed'); }
  }

  function play(from: Square, to: Square) {
    if (locked) return false;
    const next = new Chess(start);
    try { next.move({ from, to, promotion: 'q' }); } catch { return false; }
    setSelection(undefined);
    if (!next.isCheckmate()) { setResult('wrong'); return false; }
    setFen(next.fen());
    setResult('solved');
    void record();
    return true;
  }
  function choose(square: Square) {
    if (locked) return;
    if (selection && legal?.has(square)) { play(selection, square); return; }
    setSelection(selection !== square && board.get(square)?.color === turn ? square : undefined);
  }
  function reset() {
    setFen(start);
    setSelection(undefined);
    setHint(false);
    setResult(undefined);
    setSync(undefined);
    setReplaying(true);
  }
  function reveal() {
    if (!answer) return;
    setFen(answer.after);
    setSelection(undefined);
    setResult('revealed');
  }

  return <div className="daily-layout">
    <div className="daily-board">
      <Chessboard options={{
        position: fen, boardOrientation: turn === 'w' ? 'white' : 'black', allowDragging: !locked,
        boardStyle: { display: 'grid', gridTemplateColumns: 'repeat(8,minmax(0,1fr))', gridTemplateRows: 'repeat(8,minmax(0,1fr))', aspectRatio: '1 / 1', width: '100%', height: 'auto' },
        squareStyle: { minWidth: 0, minHeight: 0, width: '100%', height: '100%' },
        showAnimations: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        lightSquareStyle: { backgroundColor: '#e5dac0' }, darkSquareStyle: { backgroundColor: '#607d70' },
        canDragPiece: ({ square }) => !!square && !locked && board.get(square as Square)?.color === turn,
        onPieceDrag: ({ square }) => setSelection(square as Square | undefined),
        onPieceDragCancel: () => setSelection(undefined),
        onPieceDrop: ({ sourceSquare, targetSquare }) => Boolean(targetSquare && play(sourceSquare as Square, targetSquare as Square)),
        onSquareClick: ({ square }) => choose(square as Square),
        squareRenderer: ({ square, piece, children }) => <div className="relative h-full w-full [&>[aria-roledescription=draggable]]:h-full"
          data-checkmated={square === mated || undefined}
          data-daily-highlight={square === selection || (hint && !locked && square === answer?.from) || undefined}>
          {children}
          {legal?.has(square as Square) && <span aria-hidden="true" className={piece ? 'board-legal-ring' : 'board-legal-dot'} />}
          <button type="button" className="pointer-events-none absolute inset-0 focus-visible:z-10" disabled={locked}
            aria-label={square + (piece ? ' ' + piece.pieceType : '')}
            onClick={event => { event.stopPropagation(); choose(square as Square); }} />
        </div>,
      }} />
    </div>
    <div className="daily-actions">
      <h3 className="font-semibold">Mate in one</h3>
      <p className="text-sm text-[var(--muted)]">{turn === 'w' ? 'White' : 'Black'} to move.</p>
      <p role="status" className={result === 'solved' ? 'daily-solved daily-celebration' : 'text-sm'}>
        {result === 'solved' ? sync === 'failed' ? 'Solved. Couldn’t save your streak.' :
          sync === 'saving' ? 'Checkmate! Saving your streak…' : 'Checkmate! Progress saved.' :
          result === 'revealed' ? 'Solution: ' + answer?.san :
          result === 'wrong' ? 'That move doesn’t give mate. Try again.' :
          alreadySolved && !replaying ? 'You’ve completed today’s challenge.' :
          hint ? 'Start with the highlighted piece.' : 'Find the move that ends the game.'}
      </p>
      <div className="flex flex-wrap gap-2">
        {!locked && <><button type="button" className="control" aria-pressed={hint} onClick={() => setHint(value => !value)}>Hint</button>
          <button type="button" className="control" onClick={reveal}>Show solution</button></>}
        {locked && sync !== 'saving' && sync !== 'failed' && <button type="button" className="control" onClick={reset}>Replay puzzle</button>}
        {sync === 'failed' && <button type="button" className="control" onClick={record}>Retry save</button>}
      </div>
    </div>
  </div>;
}
