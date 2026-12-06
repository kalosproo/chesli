import { Chess, type Move } from 'chess.js';
import type { Line } from '../engine/uci';
import { classify, epd, sacrifice, type Classification } from './classify';
import { expectedPoints, gameAccuracy, moveAccuracy, performance, volatility, type Score } from './math';
import { thresholds as t } from './thresholds';
import { gamePhases, isKeyMoment, phases } from './phases';

export type Position = { score: Score; lines: Line[] };
export type OpeningBook = Record<string, { eco: string; name: string }>;

export function reviewGame(moves: Move[], positions: Position[], openings: OpeningBook, savedGrades?: Classification[]) {
  if (positions.length !== moves.length + 1) throw new Error('Expected an evaluation for every position');
  const weights = volatility(positions.map(position => expectedPoints(position.score, 'w') * 100), moves.length);
  let previous: Classification | undefined;
  let inBook = true;
  const rows = moves.map((move, index) => {
    const current = positions[index];
    const next = positions[index + 1];
    const before = expectedPoints(current.score, move.color);
    const after = expectedPoints(next.score, move.color);
    const second = current.lines[1];
    inBook &&= Object.prototype.hasOwnProperty.call(openings, epd(move.after));
    const classification = savedGrades?.[index] ?? classify({
      book: inBook,
      forced: new Chess(move.before).moves().length === 1,
      best: current.lines[0]?.pv[0] === move.lan,
      sacrificed: before - after <= t.excellent + 1e-10 && sacrifice(move, next.lines[0]?.pv ?? [], moves[index - 1]),
      before, after, bestPoints: before,
      secondPoints: second && expectedPoints(second, move.color),
      previous,
    });
    previous = classification;
    return {
      ply: index + 1, move, classification, fen: move.after, before, after,
      accuracy: moveAccuracy(before * 100, after * 100), weight: weights[index],
      key: isKeyMoment(before, after, classification),
    };
  });
  const allPhases = gamePhases(rows);
  const reviewed = rows.map((row, index) => ({ ...row, phase: allPhases[index] }));
  function summarize(color: 'w' | 'b') {
    const own = reviewed.filter(row => row.move.color === color);
    const accuracy = gameAccuracy(own);
    const counts: Partial<Record<Classification, number>> = {};
    for (const { classification } of own) counts[classification] = (counts[classification] ?? 0) + 1;
    return {
      accuracy, counts, performance: performance(accuracy),
      phases: phases.map(phase => ({ phase, accuracy: gameAccuracy(own.filter(row => row.phase === phase)) })),
    };
  }
  return { moves: reviewed, white: summarize('w'), black: summarize('b'), keys: reviewed.filter(row => row.key).map(row => row.ply) };
}
