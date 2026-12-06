import { parseInfo, type Line } from './uci';

export function createEngine(depth: number, multiPv: number, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const worker = new Worker('/engine/stockfish.js');
  let ready = false;
  let closed = false;
  let cancel: ((reason: unknown) => void) | undefined;

  function close(reason: unknown = new Error('Stockfish session closed')) {
    if (closed) return;
    closed = true;
    worker.terminate();
    signal?.removeEventListener('abort', abort);
    cancel?.(reason);
  }

  function abort() { close(signal?.reason); }
  signal?.addEventListener('abort', abort, { once: true });

  function search(fen: string) {
    return new Promise<{ lines: Line[] }>((resolve, reject) => {
      if (closed || cancel) return reject(new Error('Stockfish session is unavailable'));
      const lines = new Map<number, Line>();
      const timer = setTimeout(() => close(new Error('Stockfish timed out')), 120_000);
      cancel = reason => {
        clearTimeout(timer);
        cancel = undefined;
        reject(reason);
      };
      function go() {
        worker.postMessage('position fen ' + fen);
        worker.postMessage('go depth ' + depth);
      }
      worker.onerror = () => close(new Error('Stockfish could not start'));
      const blackToMove = fen.split(' ')[1] === 'b';
      worker.onmessage = ({ data }: MessageEvent<string>) => {
        if (data === 'uciok') {
          worker.postMessage('setoption name MultiPV value ' + multiPv);
          worker.postMessage('isready');
        } else if (data === 'readyok') {
          ready = true;
          go();
        } else if (data.startsWith('bestmove ')) {
          clearTimeout(timer);
          cancel = undefined;
          resolve({ lines: [...lines].sort(([a], [b]) => a - b).map(([, line]) => line) });
        } else {
          const parsed = parseInfo(data, blackToMove);
          if (parsed) lines.set(parsed.rank, parsed.line);
        }
      };
      if (ready) go();
      else worker.postMessage('uci');
    });
  }

  return { search, close };
}

export async function analyse(fen: string, { depth, multiPv, signal }: { depth: number; multiPv: number; signal?: AbortSignal }) {
  const engine = createEngine(depth, multiPv, signal);
  try { return await engine.search(fen); }
  finally { engine.close(); }
}
