import { useEffect, useRef, useState } from 'react';
import { loadBoardSettings, saveBoardSettings } from '../lib/store/cloud';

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

function normalize(stored?: Record<string, unknown>): Preferences {
  const next = { ...defaults };
  for (const key of Object.keys(toggles) as Toggle[]) {
    const value = stored?.[key];
    if (typeof value === 'boolean') next[key] = value;
  }
  const theme = stored?.theme;
  if (typeof theme === 'string' && Object.hasOwn(boardThemes, theme)) next.theme = theme as Preferences['theme'];
  return next;
}

function readLocal(key: string) {
  try {
    const stored = localStorage.getItem(key);
    return stored ? normalize(JSON.parse(stored)) : undefined;
  } catch { return undefined; }
}

function writeLocal(key: string, preferences: Preferences) {
  try { localStorage.setItem(key, JSON.stringify(preferences)); } catch { /* Storage may be blocked. */ }
}

type SyncStatus = 'loading' | 'saving' | 'saved' | 'load-error' | 'save-error';

export function useBoardPreferences(uid?: string) {
  const [guest, setGuest] = useState(() => readLocal(storageKey) ?? defaults);
  const [profile, setProfile] = useState<{ uid: string; preferences: Preferences; status: SyncStatus }>();
  const [attempt, setAttempt] = useState(0);
  const current = profile?.uid === uid ? profile : undefined;
  const key = storageKey + ':' + uid;
  const preferences = uid ? current?.preferences ?? guest : guest;
  const pending = useRef(new Map<string, Record<string, string | boolean>>());
  const writes = useRef(Promise.resolve());
  const status = uid ? current?.status ?? 'loading' : undefined;

  useEffect(() => {
    if (!uid) return;
    const account = uid;
    let active = true;
    async function load() {
      try {
        await writes.current;
        if (!active) return;
        const local = readLocal(storageKey);
        const data = await loadBoardSettings(account, local);
        if (!active) return;
        const queued = pending.current.get(account);
        const preferences = normalize({ ...data, ...queued });
        writeLocal(key, preferences);
        setProfile({ uid: account, preferences, status: queued ? 'save-error' : 'saved' });
      } catch {
        if (active) setProfile({ uid: account, preferences: readLocal(key) ?? readLocal(storageKey) ?? defaults, status: 'load-error' });
      }
    }
    void load();
    return () => { active = false; };
  }, [uid, key, attempt]);

  function flush(account: string) {
    writes.current = writes.current.then(async () => {
      const patch = pending.current.get(account);
      if (!patch) return;
      try {
        await saveBoardSettings(account, patch);
        if (pending.current.get(account) !== patch) return;
        pending.current.delete(account);
        setProfile(previous => previous?.uid === account ? { ...previous, status: 'saved' } : previous);
      } catch {
        if (pending.current.get(account) === patch) {
          setProfile(previous => previous?.uid === account ? { ...previous, status: 'save-error' } : previous);
        }
      }
    });
  }

  function update(next: Preferences) {
    if (!uid) {
      setGuest(next);
      writeLocal(storageKey, next);
      return;
    }
    if (status === 'loading' || status === 'load-error') return;
    const patch = { ...pending.current.get(uid) };
    for (const field of ['theme', ...Object.keys(toggles)] as (keyof Preferences)[]) {
      if (next[field] !== preferences[field]) patch[field] = next[field];
    }
    pending.current.set(uid, patch);
    writeLocal(key, next);
    setProfile({ uid, preferences: next, status: 'saving' });
    flush(uid);
  }

  function retry() {
    if (!uid) return;
    setProfile({ uid, preferences, status: status === 'load-error' ? 'loading' : 'saving' });
    if (status === 'load-error') setAttempt(value => value + 1);
    else flush(uid);
  }

  return { preferences, update, status, retry };
}

export function BoardPreferences({ preferences, update, status, retry }: ReturnType<typeof useBoardPreferences>) {
  const error = status === 'load-error' || status === 'save-error';
  const message = {
    loading: 'Loading profile settings…',
    saving: 'Saving to your profile…',
    saved: 'Synced to your Chesli profile',
    'load-error': 'Could not load profile settings.',
    'save-error': 'Could not sync these changes to your profile.',
  } as const;
  return <><fieldset className="board-preferences" disabled={status === 'loading' || status === 'load-error'}>
    <legend className="sr-only">Board appearance and feedback</legend>
    <label className="board-pref-row">Board theme
      <select aria-label="Board theme" className="control" value={preferences.theme} onChange={event => update({ ...preferences, theme: event.target.value as Preferences['theme'] })}>
        {Object.keys(boardThemes).map(theme => <option key={theme}>{theme}</option>)}
      </select>
    </label>
    {(Object.keys(toggles) as Toggle[]).map(key => <label className="board-pref-row" key={key}>
      <span>{toggles[key]}</span>
      <input type="checkbox" role="switch" checked={preferences[key]} onChange={event => update({ ...preferences, [key]: event.target.checked })} />
    </label>)}
  </fieldset>
  <p role="status" className="text-sm text-[var(--muted)]">{status ? message[status] : 'Saved on this device. Sign in to sync.'}</p>
  {error && <button type="button" className="control" onClick={retry}>Retry sync</button>}</>;
}
