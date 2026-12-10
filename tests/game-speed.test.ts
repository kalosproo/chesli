import { expect, it } from 'vitest';
import { gameSpeed } from '../lib/import/game-speed';

it('uses the provider mode and classifies older saves by their time control', () => {
  expect(gameSpeed({ speed: 'rapid', timeControl: '300' })).toBe('Rapid');
  expect(gameSpeed({ timeControl: '120+1' })).toBe('Bullet');
  expect(gameSpeed({ timeControl: '300+3' })).toBe('Blitz');
  expect(gameSpeed({ timeControl: '600' })).toBe('Rapid');
  expect(gameSpeed({ timeControl: '1800' })).toBe('Classical');
  expect(gameSpeed({ timeControl: '1/259200' })).toBe('Daily');
  expect(gameSpeed({ timeControl: '?' })).toBe('Unknown');
});
