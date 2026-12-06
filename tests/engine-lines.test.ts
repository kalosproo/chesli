import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { explainLine, formatEvaluation, replayLine } from '../lib/review/engine-lines';

describe('engine line previews', () => {
  it('replays legal board positions from the position before the played move', () => {
    const board = new Chess();
    const played = board.move('f3');
    const moves = replayLine(played.before, { cp: 28, pv: ['e2e4', 'e7e5', 'g1f3', 'a1a8'] });
    expect(moves.map(move => move.san)).toEqual(['e4', 'e5', 'Nf3']);
    expect(new Chess(moves[0].after).get('f3')).toBeUndefined();
    expect(new Chess(moves[0].after).get('e4')?.type).toBe('p');
  });

  it('shows negative White scores while comparing the alternatives from Black’s perspective', () => {
    const board = new Chess();
    board.move('e4');
    const played = board.move('a6');
    const line = { cp: -150, pv: ['e7e5'] };
    const [first] = replayLine(played.before, line);
    expect(formatEvaluation(line)).toBe('−1.50');
    expect(formatEvaluation({ mate: -2 })).toBe('−M2');
    expect(explainLine(first, line, { move: played, after: 0.4 })).toMatch(/Black.*higher than 40% after a6/);
    expect(explainLine(first, line, { move: played, after: 0.9 })).toMatch(/lower than 90% after a6/);
  });
});
