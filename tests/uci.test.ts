import { expect, test } from 'vitest';
import { parseInfo } from '../lib/engine/uci';
test('parses ranked mate and cp lines from White’s perspective', () => {
  expect(parseInfo('info depth 16 multipv 2 score cp 40 nodes 300 pv e7e5', true)).toEqual({ rank: 2, line: { cp: -40, pv: ['e7e5'] } });
  expect(parseInfo('info depth 16 score mate -3 pv e7e5 g1f3', true)).toEqual({ rank: 1, line: { mate: 3, pv: ['e7e5', 'g1f3'] } });
  expect(parseInfo('info depth 16 score cp 40 upperbound pv e7e5', false)).toBeUndefined();
});
