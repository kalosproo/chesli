import { Chess, DEFAULT_POSITION } from 'chess.js';
import { expect, test } from 'vitest';
import { reviewGame, type Position } from '../lib/review/review-game';

const position = (cp: number, best = '', second?: number): Position => ({
  score: { cp },
  lines: [
    ...(best ? [{ cp, pv: [best] }] : []),
    ...(second === undefined ? [] : [{ cp: second, pv: ['g1f3'] }]),
  ],
});
const knight = '4k3/8/8/4p3/8/5N2/8/4K3 w - - 0 1';
const rook = '4k3/8/8/2p5/8/3R4/8/4K3 w - - 0 1';
const cases = [
  ['Brilliant knight offer', knight, ['Nd4'], [position(60, 'f3d4'), position(60, 'e5d4')], ['Brilliant']],
  ['Brilliant rook offer', rook, ['Rd4'], [position(80, 'd3d4'), position(80, 'c5d4')], ['Brilliant']],
  ['Declined sacrifice', rook, ['Rd4'], [position(80, 'd3d4'), position(80, 'e8e7')], ['Best']],
  ['Great only move', DEFAULT_POSITION, ['e4'], [position(35, 'e2e4', -160), position(32)], ['Great']],
  ['Great changes the outcome', DEFAULT_POSITION, ['d4'], [position(-185, 'd2d4', -200), position(0)], ['Great']],
  ['Comparable alternative', DEFAULT_POSITION, ['e4'], [position(35, 'e2e4', 15), position(32)], ['Best']],
  ['Miss after Black blunders', DEFAULT_POSITION, ['e4', 'f6', 'a3'], [position(35, 'e2e4'), position(35, 'e7e5'), position(500, 'd2d4'), position(80)], ['Best', 'Blunder', 'Miss']],
  ['Miss after White blunders', DEFAULT_POSITION, ['f3', 'a6'], [position(35, 'e2e4'), position(-500, 'e7e5'), position(-80)], ['Blunder', 'Miss']],
  ['Blunder without prior opportunity', DEFAULT_POSITION, ['f3'], [position(35, 'e2e4'), position(-500, 'e7e5')], ['Blunder']],
] as const;

test.each(cases)('%s', (_, fen, san, evaluations, expected) => {
  const board = new Chess(fen);
  const moves = san.map(move => board.move(move));
  expect(reviewGame(moves, [...evaluations], {}).moves.map(row => row.classification)).toEqual(expected);
});
