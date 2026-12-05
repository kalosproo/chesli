import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
test('the workspace enforces strict TypeScript', () => {
  const config = JSON.parse(readFileSync('tsconfig.json', 'utf8'));
  expect(config.compilerOptions.strict).toBe(true);
});
