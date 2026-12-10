import { parsePgn, type ImportedGame } from './pgn';
type ChessComGame = { pgn: string; end_time: number; time_control: string; time_class?: string;
  white: { username: string; rating: number }; black: { username: string; rating: number } };
type LichessGame = { pgn: string; createdAt: number; opening?: { name: string }; speed?: string;
  clock?: { initial: number; increment: number };
  players: Record<'white' | 'black', { user?: { name: string }; rating?: number }> };
type Provider = 'chesscom' | 'lichess';
class ImportError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}
const isoDate = (milliseconds: number) => new Date(milliseconds).toISOString().slice(0, 10);
export function chesscomGame(game: ChessComGame): ImportedGame {
  return {
    ...parsePgn(game.pgn)[0], date: isoDate(game.end_time * 1000), timeControl: game.time_control,
    speed: game.time_class,
    white: { name: game.white.username, rating: game.white.rating },
    black: { name: game.black.username, rating: game.black.rating },
  };
}
export function lichessGames(ndjson: string): ImportedGame[] {
  return ndjson.split(/\r?\n/).filter(line => line.trim()).map(line => {
    const game: LichessGame = JSON.parse(line);
    const player = (side: 'white' | 'black') => ({
      name: game.players[side].user?.name ?? 'Anonymous', rating: game.players[side].rating,
    });
    return {
      ...parsePgn(game.pgn)[0], white: player('white'), black: player('black'),
      date: isoDate(game.createdAt), opening: game.opening?.name ?? '',
      timeControl: game.clock ? game.clock.initial + '+' + game.clock.increment : '',
      speed: game.speed,
    };
  });
}
export async function importResponse(request: Request, provider: Provider) {
  const user = new URL(request.url).searchParams.get('user')?.trim() ?? '';
  const name = provider === 'chesscom' ? 'Chess.com' : 'Lichess';
  if (!/^[A-Za-z0-9_-]{2,30}$/.test(user)) {
    return Response.json({ error: 'Enter a username with 2–30 letters, numbers, underscores or hyphens.' }, { status: 400 });
  }
  async function get(url: string, accept = 'application/json') {
    const response = await fetch(url, {
      headers: { Accept: accept, 'User-Agent': 'Afterboard/1.0 (public chess game import)' },
      signal: AbortSignal.timeout(10000),
    });
    if (response.status === 404) throw new ImportError('No player named "' + user + '" on ' + name + '. Check the spelling or try the PGN tab.', 404);
    if (response.status === 429) throw new ImportError(name + ' is limiting requests. Try again in a minute or use the PGN tab.', 429);
    if (!response.ok) throw new ImportError('Could not load games from ' + name + '. Try again shortly.', 502);
    return response;
  }
  try {
    let games: ImportedGame[];
    if (provider === 'lichess') {
      const response = await get('https://lichess.org/api/games/user/' + user + '?max=20&pgnInJson=true&opening=true', 'application/x-ndjson');
      games = lichessGames(await response.text()).slice(0, 20);
    } else {
      const root = 'https://api.chess.com/pub/player/' + user.toLowerCase() + '/games/';
      const archives: { archives: string[] } = await (await get(root + 'archives')).json();
      const months = archives.archives.slice(-2).reverse();
      const recent: ChessComGame[] = [];
      for (const archive of months) {
        const path = new URL(archive).pathname.match(/\/games\/(\d{4}\/\d{2})$/)?.[1];
        if (!path) continue;
        const month: { games: ChessComGame[] } = await (await get(root + path)).json();
        recent.push(...month.games);
        if (recent.length >= 20) break;
      }
      games = recent.sort((a, b) => b.end_time - a.end_time).slice(0, 20).map(chesscomGame);
    }
    if (!games.length) throw new ImportError('No games found for "' + user + '" on ' + name + '. Check the spelling or try the PGN tab.', 404);
    return Response.json({ games });
  } catch (error) {
    return error instanceof ImportError
      ? Response.json({ error: error.message }, { status: error.status })
      : Response.json({ error: 'Could not load games from ' + name + '. Try again or use the PGN tab.' }, { status: 502 });
  }
}
