# FitCore web app

Use Node.js 24 and run `npm ci`. Copy `.env.example` to `.env`, set `VITE_API_BASE_URL`, and run `npm run dev`. Open http://localhost:5173 to go straight to the dashboard.

Run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` for local checks. Install the Chromium test browser with `npx playwright install chromium`. Run the full browser workflow with `firebase emulators:exec --config ../gym-system-be/firebase.json --project demo-fitcore --only firestore,storage "npm run test:e2e"`.
