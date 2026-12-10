import { Chess } from 'chess.js';
export type ImportedGame = {
  white: { name: string; rating?: number }; black: { name: string; rating?: number };
  result: string; timeControl: string; date: string; opening: string; pgn: string;
  speed?: string;
};
function player(name: string | undefined, rating: string | undefined) {
  const number = Number(rating);
  return { name: !name || name === '?' ? 'Unknown' : name, rating: number > 0 ? number : undefined };
}
export function parsePgn(input: string): ImportedGame[] {
  // Split after a game result at top level, ignoring comments and variations.
  const source = input.replace(/^\uFEFF/, '').trim();
  if (!source) throw new Error('Paste a PGN or choose a PGN file.');
  const tokens = /\{[^}]*\}|;[^\r\n]*|^%[^\r\n]*|\[[^\r\n]*\]|[()]|(?<!\S)(?:1\/2-1\/2|1-0|0-1|\*)(?=\s|$)/gm;
  const games: string[] = [];
  let start = 0;
  let nesting = 0;
  for (const match of source.matchAll(tokens)) {
    const token = match[0];
    if (token === '(') nesting++;
    else if (token === ')') nesting--;
    else if (!nesting && /^(?:1\/2|1-0|0-1|\*)/.test(token)) {
      const end = match.index + token.length;
      games.push(source.slice(start, end).trim());
      start = end;
    }
  }
  const remaining = source.slice(start).replace(/^(?:\s|\{[^}]*\}|;[^\r\n]*|%[^\r\n]*)+/u, '').trim();
  if (remaining) games.push(remaining);
  return games.map((pgn, index) => {
    const board = new Chess();
    try {
      board.loadPgn(pgn);
      if (!board.history().length) throw new Error('Missing moves');
    } catch {
      throw new Error('Game ' + (index + 1) + ' contains no valid PGN moves. Check the file and try again.');
    }
    const h = board.getHeaders();
    return {
      white: player(h.White, h.WhiteElo), black: player(h.Black, h.BlackElo),
      result: h.Result || '*', timeControl: h.TimeControl || '', opening: h.Opening || '',
      date: (h.UTCDate || h.Date || '').replace(/\./g, '-').replace(/.*\?.*/, ''), pgn,
    };
  });
}
export function userSide(game: ImportedGame, username: string): 'w' | 'b' | undefined {
  const name = username.trim().toLowerCase();
  if (!name) return;
  const white = game.white.name.trim().toLowerCase() === name;
  const black = game.black.name.trim().toLowerCase() === name;
  return white === black ? undefined : white ? 'w' : 'b';
}
