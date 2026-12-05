import { thresholds as t } from './thresholds';

export type Score = { cp: number; mate?: never } | { mate: number; cp?: never };
export const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

export function winPct(cp: number) {
  return 100 / (1 + Math.exp(-t.logistic * clamp(cp, -t.cpLimit, t.cpLimit)));
}

export function expectedPoints(score: Score, side: 'w' | 'b') {
  const white = score.mate === undefined ? winPct(score.cp) / 100 : Number(score.mate > 0);
  return side === 'w' ? white : 1 - white;
}

export function moveAccuracy(before: number, after: number) {
  if (after >= before) return 100;
  return clamp(t.accuracyScale * Math.exp(-t.accuracyDecay * (before - after)) - t.accuracyOffset, 0, 100);
}

export function volatility(winPcts: number[], totalPlies: number) {
  const size = clamp(Math.round(totalPlies / t.windowDivisor), t.windowMin, t.windowMax);
  return winPcts.map((_, index) => {
    const start = clamp(index - Math.floor(size / 2), 0, Math.max(0, winPcts.length - size));
    const window = winPcts.slice(start, start + size);
    const average = mean(window);
    return clamp(Math.sqrt(mean(window.map(value => (value - average) ** 2))), t.weightMin, t.weightMax);
  });
}

export function gameAccuracy(moves: { accuracy: number; weight: number }[]) {
  if (!moves.length) return null;
  const weighted = moves.reduce((sum, move) => sum + move.accuracy * move.weight, 0) /
    moves.reduce((sum, move) => sum + move.weight, 0);
  const harmonic = moves.some(move => move.accuracy === 0) ? 0 :
    moves.length / moves.reduce((sum, move) => sum + 1 / move.accuracy, 0);
  return (weighted + harmonic) / 2;
}

// Display bands are heuristic and do not predict a player's actual rating.
const ratingBands = [[95, '2000+'], [85, '1600–1999'], [75, '1200–1599'], [60, '800–1199'], [0, 'Below 800']] as const;
export function performance(accuracy: number | null) {
  return accuracy === null ? null : ratingBands.find(([minimum]) => accuracy >= minimum)?.[1] ?? null;
}
