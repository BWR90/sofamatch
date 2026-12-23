# YouBothLike

**Swipe right on something to watch.** Live at [youbothlike.com](https://youbothlike.com)

A free, non-commercial web app for two people who can't agree on what to watch. Each person swipes through what's on their streaming services. When both like the same thing, it's a match. No accounts, no ads, no tracking cookies.

Built as a personal learning project with Gemini, Claude and Google AI Studio.

## What it does

| Feature | How it works |
|---|---|
| **Swiping** | Right is Must, up is Maybe, down is Seen, left is Pass. Buttons and arrow keys work too, and Z undoes. |
| **Rooms for two** | One person starts a room and shares the link. Swipes sync live, or days apart. A third person can't take someone's place. |
| **Our List** | Matches are ranked: Your Next Watch (two Musts), On Our List (Must and Maybe), Maybe Pile (two Maybes). |
| **Rewatch** | If one person has seen something the other wants, it's suggested as a rewatch. |
| **Spin** | Picks tonight's title from the things you both like. |
| **Filters** | Films or series, new this month, era, rating, original language, excluded genres. |
| **Show details** | Trailer, cast, synopsis, age rating, TMDB score and where to watch. |
| **130+ countries** | The starting country comes from the device's time zone. Titles default to English plus the local language. The app's own text is English only. |
| **Getting back in** | After 5 swipes the app offers to email, copy or install your own link (`?room=CODE&as=p1`). The invite link never says who you are. |
| **Install** | One tap where the browser supports it, clear steps on iPhone. |
| **Share Studio** | Makes images of a pick or your list, with names hidden by default. |
| **Light and dark** | Follows the device, with a switch under your profile icon. |

## How it fits together

| Part | Service | What it does |
|---|---|---|
| App | GitHub Pages, from the `main` branch | Serves `index.html`, a single file with no build step |
| Live sync | Firebase Firestore with Anonymous Auth | Keeps each room in one document, `watchlist_rooms/{code}` |
| Show search | Cloudflare Worker | Talks to TMDB and keeps the TMDB key off the website |
| Shows and artwork | TMDB, with availability from JustWatch | Titles, posters, trailers, scores and providers |
| Offline catalogue | GitHub Actions, every Monday | Refreshes `data/*.json`, used only if the Worker is switched off |

**Pushing to `main` puts changes live.** Changes to `cloudflare/worker.js` don't: paste them into the Worker in the Cloudflare dashboard and deploy.

### What a room holds

`p1` and `p2` (name, icon, votes), `config` (country and streaming services), `savedTitles` (basic details of titles someone marked Must, Maybe or Seen), `createdAt` and `updatedAt`. Votes are `2` Must, `1` Maybe, `3` Seen, `-1` Pass.

### How swipes are saved

Swipes are saved in groups about every 4 seconds, which keeps the app inside Firebase's free 20,000 writes a day. A match, or leaving the app, saves at once. Unsaved swipes wait in the browser (`yb_outbox`) and are retried, so losing the connection or hitting the daily limit doesn't lose them.

## Files

```text
index.html               The whole app
manifest.json            Name and icons when installed
api-config.js            Address of the Cloudflare Worker
firebase-config.js       Firebase project identifiers (public by design)
firestore.rules          Copy of the live database rules
cloudflare/worker.js     Copy of the Worker's code
data/                    Saved catalogues for 7 countries
scripts/update-catalog.mjs   Refreshes data/, run by .github/workflows/update-catalog.yml
assets/                  Logos, icons, link preview, fonts (SIL Open Font Licence)
CNAME                    Custom domain for GitHub Pages
```

## Security and privacy

- **The room code is the key.** Anyone with it can open, change or delete that room. Codes have 8 random characters (about 1.1 trillion combinations), and the database refuses to list rooms.
- **Secrecy is in the app, not the database.** The app hides a partner's swipes until there's a match, but both browsers receive the full room to work that out. The privacy notice says so.
- **Room data is never trusted.** Everything read from a room or browser storage goes through `cleanRoom()` before use. Send any new field through it too.
- **A content security policy** at the top of `index.html` lists the only services the app may contact. Add new services there or they'll be blocked.
- **Secrets:** the TMDB key lives in Cloudflare and GitHub Actions secrets. The Firebase `apiKey` is an identifier, not a password. The Firestore rules protect the data. `firestore.rules` is a copy: to change the live ones, publish them in the Firebase console.
- **Erasing data:** *Clear my swipes and leave* removes one person's name and votes. *Delete the room for good* removes everything.

Found a security problem? Please email privacy@youbothlike.com rather than opening a public issue.

## If the domain changes

1. Update GitHub Settings > Pages, the DNS records and `CNAME`.
2. Add the domain in Firebase > Authentication > Settings > Authorized domains.
3. Add it to `ALLOWED_ORIGINS` in the Worker and deploy.
4. Update the `canonical`, `og:` and `twitter:` tags in `index.html`.

If the Worker's address changes, update `api-config.js` **and** the content security policy.

## Old names

The project began as SofaMatch. `SOFAMATCH_API_URL`, the `sofamatch_*` browser storage keys and the Firebase project ID keep that name on purpose, so existing rooms carry on working.

## Credits

This product uses the TMDB API but is not endorsed or certified by TMDB. Streaming availability is provided by JustWatch.

## Usage counts

Visits and a few milestones are counted with [GoatCounter](https://www.goatcounter.com) (`youbothlike.goatcounter.com`). `countUsage()` in `index.html` sends fixed labels only. GoatCounter's own script is deliberately not used, because it sends the page's query string, which here can contain a room code.
