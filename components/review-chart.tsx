import type { Analysis } from './review-summary';
import { expectedPoints, type Score } from '../lib/review/math';
import { gradeColors } from './move-grade-badge';

const evaluationY = (score: Score) => 8 + (1 - expectedPoints(score, 'w')) * 84;

export function AnalysisChart({ scores, total, status }: { scores: Score[]; total: number; status: string }) {
  const points = scores.map((score, index) => [index / Math.max(total - 1, 1) * 360, evaluationY(score)]);
  const latest = points.at(-1);
  const trace = points.map(point => point.join(',')).join(' ');
  return <section className="panel review-enter grid gap-3 p-4 sm:p-6" aria-label="Live game analysis">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="font-semibold">Live evaluation</h2>
      <p role="status" className="text-sm text-[var(--muted)]">{status}</p>
    </div>
    <div className="analysis-plot">
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 360 100" preserveAspectRatio="none"
        role="img" aria-label="Stockfish evaluation over the course of the game">
        <path d="M0 25H360 M0 75H360 M90 0V100 M180 0V100 M270 0V100" className="analysis-grid" />
        <path d="M0 50H360" className="analysis-midline" />
        {latest && <>
          <polygon points={'0,50 ' + trace + ' ' + latest[0] + ',50'} className="analysis-fill" />
          <polyline points={trace} className="analysis-trace" />
          <path d={'M' + latest[0] + ' 0V100'} className="analysis-cursor" />
        </>}
      </svg>
      {latest && <span aria-hidden="true" className="analysis-point"
        style={{ left: latest[0] / 360 * 100 + '%', top: latest[1] + '%' }} />}
    </div>
    <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs text-[var(--muted)]">
      <span>Start of game</span><span>White advantage ↑ · Black advantage ↓</span><span>End of game</span>
    </div>
    <div className="sr-only" role="progressbar" aria-label="Analysis progress" aria-valuemin={0} aria-valuemax={100}
      aria-valuenow={total ? Math.floor(scores.length / total * 100) : undefined} />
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
        const rect = event.currentTarget.getBoundingClientRect();
        jump(Math.round((event.clientX - rect.left) / rect.width * last));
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
