import { del, entries, get, update } from 'idb-keyval';
import { Chess } from 'chess.js';
import type { ImportedGame } from '../import/pgn';
import { evaluate, type buildReview, type Depth } from '../review/analyse-game';
import { reviewGame, type Position } from '../review/review-game';
import type { Classification } from '../review/classify';
import { sanLine } from '../coach/coach';

type Analysis = Awaited<ReturnType<typeof buildReview>>;
export type ReviewDraft = { game: ImportedGame; side: 'w' | 'b'; depth?: Depth };
export type SavedReview = {
  id: string; game: ImportedGame; side: 'w' | 'b'; depth: Depth; savedAt: number;
  white: Analysis['review']['white']; black: Analysis['review']['black'];
  positions?: Position[];
  solvedPuzzles?: Record<string, true>;
  moves: { san: string; cpOrMate: { cp: number } | { mate: number }; bestSan: string; classification: Classification }[];
};
const prefix = 'afterboard:review:';

export function compactReview(id: string, draft: ReviewDraft, depth: Depth, data: Analysis): SavedReview {
  const { review, positions, fens } = data;
  return {
    id, game: draft.game, side: draft.side, depth, savedAt: Date.now(), white: review.white, black: review.black,
    positions: positions.map(({ score, lines }) => ({
      score, lines: lines.slice(0, 2).map(line => ({ ...line, pv: line.pv.slice(0, 9) })),
    })),
    moves: review.moves.map((row, index) => {
      const score = positions[index + 1].score;
      return { san: row.move.san, cpOrMate: score.mate === undefined ? { cp: score.cp } : { mate: score.mate },
        bestSan: sanLine(fens[index], positions[index].lines[0]?.pv ?? [], 1)[0] ?? '', classification: row.classification };
    }),
  };
}

export async function restoreReview(saved: SavedReview, signal: AbortSignal): Promise<Analysis | undefined> {
  const board = new Chess();
  board.loadPgn(saved.game.pgn);
  const moves = board.history({ verbose: true });
  if (moves.length !== saved.moves.length || moves.some((move, index) => move.san !== saved.moves[index].san)) return;
  const fens = [moves[0]?.before ?? board.fen(), ...moves.map(move => move.after)];
  let positions = saved.positions;
  if (positions?.length !== fens.length) {
    // Older saves include every score except the starting position, and only the first move of each line.
    const start = await evaluate(fens[0], saved.depth, 1, signal);
    positions = [start, ...saved.moves.map(({ cpOrMate: score }) => ({ score, lines: [] }))];
    for (const [index, { bestSan }] of saved.moves.entries()) {
      if (!bestSan) continue;
      const move = new Chess(fens[index]).moves({ verbose: true }).find(candidate => candidate.san === bestSan);
      if (move) positions[index].lines = [{ ...positions[index].score, pv: [move.lan] }];
    }
  }
  signal.throwIfAborted();
  const review = reviewGame(moves, positions, {}, saved.moves.map(move => move.classification));
  return { positions, fens, review: { ...review, white: saved.white, black: saved.black } };
}
export function loadLocalReview(id: string) { return get<SavedReview>(prefix + id); }
export function saveLocalReview(review: SavedReview) {
  return update<SavedReview>(prefix + review.id, current => ({ ...review, solvedPuzzles: current?.solvedPuzzles ?? review.solvedPuzzles }));
}
export function solveLocalPuzzle(id: string, ply: number) {
  return update<SavedReview>(prefix + id, review => {
    if (!review) throw new Error('This review is no longer on this device.');
    return { ...review, solvedPuzzles: { ...review.solvedPuzzles, [ply]: true } };
  });
}
export function deleteLocalReview(id: string) { return del(prefix + id); }
export async function listLocalReviews() {
  const all = await entries<string, SavedReview>();
  return all.filter(([key]) => typeof key === 'string' && key.startsWith(prefix)).map(([, review]) => review);
}
export const mySummary = (review: SavedReview) => review.side === 'w' ? review.white : review.black;
export function historyStats(reviews: SavedReview[]) {
  const recent = reviews.slice(0, 20);
  const average = (values: number[]) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  const accuracy = recent.map(review => mySummary(review).accuracy).filter((value): value is number => value !== null);
  const openings = new Map<string, { name: string; games: number; wins: number; finished: number }>();
  for (const { game, side } of reviews) {
    if (!game.opening) continue;
    const entry = openings.get(game.opening) ?? { name: game.opening, games: 0, wins: 0, finished: 0 };
    entry.games++;
    if (game.result !== '*') entry.finished++;
    if (game.result === (side === 'w' ? '1-0' : '0-1')) entry.wins++;
    openings.set(game.opening, entry);
  }
  return {
    accuracy: average(accuracy), trend: accuracy.reverse(),
    blunders: average(reviews.map(review => mySummary(review).counts.Blunder ?? 0)),
    mistakes: average(reviews.map(review => mySummary(review).counts.Mistake ?? 0)),
    openings: [...openings.values()].sort((a, b) => b.games - a.games).slice(0, 5),
  };
}
