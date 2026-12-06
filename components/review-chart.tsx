import { useId, useState } from 'react';
import type { Analysis } from './review-summary';
import { expectedPoints, type Score } from '../lib/review/math';
import { gradeColors } from './move-grade-badge';

const evaluationY = (score: Score) => 8 + (1 - expectedPoints(score, 'w')) * 84;

type AnalysisChartProps =
  | { scores: Score[]; total: number; status: string; data?: never; jump?: never }
  | { data: Analysis; jump: (ply: number) => void; scores?: never; total?: never; status?: never };

function positionAt(clientX: number, rect: DOMRect, last: number) {
  return Math.min(last, Math.max(0, Math.round((clientX - rect.left) / rect.width * last)));
}

export function AnalysisChart(props: AnalysisChartProps) {
  const { data, jump, status } = props;
  const scores = data ? data.positions.map(position => position.score) : props.scores;
  const total = data ? scores.length : props.total;
  const [selected, setSelected] = useState(0);
  const [hovered, setHovered] = useState<number>();
  const hint = useId();
  const last = Math.max(total - 1, 0);
  const points = scores.map((score, index) => [index / Math.max(total - 1, 1) * 360, evaluationY(score)]);
  const active = data ? Math.min(hovered ?? selected, last) : scores.length - 1;
  const marker = points[active];
  const end = points.at(-1);
  const move = data?.review.moves[active - 1];
  const trace = points.map(point => point.join(',')).join(' ');
  return <section className="panel review-enter mb-5 grid gap-3 p-4 sm:p-6" aria-label={data ? 'Game evaluation' : 'Live game analysis'}>
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="font-semibold">{data ? 'Game evaluation' : 'Live evaluation'}</h2>
      {data ? <p id={hint} className="text-sm text-[var(--muted)]">Tap the graph to jump to a move</p> :
        <p role="status" className="text-sm text-[var(--muted)]">{status}</p>}
    </div>
    <div className="analysis-plot">
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 360 100" preserveAspectRatio="none"
        role="img" aria-label="Stockfish evaluation over the course of the game">
        <path d="M0 25H360 M0 75H360 M90 0V100 M180 0V100 M270 0V100" className="analysis-grid" />
        <path d="M0 50H360" className="analysis-midline" />
        {end && <>
          <polygon points={'0,50 ' + trace + ' ' + end[0] + ',50'} className="analysis-fill" />
          <polyline points={trace} className="analysis-trace" />
        </>}
        {data?.review.keys.map(ply => <circle key={ply} cx={points[ply][0]} cy={points[ply][1]} r="2.5"
          fill={gradeColors[data.review.moves[ply - 1].classification]} />)}
        {marker && <path d={'M' + marker[0] + ' 0V100'} className="analysis-cursor" />}
      </svg>
      {marker && <span aria-hidden="true" className="analysis-point"
        style={{ left: marker[0] / 360 * 100 + '%', top: marker[1] + '%' }} />}
      {jump && <button type="button" className="analysis-jump absolute inset-0 w-full cursor-crosshair"
        aria-label="Open selected position on the board" aria-describedby={hint}
        onClick={event => jump(event.detail === 0 ? Math.min(selected, last) : positionAt(event.clientX, event.currentTarget.getBoundingClientRect(), last))}
        onPointerMove={event => { if (event.pointerType === 'mouse') setHovered(positionAt(event.clientX, event.currentTarget.getBoundingClientRect(), last)); }}
        onPointerLeave={() => setHovered(undefined)} />}
    </div>
    <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs text-[var(--muted)]">
      <span>Start of game</span><span>White advantage ↑ · Black advantage ↓</span><span>End of game</span>
    </div>
    {data ? <div className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 border-t border-[var(--line)] pt-3">
      <span className="font-semibold">{move ? move.move.san + ' · ' + move.classification : 'Starting position'}</span>
      <span className="text-right text-sm text-[var(--muted)]">White {Math.round(expectedPoints(scores[active], 'w') * 100)}%</span>
      <input className="review-scrubber col-span-2" type="range" min={0} max={last} value={Math.min(selected, last)}
        aria-label="Preview a position" aria-valuetext={selected > 0 ? (data.review.moves[Math.min(selected, last) - 1]?.move.san ?? 'Starting position') : 'Starting position'}
        onChange={event => { setHovered(undefined); setSelected(Number(event.target.value)); }} />
    </div> : <div className="sr-only" role="progressbar" aria-label="Analysis progress" aria-valuemin={0} aria-valuemax={100}
      aria-valuenow={total ? Math.floor(scores.length / total * 100) : undefined} />}
  </section>;
}

export function ReviewChart({ data, ply, jump }: {
  data: Analysis; ply: number; jump: (ply: number) => void;
}) {
  const last = data.positions.length - 1;
  const x = (index: number) => index / Math.max(last, 1) * 360;
  const y = data.positions.map(position => evaluationY(position.score));
  const points = y.map((value, index) => x(index) + ',' + value).join(' ');
  return <div className="desk-chart">
    <div className="flex items-center justify-between gap-2"><h3>Game evaluation</h3><span>Move {Math.ceil(ply / 2)}</span></div>
    <button type="button" aria-label="Jump to a position on the evaluation chart" className="desk-chart-plot"
      onClick={event => {
        if (event.detail === 0) { jump(data.review.keys.find(index => index > ply) ?? 0); return; }
        jump(positionAt(event.clientX, event.currentTarget.getBoundingClientRect(), last));
      }}>
      <svg aria-hidden="true" className="block h-full w-full" viewBox="0 0 360 100" preserveAspectRatio="none">
        <path d="M0 50H360" stroke="#82948a" strokeDasharray="4 5" />
        <polygon points={'0,50 ' + points + ' 360,50'} fill="#aebcb4" opacity=".24" />
        <polyline points={points} fill="none" stroke="#e9eee8" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        {data.review.keys.map(index => <circle key={index} cx={x(index)} cy={y[index]} r="3"
          fill={gradeColors[data.review.moves[index - 1].classification]} />)}
        <path d={'M' + x(ply) + ' 0V100'} stroke="#e9c589" vectorEffect="non-scaling-stroke" />
        <circle cx={x(ply)} cy={y[ply]} r="4" fill="#e9c589" stroke="#24322e" />
      </svg>
    </button>
    <input className="review-scrubber" type="range" min="0" max={last} value={ply}
      aria-label="Review timeline" aria-valuetext={ply === 0 ? 'Starting position' : 'Ply ' + ply + ' of ' + last}
      onChange={event => jump(Number(event.target.value))} />
  </div>;
}
