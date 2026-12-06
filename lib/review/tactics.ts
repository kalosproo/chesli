import { Chess, type Move } from 'chess.js';
import { fork, opposite } from '../coach/coach';
import type { SavedReview } from '../store/history';
import { material, type Classification } from './classify';

export const tacticTypes = ['Checkmate', 'Fork', 'Discovered check', 'Material capture'] as const;
export const tacticPieces = { p: 'Pawn', n: 'Knight', b: 'Bishop', r: 'Rook', q: 'Queen', k: 'King' };
type TacticType = typeof tacticTypes[number];
const errors = new Set<Classification>(['Inaccuracy', 'Mistake', 'Miss', 'Blunder']);

function motif(move: Move): TacticType | undefined {
  if (move.san.endsWith('#')) return 'Checkmate';
  const after = new Chess(move.after);
  const enemy = opposite(move.color);
  if (move.san.endsWith('+')) {
    const king = after.board().flat().find(piece => piece?.type === 'k' && piece.color === enemy);
    if (king) {
      const previousAttackers = new Chess(move.before).attackers(king.square, move.color);
      const uncovered = after.attackers(king.square, move.color)
        .some(square => square !== move.to && !previousAttackers.includes(square));
      if (uncovered) return 'Discovered check';
    }
  }
  if (fork(move)) return 'Fork';
  if (move.captured && (material[move.captured] > material[move.piece] || !after.attackers(move.to, enemy).length)) return 'Material capture';
}

export function collectTactics(reviews: SavedReview[]) {
  return reviews.flatMap(review => {
    const board = new Chess();
    try { board.loadPgn(review.game.pgn); } catch { return []; }
    const opponent = (review.side === 'w' ? review.game.black : review.game.white).name;
    return board.history({ verbose: true }).flatMap((played, index) => {
      const saved = review.moves[index];
      if (played.color !== review.side || saved?.san !== played.san) return [];
      const missed = errors.has(saved.classification);
      let candidate = played;
      if (missed) {
        if (!saved.bestSan || saved.bestSan === played.san) return [];
        try { candidate = new Chess(played.before).move(saved.bestSan); } catch { return []; }
      } else if (!['Brilliant', 'Great', 'Best', 'Excellent', 'Good', 'Forced'].includes(saved.classification)) return [];
      const type = motif(candidate);
      if (!type) return [];
      return [{
        reviewId: review.id, ply: index + 1, opponent, type, missed, side: review.side,
        played: played.san, candidate, moveNumber: Number(played.before.split(' ').at(-1)),
      }];
    });
  });
}

export type Tactic = ReturnType<typeof collectTactics>[number];
