import { Chess } from 'chess.js';
import { expect, it } from 'vitest';
import { dailyPosition, dailyStreak, offsetDay, utcDay } from '../lib/review/daily';

it('rotates distinct positions with exactly one legal checkmate each', () => {
  const positions = Array.from({ length: 18 }, (_, day) => dailyPosition(offsetDay('2026-12-06', day)));
  expect(new Set(positions).size).toBe(18);
  for (const fen of positions) expect(new Chess(fen).moves().filter(move => move.endsWith('#'))).toHaveLength(1);
  expect(dailyPosition('2026-12-24')).toBe(positions[0]);
});

it('uses UTC boundaries and keeps the best streak when a day is missed', () => {
  expect(utcDay(new Date('2026-12-07T01:00:00+05:30'))).toBe('2026-12-06');
  const solved = ['2026-12-31', '2027-01-01', '2027-01-01', '2027-01-03', '2027-01-10'];
  expect(dailyStreak(solved, '2027-01-02')).toEqual({ current: 2, best: 2 });
  expect(dailyStreak(solved, '2027-01-03')).toEqual({ current: 1, best: 2 });
  expect(dailyStreak(solved, '2027-01-06')).toEqual({ current: 0, best: 2 });
  expect(dailyStreak([], '2027-01-06')).toEqual({ current: 0, best: 0 });
});
