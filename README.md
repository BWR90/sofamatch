# SofaMatch — Swipe. Match. Watch Tonight.

A bright, free, multi-user web app for picking what to watch together across regional streaming services.

## Included Files
- `index.html` — The complete SofaMatch web app (4-way swipe deck, regional services, Our Future Watchlist, PNG card generator).
- `firebase-config.js` — Paste your 6 Firebase values here to turn on live cloud syncing.
- `assets/logo-wide.png` — Desktop header logo.
- `assets/logo-square.png` — Mobile header & WhatsApp link preview logo.
- `assets/logo-icon.png` — Browser tab favicon & phone home-screen icon.
- `scripts/update-catalog.mjs` — Weekly script that pulls fresh regional catalogues from TMDB (+ optional OMDb).
- `.github/workflows/update-catalog.yml` — Automated Monday 06:00 UTC GitHub Action.
- `data/` — Folder where regional JSON files (`GB.json`, `US.json`, `AU.json`, `IE.json`, `CA.json`, `FR.json`, `DE.json`) are saved automatically.

## Quick Setup Summary
1. Create a public GitHub repo named `sofamatch` and upload all files from this folder.
2. Turn on GitHub Pages (`Settings -> Pages -> Branch: main -> Save`).
3. Create a free Firebase project, enable Anonymous Authentication, add `<your-username>.github.io` to Authorized Domains, create Firestore Database, publish the security rules, and paste your 6 config values into `firebase-config.js`.
4. Add your free `TMDB_API_KEY` (and optional `OMDB_API_KEY`) under GitHub `Settings -> Secrets and variables -> Actions`, enable `Read and write permissions` under `Settings -> Actions -> General`, and click **Run workflow** under the **Actions** tab.
