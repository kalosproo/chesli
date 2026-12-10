import { gameSpeeds, type GameSpeed } from '../lib/import/game-speed';

export function GameSpeedFilter({ value, change }: { value: string; change: (value: GameSpeed | '') => void }) {
  return <label className="flex flex-wrap items-center gap-2 text-sm">Game mode
    <select className="control" value={value} onChange={event => change(event.target.value as GameSpeed | '')}>
      <option value="">All modes</option>
      {gameSpeeds.map(speed => <option key={speed}>{speed}</option>)}
    </select>
  </label>;
}
