import { Chess } from 'chess.js';
import type { SavedReview } from '../store/history';
import { mySummary } from '../store/history';
import { expectedPoints } from './math';
import { epd } from './classify';
import type { OpeningBook } from './review-game';

function clockSeconds(comment: string) {
  const match = /\[%clk\s+(\d+):(\d{2}):(\d{2}(?:\.\d+)?)\]/i.exec(comment);
  return match ? Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) : undefined;
}

export function profileGame(review: SavedReview, book?: OpeningBook) {
  const { game, side } = review;
  const player = side === 'w' ? game.white : game.black;
  const outcome = game.result === '1/2-1/2' ? 'Draw' :
    game.result !== '1-0' && game.result !== '0-1' ? 'Unfinished' :
    game.result === (side === 'w' ? '1-0' : '0-1') ? 'Win' : 'Loss';
  const gameBoard = new Chess();
  let clock: number[] = [];
  let mates = 0;
  let opening = game.opening;
  try {
    gameBoard.loadPgn(game.pgn);
    const comments = new Map(gameBoard.getComments().map(({ fen, comment }) => [fen, clockSeconds(comment)]));
    const moves = gameBoard.history({ verbose: true });
    if (!opening && book) {
      const match = moves.slice(0, 30).findLast(move => Object.hasOwn(book, epd(move.after)));
      if (match) opening = book[epd(match.after)].name;
    }
    const own = moves.filter(move => move.color === side);
    clock = own.flatMap(move => {
      const seconds = comments.get(move.after);
      return seconds === undefined ? [] : [seconds];
    });
    mates = own.filter(move => move.san.endsWith('#')).length;
  } catch { /* Saved summaries still work when PGN details are unavailable. */ }
  const summary = mySummary(review);
  const scores = review.positions?.length === review.moves.length + 1 ?
    review.positions.map(position => position.score) : review.moves.map(move => move.cpOrMate);
  return {
    id: review.id, player: player.name, rating: player.rating, savedAt: review.savedAt,
    opponent: (side === 'w' ? game.black : game.white).name, outcome, opening,
    accuracy: summary.accuracy, blunders: summary.counts.Blunder ?? 0, mistakes: summary.counts.Mistake ?? 0,
    brilliant: summary.counts.Brilliant ?? 0, great: summary.counts.Great ?? 0, misses: summary.counts.Miss ?? 0, mates,
    hadAdvantage: scores.some(score => expectedPoints(score, side) >= .8), clock,
    lowClock: clock.filter(seconds => seconds <= 30).length,
  };
}

export type ProfileGame = ReturnType<typeof profileGame>;

export function summarizeProfile(games: ProfileGame[]) {
  const finished = games.filter(game => game.outcome !== 'Unfinished');
  const wins = finished.filter(game => game.outcome === 'Win').length;
  const drawn = finished.filter(game => game.outcome === 'Draw').length;
  const advantaged = finished.filter(game => game.hadAdvantage);
  const openings = new Map<string, { name: string; games: number; wins: number; finished: number }>();
  const activity = new Map<string, number>();
  for (const game of games) {
    const day = new Date(game.savedAt).toISOString().slice(0, 10);
    activity.set(day, (activity.get(day) ?? 0) + 1);
    if (!game.opening) continue;
    const item = openings.get(game.opening) ?? { name: game.opening, games: 0, wins: 0, finished: 0 };
    item.games++;
    if (game.outcome === 'Win') item.wins++;
    if (game.outcome !== 'Unfinished') item.finished++;
    openings.set(game.opening, item);
  }
  const accurate = games.flatMap(game => game.accuracy == null ? [] : [game.accuracy]);
  return {
    wins, drawn, losses: finished.length - wins - drawn, finished: finished.length,
    winRate: finished.length ? wins / finished.length * 100 : null,
    accuracy: accurate.length ? accurate.reduce((sum, value) => sum + value, 0) / accurate.length : null,
    advantaged: advantaged.length, converted: advantaged.filter(game => game.outcome === 'Win').length,
    openings: [...openings.values()].sort((a, b) => b.games - a.games || a.name.localeCompare(b.name)), activity,
  };
}
