import { Chess, type Move } from 'chess.js';
import { thresholds as t } from './thresholds';

export const classes = ['Book', 'Forced', 'Brilliant', 'Great', 'Miss', 'Best', 'Excellent', 'Good', 'Inaccuracy', 'Mistake', 'Blunder'] as const;
export type Classification = typeof classes[number];
export const material = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
export const epd = (fen: string) => fen.split(' ').slice(0, 4).join(' ');
const tolerance = 1e-10;

export function sacrifice(move: Move, playedPv: string[], previous?: Move) {
  if (move.piece === 'p' || (move.captured && previous?.captured && previous.to === move.to)) return false;
  const board = new Chess(move.after);
  const balance = () => board.board().flat().reduce((total, piece) =>
    total + (piece ? material[piece.type] * (piece.color === move.color ? 1 : -1) : 0), 0);
  const initial = balance();
  let taken = false;
  for (const uci of playedPv.slice(0, t.sacrificePlies)) {
    const reply = board.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    if (reply.color !== move.color && reply.captured && reply.captured !== 'p') taken = true;
    if (taken && initial - balance() >= t.sacrifice) return true;
  }
  return false;
}

export function classify(input: {
  book: boolean; forced: boolean; best: boolean; sacrificed: boolean;
  before: number; after: number; bestPoints: number; secondPoints?: number; previous?: Classification;
}): Classification {
  const { before, after, bestPoints, secondPoints, previous } = input;
  const loss = bestPoints - after;
  if (input.book) return 'Book';
  if (input.forced) return 'Forced';
  if (loss <= t.excellent + tolerance) {
    if (input.sacrificed && after >= t.brilliantAfter && before < t.brilliantBefore) return 'Brilliant';
    if ((secondPoints !== undefined && bestPoints - secondPoints >= t.onlyGoodGap - tolerance) ||
        (before < t.losing && after >= t.equal) ||
        (before < t.equalCeiling && after >= t.winning)) return 'Great';
  }
  if ((previous === 'Mistake' || previous === 'Blunder') && bestPoints >= t.winning &&
      loss >= t.inaccuracy - tolerance && after < t.missAfter) return 'Miss';
  if (input.best) return 'Best';
  if (loss <= t.excellent + tolerance) return 'Excellent';
  if (loss <= t.good + tolerance) return 'Good';
  if (loss <= t.inaccuracy + tolerance) return 'Inaccuracy';
  if (loss <= t.mistake + tolerance) return 'Mistake';
  return 'Blunder';
}
