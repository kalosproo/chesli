export const gameSpeeds = ['Bullet', 'Blitz', 'Rapid', 'Classical', 'Daily', 'Unknown'] as const;
export type GameSpeed = typeof gameSpeeds[number];

const durationNumber = new Intl.NumberFormat('en', { maximumFractionDigits: 2 });

export function formatTimeControl(value: string) {
  return value.trim().split(':').map(stage => {
    const match = /^(?:(\d+)\/)?(\d+)(?:\+(\d+))?$/.exec(stage);
    if (!match) return '';
    const [, moves, base, increment] = match;
    const seconds = Number(base);
    const days = seconds / 86400;
    const minutes = durationNumber.format(seconds / 60);
    if (moves === '1' && days >= 1 && !Number(increment)) return durationNumber.format(days) + (days === 1 ? ' day' : ' days');
    if (!moves && Number(increment) > 0) return minutes + ' + ' + Number(increment);
    const duration = moves && days >= 1 ? durationNumber.format(days) + (days === 1 ? ' day' : ' days') :
      minutes + ' min';
    const limit = moves ? ' / ' + moves + (moves === '1' ? ' move' : ' moves') : '';
    return duration + limit + (Number(increment) > 0 ? ' + ' + Number(increment) + ' sec/move' : '');
  }).filter(Boolean).join(' + ');
}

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
