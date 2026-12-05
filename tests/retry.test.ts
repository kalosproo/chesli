import { expect, test } from 'vitest';
import { acceptsRetry } from '../lib/review/retry';
test('accepts any move within two expected points percentage points of best', () => {
  expect(acceptsRetry(0.80, 0.78)).toBe(true);
  expect(acceptsRetry(0.80, 0.81)).toBe(true);
  expect(acceptsRetry(0.80, 0.779)).toBe(false);
});
