const dayMs = 86_400_000;
const origin = Date.UTC(2026, 11, 6) / dayMs;

const positions = [
  '1Q6/4P3/8/8/1p3K1k/8/8/8 w - - 0 1',
  '8/6P1/4p3/8/2k1r3/K7/p7/8 b - - 0 1',
  '8/3p4/3B4/3p3p/k7/8/1Q6/3K4 w - - 0 1',
  '8/8/4p1R1/p7/7K/8/3Q4/k7 w - - 0 1',
  '8/3p2P1/8/4p2b/8/6rk/8/7K b - - 0 1',
  '8/6p1/4Q3/3N4/8/5pPK/8/6k1 w - - 0 1',
  '8/5R2/8/4p2k/7p/8/6R1/2K5 w - - 0 1',
  '5R2/3P4/8/1p6/7q/K1pk4/8/8 b - - 0 1',
  '8/p2BK3/8/8/6P1/7k/1n3Q2/8 w - - 0 1',
  '8/8/5R2/3K4/1p5p/6p1/4Q3/1k6 w - - 0 1',
  '8/8/1q6/8/P7/2p2P2/8/2K1k1n1 b - - 0 1',
  '8/P7/8/8/2p5/R6K/8/7k w - - 0 1',
  '8/8/8/2pp4/5R2/5K2/1B3B2/7k w - - 0 1',
  '5q2/k1P5/7b/8/8/7p/7P/7K b - - 0 1',
  '3R4/8/2K5/5p2/1P6/8/Q7/5k2 w - - 0 1',
  '8/k1K1pp1n/8/8/b7/2Q5/3R4/8 w - - 0 1',
  '8/6q1/5P1p/7P/5p2/8/2k4K/7B b - - 0 1',
  'k7/p2R4/8/2b5/6n1/8/2K5/4Q3 w - - 0 1',
];
const dayNumber = (day: string) => Date.parse(day + 'T00:00:00Z') / dayMs;

export function utcDay(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function offsetDay(day: string, offset: number) {
  return utcDay(new Date((dayNumber(day) + offset) * dayMs));
}

export function dailyPosition(day: string) {
  const index = dayNumber(day) - origin;
  return positions[((index % positions.length) + positions.length) % positions.length];
}

export function dailyStreak(days: readonly string[], today: string) {
  const currentDay = dayNumber(today);
  const completed = [...new Set(days.map(dayNumber).filter(day => Number.isFinite(day) && day <= currentDay))].sort((a, b) => a - b);
  let run = 0;
  let best = 0;
  let last = -Infinity;
  for (const day of completed) {
    run = day === last + 1 ? run + 1 : 1;
    best = Math.max(best, run);
    last = day;
  }
  return { current: currentDay - last <= 1 ? run : 0, best };
}
