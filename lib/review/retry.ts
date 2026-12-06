import type { Classification } from './classify';
import { thresholds } from './thresholds';
export function canRetry(classification: Classification) {
  return classification === 'Mistake' || classification === 'Blunder' || classification === 'Miss';
}
export function acceptsRetry(best: number, attempted: number) {
  return best - attempted <= thresholds.excellent + 1e-10;
}

export function rankPracticeMoves<T extends { ply: number; move: { color: 'w' | 'b' }; classification: Classification; before: number; after: number }>(
  moves: readonly T[], side: 'w' | 'b',
) {
  return moves.filter(row => row.move.color === side && canRetry(row.classification))
    .sort((a, b) => (b.before - b.after) - (a.before - a.after) || a.ply - b.ply);
}
