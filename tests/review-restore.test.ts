import { expect, it, vi } from 'vitest';
import { evaluate } from '../lib/review/analyse-game';
import { parsePgn } from '../lib/import/pgn';
import { restoreReview, type SavedReview } from '../lib/store/history';

vi.mock('../lib/review/analyse-game', () => ({ evaluate: vi.fn() }));

it('opens saved grades and scores without replaying Stockfish over the game', async () => {
  const [game] = parsePgn('[White "Ada"]\n[Black "Lin"]\n\n1. e4 e5 *');
  const summary: SavedReview['white'] = { accuracy: 90, counts: { Good: 1 }, performance: null, phases: [] };
  const initial = { score: { cp: 20 }, lines: [{ cp: 20, pv: ['d2d4'] }] };
  vi.mocked(evaluate).mockResolvedValue(initial);
  const saved: SavedReview = {
    id: 'saved', game, side: 'w', depth: 16, savedAt: 0, white: summary, black: summary,
    moves: [
      { san: 'e4', cpOrMate: { cp: 30 }, bestSan: 'd4', classification: 'Good' },
      { san: 'e5', cpOrMate: { cp: 35 }, bestSan: 'c5', classification: 'Excellent' },
    ],
  };
  const signal = new AbortController().signal;
  const legacy = await restoreReview(saved, signal);
  expect(evaluate).toHaveBeenCalledTimes(1);
  expect(legacy?.positions[1].lines[0].pv).toEqual(['c7c5']);
  expect(legacy?.review.moves.map(move => move.classification)).toEqual(['Good', 'Excellent']);
  expect(legacy?.review.white).toEqual(summary);

  vi.mocked(evaluate).mockClear();
  const restored = await restoreReview({ ...saved, positions: legacy?.positions }, signal);
  expect(evaluate).not.toHaveBeenCalled();
  expect(restored).toEqual(legacy);
});
