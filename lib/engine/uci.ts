export type Line = ({ cp: number; mate?: never } | { mate: number; cp?: never }) & { pv: string[] };
export function parseInfo(message: string, blackToMove: boolean) {
  if (!message.startsWith('info ') || /\b(?:upperbound|lowerbound)\b/.test(message)) return;
  const score = /\bscore (cp|mate) (-?\d+)\b/.exec(message);
  const pv = /\bpv (.+)$/.exec(message);
  if (!score || !pv) return;
  const value = Number(score[2]) * (blackToMove ? -1 : 1);
  const moves = pv[1].trim().split(/\s+/);
  const line: Line = score[1] === 'cp' ? { cp: value, pv: moves } : { mate: value, pv: moves };
  return { rank: Number(/\bmultipv (\d+)/.exec(message)?.[1] ?? 1), line };
}
