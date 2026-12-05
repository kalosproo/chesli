import type { Classification } from './classify';
import { thresholds } from './thresholds';
export function canRetry(classification: Classification) {
  return classification === 'Mistake' || classification === 'Blunder' || classification === 'Miss';
}
export function acceptsRetry(best: number, attempted: number) {
  return best - attempted <= thresholds.excellent + 1e-10;
}
