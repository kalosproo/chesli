import { Chess } from 'chess.js';
import { material } from './classify';
import { thresholds as t } from './thresholds';
import type { Classification } from './classify';

export const phases = ['Opening', 'Middlegame', 'Endgame'] as const;
export function gamePhases(moves: { fen: string; classification: Classification }[]) {
  let endgame = false;
  return moves.map(({ fen, classification }, index) => {
    const remaining = new Chess(fen).board().flat().reduce((sum, piece) =>
      sum + (piece && piece.type !== 'p' ? material[piece.type] : 0), 0);
    endgame ||= remaining <= t.endgameMaterial;
    return endgame ? 'Endgame' : classification === 'Book' || index < t.openingPlies ? 'Opening' : 'Middlegame';
  });
}

export function isKeyMoment(before: number, after: number, classification: Classification) {
  return Math.abs(after - before) + 1e-10 >= t.keyMoment ||
    classification === 'Great' || classification === 'Brilliant' || classification === 'Miss';
}
