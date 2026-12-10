export const gameSpeeds = ['Bullet', 'Blitz', 'Rapid', 'Classical', 'Daily', 'Unknown'] as const;
export type GameSpeed = typeof gameSpeeds[number];

export function gameSpeed(game: { speed?: string; timeControl: string }): GameSpeed {
  const declared = game.speed?.toLowerCase();
  if (declared === 'ultrabullet' || declared === 'hyperbullet') return 'Bullet';
  if (declared === 'correspondence') return 'Daily';
  const known = gameSpeeds.find(speed => speed.toLowerCase() === declared);
  if (known && known !== 'Unknown') return known;
  const control = game.timeControl.trim();
  if (/^\d+\/\d+$/.test(control) && Number(control.split('/')[1]) >= 86400) return 'Daily';
  const match = /^(\d+)(?:\+(\d+))?$/.exec(control);
  if (!match) return 'Unknown';
  const seconds = Number(match[1]) + 40 * Number(match[2] ?? 0);
  if (!seconds) return 'Unknown';
  if (seconds < 180) return 'Bullet';
  if (seconds < 600) return 'Blitz';
  return seconds < 1800 ? 'Rapid' : 'Classical';
}
