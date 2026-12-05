import { readFileSync } from 'node:fs';
import { afterEach, expect, test, vi } from 'vitest';
import archive from './fixtures/chesscom.json';
import { parsePgn, userSide } from '../lib/import/pgn';
import { importResponse } from '../lib/import/upstream';

const lichess = readFileSync(new URL('./fixtures/lichess.ndjson', import.meta.url), 'utf8');
const request = (user: string) => new Request('http://localhost/?user=' + user);
afterEach(() => vi.unstubAllGlobals());

test('imports several PGNs and ignores result markers in comments and variations', () => {
  const games = parsePgn('[White "Ada"]\n\n1. e4 { 0-1 } (1. d4) e5 1-0\n\n[Black "Lin"]\n\n1. d4 d5 0-1');
  expect(games.map(game => game.result)).toEqual(['1-0', '0-1']);
  expect(userSide(games[1], 'lin')).toBe('b');
  expect(userSide(games[0], ' ADA ')).toBe('w');
  expect(userSide(games[0], '')).toBeUndefined();
  expect(userSide(games[0], 'someone else')).toBeUndefined();
  expect(() => parsePgn('1. Nope')).toThrow();
});
test('normalizes Chess.com monthly archives', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(Response.json({ archives: ['https://api.chess.com/pub/player/ada/games/2024/01'] }))
    .mockResolvedValueOnce(Response.json(archive));
  vi.stubGlobal('fetch', fetch);
  const response = await importResponse(request('Ada'), 'chesscom');
  expect(response.status).toBe(200);
  expect((await response.json()).games[0]).toMatchObject({ white: { name: 'Ada', rating: 1400 }, result: '1-0', date: '2024-01-01', timeControl: '300+3' });
});
test('normalizes Lichess NDJSON and handles upstream errors', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(new Response(lichess))
    .mockResolvedValueOnce(new Response('', { status: 429 }))
    .mockResolvedValueOnce(new Response('', { status: 404 }))
    .mockResolvedValueOnce(new Response(''));
  vi.stubGlobal('fetch', fetch);
  const response = await importResponse(request('Lin'), 'lichess');
  expect((await response.json()).games[0]).toMatchObject({ black: { name: 'Lin', rating: 1390 }, opening: 'Queen’s Pawn Game', timeControl: '180+2' });
  expect((await importResponse(request('Lin'), 'lichess')).status).toBe(429);
  expect((await importResponse(request('Lin'), 'lichess')).status).toBe(404);
  expect((await importResponse(request('Lin'), 'lichess')).status).toBe(404);
  expect((await importResponse(request('!'), 'lichess')).status).toBe(400);
  expect(fetch).toHaveBeenCalledTimes(4);
});
