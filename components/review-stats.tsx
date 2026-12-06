import { useState } from 'react';
import type { ImportedGame } from '../lib/import/pgn';
import { MoveGradeBadge } from './move-grade-badge';
import { gradeOrder, percent, type Analysis } from './review-summary';

export function ReviewReport({ review, game, summary }: {
  review: Analysis['review']; game: ImportedGame; summary: () => void;
}) {
  const result = { '1-0': 'White won', '0-1': 'Black won', '1/2-1/2': 'Draw' }[game.result] ?? 'Result unavailable';
  return <div className="desk-tab-content">
    <div className="desk-report-result"><strong>{result}</strong><span>{review.moves.length} half-moves</span></div>
    <table className="desk-stats">
      <thead><tr><th scope="col">Game stats</th><th scope="col">White</th><th scope="col">Black</th></tr></thead>
      <tbody>
        <tr><th scope="row">Accuracy</th><td>{percent(review.white.accuracy)}</td><td>{percent(review.black.accuracy)}</td></tr>
        {gradeOrder.filter(grade => (review.white.counts[grade] ?? 0) + (review.black.counts[grade] ?? 0) > 0).map(grade =>
          <tr key={grade}><th scope="row"><span className="inline-flex items-center gap-2"><MoveGradeBadge grade={grade} />{grade}</span></th>
            <td>{review.white.counts[grade] ?? 0}</td><td>{review.black.counts[grade] ?? 0}</td></tr>)}
      </tbody>
    </table>
    <button type="button" className="control justify-self-start" onClick={summary}>Open full summary</button>
  </div>;
}

export function ReviewInsights({ review, ply, openMove, side }: {
  review: Analysis['review']; ply: number; openMove: (ply: number) => void; side: 'w' | 'b';
}) {
  const [filter, setFilter] = useState<'all' | 'you' | 'opponent'>('all');
  const keys = review.keys.filter(index => filter === 'all' || (review.moves[index - 1].move.color === side) === (filter === 'you'));
  return <div className="desk-tab-content">
    <table className="desk-stats">
      <thead><tr><th scope="col">Accuracy by phase</th><th scope="col">White</th><th scope="col">Black</th></tr></thead>
      <tbody>{review.white.phases.map(({ phase, accuracy }, index) => <tr key={phase}>
        <th scope="row">{phase}</th><td>{percent(accuracy)}</td><td>{percent(review.black.phases[index].accuracy)}</td>
      </tr>)}</tbody>
    </table>
    <h2 className="font-semibold">Key moments <span className="text-sm font-normal text-[var(--muted)]">· {keys.length}</span></h2>
    <div role="group" aria-label="Filter key moments" className="review-filters">
      {([['all', 'All moves'], ['you', 'Your moves'], ['opponent', 'Opponent']] as const).map(([key, label]) =>
        <button key={key} type="button" className="control" aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>)}
    </div>
    {keys.length ? <ol className="desk-key-moves">
      {keys.map(index => {
        const row = review.moves[index - 1];
        const turn = Math.ceil(index / 2) + (row.move.color === 'w' ? '.' : '…');
        return <li key={index}><button type="button" className="desk-key-move" aria-current={ply === index ? 'step' : undefined} onClick={() => openMove(index)}>
          <MoveGradeBadge grade={row.classification} /><strong>{turn} {row.move.san}</strong><span>{row.classification}</span>
        </button></li>;
      })}
    </ol> : <p className="text-sm text-[var(--muted)]">No key moments for {filter === 'all' ? 'this game' : filter === 'you' ? 'your side' : 'your opponent'}.</p>}
  </div>;
}
