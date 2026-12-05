import { Chess } from 'chess.js';
import { expect, test } from 'vitest';
import { coach, fork, hangingPiece, missedCapture, sanLine } from '../lib/coach/coach';
import type { Position } from '../lib/review/review-game';

const score = (value: { cp: number } | { mate: number }, pv: string[] = []): Position => ({
  score: value, lines: pv.length ? [{ ...value, pv }] : [],
});
test('detects a hung knight', () => {
  const move = new Chess('4k3/8/8/4p3/8/5N2/8/4K3 w - - 0 1').move('Nd4');
  expect(hangingPiece(move)?.square).toBe('d4');
});
test('detects a missed capture', () => {
  const fen = '4k3/8/8/8/3q4/8/3R4/4K3 w - - 0 1';
  expect(missedCapture(new Chess(fen).move('Ke2'), new Chess(fen).move('Rxd4'))).toBe(true);
});
test('detects a missed mate and replays the solution in SAN', () => {
  const move = new Chess('7k/8/5KQ1/8/8/8/8/8 w - - 0 1').move('Qf7');
  expect(coach(move, 'Blunder', score({ mate: 1 }, ['g6g7']), score({ cp: 0 }), 'w')).toBe('You missed mate in 1: Qg7#.');
});
test('detects mate allowed from the review side', () => {
  const board = new Chess();
  board.move('f3'); board.move('e5');
  const move = board.move('g4');
  expect(coach(move, 'Blunder', score({ cp: -10 }), score({ mate: -1 }), 'b')).toContain('Your opponent allowed mate in 1.');
});
test('detects a knight fork and formats an ordinary SAN line', () => {
  const best = new Chess('4k3/8/1q6/8/8/2N5/8/4K3 w - - 0 1').move('Nd5');
  expect(fork(best)).toBe(false);
  const forkMove = new Chess('4k3/1q6/8/2N5/8/8/8/4K3 w - - 0 1').move('Nd7');
  expect(fork(forkMove)).toBe(false);
  const realFork = new Chess('4k3/8/3q4/8/2N5/8/8/4K3 w - - 0 1').move('Nxd6+');
  expect(fork(realFork)).toBe(false);
  const positive = new Chess('4k3/1q6/8/8/4N3/8/8/4K3 w - - 0 1').move('Nd6+');
  expect(fork(positive)).toBe(true);
  expect(sanLine(new Chess().fen(), ['e2e4','e7e5','g1f3','b8c6'])).toEqual(['e4','e5','Nf3']);
});
