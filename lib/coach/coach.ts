import { Chess, type Color, type Move, type Square } from 'chess.js';
import { material, type Classification } from '../review/classify';
import type { Position } from '../review/review-game';

const names = { p: 'pawn', r: 'rook', n: 'knight', b: 'bishop', q: 'queen', k: 'king' };
export function opposite(color: Color): Color { return color === 'w' ? 'b' : 'w'; }
export function playUci(board: Chess, uci: string) {
  return board.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
}
export function sanLine(fen: string, pv: string[], limit = 3) {
  const board = new Chess(fen);
  const san: string[] = [];
  for (const uci of pv.slice(0, limit)) {
    try { san.push(playUci(board, uci).san); }
    catch { break; }
  }
  return san;
}

export function hangingPiece(move: Move) {
  const board = new Chess(move.after);
  const previous = new Chess(move.before);
  return board.board().flat().filter(piece => piece?.color === move.color && piece.type !== 'k').find(piece => {
    if (!piece) return false;
    const value = material[piece.type];
    function vulnerable(position: Chess, square: Square) {
      const attackers = position.attackers(square, opposite(move.color));
      return attackers.length > 0 && (!position.attackers(square, move.color).length ||
        attackers.some(from => {
          const attacker = position.get(from);
          return attacker && attacker.type !== 'k' && material[attacker.type] < value;
        }));
    }
    return vulnerable(board, piece.square) && (piece.square === move.to || !vulnerable(previous, piece.square));
  });
}
export function missedCapture(move: Move, best: Move) {
  if (!best.captured || move.lan === best.lan || (move.captured && material[move.captured] >= material[best.captured])) return false;
  const board = new Chess(best.after);
  return !board.attackers(best.to, opposite(best.color)).length || material[best.captured] > material[best.piece];
}
export function fork(best: Move) {
  const board = new Chess(best.after);
  return board.board().flat().filter(piece => piece && piece.color !== best.color &&
    (piece.type === 'k' || material[piece.type] > material[best.piece]) &&
    board.attackers(piece.square, best.color).includes(best.to)).length >= 2;
}
export function mateFor(position: Position, color: Color) {
  const mate = position.score.mate;
  return mate !== undefined && (color === 'w' ? mate > 0 : mate < 0) ? Math.abs(mate) : undefined;
}

export function coach(move: Move, classification: Classification, before: Position, after: Position, side: Color) {
  const own = move.color === side;
  const subject = own ? 'You' : 'Your opponent';
  const possessive = own ? 'your' : 'your opponent’s';
  const pv = before.lines[0]?.pv ?? [];
  const san = sanLine(move.before, pv);
  const best = pv[0] ? playUci(new Chess(move.before), pv[0]) : undefined;
  const mate = mateFor(before, move.color);
  const allowed = mateFor(after, opposite(move.color));
  const hanging = hangingPiece(move);
  const alternative = san[0] && best?.lan !== move.lan ? ' Best was ' + san[0] + '.' : '';
  if (mate && !mateFor(after, move.color)) {
    const continuation = sanLine(move.before, pv, Math.min(mate * 2 - 1, 9)).join(' ');
    return subject + ' missed mate in ' + mate + (continuation ? ': ' + continuation : '') + '.';
  }
  if (allowed) return subject + ' allowed mate in ' + allowed + '.' + alternative;
  if (hanging) return 'This leaves ' + possessive + ' ' + names[hanging.type] + ' on ' + hanging.square + ' exposed.' + alternative;
  if (best && missedCapture(move, best)) return subject + ' could have won a ' + names[best.captured!] + ' with ' + best.san + '.';
  if (best && fork(best)) return best.san + ' forks two targets.' + alternative;
  const punctuation = classification === 'Brilliant' || classification === 'Great' ? '!' : '.';
  return (own ? 'Your move' : 'Your opponent’s move') + ' is classified as ' + classification.toLowerCase() + punctuation +
    (san.length ? ' Best was ' + san[0] + '.' : '');
}
