import { useState } from 'react';

export const boardThemes = {
  Slate: ['#e0e6e2', '#4d6561'],
  Classic: ['#decba5', '#63806c'],
  Walnut: ['#edd7b7', '#925f4d'],
} as const;

const toggles = {
  coordinates: 'Show Coordinates',
  lastMove: 'Highlight Last Move',
  legalMoves: 'Show Legal Moves',
  magnify: 'Magnify Pieces',
  showcase: 'Theme Showcase Animations',
  result: 'Game Result Board Animations',
} as const;
type Toggle = keyof typeof toggles;
type Preferences = Record<Toggle, boolean> & { theme: keyof typeof boardThemes };
const defaults: Preferences = { coordinates: true, lastMove: true, legalMoves: true, magnify: true, showcase: true, result: true, theme: 'Slate' };
const storageKey = 'chesli:board-preferences';

export function useBoardPreferences() {
  const [preferences, setPreferences] = useState<Preferences>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
      const next = { ...defaults };
      for (const key of Object.keys(toggles) as Toggle[]) {
        if (typeof stored?.[key] === 'boolean') next[key] = stored[key];
      }
      if (Object.hasOwn(boardThemes, stored?.theme)) next.theme = stored.theme;
      return next;
    } catch { return defaults; }
  });
  function update(next: Preferences) {
    setPreferences(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Settings still work for this page. */ }
  }
  return { preferences, update };
}

export function BoardPreferences({ preferences, update }: ReturnType<typeof useBoardPreferences>) {
  return <fieldset className="board-preferences">
    <legend className="sr-only">Board appearance and feedback</legend>
    <label className="board-pref-row">Board theme
      <select className="control" value={preferences.theme} onChange={event => update({ ...preferences, theme: event.target.value as Preferences['theme'] })}>
        {Object.keys(boardThemes).map(theme => <option key={theme}>{theme}</option>)}
      </select>
    </label>
    {(Object.keys(toggles) as Toggle[]).map(key => <label className="board-pref-row" key={key}>
      <span>{toggles[key]}</span>
      <input type="checkbox" role="switch" checked={preferences[key]} onChange={event => update({ ...preferences, [key]: event.target.checked })} />
    </label>)}
  </fieldset>;
}
