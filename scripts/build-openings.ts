import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Chess } from 'chess.js';
import { epd } from '../lib/review/classify';

async function main() {
  const input = process.argv[2];
  if (!input) throw new Error('Pass the directory containing the chess-openings TSV files.');
  const openingBook: Record<string, { eco: string; name: string }> = {};
  for (const file of (await readdir(input)).filter(file => /^[a-e]\.tsv$/.test(file)).sort()) {
    const lines = (await readFile(join(input, file), 'utf8')).trim().split(/\r?\n/).slice(1);
    for (const line of lines) {
      const [eco, name, pgn] = line.split('\t');
      if (!pgn) continue;
      const board = new Chess();
      board.loadPgn(pgn);
      openingBook[epd(board.fen())] ??= { eco, name };
    }
  }
  if (!Object.keys(openingBook).length) throw new Error('No openings found in a.tsv through e.tsv.');
  await mkdir('public', { recursive: true });
  await writeFile('public/openings.json', JSON.stringify(openingBook) + '\n');
  console.log('Exported ' + Object.keys(openingBook).length + ' opening positions.');
}

void main();
