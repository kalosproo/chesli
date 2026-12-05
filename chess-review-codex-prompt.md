# Codex Agent Prompt — "Afterboard": free chess game review web app

You are building a complete, production-ready chess game review web app from scratch. It should match the depth of Chess.com's paid Game Review (move classifications, accuracy, eval graph, coach, key moments, retry mistakes), but it runs Stockfish in the user's browser so it costs nothing to operate. Do not use Chess.com's or Lichess's name, logo, icons, piece sets or copy anywhere in the UI. The working name is **Afterboard** (one constant, easy to rename).

---

## 0. How to work (follow strictly)

1. **Think before coding.** Before writing code, create `PLAN.md` with the phase list below, and `ASSUMPTIONS.md` listing every assumption you make. If something is ambiguous, pick the simplest reasonable option, log it in `ASSUMPTIONS.md`, and keep going.
2. **Simplicity first.** Build exactly what's specified. No speculative abstractions, no config knobs that aren't listed, no extra features. If a file passes ~250 lines, ask whether it can be simpler before splitting it.
3. **Surgical changes.** When fixing something, touch only what the fix needs. Don't reformat or refactor unrelated code.
4. **Goal-driven.** Every phase ends with a verify step (tests, `npm run build`, typecheck, lint). Don't start the next phase until the current one verifies green.
5. **Check real APIs.** Library APIs change between versions. Before using `react-chessboard`, `chess.js`, `animejs`, `stockfish`, or Firebase, read the installed version's types/README in `node_modules` and code against that — never from memory.

---

## 1. Stack (fixed)

- **Next.js (App Router) + TypeScript (strict) + Tailwind CSS**, deployed on **Vercel**.
- **chess.js** — move generation, PGN/FEN parsing, SAN.
- **react-chessboard** — board rendering, arrows, custom square highlights.
- **stockfish** (npm, by nmrugg) — use the **lite single-threaded** WASM build. It runs on any static host with no COOP/COEP headers. Copy its `.js` + `.wasm` from `node_modules/stockfish` into `public/engine/` with a `postinstall` script. Check the actual filenames in the installed package; don't hardcode guessed names.
- **animejs** — check the installed major version. v4 uses named imports (`animate`, `createTimeline`, `stagger`, `utils`), v3 uses the default `anime()` export. Use the installed one's API.
- **Firebase** — Auth (Google sign-in) + Firestore for saved history.
- **IndexedDB** (via `idb-keyval`) — local cache of analysis so a re-opened game is instant and guests can still use the app.
- **Vitest** — unit tests for all review logic.
- **Opening book:** `lichess-org/chess-openings` TSV data (CC0). Build a script that turns it into `public/openings.json` keyed by EPD (FEN without move counters) → `{ eco, name }`.

License: Stockfish is GPL-3.0, so the whole app ships as **GPL-3.0**. Add `LICENSE`, and a small Credits page: Stockfish, stockfish.js, the piece set used (use the open-source "cburnett" set, CC BY-SA 3.0, credited), chess-openings data.

---

## 2. Features (v1 scope — build all of these, nothing more)

### 2.1 Import a game
Home page with three tabs:
- **Paste PGN** — textarea + file upload (`.pgn`). If the PGN holds several games, list them and let the user pick one.
- **Chess.com username** — server route `GET /api/import/chesscom?user=` that calls `https://api.chess.com/pub/player/{user}/games/archives`, fetches the latest 1–2 monthly archives, and returns the last 20 games (players, ratings, result, time control, date, PGN). Send a descriptive `User-Agent` header.
- **Lichess username** — server route `GET /api/import/lichess?user=` that calls `https://lichess.org/api/games/user/{user}?max=20&pgnInJson=true&opening=true` with `Accept: application/x-ndjson`, parses NDJSON, returns the same normalized shape.
- Both routes: validate the username (`^[A-Za-z0-9_-]{2,30}$`), return a clear error for "user not found", "no games", and upstream rate limits (429). Normalize both into one `ImportedGame` type.
- Game list rows: both players + ratings, result, time control, date, opening name, a "Review" button.
- "Which side are you?" — auto-detect when the imported username matches a player; otherwise default to White with a toggle. Review copy is written from the user's side.

### 2.2 Engine analysis (in a Web Worker)
- `lib/engine/` wraps Stockfish in a Worker with a small promise API: `analyse(fen, { depth, multiPv }) → { lines: [{ cp?, mate?, pv: string[] }] }`. Parse UCI `info ... multipv N score cp|mate ... pv ...` and `bestmove`.
- Analyse **every position** of the game (start position + after each ply) at **depth 16, MultiPV 2** by default. Settings let the user choose depth 12 / 16 / 20.
- Always convert scores to **White's perspective** internally.
- Show a progress bar ("Analysing move 23 of 61") and allow cancel. Analysis of a 40-move game should finish in roughly a minute on a laptop; measure and log the real timing in `ASSUMPTIONS.md`.
- Cache finished analysis by `hash(pgn + depth)` in IndexedDB.

### 2.3 Review math (pure functions in `lib/review/`, fully unit-tested)

**Win probability (expected points), from the mover's perspective:**
```
winPct(cp) = 50 + 50 * (2 / (1 + exp(-0.00368208 * cp)) - 1)     // 0..100
expectedPoints = winPct / 100                                        // 0..1
```
Mate scores: mate for side X → expectedPoints 1.0 for X (0.0 for the other side). Clamp cp to ±1500 before converting.

**Per-move accuracy:**
```
moveAccuracy = clamp(103.1668 * exp(-0.04354 * (winPctBefore - winPctAfter)) - 3.1669, 0, 100)
```
(winPct difference measured from the mover's perspective; if the move improved winPct, accuracy = 100.)

**Game accuracy per player:** average of (a) the volatility-weighted mean and (b) the harmonic mean of that player's move accuracies. Weights: for each move, take a sliding window of winPct values of size `clamp(round(totalPlies / 10), 2, 8)` and use the standard deviation of that window, clamped to `[0.5, 12]`, as the weight.

**Classification by expected points lost** (EP_best − EP_played, mover's perspective):

| Class | EP lost |
|---|---|
| Best | played move == engine best move |
| Excellent | 0.00 – 0.02 |
| Good | 0.02 – 0.05 |
| Inaccuracy | 0.05 – 0.10 |
| Mistake | 0.10 – 0.20 |
| Blunder | > 0.20 |

**Special classes** (checked in this order; each overrides the table):
1. **Book** — position after the move exists in `openings.json` and every earlier move was also Book.
2. **Forced** — only one legal move.
3. **Brilliant** — all must hold: EP lost ≤ 0.02; the move is a **piece sacrifice** (the moved piece, or another piece the move leaves en prise, can be captured and the mover's material balance after the engine's PV drops by ≥ 2 points within the next 4 plies before recovering); EP after the move ≥ 0.50 (not in a bad position); EP before the move < 0.95 (wasn't already completely winning); the moved piece isn't a pawn; it isn't a simple recapture.
4. **Great** — EP lost ≤ 0.02 and either (a) it's the **only good move**: the MultiPV #2 line is ≥ 0.15 EP worse than #1, or (b) it **changes the outcome**: EP before < 0.35 and after ≥ 0.45 (losing → equal), or EP before < 0.65 and after ≥ 0.80 (equal → winning).
5. **Miss** — the opponent's previous move was a Mistake or Blunder that gave the mover EP ≥ 0.80 available, and the mover's move loses ≥ 0.10 EP and leaves EP < 0.70. Shown instead of Mistake/Blunder.

All thresholds live in one `thresholds.ts` constant object with a comment citing the source of each.

**Game phases:** Opening = plies while still in book, or the first 20 plies if longer. Endgame = from the first ply where total non-pawn, non-king material (Q=9, R=5, B=N=3) ≤ 13 for both sides combined. Middlegame = between. Compute accuracy per phase per player.

**Estimated performance rating:** a rough mapping from game accuracy to a rating band. Implement as a single documented lookup table, label it "Est. performance (rough)" in the UI, and note in `ASSUMPTIONS.md` that it's a heuristic, not a calibrated model.

**Key moments:** the plies where |ΔEP| ≥ 0.10, plus every Brilliant, Great and Miss. Ordered by ply.

### 2.4 Coach explanations (rule-based, free — no AI API)
`lib/coach/` returns 1–3 short sentences per move from engine data + chess.js board inspection. Implement these detectors, each with unit tests on fixture FENs:
- **Hangs a piece** — after the move, a mover's piece is attacked and undefended, or attacked by a lower-value piece.
- **Missed a free piece** — best move captures an undefended/higher-value piece and the played move didn't.
- **Missed mate** — engine best line is mate in N, the played move isn't.
- **Allows mate** — after the played move, the opponent has mate in N.
- **Fork in the best line** — best move puts one piece attacking ≥ 2 higher-value pieces or king + piece.
- **Default** — classification sentence + "Best was **Nf5**", followed by the first 3 moves of the PV in SAN.

Tone: plain, direct, second person, no exclamation marks except on Brilliant/Great. Examples: "This leaves your knight on f6 undefended. Best was Rd1, keeping the pressure on the d-file." / "You missed mate in 2: Qh7+ Kf8, Qh8#."

### 2.5 Review screen (`/review/[id]`)
**Summary view (shown first, after analysis):**
- Eval graph across the whole game (the hero element — see design). Hover/tap a point to jump to that move. Classification dots on mistakes/blunders/misses/brilliants.
- Both players: name, rating, game accuracy (count-up once), est. performance.
- Classification table: rows = each class with its symbol, columns = White count / Black count.
- Phase accuracy (Opening / Middlegame / Endgame) per player.
- Buttons: **Start review**, **Key moments**.

**Move-by-move view:**
- Board with: last-move highlight, classification badge on the destination square, best-move arrow (toggle), flip board.
- Vertical **eval bar** beside the board (animated to the new value on each move).
- **Coach panel**: classification + coach text + engine line for the current move. On Mistake/Blunder/Miss show **Retry** and **Show best**.
- Move list in two columns (SAN), each move tagged with its class symbol; click to jump.
- Navigation: first / prev / next / last, keyboard ← → Home End, and "Next key moment".
- Free exploration: dragging a piece off the main line creates a temporary variation, evaluated live (depth 14, single line), with a "Back to game" button.

### 2.6 Retry mistakes
- From any Mistake/Blunder/Miss, "Retry" resets the board to the position before the move and asks "Find a better move for White/Black".
- Accept the user's move if its EP lost ≤ 0.02 (evaluate it on the fly). Correct → short confirmation, move on. Wrong → "Not quite — try again" with **Hint** (highlight the piece to move) and **Show solution**.
- **Practice mode** on the summary: cycles through all of the user's own mistakes in this game in order, tracking "Solved 3 of 5".

### 2.7 Saved history (Firebase)
- Guest: everything works, stored in IndexedDB only. A quiet "Sign in to save your reviews across devices" link.
- Signed in (Google): reviews saved to `users/{uid}/reviews/{reviewId}` with headers, PGN, user side, summary (accuracies, counts, phase accuracies), and per-ply data `{ san, cpOrMate, bestSan, classification }` — compact, no full PVs.
- Firestore security rules: a user can read/write only their own documents. Ship `firestore.rules`.
- `/history` page: list of reviews (newest first, opponent, result, my accuracy, blunder count) and a simple stats strip: average accuracy (last 20 games), accuracy trend line, average blunders/mistakes per game, most-played openings with win rate.
- Delete a review (with confirm).

Env vars only via `.env.local` (document every one in `.env.example` and the README). Never commit keys.

---

## 3. Design — locked minimal black & white

The owner's design system is **minimal, premium black-and-white: soft, calm, no bright colours, no heavy effects** (think Linear/Notion/Stripe restraint). Follow it exactly.

**Tokens (CSS variables, light + dark):**
- Light: `--bg #FFFFFF`, `--surface #F6F6F6`, `--line #E4E4E4`, `--muted #6B6B6B`, `--ink #000000`.
- Dark: `--bg #000000`, `--surface #141414`, `--line #262626`, `--muted #9A9A9A`, `--ink #FFFFFF`.
- Board: light squares `#F0F0F0`, dark squares `#B8B8B8` (dark mode: `#5A5A5A` / `#3A3A3A`). Last move: a soft grey overlay, not yellow.
- Classification colours are the **only** colour in the app, all muted/desaturated, always paired with a symbol so colour is never the only signal:
  Brilliant `!!` #3E7C78 · Great `!` #4A6A8C · Best `★` #4F7A52 · Excellent #6E8A5E · Good #8A8F7A · Book #8C7B65 · Inaccuracy `?!` #B0954A · Mistake `?` #B0744A · Miss `×` #A35C5C · Blunder `??` #8A3A3A · Forced `□` #7A7A7A.
  Draw your own simple glyph badges (circle + symbol). Don't imitate any other site's icons.
- Type: **Geist** for UI, **Geist Mono** only for move notation and numbers in the move list (so columns align). One clear type scale; sentence case everywhere; no all-caps labels, no tracked-out eyebrows.
- Radius: 10px on panels, 6px on buttons, 0 on the board. Shadows: none, or one very soft one on the floating coach panel only.

**Layout:**
- Desktop: board (left, as large as fits) + eval bar flush beside it; right column = coach panel on top, move list below, nav controls pinned at the bottom.
- Mobile (≥ 360px): eval bar becomes a thin horizontal strip above the board; board full width; coach panel and nav below; move list as a horizontal scrolling strip. Touch targets ≥ 44px.

**The one memorable element:** the summary's **eval graph** — a large, edge-to-edge ink area chart (white advantage as filled ink above the midline, black below), drawn once with a single smooth line-draw animation when the review finishes. Everything else stays quiet.

**Motion (anime.js, sparingly):**
- Eval graph line-draw on summary load (once).
- Eval bar eases to its new value on each move (~250ms).
- Classification badge on the board pops in (scale 0.6 → 1, ~180ms).
- Accuracy numbers count up once on the summary.
- No entrance animations on every section, no looping animations, no hover lifts on cards.
- Respect `prefers-reduced-motion`: set values instantly.

**Copy rules:** plain verbs, active voice, sentence case. Buttons say what happens ("Review game", "Retry", "Show best move", "Save review"). Errors say what went wrong and how to fix it ("No games found for 'xyz' on Lichess. Check the spelling or try the PGN tab."). Empty states invite action ("No reviews yet. Import a game to start.").

**Quality floor:** responsive to 360px, visible keyboard focus rings, board and moves keyboard-navigable, ARIA labels on icon buttons and on the eval bar (`aria-valuenow`), WCAG AA contrast for all text.

---

## 4. Project structure

```
app/
  page.tsx                  # import tabs + recent reviews
  review/[id]/page.tsx      # summary + move-by-move
  history/page.tsx
  credits/page.tsx
  api/import/chesscom/route.ts
  api/import/lichess/route.ts
components/                 # Board, EvalBar, EvalGraph, MoveList, CoachPanel, ClassBadge, ImportTabs, ...
lib/
  engine/                   # worker wrapper, UCI parsing
  review/                   # winPct, accuracy, classify, phases, keyMoments, thresholds.ts
  coach/                    # detectors + message builder
  import/                   # normalize chess.com / lichess / pgn
  store/                    # idb cache, firestore repo
  firebase.ts
scripts/build-openings.ts
public/engine/  public/openings.json  public/pieces/
tests/                      # vitest, with fixtures/
```

---

## 5. Build phases (each must verify before moving on)

1. **Scaffold** — Next.js + TS strict + Tailwind + Vitest + ESLint, tokens, fonts, dark mode. → verify: `npm run build`, `npm test` pass.
2. **Engine worker** — Stockfish in `public/engine`, worker wrapper, UCI parser. → verify: unit test for the UCI parser; a dev page that analyses the start position and prints a sane eval.
3. **Review math** — winPct, accuracy, game accuracy, classification (incl. Book, Forced, Brilliant, Great, Miss), phases, key moments. → verify: tests with hand-computed expectations; at least 2 fixture positions each for Brilliant, Great and Miss, and 1 negative case each.
4. **Import** — PGN parser (multi-game), Chess.com + Lichess routes, normalization. → verify: tests using saved sample JSON/NDJSON fixtures (no live network in tests).
5. **Review UI** — summary, board, eval bar, eval graph, move list, nav, keyboard, variations. → verify: build passes; manual run of a full 40-move game end-to-end.
6. **Coach** — detectors + messages. → verify: one test per detector.
7. **Retry + practice mode.** → verify: test for the accept/reject rule.
8. **Firebase history** — auth, save/load/delete, rules, history stats. → verify: works signed-out (IndexedDB) and signed-in.
9. **Motion + polish + a11y** — animations, reduced motion, focus states, mobile layout at 360px. → verify: Lighthouse accessibility ≥ 95 on the review page.
10. **Docs** — `README.md` (setup, env vars, Firebase setup steps, Vercel deploy steps, how classifications are computed), `.env.example`, `LICENSE`, credits.

---

## 6. Done means

- I can paste a PGN, or enter my Chess.com or Lichess username, pick a game, and get a full review with no paid service involved.
- Every move has a classification; accuracy, classification counts, phase accuracy and est. performance are shown for both players.
- Eval bar, eval graph, best-move arrows, coach text, key moments and retry all work on desktop and on a 360px-wide phone.
- Reviews persist in IndexedDB as a guest and in Firestore when signed in; `/history` shows trends.
- `npm run build`, `npm test` and lint are green. `PLAN.md` is fully checked off and `ASSUMPTIONS.md` lists every judgment call.
