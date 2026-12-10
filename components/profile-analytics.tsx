import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { offsetDay, utcDay } from '../lib/review/daily';
import { profileGame, summarizeProfile, type ProfileGame } from '../lib/review/profile-analytics';
import type { SavedReview } from '../lib/store/history';
import type { OpeningBook } from '../lib/review/review-game';
import { TacticsCollection } from './tactics-collection';
import { GameSpeedFilter } from './game-speed-filter';
import { gameSpeed, type GameSpeed } from '../lib/import/game-speed';

const sections = ['Overview', 'Blunders', 'Tactics', 'Conversion', 'Clock', 'Openings'] as const;
const sectionIcons: Record<typeof sections[number], string> = {
  Overview: 'M4 20v-5m5 5V9m5 11V4m5 16v-9',
  Blunders: 'M12 4 3 20h18L12 4Zm0 6v4m0 3h.01',
  Tactics: 'm13 3-8 10h6l-1 8 9-11h-6l1-7Z',
  Conversion: 'M6 12l4 4 8-9M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h8',
  Clock: 'M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  Openings: 'M12 6c-3-2-6-2-9-1v13c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v13',
};
const dateLabel = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const percent = (value: number | null) => value === null ? '—' : value.toFixed(1) + '%';
const sum = (games: ProfileGame[], field: 'blunders' | 'mistakes' | 'brilliant' | 'great' | 'misses' | 'mates' | 'lowClock') =>
  games.reduce((total, game) => total + game[field], 0);

function Metrics({ values }: { values: readonly (readonly [string, string | number])[] }) {
  return <dl className="analytics-metrics">{values.map(([label, value]) =>
    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

function Trend({ label, values, percentage = false }: { label: string; values: number[]; percentage?: boolean }) {
  if (!values.length) return <p className="text-sm text-[var(--muted)]">No {label.toLowerCase()} data in this period.</p>;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const format = (value: number) => percentage ? percent(value) : String(Math.round(value));
  const coordinates = values.map((value, index) => [20 + (values.length === 1 ? .5 : index / (values.length - 1)) * 360,
    94 - (max === min ? .5 : (value - min) / (max - min)) * 74]);
  const trace = coordinates.map(point => point.join(',')).join(' ');
  return <figure className="analytics-trend">
    <svg role="img" aria-label={label + ', oldest to newest. Low ' + format(min) + ', high ' + format(max) + '.'}
      viewBox="0 0 400 112" preserveAspectRatio="none">
      <path d="M20 20H380 M20 57H380 M20 94H380" className="analytics-grid-lines" />
      {coordinates.length > 1 && <polygon points={'20,94 ' + trace + ' 380,94'} className="analytics-trend-fill" />}
      <polyline points={trace} fill="none" stroke="var(--accent)" strokeWidth="2.2" vectorEffect="non-scaling-stroke" />
      {coordinates.map(([x, y], index) => <circle key={index} cx={x} cy={y} r={index === values.length - 1 ? 3.5 : 1.8} fill="var(--accent)" />)}
    </svg>
    <figcaption><span>Low {format(min)} · High {format(max)}</span><strong>Latest {format(values.at(-1)!)}</strong></figcaption>
  </figure>;
}

function ReviewList({ games, detail }: { games: ProfileGame[]; detail: (game: ProfileGame) => string }) {
  if (!games.length) return <p className="text-sm text-[var(--muted)]">No matching saved reviews.</p>;
  return <ul className="analytics-review-list">{games.slice(0, 8).map(game => <li key={game.id}>
    <Link href={'/review/' + game.id}><strong>vs {game.opponent}</strong><span>{detail(game)}</span></Link>
  </li>)}</ul>;
}

export function ProfileAnalytics({ reviews }: { reviews: SavedReview[] }) {
  const [section, setSection] = useState<(typeof sections)[number]>('Overview');
  const [period, setPeriod] = useState('90');
  const [mode, setMode] = useState<GameSpeed | ''>('');
  const [trend, setTrend] = useState<'accuracy' | 'rating'>('accuracy');
  const [activityDay, setActivityDay] = useState<string>();
  const [book, setBook] = useState<OpeningBook>();
  const matchingReviews = useMemo(() => reviews.filter(review => !mode || gameSpeed(review.game) === mode), [reviews, mode]);
  const needsBook = section === 'Openings' && !book && matchingReviews.some(review => !review.game.opening);
  useEffect(() => {
    if (!needsBook) return;
    const controller = new AbortController();
    void fetch('/openings.json', { signal: controller.signal }).then(response => response.ok ? response.json() : {})
      .then(data => { if (!controller.signal.aborted) setBook(data); })
      .catch(() => { if (!controller.signal.aborted) setBook({}); });
    return () => controller.abort();
  }, [needsBook]);
  const all = useMemo(() => matchingReviews.map(review => profileGame(review, book)).sort((a, b) => b.savedAt - a.savedAt), [matchingReviews, book]);
  const latest = reviews[0];
  const player = latest?.side === 'w' ? latest.game.white.name : latest?.game.black.name;
  const today = utcDay();
  const cutoff = period === 'all' ? 0 : Date.parse(offsetDay(today, 1 - Number(period)) + 'T00:00:00Z');
  const games = all.filter(game => game.savedAt >= cutoff);
  const overview = summarizeProfile(games);
  const rated = games.find(game => game.rating !== undefined);
  const trendValues = games.slice(0, 30).reverse().flatMap(game => game[trend] == null ? [] : [game[trend]]);
  const clockGames = games.filter(game => game.clock.length);
  const results = games.slice(0, 30);
  const activityLength = period === '30' ? 30 : 56;
  const days = Array.from({ length: activityLength }, (_, index) => offsetDay(today, index + 1 - activityLength));
  const activeDay = activityDay && days.includes(activityDay) ? activityDay : today;
  const activeCount = overview.activity.get(activeDay) ?? 0;
  const activityLabel = (day: string, count: number) => dateLabel.format(new Date(day + 'T00:00:00Z')) + ' · ' +
    count + (count === 1 ? ' review' : ' reviews');

  return <section className="analytics-dashboard" aria-labelledby="analytics-title">
    <header className="panel analytics-head">
      <div className="analytics-identity"><span className="analytics-monogram" aria-hidden="true">{(player ?? 'C').slice(0, 2).toUpperCase()}</span>
        <div><h2 id="analytics-title" className="section-title">Game analytics</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">{player && player + ' · '}{games.length} saved {games.length === 1 ? 'review' : 'reviews'} in this period</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
      <GameSpeedFilter value={mode} change={setMode} />
      <label className="flex flex-wrap items-center gap-2 text-sm">Review period
        <select className="control" value={period} onChange={event => setPeriod(event.target.value)}>
          <option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="all">All time</option>
        </select>
      </label>
      </div>
    </header>
    <nav aria-label="Analytics sections" className="analytics-sections">
      {sections.map(name => <button key={name} className="control" type="button" aria-current={name === section ? 'page' : undefined}
        onClick={() => setSection(name)}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
          strokeLinecap="round" strokeLinejoin="round"><path d={sectionIcons[name]} /></svg>{name}</button>)}
    </nav>
    {!games.length ? <div className="panel p-5"><p>No saved {mode ? mode + ' ' : ''}reviews in this period.</p>
      <Link className="mt-2 inline-block underline" href="/">Import a game</Link></div> : <>
      {section === 'Overview' && <>
        <section className="panel analytics-card" aria-label="Performance trends">
          <header><h3>Performance trends</h3><div className="analytics-toggle" role="group" aria-label="Trend metric">
            <button type="button" className="control" aria-pressed={trend === 'accuracy'} onClick={() => setTrend('accuracy')}>Accuracy</button>
            <button type="button" className="control" aria-pressed={trend === 'rating'} onClick={() => setTrend('rating')}>Rating</button>
          </div></header>
          <div className="analytics-performance">
            <Metrics values={[[ 'Win rate', percent(overview.winRate)], ['Average accuracy', percent(overview.accuracy)], ['Latest recorded rating', rated?.rating ?? '—']]} />
            <Trend label={trend === 'accuracy' ? 'Accuracy' : 'Recorded rating'} values={trendValues} percentage={trend === 'accuracy'} />
          </div>
        </section>
          <section className="panel analytics-card" aria-label="Recent results">
            <header><h3>Recent results</h3><span>{results.length} most recent · {overview.wins} W / {overview.drawn} D / {overview.losses} L in period</span></header>
            <ol className="analytics-results">{results.map(game => <li key={game.id}>
              <Link href={'/review/' + game.id} data-result={game.outcome} aria-label={game.outcome + ' vs ' + game.opponent} title={game.outcome + ' vs ' + game.opponent}>
                {game.outcome === 'Unfinished' ? '–' : game.outcome[0]}
              </Link>
            </li>)}</ol>
          </section>
        <div className="analytics-columns">
          <section className="panel analytics-card" aria-label="Review activity">
            <header><h3>Review activity</h3><span>Last {activityLength} days · UTC</span></header>
            <ol className="analytics-activity">{days.map(day => {
              const count = overview.activity.get(day) ?? 0;
              const label = activityLabel(day, count);
              return <li key={day}><button type="button" title={label} aria-label={label} aria-pressed={day === activeDay}
                data-level={Math.min(count, 3)} onClick={() => setActivityDay(day)} /></li>;
            })}</ol>
            <p role="status" className="text-sm text-[var(--muted)]">{activityLabel(activeDay, activeCount)}</p>
          </section>
          <section className="panel analytics-card analytics-practice" aria-label="Review highlights">
            <header><h3>Review highlights</h3></header>
            <Metrics values={[[ 'Brilliant moves', sum(games, 'brilliant')], ['Missed chances', sum(games, 'misses')],
              ['Advantages converted', overview.converted + ' / ' + overview.advantaged]]} />
            <button type="button" className="control justify-self-start" onClick={() => setSection('Tactics')}>Open Tactics Collection →</button>
          </section>
        </div>
      </>}
      {section === 'Blunders' && <section className="panel analytics-card" aria-label="Blunder analysis">
        <header><h3>Blunders and mistakes</h3><Link href="/history?tab=practice" className="control inline-flex items-center">Practice mistakes</Link></header>
        <Metrics values={[[ 'Blunders per game', (sum(games, 'blunders') / games.length).toFixed(1)], ['Blunders', sum(games, 'blunders')], ['Mistakes', sum(games, 'mistakes')]]} />
        <Trend label="Blunders per review" values={games.slice(0, 30).reverse().map(game => game.blunders)} />
        <ReviewList games={games.filter(game => game.blunders + game.mistakes > 0)} detail={game => game.blunders + ' blunders · ' + game.mistakes + ' mistakes'} />
      </section>}
      {section === 'Tactics' && <><section className="panel analytics-card" aria-label="Tactical signals">
        <header><h3>Tactical signals</h3><span>From your grades and played checkmates</span></header>
        <Metrics values={[[ 'Brilliant moves', sum(games, 'brilliant')], ['Great moves', sum(games, 'great')], ['Missed chances', sum(games, 'misses')], ['Checkmates played', sum(games, 'mates')]]} />
        <ReviewList games={games.filter(game => game.brilliant + game.great + game.misses + game.mates > 0)}
          detail={game => game.brilliant + ' brilliant · ' + game.great + ' great · ' + game.misses + ' missed · ' + game.mates + ' mates'} />
      </section><TacticsCollection key={mode + ':' + period} reviews={matchingReviews.filter(review => review.savedAt >= cutoff)} /></>}
      {section === 'Conversion' && <section className="panel analytics-card" aria-label="Advantage conversion">
        <header><h3>Turning advantages into wins</h3></header>
        <p className="text-sm text-[var(--muted)]">Completed games where a saved evaluation reached 80% expected score for your side.</p>
        <Metrics values={[[ 'Games with an advantage', overview.advantaged], ['Converted to wins', overview.converted],
          ['Conversion rate', percent(overview.advantaged ? overview.converted / overview.advantaged * 100 : null)]]} />
        <ReviewList games={games.filter(game => game.hadAdvantage && game.outcome !== 'Unfinished')} detail={game => game.outcome} />
      </section>}
      {section === 'Clock' && <section className="panel analytics-card" aria-label="Clock analysis">
        <header><h3>Time pressure</h3><span>Uses clock annotations in your saved PGNs</span></header>
        <Metrics values={[[ 'Games with clock data', clockGames.length + ' / ' + games.length], ['Moves with 30s or less remaining', sum(clockGames, 'lowClock')]]} />
        {clockGames.length ? <ReviewList games={clockGames} detail={game => game.lowClock + ' of ' + game.clock.length + ' recorded moves under time pressure'} /> :
          <p className="text-sm text-[var(--muted)]">These games have no move-by-move clock data. Import a PGN with clock annotations to see this breakdown.</p>}
      </section>}
      {section === 'Openings' && <section className="panel analytics-card" aria-label="Opening results">
        <header><h3>Opening results</h3><span>From game tags or the opening book</span></header>
        {needsBook && <p role="status" className="text-sm text-[var(--muted)]">Identifying openings…</p>}
        {overview.openings.length ? <table className="desk-stats analytics-openings">
          <thead><tr><th scope="col">Opening</th><th scope="col">Games</th><th scope="col">Win rate</th></tr></thead>
          <tbody>{overview.openings.map(opening => <tr key={opening.name}><th scope="row">{opening.name}</th>
            <td>{opening.games}</td><td>{percent(opening.finished ? opening.wins / opening.finished * 100 : null)}</td></tr>)}</tbody>
        </table> : !needsBook && <p className="text-sm text-[var(--muted)]">No openings could be identified in this period.</p>}
      </section>}
    </>}
  </section>;
}
