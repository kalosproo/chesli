import Link from 'next/link';
import { appName } from '../../lib/brand';

export default function Credits() {
  return <main className="mx-auto max-w-3xl px-4 py-8">
    <Link className="underline" href="/">{appName}</Link>
    <h1 className="my-5 text-3xl font-semibold">Credits</h1>
    <ul className="grid gap-4">
      <li><a className="underline" href="https://github.com/official-stockfish/Stockfish">Stockfish</a> by the Stockfish developers. GPL-3.0.</li>
      <li><a className="underline" href="https://github.com/nmrugg/stockfish.js/tree/v19.0.1">Stockfish.js</a> by Nathan Rugg and contributors. The shipped browser build is version 19.0.1, lite and single-threaded. GPL-3.0.</li>
      <li><a className="underline" href="https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces/Standard_transparent">Chess pieces by Colin M. L. Burnett (Cburnett)</a>, distributed as the Wikipedia raster set through
        {' '}<a className="underline" href="https://github.com/oakmac/chessboardjs/tree/master/website/img/chesspieces/wikipedia">chessboard.js</a>.
        {' '}<a className="underline" href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.</li>
      <li><a className="underline" href="https://github.com/lichess-org/chess-openings">Chess opening data</a> by the chess-openings contributors. CC0.</li>
    </ul>
  </main>;
}
