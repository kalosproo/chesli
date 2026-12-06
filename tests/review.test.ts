import { Chess } from 'chess.js';
import { expect, test } from 'vitest';
import { classify, sacrifice } from '../lib/review/classify';
import { expectedPoints, gameAccuracy, moveAccuracy, volatility, winPct } from '../lib/review/math';
import { gamePhases, isKeyMoment } from '../lib/review/phases';
import { rankPracticeMoves } from '../lib/review/retry';
import type { Classification } from '../lib/review/classify';

test('expected points and accuracy match calculated values', () => {
  expect(winPct(0)).toBe(50);
  expect(winPct(100)).toBeCloseTo(59.1026, 3);
  expect(winPct(9999)).toBe(winPct(1500));
  expect(expectedPoints({ mate: -3 }, 'b')).toBe(1);
  expect(moveAccuracy(60, 50)).toBeCloseTo(63.581, 1);
  expect(moveAccuracy(35, 40)).toBe(100);
  expect(volatility([50, 70, 70], 3)).toEqual([10, 10, 0.5]);
  expect(gameAccuracy([{ accuracy: 100, weight: 3 }, { accuracy: 50, weight: 1 }])).toBeCloseTo(77.0833);
});

test('sacrifice can be detected by replaying the offered piece capture', () => {
  const move = new Chess('4k3/8/8/4p3/8/5N2/8/4K3 w - - 0 1').move('Nd4');
  expect(sacrifice(move, ['e5d4'])).toBe(true);
  const second = new Chess('4k3/8/8/2p5/8/3R4/8/4K3 w - - 0 1').move('Rd4');
  expect(sacrifice(second, ['c5d4'])).toBe(true);
  expect(sacrifice(second, ['e8e7'])).toBe(false);
});

test('special classifications respect order and their cutoffs', () => {
  const base = { before: 0.6, after: 0.59, bestPoints: 0.60, best: false, forced: false, book: false, sacrificed: false };
  expect(classify({ ...base, sacrificed: true })).toBe('Brilliant');
  expect(classify({ ...base, before: 0.8, after: 0.8, bestPoints: 0.8, sacrificed: true })).toBe('Brilliant');
  expect(classify({ ...base, before: 0.95, sacrificed: true })).toBe('Excellent');
  expect(classify({ ...base, secondPoints: 0.44 })).toBe('Great');
  expect(classify({ ...base, before: 0.34 })).toBe('Great');
  expect(classify({ ...base, secondPoints: 0.46 })).toBe('Excellent');
  expect(classify({ ...base, bestPoints: 0.85, previous: 'Mistake' })).toBe('Miss');
  expect(classify({ ...base, bestPoints: 0.80, previous: 'Blunder' })).toBe('Miss');
  expect(classify({ ...base, bestPoints: 0.85, previous: 'Good' })).toBe('Blunder');
  expect(classify({ ...base, book: true, forced: true, sacrificed: true })).toBe('Book');
  expect(classify({ ...base, forced: true, sacrificed: true })).toBe('Forced');
});

test('endgame begins at the first qualifying position and key moments include special moves', () => {
  expect(gamePhases([{ fen: new Chess().fen(), classification: 'Book' },
    { fen: '4k3/8/8/8/8/8/8/4K3 w - - 0 1', classification: 'Best' }])).toEqual(['Opening', 'Endgame']);
  expect(isKeyMoment(0.8, 0.7, 'Good')).toBe(true);
  expect(isKeyMoment(0.8, 0.8, 'Brilliant')).toBe(true);
  expect(isKeyMoment(0.8, 0.79, 'Best')).toBe(false);
});
test('practice prioritizes the player’s biggest losses and breaks ties in game order', () => {
  const row = (ply: number, color: 'w' | 'b', classification: Classification, after: number) =>
    ({ ply, move: { color }, classification, before: 1, after });
  const moves = [row(1, 'w', 'Mistake', .8), row(2, 'b', 'Blunder', 0), row(3, 'w', 'Miss', .5),
    row(5, 'w', 'Blunder', .5), row(7, 'w', 'Good', .1)];
  expect(rankPracticeMoves(moves, 'w').map(move => move.ply)).toEqual([3, 5, 1]);
  expect(rankPracticeMoves(moves, 'b').map(move => move.ply)).toEqual([2]);
});
