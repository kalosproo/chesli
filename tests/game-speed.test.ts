import { expect, it } from 'vitest';
import { formatTimeControl, gameSpeed } from '../lib/import/game-speed';

it('uses the provider mode and classifies older saves by their time control', () => {
  expect(gameSpeed({ speed: 'rapid', timeControl: '300' })).toBe('Rapid');
  expect(gameSpeed({ timeControl: '120+1' })).toBe('Bullet');
  expect(gameSpeed({ timeControl: '300+3' })).toBe('Blitz');
  expect(gameSpeed({ timeControl: '600' })).toBe('Rapid');
  expect(gameSpeed({ timeControl: '1800' })).toBe('Classical');
  expect(gameSpeed({ timeControl: '1/259200' })).toBe('Daily');
  expect(gameSpeed({ timeControl: '?' })).toBe('Unknown');
});

it('shows base time in minutes and keeps per-move increments distinct', () => {
  expect(formatTimeControl('600')).toBe('10 min');
  expect(formatTimeControl('600+5')).toBe('10 min + 5 sec/move');
  expect(formatTimeControl('90+0')).toBe('1.5 min');
  expect(formatTimeControl('1/259200')).toBe('3 days / 1 move');
  expect(formatTimeControl('?')).toBe('');
});
