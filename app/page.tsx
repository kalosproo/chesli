'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { formatTimeControl, gameSpeed, type GameSpeed } from '../lib/import/game-speed';
import { GameSpeedFilter } from '../components/game-speed-filter';
import { useRouter } from 'next/navigation';
import { Chess } from 'chess.js';
import { parsePgn, userSide, type ImportedGame } from '../lib/import/pgn';
import { useAccount } from '../components/use-account';
import { loadImportDefaults, saveImportDefaults, type ImportDefaults } from '../lib/store/cloud';

const sources = { pgn: 'PGN', chesscom: 'Chess.com', lichess: 'Lichess' } as const;
const displayBoard = new Chess();
for (const move of ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6']) displayBoard.move(move);
const previewSquares = displayBoard.board().flat();
type Source = keyof typeof sources;
const importReturnKey = 'chesli:import-return';
type ImportReturn = {
  source: Source;
  pgn: string;
  usernameOverride?: string;
  games: ImportedGame[];
  sides: Record<number, 'w' | 'b'>;
  importedUser: string;
  mode?: GameSpeed | '';
  timing?: string;
  scroll: number;
  index: number;
};

function clearImportReturn() {
  try { sessionStorage.removeItem(importReturnKey); } catch { /* Storage may be unavailable. */ }
}

export default function Home() {
  const router = useRouter();
  const [source, setSource] = useState<Source>('pgn');
  const [pgn, setPgn] = useState('');
  const [usernameOverride, setUsernameOverride] = useState<string>();
  const [profile, setProfile] = useState<{ uid: string; defaults: ImportDefaults }>();
  const [usernameAttempt, setUsernameAttempt] = useState(0);
  const [usernameFailure, setUsernameFailure] = useState<{ uid: string; attempt: number }>();
  const [profileStatus, setProfileStatus] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const account = useAccount();
  const uid = account.user?.uid;
  const defaults = profile?.uid === uid ? profile?.defaults : undefined;
  const usernameFailed = Boolean(uid && usernameFailure?.uid === uid && usernameFailure.attempt === usernameAttempt && !defaults);
  const loadingUsername = source !== 'pgn' && (account.user === undefined || Boolean(uid && !defaults && !usernameFailed));
  const username = source === 'pgn' ? '' : usernameOverride ?? defaults?.[source] ?? '';
  useEffect(() => {
    if (!uid) return;
    let active = true;
    void loadImportDefaults(uid).then(defaults => {
      if (active) setProfile({ uid, defaults });
    }).catch(() => {
      if (active) setUsernameFailure({ uid, attempt: usernameAttempt });
    });
    return () => { active = false; };
  }, [uid, usernameAttempt]);

  async function saveUsername() {
    if (!uid || !defaults || source === 'pgn') return;
    const name = username.trim();
    if (name && !/^[A-Za-z0-9_-]{2,30}$/.test(name)) {
      setProfileStatus('Enter a valid username before saving.');
      return;
    }
    setSavingProfile(true);
    setProfileStatus('');
    const updated = { ...defaults, [source]: name };
    try {
      await saveImportDefaults(uid, updated);
      setProfile({ uid, defaults: updated });
      setProfileStatus(name ? 'Default username saved.' : 'Default username cleared.');
    } catch {
      setProfileStatus('Could not save this username. Try again.');
    } finally { setSavingProfile(false); }
  }
  const [games, setGames] = useState<ImportedGame[]>();
  const [mode, setMode] = useState<GameSpeed | ''>('');
  const [timing, setTiming] = useState('');
  const modeGames = (games ?? []).map((game, index) => ({
    game, index, speed: gameSpeed(game), control: game.timeControl.trim().replace(/\+0+(?=:|$)/g, ''),
  })).filter(item => !mode || item.speed === mode);
  const timeOptions = [...new Set(modeGames.map(item => item.control))]
    .map(control => ({ control, label: formatTimeControl(control) }))
    .filter(item => item.label)
    .sort((a, b) => a.label.localeCompare(b.label, 'en', { numeric: true }));
  const visibleGames = timing ? modeGames.filter(item => item.control === timing) : modeGames;
  const resultsHeading = useRef<HTMLHeadingElement>(null);
  const resultsPanel = useRef<HTMLElement>(null);
  const returnPosition = useRef<Pick<ImportReturn, 'scroll' | 'index'>>(null);
  const [sides, setSides] = useState<Record<number, 'w' | 'b'>>({});
  const [importedUser, setImportedUser] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        const entry = sessionStorage.getItem(importReturnKey);
        if (!entry) return;
        const saved: ImportReturn = JSON.parse(entry);
        returnPosition.current = { scroll: saved.scroll, index: saved.index };
        setSource(saved.source);
        setPgn(saved.pgn);
        setUsernameOverride(saved.usernameOverride);
        setSides(saved.sides);
        setImportedUser(saved.importedUser);
        setMode(saved.mode ?? '');
        setTiming(saved.timing ?? '');
        setGames(saved.games);
      } catch { clearImportReturn(); }
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!games || loadingUsername) return;
    const saved = returnPosition.current;
    if (saved) {
      returnPosition.current = null;
      resultsPanel.current?.querySelector<HTMLButtonElement>('[data-review-index="' + saved.index + '"]')
        ?.focus({ preventScroll: true });
      window.scrollTo({ top: saved.scroll, behavior: 'instant' });
      return;
    }
    const heading = resultsHeading.current;
    if (!heading) return;
    heading.focus({ preventScroll: true });
    const firstResult = resultsPanel.current?.querySelector('li') ?? resultsPanel.current ?? heading;
    const belowFold = firstResult.getBoundingClientRect().bottom > window.innerHeight;
    heading.scrollIntoView({ block: belowFold ? 'start' : 'nearest' });
  }, [games, loadingUsername]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loadingUsername) return;
    clearImportReturn();
    setBusy(true);
    setError('');
    setGames(undefined);
    setMode('');
    setTiming('');
    setSides({});
    try {
      if (source === 'pgn') {
        setGames(parsePgn(pgn));
        setImportedUser('');
      } else {
        const response = await fetch('/api/import/' + source + '?user=' + encodeURIComponent(username.trim()));
        const data: { games: ImportedGame[]; error?: string } = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not import games. Try again.');
        setGames(data.games);
        setImportedUser(username.trim());
      }
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not import games. Try again.');
    } finally {
      setBusy(false);
    }
  }
  function review(game: ImportedGame, side: 'w' | 'b', index: number) {
    const id = crypto.randomUUID();
    try {
      sessionStorage.setItem('afterboard:import:' + id, JSON.stringify({ game, side }));
    } catch {
      setError('Could not open the review. Check that browser storage is enabled.');
      return;
    }
    if (games) {
      const saved: ImportReturn = { source, pgn, usernameOverride, games, sides, importedUser, mode, timing, index, scroll: window.scrollY };
      try { sessionStorage.setItem(importReturnKey, JSON.stringify(saved)); }
      catch { clearImportReturn(); }
    }
    router.push('/review/' + id);
  }
  return <main className={games ? 'home-shell home-shell-results' : 'home-shell'}>
    <div className={games ? 'landing-grid import-results-grid' : 'landing-grid'}>
      {!games && <section aria-labelledby="home-title">
        <h1 id="home-title" className="hero-title">See the move <em>you missed.</em></h1>
        <p className="hero-copy">Review your chess games with Stockfish in your browser. Spot the turning points and practise better moves.</p>
        <div className="hero-board" aria-hidden="true">
          {previewSquares.map((piece, index) => <span key={index} className={[
            'hero-square', (Math.floor(index / 8) + index % 8) % 2 ? 'hero-square-dark' : '',
            index === 16 ? 'hero-square-move' : '',
          ].join(' ')}>
            {piece && <span className="block size-[88%] bg-contain bg-center bg-no-repeat"
              style={{ backgroundImage: 'url(/pieces/' + piece.color + piece.type.toUpperCase() + '.png)' }} />}
          </span>)}
        </div>
      </section>}
      <section className="panel import-panel min-w-0" aria-labelledby="import-title">
    <h2 id="import-title" className="section-title mb-4">Import a game</h2>
    <fieldset className="source-tabs mb-5" disabled={busy}>
      <legend className="sr-only">Import source</legend>
      {(Object.keys(sources) as Source[]).map(key => <button type="button" key={key} aria-pressed={source === key}
        onClick={() => { if (key === source) return; clearImportReturn(); setSource(key); setUsernameOverride(undefined); setProfileStatus(''); setGames(undefined); setError(''); }}>{sources[key]}</button>)}
    </fieldset>
    <form onSubmit={submit} className="grid gap-3">
      {source === 'pgn' ? <>
        <label htmlFor="pgn">Game PGN</label>
        <textarea id="pgn" rows={7} className="field pgn-field resize-y" placeholder={'[White "White player"]\n[Black "Black player"]\n\n1. e4 e5 2. Nf3 Nc6'} value={pgn} onChange={event => setPgn(event.target.value)} />
        <label className="grid gap-2 text-sm text-[var(--muted)]">Or choose a PGN file <input className="w-full file:mr-3 file:min-h-11 file:rounded-md file:bg-[var(--surface-raised)] file:px-3 file:text-[var(--ink)]" type="file" accept=".pgn" onChange={async event => {
          const file = event.target.files?.[0];
          if (!file) return;
          try { setPgn(await file.text()); setError(''); }
          catch { setError('Could not read the file. Try pasting the PGN instead.'); }
        }} /></label>
      </> : <>
        <label className="grid gap-2">{sources[source]} username<input autoComplete="off" className="field"
          disabled={loadingUsername} placeholder={loadingUsername ? 'Loading username…' : undefined}
          aria-describedby={loadingUsername || usernameFailed ? 'username-state' : undefined}
          value={username} onChange={event => { setUsernameOverride(event.target.value); setProfileStatus(''); }} /></label>
        {loadingUsername && <p id="username-state" role="status" className="flex items-center gap-2 text-sm text-[var(--muted)]">
          <span aria-hidden="true" className="size-4 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin" />
          Loading username…
        </p>}
        {usernameFailed && <div className="flex flex-wrap items-center gap-2">
          <p id="username-state" role="alert" className="text-sm text-[#ffb9ac]">Couldn’t load your saved username. You can enter it manually.</p>
          <button type="button" className="control" onClick={() => setUsernameAttempt(value => value + 1)}>Retry username</button>
        </div>}
      </>}
      {source !== 'pgn' && uid && defaults && <button type="button" className="control justify-self-start"
        disabled={savingProfile || (defaults[source] ?? '') === username.trim()} onClick={saveUsername}>
        {savingProfile ? 'Saving…' : username.trim() ? 'Save as default' : 'Clear default'}
      </button>}
      {source !== 'pgn' && account.user === null && <button type="button" className="text-left text-sm text-[var(--muted)] underline"
        onClick={account.changeAccount}>Sign in to save import usernames</button>}
      {(profileStatus || account.error) && <p role="status" className="text-sm text-[var(--muted)]">{profileStatus || account.error}</p>}
      <button disabled={busy || loadingUsername} className="primary mt-2 w-full">
        {busy ? 'Importing…' : 'Import games'}
      </button>
    </form>
    {error && !games && <p role="alert" className="mt-4 text-[#ffb9ac]">{error}</p>}
      </section>
    {games && <section ref={resultsPanel} className="panel min-w-0 px-4 sm:px-6" aria-labelledby="import-results-title">
      <header className="flex flex-wrap items-baseline justify-between gap-2 py-4">
        <h2 ref={resultsHeading} id="import-results-title" tabIndex={-1} className="section-title">Imported games</h2>
        {games.length > 0 && <p role="status" className="text-sm font-semibold text-[var(--accent)]">{mode || timing ?
          visibleGames.length + ' of ' + games.length + ' games shown' :
          games.length + (games.length === 1 ? ' game ready to review' : ' games ready to review')}</p>}
      </header>
      {games.length > 0 && <div className="flex flex-wrap items-center gap-3 pb-3">
        <GameSpeedFilter value={mode} change={value => { setMode(value); setTiming(''); }} />
        <label className="flex flex-wrap items-center gap-2 text-sm">Time control
          <select className="control" value={timing} disabled={!timeOptions.length} onChange={event => setTiming(event.target.value)}>
            <option value="">All timings</option>
            {timeOptions.map(({ control, label }) => <option key={control} value={control}>{label}</option>)}
          </select>
        </label>
      </div>}
      {error && <p role="alert" className="pb-3 text-[#ffb9ac]">{error}</p>}
      {games.length === 0 ? <p className="border-t border-[var(--line)] py-4 text-sm text-[var(--muted)]">
        No games found. Check the username and try again.
      </p> : !visibleGames.length ? <p className="border-t border-[var(--line)] py-4 text-sm text-[var(--muted)]">
        No imported games match these filters.
      </p> : <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]" aria-label="Imported games">
      {visibleGames.map(({ game, index, speed }) => {
        const detected = userSide(game, importedUser);
        const side = detected ?? sides[index] ?? 'w';
        const name = ({ name, rating }: ImportedGame['white']) => rating ? name + ' (' + rating + ')' : name;
        return <li key={index} className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="min-w-0 break-words"><p>{name(game.white)} vs {name(game.black)}</p>
            <p className="text-sm text-[var(--muted)]">{[game.result, speed, formatTimeControl(game.timeControl), game.date, game.opening].filter(Boolean).join(' · ')}</p></div>
          {detected ? <p className="text-sm font-semibold text-[var(--accent)]">You played {detected === 'w' ? 'White' : 'Black'}</p> :
          <label className="flex items-center gap-2">Which side are you?
            <select className="control" value={side} onChange={event => setSides({ ...sides, [index]: event.target.value === 'b' ? 'b' : 'w' })}>
              <option value="w">White</option><option value="b">Black</option>
            </select>
          </label>}
          <button className="primary" data-review-index={index} onClick={() => review(game, side, index)}>Review game</button>
        </li>;
      })}
      </ul>}
    </section>}
    </div>
    <footer className="mt-10"><Link href="/credits" className="text-sm text-[var(--muted)] underline">Credits</Link></footer>
  </main>;
}
