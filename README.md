# FitCore web app

Use Node.js 24 and run `npm ci`. Copy `.env.example` to `.env`. Set the API URL and Firebase web app configuration, then run `npm run dev` and open http://localhost:5173.

For local emulators use project ID `demo-fitcore`, any nonempty emulator API key such as `demo-key`, and `VITE_FIREBASE_AUTH_EMULATOR_URL=http://localhost:9099`. Start Firebase and the API using the backend README. Sign in with an account that has an active FitCore staff record.

Run `npm run typecheck` to check TypeScript and `npm run build` to produce the frontend in `dist`. Configure the deployed host to serve `index.html` for client routes. Set the API origin and Firebase web app values at build time.

Run `npm run lint` for ESLint and `npm test` for Vitest with React Testing Library. Install the Chromium test browser with `npx playwright install chromium` and run `npm run test:e2e` for sign-in routing and mobile layout checks. Run the full browser workflow from this directory with fresh emulators using `firebase emulators:exec --config ../gym-system-be/firebase.json --project demo-fitcore --only auth,firestore,storage "npm run test:e2e"`.
