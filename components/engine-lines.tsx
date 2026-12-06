import { useEffect, useState } from 'react';
import type { Move } from 'chess.js';
import { evaluate } from '../lib/review/analyse-game';
import type { Line } from '../lib/engine/uci';
import { formatEvaluation, replayLine } from '../lib/review/engine-lines';

export type LinePreview = { line: Line; moves: Move[]; step: number };

export function EngineLines({ fen, depth, initial, selected, onPreview }: {
  fen: string; depth: number; initial: Line[]; selected?: Line;
  onPreview: (preview: LinePreview) => void;
}) {
  const key = depth + ':' + fen;
  const [results, setResults] = useState<Record<string, Line[]>>({});
  const [failed, setFailed] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const resolved = results[key];
  useEffect(() => {
    if (resolved || !initial.length) return;
    const abort = new AbortController();
    void evaluate(fen, depth, 3, abort.signal).then(({ lines }) => {
      if (!abort.signal.aborted) setResults(previous => ({ ...previous, [key]: lines }));
    }).catch(() => {
      if (!abort.signal.aborted) setFailed(key);
    });
    return () => abort.abort();
  }, [attempt, depth, fen, initial, key, resolved]);
  const lines = resolved ?? initial;
  return <section className="desk-engine-lines" aria-label="Stockfish lines">
    <header className="flex flex-wrap items-baseline justify-between gap-2">
      <h3 className="font-semibold">Top Stockfish lines</h3><span className="text-xs text-[var(--muted)]">Scores from White’s side</span>
    </header>
    {lines.length ? <ol className="grid gap-1.5">{lines.slice(0, 3).map((line, index) => {
      const moves = replayLine(fen, line);
      if (!moves.length) return null;
      return <li key={line.pv[0]}><button type="button" className="desk-engine-line"
        aria-pressed={selected?.pv[0] === line.pv[0]} aria-label={'Preview line ' + (index + 1) + ': ' + moves[0].san + ', evaluation ' + formatEvaluation(line)}
        onClick={() => onPreview({ line, moves, step: 1 })}>
        <span className="desk-engine-score">{formatEvaluation(line)}</span>
        <span className="desk-line-notation"><strong>{moves[0].san}</strong> {moves.slice(1).map(move => move.san).join(' ')}</span>
      </button></li>;
    })}</ol> : <p className="text-sm text-[var(--muted)]">No playable engine lines for this position.</p>}
    {!resolved && initial.length > 0 && (failed === key ? <div className="text-sm">
      <span className="text-[var(--muted)]">Couldn’t load more lines. </span>
      <button className="underline" onClick={() => { setFailed(undefined); setAttempt(value => value + 1); }}>Retry</button>
    </div> : <p role="status" className="text-xs text-[var(--muted)]">Finding up to three lines…</p>)}
  </section>;
}
