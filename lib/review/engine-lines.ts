import { Chess, type Move } from 'chess.js';
import { fork, mateFor, playUci } from '../coach/coach';
import type { Line } from '../engine/uci';
import { expectedPoints, type Score } from './math';

export function formatEvaluation(score: Score) {
  if (score.mate !== undefined) return (score.mate < 0 ? '−' : '+') + 'M' + Math.abs(score.mate);
  const cp = score.cp;
  return (cp < 0 ? '−' : cp > 0 ? '+' : '') + (Math.abs(cp) / 100).toFixed(2);
}

export function replayLine(fen: string, line: Line, limit = 8): Move[] {
  const board = new Chess(fen);
  const moves: Move[] = [];
  for (const uci of line.pv.slice(0, limit)) {
    try { moves.push(playUci(board, uci)); }
    catch { break; }
  }
  return moves;
}

export function explainLine(first: Move, line: Line, played?: { move: Move; after: number }) {
  const mate = mateFor({ score: line, lines: [] }, first.color);
  const idea = mate ? 'This line forces mate in ' + mate + '.' :
    fork(first) ? first.san + ' forks multiple targets.' :
    first.captured ? first.san + ' starts with a capture.' : '';
  if (!played) return idea || 'Follow the line to see Stockfish’s expected reply.';
  if (first.lan === played.move.lan) return 'This starts with the move played in the game.' + (idea ? ' ' + idea : '');
  const candidate = Math.round(expectedPoints(line, first.color) * 100);
  const original = Math.round(played.after * 100);
  const side = first.color === 'w' ? 'White' : 'Black';
  const difference = candidate === original ? 'about the same as' : candidate > original ? 'higher than' : 'lower than';
  return side + '’s expected score is ' + candidate + '% in this line, ' + difference + ' ' + original +
    '% after ' + played.move.san + '.' + (idea ? ' ' + idea : '');
}
