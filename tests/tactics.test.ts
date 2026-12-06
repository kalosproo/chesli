import { expect, it } from 'vitest';
import { collectTactics } from '../lib/review/tactics';
import { parsePgn } from '../lib/import/pgn';
import type { SavedReview } from '../lib/store/history';

it('distinguishes played and missed tactics and preserves the exact half-move', () => {
  const summary = { accuracy: 80, counts: {}, performance: null, phases: [] };
  const game = parsePgn('[White "Ada"]\n[Black "Lin"]\n\n1. f3 e5 2. g4 Qh4# 0-1')[0];
  const saved: SavedReview = {
    id: 'found', game, side: 'b', depth: 12, savedAt: 0, white: summary, black: summary,
    moves: ['f3', 'e5', 'g4', 'Qh4#'].map(san => ({ san, bestSan: san, classification: 'Best', cpOrMate: { cp: 0 } })),
  };
  const missed: SavedReview = {
    ...saved, id: 'missed', game: parsePgn(game.pgn.replace('Qh4# 0-1', 'd6 *'))[0],
    moves: [...saved.moves.slice(0, 3), { san: 'd6', bestSan: 'Qh4#', classification: 'Blunder', cpOrMate: { cp: 0 } }],
  };
  const tactics = collectTactics([saved, missed, { ...saved, side: 'w' }]);
  expect(tactics).toHaveLength(2);
  expect(tactics[0]).toMatchObject({ reviewId: 'found', ply: 4, type: 'Checkmate', missed: false, played: 'Qh4#' });
  expect(tactics[1]).toMatchObject({ reviewId: 'missed', ply: 4, type: 'Checkmate', missed: true, played: 'd6', candidate: { piece: 'q', san: 'Qh4#' } });
});
