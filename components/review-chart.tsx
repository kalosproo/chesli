import type { Analysis } from './review-summary';
import { expectedPoints } from '../lib/review/math';
import { gradeColors } from './move-grade-badge';

export function ReviewChart({ data, ply, jump }: {
  data: Analysis; ply: number; jump: (ply: number) => void;
}) {
  const last = data.positions.length - 1;
  const x = (index: number) => index / Math.max(last, 1) * 360;
  const y = data.positions.map(position => 8 + (1 - expectedPoints(position.score, 'w')) * 84);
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
