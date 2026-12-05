# Afterboard

Afterboard reviews chess games with Stockfish running in your browser. Import a PGN or look up recent public games by username. Review classifications, accuracy, coaching, and variations, then practise your mistakes.

## Run locally

Use Node.js 24 and npm. From this directory, run:

```sh
npm ci
npm run dev
```

Open [Afterboard](http://localhost:3000). The install script copies the matching single-threaded Stockfish JavaScript and WASM files into `public/engine`. Open [the engine check](http://localhost:3000/engine-check) to test the start position. Analysis defaults to depth 16 with two engine lines. The first review can take a couple of minutes, depending on hardware and the game. Completed analyses are reused from IndexedDB for the same PGN and depth.

```sh
npm test
npm run lint
npm run build
npm start
```

Analysis, practice, and guest history work without Firebase. Guest reviews stay in this browser. Username imports contact the selected chess service through a Next.js route.

## Firebase history

1. Create a Firebase project and register a web app. Create a Firestore database and enable Google under Authentication → Sign-in method.
2. In Authentication settings, authorize `localhost` for local development and the hostname of each deployment where Google sign-in should work.
3. Copy `.env.example` to `.env.local` and enter the Firebase web configuration. Restart the development server after changing the configuration.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Firebase web app API key |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Web app auth domain |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Firebase project ID |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Firebase web app ID |
| `NEXT_PUBLIC_FIREBASE_LOCAL_EMULATORS` | Set to `true` for local emulator checks only |

The web configuration is bundled into the browser. Keep service account credentials out of the app and keep `.env.local` out of Git. Deploy the checked-in Firestore rules from the project directory using the [Firebase CLI](https://firebase.google.com/docs/rules/manage-deploy):

```sh
npx firebase-tools login
npx firebase-tools deploy --only firestore:rules --project YOUR_PROJECT_ID
```

Rules restrict each review to its authenticated owner. Reviews save compact move data across devices. A device that has never analysed the game can rebuild its full engine lines from the stored PGN.

To test locally with Java 21, run:

```sh
npx firebase-tools emulators:start --only auth,firestore --project demo-afterboard
```

Use `demo-afterboard` for the API key and project ID, `demo-afterboard.firebaseapp.com` for the auth domain, and `1:123456789:web:afterboard` for the app ID. Enable the emulator setting before starting Next.js. Open the app on `127.0.0.1` and use a synthetic account in the emulator’s Google picker.

## Deploy to Vercel

Import the Git repository as a Next.js project using the [Vercel Git workflow](https://vercel.com/docs/git). Keep an npm install step that runs lifecycle scripts and the default Next.js build. Add the Firebase web app values under [Environment Variables](https://vercel.com/docs/environment-variables) before building if you want sign-in. Authorize the deployed hostname in Firebase and deploy the Firestore rules separately. Serve the browser engine assets from the app origin. The single-threaded build doesn't require cross-origin isolation headers.

## How review works

Stockfish evaluates the starting position and each position after a half-move. Scores are stored from White’s perspective and converted to the mover’s perspective for classification. The app clamps centipawn scores to ±1500, then converts them to expected points using the logistic equation in [math.ts](lib/review/math.ts). A forced mate yields 1 expected point for the winning side.

Expected points lost equal the value of the best line minus the value after the move played. Book, Forced, Brilliant, Great, and Miss take precedence in that order. Otherwise the engine’s top move is Best. Remaining moves are Excellent through 0.02 lost, Good through 0.05, Inaccuracy through 0.10, Mistake through 0.20, and Blunder above 0.20. Brilliant checks the following engine line for a material sacrifice. Great checks for a gap between the top two choices or a change in the expected outcome. Miss checks whether the mover let an advantage given by the opponent’s previous mistake or blunder slip away.

Move accuracy decays exponentially as expected points decline. Game and phase accuracies average the volatility-weighted mean and the harmonic mean. Estimated performance is a rough display band. Key moments include a change of at least 0.10 expected points and all Brilliant, Great, and Miss moves. The rules and constants are in [lib/review](lib/review). Coach explanations are based on board inspection and engine lines.

The local opening book is generated from [chess-openings](https://github.com/lichess-org/chess-openings). To regenerate it, clone that repository and run `npx tsx scripts/build-openings.ts PATH_TO_CHESS_OPENINGS`.

## License

Afterboard is distributed under [GPL-3.0](LICENSE). See the [Credits page](http://localhost:3000/credits) for upstream engine code and artwork attribution.
