'use client';

import { Chess } from 'chess.js';
import { animate } from 'animejs';
import { Chessboard } from 'react-chessboard';
import { coach, sanLine } from '../lib/coach/coach';
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { evaluate } from '../lib/review/analyse-game';
import { expectedPoints, type Score } from '../lib/review/math';
import { acceptsRetry, canRetry } from '../lib/review/retry';
import { gradeGuide } from '../lib/review/grade-guide';
import type { Analysis } from './review-summary';
import { MoveGradeBadge } from './move-grade-badge';
import { ReviewChart } from './review-chart';
import { ReviewInsights, ReviewReport } from './review-stats';
import type { ImportedGame } from '../lib/import/pgn';

const motionQuery = '(prefers-reduced-motion: reduce)';
const reviewTabs = ['Report', 'Analysis', 'Insights'] as const;
function observeMotion(callback: () => void) {
  const media = window.matchMedia(motionQuery);
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}

const pieces = Object.fromEntries(['w', 'b'].flatMap(color =>
  ['K', 'Q', 'R', 'B', 'N', 'P'].map(kind => {
    const piece = color + kind;
    const name = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight', P: 'pawn' }[kind];
    return [piece, ({ square }: { square?: string } = {}) => <span className="block h-full w-full bg-contain bg-center bg-no-repeat"
      style={{ backgroundImage: 'url(/pieces/' + piece + '.png)' }}>
      <span className="sr-only">{color === 'w' ? 'White' : 'Black'} {name} on {square}</span>
    </span>];
  })));

export function MoveReview({ data, game, ply, setPly, side, summary, depth, practice }: {
  data: Analysis; ply: number; setPly: (ply: number) => void; side: 'w' | 'b'; summary: () => void;
  game: ImportedGame; depth: number; practice?: (solved: boolean) => void;
}) {
  const [flipped, setFlipped] = useState(side === 'b');
  const [arrows, setArrows] = useState(true);
  const [selection, setSelection] = useState<string>();
  const [promotion, setPromotion] = useState('q');
  const [variation, setVariation] = useState<{ fen: string; ply: number; score?: Score }>();
  const [liveError, setLiveError] = useState('');
  const [retry, setRetry] = useState<'ready' | 'checking' | 'wrong' | 'solved' | 'solution' | null>(practice ? 'ready' : null);
  const [hint, setHint] = useState(false);
  const [solution, setSolution] = useState(false);
  const [tab, setTab] = useState<(typeof reviewTabs)[number]>('Analysis');
  const tabsId = useId();
  const tabButtons = useRef<(HTMLButtonElement | null)[]>([]);
  const reducedMotion = useSyncExternalStore(observeMotion, () => window.matchMedia(motionQuery).matches, () => true);
  const request = useRef<AbortController | null>(null);
  const moveList = useRef<HTMLOListElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const badge = useRef<HTMLSpanElement>(null);
  const last = data.review.moves.length;
  const row = data.review.moves[ply - 1];
  const current = variation?.ply === ply ? variation : undefined;
  const fen = (retry === 'solution' || retry === 'solved') && current ? current.fen :
    (retry || solution) && row ? row.move.before : current?.fen ?? data.fens[ply];
  const line = data.positions[Math.max(0, ply - 1)].lines[0];
  const arrow = line?.pv[0];
  const score = current?.score ?? data.positions[ply].score;
  const white = Math.round(expectedPoints(score, 'w') * 100);
  const nextKey = data.review.keys.find(key => key > ply);
  const playerOrder = flipped ? ['black', 'white'] as const : ['white', 'black'] as const;

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    const element = bar.current;
    if (!element) return;
    const previous = Number.parseFloat(element.style.getPropertyValue('--eval')) || 50;
    const value = { number: previous };
    if (reducedMotion) {
      element.style.setProperty('--eval', white + '%');
      return;
    }
    const animation = animate(value, { number: white, duration: 250, ease: 'outQuad',
      onUpdate: () => element.style.setProperty('--eval', value.number + '%'),
      onComplete: () => element.style.setProperty('--eval', white + '%'),
    });
    return () => { animation.cancel(); };
  }, [white, reducedMotion]);
  useEffect(() => {
    if (!badge.current || reducedMotion) return;
    const animation = animate(badge.current, { scale: [0.55, 1.15, 1], opacity: [0.5, 1], duration: 260, ease: 'outQuad' });
    return () => { animation.cancel(); };
  }, [ply, reducedMotion]);
  useEffect(() => {
    const list = moveList.current;
    const active = list?.querySelector('[aria-current="step"]');
    if (!list || !active) return;
    const container = list.getBoundingClientRect();
    const item = active.getBoundingClientRect();
    const dx = item.left < container.left ? item.left - container.left : Math.max(0, item.right - container.right);
    const dy = item.top < container.top ? item.top - container.top : Math.max(0, item.bottom - container.bottom);
    if (dx || dy) list.scrollBy({ left: dx, top: dy, behavior: reducedMotion ? 'instant' : 'smooth' });
  }, [ply, reducedMotion]);
  function backToGame() {
    request.current?.abort();
    setVariation(undefined);
    setSelection(undefined);
    setLiveError('');
    setRetry(null);
    setHint(false);
    setSolution(false);
  }
  function jump(target: number) {
    backToGame();
    setPly(Math.min(last, Math.max(0, target)));
  }
  function play(from: string, to: string) {
    if (retry === 'checking' || retry === 'solved' || retry === 'solution') return false;
    const board = new Chess(fen);
    try { board.move({ from, to, promotion }); }
    catch { return false; }
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const next = { fen: board.fen(), ply };
    if (retry && row) {
      setRetry('checking');
      setLiveError('');
      evaluate(next.fen, depth, 1, controller.signal).then(({ score }) => {
        if (controller.signal.aborted) return;
        if (acceptsRetry(row.before, expectedPoints(score, row.move.color))) {
          setVariation({ ...next, score });
          setRetry('solved');
        } else setRetry('wrong');
      }).catch(() => {
        if (!controller.signal.aborted) { setRetry('ready'); setLiveError('Could not evaluate this move. Try again.'); }
      });
      return false;
    }
    setVariation(next);
    setLiveError('');
    evaluate(next.fen, 14, 1, controller.signal).then(({ score }) => {
      if (!controller.signal.aborted) setVariation({ ...next, score });
    }).catch(() => {
      if (!controller.signal.aborted) setLiveError('Could not evaluate this variation.');
    });
    return true;
  }
  function chooseSquare(square: string, occupied: boolean) {
    if (selection && selection !== square && play(selection, square)) setSelection(undefined);
    else setSelection(selection === square || !occupied ? undefined : square);
  }

  return <section onKeyDown={event => {
    if (event.defaultPrevented || ['INPUT', 'SELECT', 'TEXTAREA'].includes((event.target as HTMLElement).tagName)) return;
    const target = { ArrowLeft: ply - 1, ArrowRight: ply + 1, Home: 0, End: last }[event.key];
    if (target !== undefined) { event.preventDefault(); jump(target); }
  }} tabIndex={0} aria-label="Move review" className="review-enter analysis-desk">
    <div className="desk-board-column">
    <div className="desk-players">
      {playerOrder.map(color => <div className="desk-player" key={color}>
        <span className={'desk-player-piece ' + color} aria-label={color === 'white' ? 'White' : 'Black'} />
        <strong>{game[color].name}</strong>
        {game[color].rating != null && <span className="desk-rating">{game[color].rating}</span>}
      </div>)}
    </div>
    <div className="review-board-layout self-start">
      <div role="meter" aria-label="White expected points" aria-valuenow={white} aria-valuemin={0} aria-valuemax={100}
        className="relative h-3 overflow-hidden rounded-full border border-[var(--line)] bg-[var(--field)] lg:h-auto">
        <div ref={bar} className="absolute bottom-0 left-0 h-full w-[var(--eval,50%)] bg-[var(--accent)] lg:h-[var(--eval,50%)] lg:w-full" />
      </div>
      <div className="board-frame min-w-0">
        <Chessboard options={{
          position: fen, pieces, boardOrientation: flipped ? 'black' : 'white', showAnimations: !reducedMotion, animationDurationInMs: 185,
          boardStyle: { display: 'grid', gridTemplateColumns: 'repeat(8,minmax(0,1fr))', gridTemplateRows: 'repeat(8,minmax(0,1fr))',
            gap: 0, width: '100%', height: 'auto', aspectRatio: '1 / 1', borderRadius: 0 },
          squareStyle: { width: '100%', height: '100%', minWidth: 0, minHeight: 0 },
          lightSquareStyle: { backgroundColor: '#e0e6e2' }, darkSquareStyle: { backgroundColor: '#4d6561' },
          arrows: arrow && (solution || (!retry && arrows && !current)) ? [{ startSquare: arrow.slice(0, 2), endSquare: arrow.slice(2, 4), color: '#d18b2cce' }] : [],
          onPieceDrop: ({ sourceSquare, targetSquare }) => Boolean(targetSquare && play(sourceSquare, targetSquare)),
          onSquareClick: ({ square, piece }) => chooseSquare(square, Boolean(piece)),
          squareRenderer: ({ square, piece, children }) => <div className="relative h-full w-full [&>[aria-roledescription=draggable]]:h-full"
            style={{ boxShadow: !current && !retry && !solution && (row?.move.from === square || row?.move.to === square) ? 'inset 0 0 0 100px #efb64f60' : undefined,
              outline: selection === square || (hint && arrow?.slice(0, 2) === square) ? '2px solid currentColor' : undefined, outlineOffset: -2 }}>
            {children}
            <button type="button" aria-label={square + (piece ? ' ' + piece.pieceType : '')}
              className="pointer-events-none absolute inset-0 focus-visible:z-10"
              onClick={event => { event.stopPropagation(); chooseSquare(square, Boolean(piece)); }} />
            {!retry && !current && row?.move.to === square && <span ref={badge} aria-label={row.classification}
              className="pointer-events-none absolute right-0 top-0 grid place-items-center [&>span]:size-5">
              <MoveGradeBadge grade={row.classification} />
            </span>}
          </div>,
        }} />
      </div>
    </div>
    <div className="desk-move-strip">
      <button type="button" className="control" aria-label="Previous move" disabled={!ply} onClick={() => jump(ply - 1)}>‹</button>
      <ol ref={moveList} aria-label="Game moves" className="desk-moves">
        {data.review.moves.map(move => <li key={move.ply}>
          <button aria-current={ply === move.ply ? 'step' : undefined} className="desk-move"
            aria-label={move.ply + '. ' + move.move.san + ', ' + move.classification}
            onClick={() => jump(move.ply)}>{move.move.san}<MoveGradeBadge grade={move.classification} /></button>
        </li>)}
      </ol>
      <button type="button" className="control" aria-label="Next move" disabled={ply === last} onClick={() => jump(ply + 1)}>›</button>
    </div>
    </div>
    <div className="desk-sidebar">
      <div className="desk-tab-bar">
        <div className="desk-tabs" role="tablist" aria-label="Review sections">
          {reviewTabs.map((name, index) => <button type="button" key={name} role="tab" id={tabsId + '-' + name}
            ref={element => { tabButtons.current[index] = element; }} aria-selected={tab === name}
            aria-controls={tabsId + '-panel-' + name} tabIndex={tab === name ? 0 : -1} onClick={() => setTab(name)}
            onKeyDown={event => {
              const next = { ArrowLeft: (index + 2) % 3, ArrowRight: (index + 1) % 3, Home: 0, End: 2 }[event.key];
              if (next === undefined) return;
              event.preventDefault();
              setTab(reviewTabs[next]);
              tabButtons.current[next]?.focus();
            }}>{name}</button>)}
        </div>
        <details className="desk-settings">
          <summary className="control" aria-label="Board settings" title="Board settings">
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
              <path d="m9 3-1 2.6-2.7.2-2 3.4 1.2 2.4-1.2 2.4 2 3.4 2.7.2L9 20h4l1-2.4 2.7-.2 2-3.4-1.2-2.4 1.2-2.4-2-3.4-2.7-.2L13 3z" />
              <circle cx="11" cy="11.5" r="3" />
            </svg>
          </summary>
          <div className="desk-settings-panel">
            <button type="button" className="control" onClick={() => setFlipped(!flipped)}>Flip board</button>
            <button type="button" className="control" aria-pressed={arrows} onClick={() => setArrows(!arrows)}>Best move arrow</button>
            <label className="flex items-center justify-between gap-2">Promote to
              <select value={promotion} className="control" onChange={event => setPromotion(event.target.value)}>
                <option value="q">Queen</option><option value="r">Rook</option><option value="b">Bishop</option><option value="n">Knight</option>
              </select>
            </label>
          </div>
        </details>
      </div>
      <div role="tabpanel" id={tabsId + '-panel-Report'} aria-labelledby={tabsId + '-Report'} tabIndex={0} hidden={tab !== 'Report'}>
        {tab === 'Report' && <ReviewReport review={data.review} game={game} summary={summary} />}
      </div>
      <div role="tabpanel" id={tabsId + '-panel-Insights'} aria-labelledby={tabsId + '-Insights'} tabIndex={0} hidden={tab !== 'Insights'}>
        {tab === 'Insights' && <ReviewInsights review={data.review} ply={ply} openMove={index => { jump(index); setTab('Analysis'); tabButtons.current[1]?.focus(); }} />}
      </div>
      <div role="tabpanel" id={tabsId + '-panel-Analysis'} aria-labelledby={tabsId + '-Analysis'} tabIndex={0} hidden={tab !== 'Analysis'}>
      <div className="desk-tab-content">
      <p className="text-xs text-[var(--muted)]">Stockfish · Depth {depth}</p>
      <section className="desk-coach panel grid gap-2 p-4" aria-label="Current move">
        {row && !retry && !current && <div className="flex items-center gap-2 text-sm font-semibold text-[var(--muted)]"><MoveGradeBadge grade={row.classification} />Move review</div>}
        <h2 key={ply + ':' + (retry ?? (current ? 'variation' : 'game'))} className="move-enter break-words text-xl font-semibold text-[var(--accent)]">{retry && row ? 'Find a better move for ' + (row.move.color === 'w' ? 'White' : 'Black') : current ? 'Variation' : row ? row.move.san + ' · ' + row.classification : 'Starting position'}</h2>
        {retry ? <>
          <p role="status">{liveError || ({ ready: 'Play a move on the board.', checking: 'Checking your move…', wrong: 'Not quite — try again',
            solved: 'That works.', solution: 'Best was ' + (row && line ? sanLine(row.move.before, line.pv, 1)[0] : 'unavailable') + '.' })[retry]}</p>
          {retry === 'wrong' && <>
            <button className="control" onClick={() => setHint(true)}>Hint</button>
            <button className="control" onClick={() => { setSolution(true); setRetry('solution'); }}>Show solution</button>
          </>}
          {(retry === 'solved' || retry === 'solution') &&
            <button className="control" onClick={() => practice ? practice(retry === 'solved') : jump(Math.min(last, ply + 1))}>Continue</button>}
        </> : current ? <>
          <p role="status">{liveError || (current.score ? 'White expected points: ' + white + '%' : 'Evaluating variation…')}</p>
          <button className="control mt-2" onClick={backToGame}>Back to game</button>
        </> : <>
          {row && <>
            <p className="text-sm text-[var(--muted)]">{gradeGuide[row.classification]}</p>
            <p>{coach(row.move, row.classification, data.positions[ply - 1], data.positions[ply], side)}</p>
            <div className="grade-impact"><span>{row.move.color === 'w' ? 'White' : 'Black'} expected score</span>
              <strong>{Math.round(row.before * 100)}% <span aria-hidden="true">→</span><span className="sr-only">to</span> {Math.round(row.after * 100)}%</strong></div>
          </>}
          {line && <p className="grade-line break-words text-sm"><span>Engine line</span> {sanLine(data.fens[Math.max(0, ply - 1)], line.pv).join(' ')}</p>}
          {row && canRetry(row.classification) && <div className="mt-2 flex flex-wrap gap-2">
            <button className="control" onClick={() => { setSolution(false); setRetry('ready'); }}>Retry</button>
            <button className="control" aria-pressed={solution} onClick={() => setSolution(!solution)}>Show best move</button>
          </div>}
        </>}
      </section>
      <ReviewChart data={data} ply={ply} jump={jump} />
      </div></div>
      <nav aria-label="Move navigation" className="desk-navigation">
        <div className="grid grid-cols-[1fr_1fr_2fr_1fr] gap-1.5">
        <button className="control" aria-label="First" disabled={!ply} onClick={() => jump(0)}>«</button>
        <button className="control" aria-label="Previous" disabled={!ply} onClick={() => jump(ply - 1)}>‹</button>
        <button className="primary" disabled={ply === last} onClick={() => jump(ply + 1)}>Next</button>
        <button className="control" aria-label="Last" disabled={ply === last} onClick={() => jump(last)}>»</button>
        </div>
        <button className="control" disabled={nextKey === undefined} onClick={() => nextKey !== undefined && jump(nextKey)}>Next key moment</button>
      </nav>
    </div>
  </section>;
}
