import type { Classification } from '../lib/review/classify';

export const gradeColors: Record<Classification, string> = {
  Brilliant: '#21a68e', Great: '#507fa8', Best: '#659e38', Excellent: '#659e38', Good: '#7e9e57',
  Book: '#a67550', Inaccuracy: '#a87707', Mistake: '#b96727', Miss: '#c75249', Blunder: '#d44131',
  Forced: '#6852bd',
};

const glyphs = {
  Brilliant: '!!', Great: '!', Inaccuracy: '?!', Mistake: '?', Blunder: '??',
} as const;

export function MoveGradeBadge({ grade }: { grade: Classification }) {
  return <span aria-hidden="true" data-grade={grade} className="inline-grid size-6 shrink-0 select-none place-items-center rounded-full text-[.8rem] leading-none font-extrabold text-white"
    style={{ background: grade === 'Forced' ? 'linear-gradient(135deg, #7954ca, #3355a5)' : gradeColors[grade] }}>
    {grade in glyphs ? glyphs[grade as keyof typeof glyphs] :
      <svg viewBox="0 0 20 20" className="size-[72%]" fill="currentColor">
        {grade === 'Forced' && <path d="M3 10h12m-5-5 5 5-5 5m7-10v10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />}
        {grade === 'Best' && <path d="m10 1.6 2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z" />}
        {grade === 'Excellent' && <path d="M2 8h3v9H2zM7 8l3-6c2-.7 2.7 1.2 2.3 2.8L12 7h4.2c1 0 1.7.9 1.5 1.9l-1.3 6.5c-.2 1-1 1.6-2 1.6H7z" />}
        {grade === 'Good' && <path d="m3.5 10 4 4L16.5 5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}
        {grade === 'Book' && <path d="M2 4c3-1 5-.5 7 1v12c-2-1.5-4-2-7-1zm16 0c-3-1-5-.5-7 1v12c2-1.5 4-2 7-1z" />}
        {grade === 'Miss' && <path d="m5 5 10 10M15 5 5 15" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />}
      </svg>}
  </span>;
}
