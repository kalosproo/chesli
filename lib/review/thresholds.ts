// The conversion, accuracy coefficients, and all cutoffs come from the Afterboard brief.
export const thresholds = {
  cpLimit: 1500, logistic: 0.00368208,
  accuracyScale: 103.1668, accuracyDecay: 0.04354, accuracyOffset: 3.1669,
  excellent: 0.02, good: 0.05, inaccuracy: 0.10, mistake: 0.20,
  sacrifice: 2, sacrificePlies: 4, brilliantAfter: 0.50, brilliantBefore: 0.95,
  onlyGoodGap: 0.15, losing: 0.35, equal: 0.45, equalCeiling: 0.65, winning: 0.80,
  missAfter: 0.70, keyMoment: 0.10,
  windowDivisor: 10, windowMin: 2, windowMax: 8, weightMin: 0.5, weightMax: 12,
  openingPlies: 20, endgameMaterial: 13,
} as const;
