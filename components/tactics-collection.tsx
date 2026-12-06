import { Chess } from 'chess.js';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { collectTactics, tacticPieces, tacticTypes, type Tactic } from '../lib/review/tactics';
import type { SavedReview } from '../lib/store/history';

const pageSize = 6;
const files = 'abcdefgh';

function MiniBoard({ tactic }: { tactic: Tactic }) {
  const { candidate, side, missed } = tactic;
  const flipped = side === 'b';
  const rows = new Chess(candidate.before).board();
  const squares = flipped ? rows.flat().reverse() : rows.flat();
  function center(square: string) {
    const col = files.indexOf(square[0]);
    const row = 8 - Number(square[1]);
    return flipped ? [7.5 - col, 7.5 - row] : [col + .5, row + .5];
  }
  const [x1, y1] = center(candidate.from);
  const [x2, y2] = center(candidate.to);
  const angle = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
  return <div className="tactics-mini-board" aria-hidden="true">
    {squares.map((piece, index) => <span key={index} data-dark={(Math.floor(index / 8) + index % 8) % 2 === 1 || undefined}>
      {piece && <span style={{ backgroundImage: 'url(/pieces/' + piece.color + piece.type.toUpperCase() + '.png)' }} />}
    </span>)}
    <svg viewBox="0 0 8 8" className={missed ? 'tactics-arrow missed' : 'tactics-arrow'}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeWidth=".16" strokeLinecap="round" />
      <path d="M0 0l-.52 .24v-.48z" fill="currentColor" transform={'translate(' + x2 + ' ' + y2 + ') rotate(' + angle + ')'} />
    </svg>
  </div>;
}

export function TacticsCollection({ reviews }: { reviews: SavedReview[] }) {
  const [type, setType] = useState('');
  const [piece, setPiece] = useState('');
  const [result, setResult] = useState('');
  const [page, setPage] = useState(0);
  const tactics = useMemo(() => collectTactics(reviews), [reviews]);
  const matching = tactics.filter(tactic => (!type || tactic.type === type) &&
    (!piece || tactic.candidate.piece === piece) && (!result || tactic.missed === (result === 'missed')));
  const current = Math.min(page, Math.max(0, Math.ceil(matching.length / pageSize) - 1));
  const start = current * pageSize;
  const found = tactics.filter(tactic => !tactic.missed).length;
  return <section className="panel analytics-card" aria-labelledby="tactics-collection-title">
    <header><h3 id="tactics-collection-title">Tactics Collection</h3>
      <span>{found} found · {tactics.length - found} missed</span></header>
    <p className="text-sm text-[var(--muted)]">Positions from your saved games. Tap a board to open that move in the review.</p>
    <div className="tactics-filters">
      <label>Tactic type<select className="control" value={type} onChange={event => { setType(event.target.value); setPage(0); }}>
        <option value="">All types</option>{tacticTypes.map(value => <option key={value}>{value}</option>)}
      </select></label>
      <label>Piece<select className="control" value={piece} onChange={event => { setPiece(event.target.value); setPage(0); }}>
        <option value="">All pieces</option>{Object.entries(tacticPieces).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
      </select></label>
      <label>Result<select className="control" value={result} onChange={event => { setResult(event.target.value); setPage(0); }}>
        <option value="">Found or missed</option><option value="found">Found</option><option value="missed">Missed</option>
      </select></label>
    </div>
    {matching.length ? <>
      <ul className="tactics-boards" aria-label="Tactic positions">{matching.slice(start, start + pageSize).map(tactic =>
        <li key={tactic.reviewId + ':' + tactic.ply}>
          <Link className="tactics-board-link" data-result={tactic.missed ? 'missed' : 'found'} href={'/review/' + tactic.reviewId + '?ply=' + tactic.ply}>
            <MiniBoard tactic={tactic} />
            <span className="tactics-card-meta"><strong>{tactic.type} · {tactic.candidate.san}</strong>
              <small>{tactic.missed ? 'Missed' : 'Found'} · Move {tactic.moveNumber} vs {tactic.opponent}</small>
              {tactic.missed && <small>Played {tactic.played}</small>}</span>
          </Link>
        </li>)}</ul>
      {matching.length > pageSize && <nav className="flex flex-wrap items-center justify-between gap-2" aria-label="Tactics pages">
        <button className="control" disabled={!current} onClick={() => setPage(current - 1)}>Previous</button>
        <span role="status" className="text-sm text-[var(--muted)]">{start + 1}–{Math.min(start + pageSize, matching.length)} of {matching.length}</span>
        <button className="control" disabled={start + pageSize >= matching.length} onClick={() => setPage(current + 1)}>Next</button>
      </nav>}
    </> : <p role="status" className="text-sm text-[var(--muted)]">{tactics.length ?
      'No tactics match these filters.' : 'No supported tactical patterns were detected in these saved reviews.'}</p>}
  </section>;
}
