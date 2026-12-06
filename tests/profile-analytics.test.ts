import { expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { epd } from '../lib/review/classify';
import { profileGame, summarizeProfile } from '../lib/review/profile-analytics';
import { parsePgn } from '../lib/import/pgn';
import type { SavedReview } from '../lib/store/history';

it('derives side-specific results, checkmates, clocks and openings from saved reviews', () => {
  const game = parsePgn('[White "Ada"]\n[Black "Lin"]\n[BlackElo "800"]\n\n1. f3 {[%clk 0:02:00]} e5 {[%clk 0:01:15.5]} 2. g4 Qh4# {[%clk 0:00:30]} 0-1')[0];
  const summary = { accuracy: 80, counts: { Brilliant: 1 }, performance: null, phases: [] };
  const saved: SavedReview = { id: 'sample', game, side: 'b', depth: 12, savedAt: Date.UTC(2026, 11, 6),
    black: summary, white: { ...summary, counts: { Blunder: 1 } }, moves: [{ san: 'Qh4#', cpOrMate: { mate: -1 }, bestSan: '', classification: 'Best' }] };
  const board = new Chess();
  board.move('f3');
  const black = profileGame(saved, { [epd(board.fen())]: { eco: 'A00', name: 'Test opening' } });
  expect(black).toMatchObject({ outcome: 'Win', rating: 800, clock: [75.5, 30], lowClock: 1, mates: 1, hadAdvantage: true, opening: 'Test opening' });
  const white = profileGame({ ...saved, side: 'w' });
  expect(white).toMatchObject({ outcome: 'Loss', clock: [120], mates: 0, hadAdvantage: false, blunders: 1 });
  const unfinished = profileGame({ ...saved, game: { ...game, result: '*' } });
  const stats = summarizeProfile([black, white, unfinished]);
  expect(stats).toMatchObject({ finished: 2, winRate: 50, advantaged: 1, converted: 1 });
  expect(stats.activity.get('2026-12-06')).toBe(3);
});
