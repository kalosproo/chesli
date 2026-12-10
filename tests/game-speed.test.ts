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

it.each([
  ['60', '1 min', 'Bullet'], ['60+1', '1 + 1', 'Bullet'], ['120+1', '2 + 1', 'Bullet'],
  ['180', '3 min', 'Blitz'], ['180+2', '3 + 2', 'Blitz'], ['300', '5 min', 'Blitz'],
  ['600', '10 min', 'Rapid'], ['600+5', '10 + 5', 'Rapid'], ['900+10', '15 + 10', 'Rapid'],
  ['1/86400', '1 day', 'Daily'], ['1/259200', '3 days', 'Daily'], ['1/604800', '7 days', 'Daily'],
])('matches the label and mode for %s', (timeControl, label, mode) => {
  expect(formatTimeControl(timeControl)).toBe(label);
  expect(gameSpeed({ timeControl })).toBe(mode);
});

it('handles zero increments and missing controls', () => {
  expect(formatTimeControl('90+0')).toBe('1.5 min');
  expect(formatTimeControl('?')).toBe('');
});
