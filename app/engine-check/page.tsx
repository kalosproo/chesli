'use client';
import { useState } from 'react';
import { analyse } from '../../lib/engine/worker';

export default function EngineCheck() {
  const [output, setOutput] = useState('');
  async function run() {
    setOutput('Analysing…');
    try {
      const result = await analyse('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', { depth: 12, multiPv: 2 });
      setOutput(JSON.stringify(result));
    } catch (error) {
      setOutput(String(error));
    }
  }
  return <main className="p-6"><button onClick={run}>Analyse start position</button><output className="block">{output}</output></main>;
}
