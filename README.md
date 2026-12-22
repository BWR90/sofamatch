# YouBothLike

**Swipe right on something to watch.**

YouBothLike is a free, non-commercial web app for two people to swipe through movies and TV shows available on their regional streaming services and build a shared **Our List** together. Votes stay completely hidden until both people say yes, with zero user accounts, logins, or tracking cookies.

**Live App:** [https://youbothlike.com](https://youbothlike.com)

---

## Key Features

* **Private Tinder-style swiping:** Swipe Right (**Must Watch**), Up (**Maybe**), Down (**Seen**), or Left (**Pass**). Choices stay secret until you both match.
* **Live room sync:** Claim a private 8-character room link and share it with your partner. Swipes sync in real time and save permanently so you can swipe together on the sofa or days apart.
* **Our List and Rewatch:** Matches are ranked into **Your Next Watch** (Must + Must), **On Our List** (Must + Maybe), and **Maybe Pile** (Maybe + Maybe). If one person has already seen a title the other wants to watch, it lands in **Rewatch**.
* **Spin:** Built-in random tie-breaker that picks from the things you both like.
* **Light and dark:** Follows the device by default, with a switch under your profile icon.
* **Global live catalogue:** Covers 130+ countries and every regional streaming service supported by TMDB/JustWatch, sorted highest-rated first with infinite pagination.
* **Smart deck filters:** Filter by format (TV/Movie), **New this month** (last 30 days), release era, minimum TMDB rating, original languages (defaults to your country's primary language with multi-language opt-in), and excluded genres.
* **Rich show info & YouTube trailers:** Every swipe card includes a direct YouTube **Trailer** button and an expanded **More info** sheet with full synopsis, cast, creators, episode counts, runtime, age rating, and regional streaming apps.
* **Share Studio:** Generate privacy-friendly PNG graphics (One pick or Our List) in Feed (`4:5`), Story (`9:16`), and Wide (`16:9`) formats with names hidden by default.

---

## Architecture & Tech Stack

| Layer | Service | Purpose |
|---|---|---|
| **Frontend Hosting** | GitHub Pages | Serves the single-file app (`index.html`), PWA manifest, and brand assets. |
| **Live State & Sync** | Firebase Firestore + Anonymous Auth | Stores room state, streaming config, compact title snapshots, and votes. |
| **Live Catalogue Proxy** | Cloudflare Workers (`v4.0`) | Keeps `TMDB_API_KEY` hidden, enforces origin locking, and queries TMDB live. |
| **Metadata & Artwork** | TMDB API + JustWatch | Regional providers, posters, trailers, cast/crew, and review scores. |

---

## Repository Structure

```text
sofamatch/
├── index.html              # Single-file web application (HTML, CSS, JS)
├── manifest.json           # Web App Manifest for full-screen mobile home screen launch
├── api-config.js           # Points the app to the live Cloudflare Worker URL
├── firebase-config.js      # Public Firebase Web SDK project identifiers
├── cloudflare/
│   └── worker.js           # Version-controlled copy of the live Cloudflare Worker (v4.0)
├── assets/
│   ├── logo-wide.png       # Logo and wordmark for share images
│   ├── logo-square.png     # Square logo and wordmark
│   ├── logo-icon.png       # App icon (icon-maskable.png and apple-touch-icon.png for phones)
│   ├── logo-mark.svg       # The mark on its own
│   ├── favicon.svg         # Single-telly version for browser tabs
│   ├── share-preview.png   # Link preview (1200 x 630)
│   └── fonts/              # Bricolage Grotesque and Figtree (SIL Open Font Licence)
└── data/                   # Legacy static JSON fallback catalogues
```

---

## Security & Privacy Summary

* **No accounts or tracking:** No emails, passwords, advertising cookies, analytics scripts, or third-party font trackers. Only user-chosen display names, emoji icons, selected streaming apps, and swipe votes are stored under an anonymous room ID.
* **GDPR Right to Erasure:** Users can wipe their own swipes and local browser data (**Clear my swipes and leave**) or permanently delete the shared Firestore document (**Delete the room for good**) inside the room hub.
* **Origin-locked API proxy:** `cloudflare/worker.js` enforces an `ALLOWED_ORIGINS` allowlist and validates all query parameters before calling TMDB. `TMDB_API_KEY` is stored encrypted in Cloudflare Secrets and never committed to GitHub.
* **Locked Firestore Rules:** `allow list: if false;` prevents enumerating rooms. Direct `get`, `create`, `update`, and `delete` require Firebase Anonymous Auth, a valid 6 to 10 character room code, and strict schema keys (`p1`, `p2`, `config`, `savedTitles`, `updatedAt`, `createdAt`).

---

## Maintenance & Custom Domain Checklist

When moving the app to a custom domain (e.g. via Cloudflare Registrar or Porkbun), update these four places:

1. **DNS & GitHub Pages:** Add GitHub Pages `A` records (`185.199.108.153`, `.109.153`, `.110.153`, `.111.153`) and `www` `CNAME` (`bwr90.github.io`), then configure the custom domain + **Enforce HTTPS** in GitHub **Settings -> Pages**.
2. **Firebase Auth:** Add the new domain under **Firebase Console -> Authentication -> Settings -> Authorized domains**.
3. **Cloudflare Worker (`ALLOWED_ORIGINS`):** Add `"https://yourdomain.com"` and `"https://www.yourdomain.com"` to `ALLOWED_ORIGINS` at the top of `worker.js`, deploy in Cloudflare, and update `cloudflare/worker.js` in this repo.
4. **Social Preview Meta Tags (`index.html`):** Update `og:url`, `og:image`, and `twitter:image` inside `<head>` to your new domain URL.

*(Note: Share card footers and Room invite links read `window.location.href` dynamically, so they switch to your custom domain automatically.)*

---

## Attribution

This product uses the **TMDB API** but is not endorsed or certified by TMDB. Regional streaming availability data is provided via **JustWatch** through TMDB.

> The repository, `window.SOFAMATCH_API_URL`, the `sofamatch_*` browser storage keys and the `SM3-` backup prefix keep the original project name, so existing rooms and saved picks carry on working.
