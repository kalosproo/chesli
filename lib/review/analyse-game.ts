import { Chess } from 'chess.js';
import { get, set } from 'idb-keyval';
import { analyse, createEngine } from '../engine/worker';
import { reviewGame, type OpeningBook, type Position } from './review-game';
import type { Score } from './math';

export type Depth = 12 | 16 | 20;
export const defaultReviewDepth: Depth = 12;

async function evaluatePosition(fen: string, search: ReturnType<typeof createEngine>['search']): Promise<Position> {
  const board = new Chess(fen);
  if (board.isCheckmate()) return { score: { mate: board.turn() === 'w' ? -1 : 1 }, lines: [] };
  if (board.isDraw()) return { score: { cp: 0 }, lines: [] };
  const { lines } = await search(fen);
  if (!lines[0]) throw new Error('Stockfish returned no evaluation. Try analysing again.');
  return { score: lines[0], lines };
}

export function evaluate(fen: string, depth: number, multiPv: number, signal: AbortSignal) {
  return evaluatePosition(fen, position => analyse(position, { depth, multiPv, signal }));
}

export async function buildReview(pgn: string, depth: Depth, signal: AbortSignal, progress: (total: number, score?: Score) => void) {
  const board = new Chess();
  board.loadPgn(pgn);
  const moves = board.history({ verbose: true });
  const key = 'afterboard:analysis:' + Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pgn + ':' + depth))),
    byte => byte.toString(16).padStart(2, '0'),
  ).join('');
  let positions = await get<Position[]>(key).catch(() => undefined);
  const fens = [moves[0]?.before ?? board.fen(), ...moves.map(move => move.after)];
  if (positions?.length !== fens.length) {
    positions = [];
    progress(fens.length);
    const engine = createEngine(depth, 2, signal);
    try {
      for (const fen of fens) {
        signal.throwIfAborted();
        const position = await evaluatePosition(fen, engine.search);
        positions.push(position);
        progress(fens.length, position.score);
      }
    } finally {
      engine.close();
    }
    await set(key, positions).catch(() => undefined);
  }
  signal.throwIfAborted();
  const openings: OpeningBook = await fetch('/openings.json', { signal })
    .then(response => response.ok ? response.json() : {})
    .catch(() => ({}));
  signal.throwIfAborted();
  return { positions, fens, review: reviewGame(moves, positions, openings) };
}
