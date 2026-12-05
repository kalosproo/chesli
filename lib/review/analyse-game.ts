import { Chess } from 'chess.js';
import { get, set } from 'idb-keyval';
import { analyse } from '../engine/worker';
import { reviewGame, type OpeningBook, type Position } from './review-game';

export type Depth = 12 | 16 | 20;

export async function evaluate(fen: string, depth: number, multiPv: number, signal: AbortSignal): Promise<Position> {
  const board = new Chess(fen);
  if (board.isCheckmate()) return { score: { mate: board.turn() === 'w' ? -1 : 1 }, lines: [] };
  if (board.isDraw()) return { score: { cp: 0 }, lines: [] };
  const { lines } = await analyse(fen, { depth, multiPv, signal });
  if (!lines[0]) throw new Error('Stockfish returned no evaluation. Try analysing again.');
  return { score: lines[0], lines };
}

export async function buildReview(pgn: string, depth: Depth, signal: AbortSignal, progress: (done: number, total: number) => void) {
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
    progress(0, fens.length);
    for (const fen of fens) {
      signal.throwIfAborted();
      positions.push(await evaluate(fen, depth, 2, signal));
      progress(positions.length, fens.length);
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
