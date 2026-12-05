import type { Classification } from './classify';

export const gradeGuide: Record<Classification, string> = {
  Book: 'A known opening move in the opening database.',
  Forced: 'There was only one legal move.',
  Brilliant: 'A sound sacrifice that keeps the position at least level.',
  Great: 'A standout move that holds the position or changes its expected outcome.',
  Best: 'Stockfish’s top choice for this position.',
  Excellent: 'Almost as strong as the engine’s top choice.',
  Good: 'A solid move that gives up a small advantage.',
  Inaccuracy: 'A missed improvement that gives up some advantage.',
  Mistake: 'A move that makes the position meaningfully worse.',
  Blunder: 'A move that sharply worsens the position.',
  Miss: 'A chance to take a winning advantage after an opponent’s error slipped away.',
};
