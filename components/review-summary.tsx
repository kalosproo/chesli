import { animate } from 'animejs';
import { useEffect, useRef, useState } from 'react';
import type { buildReview } from '../lib/review/analyse-game';
import { classes, type Classification } from '../lib/review/classify';
import { expectedPoints } from '../lib/review/math';
import type { ImportedGame } from '../lib/import/pgn';
import { gradeGuide } from '../lib/review/grade-guide';

export type Analysis = Awaited<ReturnType<typeof buildReview>>;
export const symbols: Record<Classification, string> = {
  Brilliant: '!!', Great: '!', Best: '★', Excellent: '✓', Good: '·', Book: '◇',
  Inaccuracy: '?!', Mistake: '?', Miss: '×', Blunder: '??', Forced: '□',
};
export const colors: Record<Classification, string> = {
  Brilliant: '#3E7C78', Great: '#4A6A8C', Best: '#4F7A52', Excellent: '#6E8A5E', Good: '#8A8F7A', Book: '#8C7B65',
  Inaccuracy: '#B0954A', Mistake: '#B0744A', Miss: '#A35C5C', Blunder: '#8A3A3A', Forced: '#7A7A7A',
};
export const percent = (value: number | null) => value === null ? '—' : value.toFixed(1) + '%';
const animated = new WeakSet<Analysis>();

export function Summary({ data, game, jump, practice }: { data: Analysis; game: ImportedGame; jump: (ply: number) => void; practice?: () => void }) {
  const graph = useRef<SVGPolylineElement>(null);
  const whiteNumber = useRef<HTMLSpanElement>(null);
  const blackNumber = useRef<HTMLSpanElement>(null);
  const [selected, setSelected] = useState(0);
  const [hovered, setHovered] = useState<number>();
  const { review, positions } = data;
  const last = positions.length - 1;
  const active = hovered ?? selected;
  const current = review.moves[active - 1];
  const points = positions.map(({ score }, i) => [i / Math.max(1, last) * 800, (1 - expectedPoints(score, 'w')) * 200]);
  const path = points.map(point => point.join(',')).join(' ');
  function getPly(x: number, rect: DOMRect) {
    return Math.max(0, Math.min(last, Math.round((x - rect.left) / rect.width * last)));
  }
  useEffect(() => {
    if (animated.has(data) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    animated.add(data);
    const line = graph.current;
    const animations: ReturnType<typeof animate>[] = [];
    const white = whiteNumber.current;
    const black = blackNumber.current;
    if (line) {
      const length = line.getTotalLength();
      line.style.strokeDasharray = String(length);
      animations.push(animate(line, { strokeDashoffset: [length, 0], duration: 650, ease: 'outQuad' }));
    }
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
      if (line) { line.style.removeProperty('stroke-dasharray'); line.style.removeProperty('stroke-dashoffset'); }
      if (white) white.textContent = percent(review.white.accuracy);
      if (black) black.textContent = percent(review.black.accuracy);
    };
  }, [data, review]);
  return <section className="review-enter grid gap-6">
    <div className="panel relative overflow-hidden px-4 py-5 sm:px-6">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="section-title">Game evaluation</h2>
        <span className="text-sm text-[var(--muted)]">White above · Black below</span>
      </div>
      <div className="relative">
      <svg viewBox="0 0 800 200" className="block w-full" role="img" aria-label="Evaluation graph across the game">
        <defs><linearGradient id="eval-area" x2="0" y2="1">
          <stop stopColor="#e9c589" stopOpacity=".48" /><stop offset="1" stopColor="#e9c589" stopOpacity=".08" />
        </linearGradient></defs>
        <path d="M0 100H800" stroke="var(--muted)" strokeDasharray="4 4" />
        <polygon points={'0,100 ' + path + ' 800,100'} fill="url(#eval-area)" />
        <polyline ref={graph} points={path} fill="none" stroke="var(--accent)" strokeWidth="2.5" />
        {review.moves.map(row => ['Mistake', 'Blunder', 'Miss', 'Brilliant'].includes(row.classification) &&
          <circle key={row.ply} cx={points[row.ply][0]} cy={points[row.ply][1]} r="4" fill={colors[row.classification]}>
            <title>{row.move.san}: {row.classification}</title>
          </circle>)}
        <path d={'M' + points[active][0] + ' 0V200'} stroke="var(--muted)" opacity=".65" vectorEffect="non-scaling-stroke" />
        <circle cx={points[active][0]} cy={points[active][1]} r="6" fill="var(--accent)" stroke="var(--field)" strokeWidth="2" />
      </svg>
      <button type="button" aria-label="Open selected position on the board" className="absolute inset-0 w-full cursor-crosshair"
        onClick={event => jump(event.detail === 0 ? selected : getPly(event.clientX, event.currentTarget.getBoundingClientRect()))}
        onPointerMove={event => setHovered(getPly(event.clientX, event.currentTarget.getBoundingClientRect()))}
        onPointerLeave={() => setHovered(undefined)} />
      </div>
      <div className="mt-4 grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 border-t border-[var(--line)] pt-3">
        <span className="font-semibold">{current ? current.move.san + ' · ' + current.classification : 'Starting position'}</span>
        <span className="text-right text-sm text-[var(--muted)]">White {Math.round(expectedPoints(positions[active].score, 'w') * 100)}%</span>
        <input className="review-scrubber col-span-2" type="range" min="0" max={last} value={selected}
          aria-label="Preview a position" aria-valuetext={selected === 0 ? 'Starting position' : 'Ply ' + selected + ' of ' + last}
          onChange={event => { setHovered(undefined); setSelected(Number(event.target.value)); }} />
      </div>
    </div>
    <div className="flex flex-wrap gap-2">
      <button className="primary" onClick={() => jump(1)}>Start review</button>
      <button className="control" disabled={!review.keys.length} onClick={() => jump(review.keys[0])}>Key moments</button>
      <button className="control" disabled={!practice} onClick={practice}>Practice mistakes</button>
    </div>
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
      <tbody>{classes.map(label => <tr key={label} className="border-b border-[var(--line)]">
        <th scope="row" className="py-1 font-normal">{symbols[label]} {label}</th>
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
      <dl className="grid gap-3 sm:grid-cols-2">{classes.map(grade => <div key={grade}>
        <dt className="font-semibold"><span aria-hidden="true" className="mr-2 text-[var(--accent)]">{symbols[grade]}</span>{grade}</dt>
        <dd className="text-sm text-[var(--muted)]">{gradeGuide[grade]}</dd>
      </div>)}</dl>
    </details>
  </section>;
}
