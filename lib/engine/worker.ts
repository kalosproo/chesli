import { parseInfo, type Line } from './uci';

export function analyse(fen: string, { depth, multiPv, signal }: { depth: number; multiPv: number; signal?: AbortSignal }) {
  return new Promise<{ lines: Line[] }>((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const worker = new Worker('/engine/stockfish.js');
    const lines = new Map<number, Line>();
    const timer = setTimeout(() => fail(new Error('Stockfish timed out')), 120_000);
    const abort = () => fail(signal?.reason);
    function close() {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      worker.terminate();
    }
    function fail(error: unknown) {
      close();
      reject(error);
    }
    signal?.addEventListener('abort', abort, { once: true });
    worker.onerror = () => fail(new Error('Stockfish could not start'));
    worker.onmessage = ({ data }: MessageEvent<string>) => {
      if (data === 'uciok') {
        worker.postMessage('setoption name MultiPV value ' + multiPv);
        worker.postMessage('isready');
      } else if (data === 'readyok') {
        worker.postMessage('position fen ' + fen);
        worker.postMessage('go depth ' + depth);
      } else if (data.startsWith('bestmove ')) {
        close();
        resolve({ lines: [...lines].sort(([a], [b]) => a - b).map(([, line]) => line) });
      } else {
        const parsed = parseInfo(data, fen.split(' ')[1] === 'b');
        if (parsed) lines.set(parsed.rank, parsed.line);
      }
    };
    worker.postMessage('uci');
  });
}
