import { animate } from 'animejs';
import { useEffect, useRef } from 'react';
import type { buildReview } from '../lib/review/analyse-game';
import type { Classification } from '../lib/review/classify';
import type { ImportedGame } from '../lib/import/pgn';
import { gradeGuide } from '../lib/review/grade-guide';
import { MoveGradeBadge } from './move-grade-badge';

export type Analysis = Awaited<ReturnType<typeof buildReview>>;
export const gradeOrder: readonly Classification[] = ['Brilliant', 'Great', 'Best', 'Excellent', 'Good', 'Book', 'Inaccuracy', 'Mistake', 'Miss', 'Blunder', 'Forced'];
export const percent = (value: number | null) => value === null ? '—' : value.toFixed(1) + '%';
const animated = new WeakSet<Analysis>();

export function Summary({ data, game, jump, practice, practiceMoves }: {
  data: Analysis; game: ImportedGame; jump: (ply: number) => void; practice?: () => void;
  practiceMoves: Analysis['review']['moves'];
}) {
  const whiteNumber = useRef<HTMLSpanElement>(null);
  const blackNumber = useRef<HTMLSpanElement>(null);
  const { review } = data;
  useEffect(() => {
    if (animated.has(data) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    animated.add(data);
    const animations: ReturnType<typeof animate>[] = [];
    const white = whiteNumber.current;
    const black = blackNumber.current;
    for (const [element, accuracy] of [[white, review.white.accuracy], [black, review.black.accuracy]] as const) {
      if (!element || accuracy === null) continue;
      const value = { number: 0 };
      animations.push(animate(value, { number: accuracy, duration: 480, ease: 'outQuad',
        onUpdate: () => { element.textContent = percent(value.number); },
        onComplete: () => { element.textContent = percent(accuracy); },
      }));
    }
    return () => {
      for (const animation of animations) animation.cancel();
      if (white) white.textContent = percent(review.white.accuracy);
      if (black) black.textContent = percent(review.black.accuracy);
    };
  }, [data, review]);
  return <section className="review-enter grid gap-6">
    <div className="flex flex-wrap gap-2">
      <button className="primary" onClick={() => jump(1)}>Start review</button>
      <button className="control" disabled={!review.keys.length} onClick={() => jump(review.keys[0])}>Key moments</button>
    </div>
    {practice && <section className="panel review-priorities" aria-labelledby="review-priorities-title">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="review-priorities-title" className="section-title">Your biggest missed chances</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">Ranked by the drop in your expected score.</p>
        </div>
        <button className="primary" onClick={practice}>Practice mistakes <span aria-hidden="true">· {practiceMoves.length}</span></button>
      </header>
      <ol className="review-priority-list">
        {practiceMoves.slice(0, 3).map(row => {
          const turn = Math.ceil(row.ply / 2) + (row.move.color === 'w' ? '.' : '…');
          return <li key={row.ply}><button type="button" className="review-priority" onClick={() => jump(row.ply)}>
            <MoveGradeBadge grade={row.classification} />
            <span><strong>{turn} {row.move.san}</strong><small>{row.phase} · {row.classification}</small></span>
            <span className="review-priority-impact">{Math.round(row.before * 100)}% → {Math.round(row.after * 100)}%</span>
          </button></li>;
        })}
      </ol>
    </section>}
    <div className="grid grid-cols-2 gap-3">
      {([['White', game.white, review.white], ['Black', game.black, review.black]] as const).map(([side, player, result]) =>
        <article key={side} className="panel min-w-0 p-3 sm:p-5">
          <h2 className="break-words font-semibold">{side} · {player.name} {player.rating ?? ''}</h2>
          <p className="mt-2 text-3xl font-semibold text-[var(--accent)] sm:text-5xl"><span className="sr-only">{percent(result.accuracy)}</span>
            <span aria-hidden="true" ref={side === 'White' ? whiteNumber : blackNumber}>{percent(result.accuracy)}</span></p>
          <p className="text-sm text-[var(--muted)]">Accuracy</p>
          <p className="mt-2 text-sm text-[var(--muted)]">Est. performance (rough) · {result.performance ?? '—'}</p>
        </article>)}
    </div>
    <div className="grid items-start gap-4 md:grid-cols-2">
    <div className="panel overflow-hidden"><table className="score-table w-full text-left text-sm">
      <thead><tr><th scope="col">Move classification</th><th scope="col">White</th><th scope="col">Black</th></tr></thead>
      <tbody>{gradeOrder.map(label => <tr key={label} className="border-b border-[var(--line)]">
        <th scope="row" className="py-1 font-normal"><span className="inline-flex items-center gap-2"><MoveGradeBadge grade={label} />{label}</span></th>
        <td>{review.white.counts[label] ?? 0}</td><td>{review.black.counts[label] ?? 0}</td>
      </tr>)}</tbody>
    </table></div>
    <div className="panel overflow-hidden"><table className="score-table w-full text-left text-sm">
      <thead><tr><th scope="col">Phase accuracy</th><th scope="col">White</th><th scope="col">Black</th></tr></thead>
      <tbody>{review.white.phases.map(({ phase, accuracy }, i) => <tr key={phase} className="border-b border-[var(--line)]">
        <th scope="row" className="py-1 font-normal">{phase}</th><td>{percent(accuracy)}</td><td>{percent(review.black.phases[i].accuracy)}</td>
      </tr>)}</tbody>
    </table></div>
    </div>
    <details className="panel p-4 sm:p-5">
      <summary className="cursor-pointer font-semibold">What do the move grades mean?</summary>
      <p className="my-3 text-sm text-[var(--muted)]">Grades compare your move with Stockfish’s strongest option. Book and Forced describe the position, and Miss flags a winning chance you could have taken.</p>
      <dl className="grid gap-3 sm:grid-cols-2">{gradeOrder.map(grade => <div key={grade}>
        <dt className="flex items-center gap-2 font-semibold"><MoveGradeBadge grade={grade} />{grade}</dt>
        <dd className="text-sm text-[var(--muted)]">{gradeGuide[grade]}</dd>
      </div>)}</dl>
    </details>
  </section>;
}
