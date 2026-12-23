// scripts/update-catalog.mjs
// Zero-dependency Node 20+ weekly catalogue builder for YouBothLike.
// Uses TMDB API (Watch Providers powered by JustWatch) + optional OMDb API.

import fs from "node:fs";
import path from "node:path";

const TMDB_KEY = process.env.TMDB_API_KEY;
const OMDB_KEY = process.env.OMDB_API_KEY || "";

if (!TMDB_KEY) {
  console.error("Missing TMDB_API_KEY secret. Add it in GitHub Settings -> Secrets and variables -> Actions.");
  process.exit(1);
}

const REGIONS = {
  GB: {
    name: "United Kingdom",
    flag: "🇬🇧",
    providers: [
      { slug: "apple",     label: "Apple TV+",     match: /^apple tv(\+| plus)?$/i },
      { slug: "netflix",   label: "Netflix",       match: /^netflix$/i },
      { slug: "prime",     label: "Prime Video",   match: /^amazon prime video$/i },
      { slug: "disney",    label: "Disney+",       match: /^disney plus$/i },
      { slug: "bbc",       label: "BBC iPlayer",   match: /^bbc iplayer$/i },
      { slug: "c4",        label: "Channel 4",     match: /^(channel 4|all 4)$/i },
      { slug: "itvx",      label: "ITVX",          match: /^(itvx|itv hub)$/i },
      { slug: "now",       label: "NOW",           match: /^now( tv)?$/i },
      { slug: "paramount", label: "Paramount+",    match: /^paramount plus$/i }
    ]
  },
  US: {
    name: "United States",
    flag: "🇺🇸",
    providers: [
      { slug: "apple",     label: "Apple TV+",     match: /^apple tv(\+| plus)?$/i },
      { slug: "netflix",   label: "Netflix",       match: /^netflix$/i },
      { slug: "prime",     label: "Prime Video",   match: /^amazon prime video$/i },
      { slug: "disney",    label: "Disney+",       match: /^disney plus$/i },
      { slug: "max",       label: "Max (HBO)",     match: /^(max|hbo max)$/i },
      { slug: "hulu",      label: "Hulu",          match: /^hulu$/i },
      { slug: "peacock",   label: "Peacock",       match: /^peacock( premium)?$/i },
      { slug: "paramount", label: "Paramount+",    match: /^paramount plus$/i }
    ]
  },
  AU: {
    name: "Australia",
    flag: "🇦🇺",
    providers: [
      { slug: "apple",     label: "Apple TV+",     match: /^apple tv(\+| plus)?$/i },
      { slug: "netflix",   label: "Netflix",       match: /^netflix$/i },
      { slug: "prime",     label: "Prime Video",   match: /^amazon prime video$/i },
      { slug: "disney",    label: "Disney+",       match: /^disney plus$/i },
      { slug: "9now",      label: "9Now",          match: /^9now$/i },
      { slug: "iview",     label: "ABC iview",     match: /^abc iview$/i },
      { slug: "stan",      label: "Stan",          match: /^stan$/i },
      { slug: "binge",     label: "Binge",         match: /^binge$/i },
      { slug: "sbs",       label: "SBS On Demand", match: /^sbs on demand$/i }
    ]
  },
  IE: {
    name: "Ireland",
    flag: "🇮🇪",
    providers: [
      { slug: "apple",     label: "Apple TV+",     match: /^apple tv(\+| plus)?$/i },
      { slug: "netflix",   label: "Netflix",       match: /^netflix$/i },
      { slug: "prime",     label: "Prime Video",   match: /^amazon prime video$/i },
      { slug: "disney",    label: "Disney+",       match: /^disney plus$/i },
      { slug: "rte",       label: "RTÉ Player",    match: /^rt[eé] player$/i },
      { slug: "now",       label: "NOW",           match: /^now( tv)?$/i },
      { slug: "c4",        label: "Channel 4",     match: /^(channel 4|all 4)$/i }
    ]
  },
  CA: {
    name: "Canada",
    flag: "🇨🇦",
    providers: [
      { slug: "apple",     label: "Apple TV+",     match: /^apple tv(\+| plus)?$/i },
      { slug: "netflix",   label: "Netflix",       match: /^netflix$/i },
      { slug: "prime",     label: "Prime Video",   match: /^amazon prime video$/i },
      { slug: "disney",    label: "Disney+",       match: /^disney plus$/i },
      { slug: "crave",     label: "Crave",         match: /^crave$/i },
      { slug: "cbc",       label: "CBC Gem",       match: /^cbc gem$/i },
      { slug: "paramount", label: "Paramount+",    match: /^paramount plus$/i }
    ]
  },
  FR: {
    name: "France",
    flag: "🇫🇷",
    providers: [
      { slug: "apple",     label: "Apple TV+",     match: /^apple tv(\+| plus)?$/i },
      { slug: "netflix",   label: "Netflix",       match: /^netflix$/i },
      { slug: "prime",     label: "Prime Video",   match: /^amazon prime video$/i },
      { slug: "disney",    label: "Disney+",       match: /^disney plus$/i },
      { slug: "canal",     label: "Canal+",        match: /^canal\+$/i },
      { slug: "arte",      label: "ARTE",          match: /^arte$/i },
      { slug: "francetv",  label: "France.tv",     match: /^france tv$/i },
      { slug: "max",       label: "Max",           match: /^(max|hbo max)$/i }
    ]
  },
  DE: {
    name: "Germany",
    flag: "🇩🇪",
    providers: [
      { slug: "apple",     label: "Apple TV+",     match: /^apple tv(\+| plus)?$/i },
      { slug: "netflix",   label: "Netflix",       match: /^netflix$/i },
      { slug: "prime",     label: "Prime Video",   match: /^amazon prime video$/i },
      { slug: "disney",    label: "Disney+",       match: /^disney plus$/i },
      { slug: "ard",       label: "ARD Mediathek", match: /^ard mediathek$/i },
      { slug: "zdf",       label: "ZDF",           match: /^zdf$/i },
      { slug: "rtl",       label: "RTL+",          match: /^rtl\+$/i },
      { slug: "wow",       label: "WOW",           match: /^wow$/i }
    ]
  }
};

const GENRE_MAP = {
  28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy", 80: "Crime",
  99: "Documentary", 18: "Drama", 10751: "Family", 14: "Fantasy", 36: "History",
  27: "Horror", 10402: "Musical", 9648: "Mystery", 10749: "Romance",
  878: "Sci-Fi", 53: "Thriller", 10752: "War", 37: "Western",
  10759: "Action", 10765: "Sci-Fi", 10768: "Drama"
};

const sleep = ms => new Promise(r => setTimeout(r, ms));
const detailCache = new Map();
const omdbCache = new Map();

async function tmdb(endpoint, params = {}) {
  const url = new URL(`https://api.themoviedb.org/3${endpoint}`);
  url.searchParams.set("api_key", TMDB_KEY);
  url.searchParams.set("language", "en-US");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const res = await fetch(url);
  if (!res.ok) throw new Error(`TMDB ${res.status} on ${endpoint}`);
  return res.json();
}

async function resolveRegionProviders(regionCode, defs) {
  const [tvList, mvList] = await Promise.all([
    tmdb("/watch/providers/tv", { watch_region: regionCode }),
    tmdb("/watch/providers/movie", { watch_region: regionCode })
  ]);
  const all = [...(tvList.results || []), ...(mvList.results || [])];
  const resolved = [];

  for (const def of defs) {
    const found = all.find(p => def.match.test((p.provider_name || "").trim()));
    if (found) {
      resolved.push({
        slug: def.slug,
        label: def.label,
        tmdbId: found.provider_id,
        logo: found.logo_path ? `https://image.tmdb.org/t/p/w92${found.logo_path}` : ""
      });
    } else {
      console.log(`[${regionCode}] Provider not matched on TMDB: ${def.label}`);
    }
  }
  return resolved;
}

async function getDetails(type, numericId) {
  const key = `${type}_${numericId}`;
  if (detailCache.has(key)) return detailCache.get(key);

  const d = await tmdb(`/${type}/${numericId}`, {
    append_to_response: "videos,external_ids"
  });

  const vids = (d.videos && d.videos.results) || [];
  const yt = vids.find(v => v.site === "YouTube" && v.type === "Trailer" && v.official)
          || vids.find(v => v.site === "YouTube" && v.type === "Trailer")
          || vids.find(v => v.site === "YouTube");

  let airing = false;
  let statusText = "";
  if (type === "tv") {
    const nextEp = d.next_episode_to_air;
    const lastEp = d.last_episode_to_air;
    const today = new Date().toISOString().slice(0, 10);
    if (nextEp && nextEp.air_date && nextEp.air_date >= today) {
      airing = true;
      statusText = `S${nextEp.season_number} · Ep ${nextEp.episode_number} airs ${nextEp.air_date}`;
    } else if (d.number_of_seasons) {
      const sWord = d.number_of_seasons === 1 ? "Season" : "Seasons";
      statusText = d.status === "Ended"
        ? `${d.number_of_seasons} ${sWord} (Complete)`
        : `${d.number_of_seasons} ${sWord}${lastEp ? " · Latest " + (lastEp.air_date || "").slice(0, 4) : ""}`;
    } else {
      statusText = "TV Series";
    }
  } else {
    const yr = (d.release_date || "").slice(0, 4);
    const rt = d.runtime ? `${d.runtime}m` : "";
    statusText = [yr, rt].filter(Boolean).join(" · ") || "Movie";
  }

  let rtScore = null;
  let imdbScore = null;
  const imdbId = d.external_ids && d.external_ids.imdb_id;
  if (OMDB_KEY && imdbId && omdbCache.size < 450) {
    if (omdbCache.has(imdbId)) {
      const cached = omdbCache.get(imdbId);
      rtScore = cached.rt;
      imdbScore = cached.imdb;
    } else {
      try {
        const or = await fetch(`https://www.omdbapi.com/?i=${imdbId}&apikey=${OMDB_KEY}`);
        if (or.ok) {
          const od = await or.json();
          if (od.imdbRating && od.imdbRating !== "N/A") imdbScore = od.imdbRating;
          const rtObj = (od.Ratings || []).find(r => r.Source === "Rotten Tomatoes");
          if (rtObj && rtObj.Value) rtScore = parseInt(rtObj.Value, 10) || null;
          omdbCache.set(imdbId, { rt: rtScore, imdb: imdbScore });
        }
      } catch (e) {}
    }
  }

  const info = { trailerKey: yt ? yt.key : "", airing, status: statusText, rtScore, imdbScore };
  detailCache.set(key, info);
  return info;
}

async function buildRegion(regionCode, cfg) {
  console.log(`\n=== Building ${regionCode} (${cfg.name}) ===`);
  const providers = await resolveRegionProviders(regionCode, cfg.providers);
  const itemsById = new Map();

  for (const prov of providers) {
    for (const type of ["tv", "movie"]) {
      try {
        const res = await tmdb(`/discover/${type}`, {
          watch_region: regionCode,
          with_watch_providers: prov.tmdbId,
          with_watch_monetization_types: "flatrate|free|ads",
          sort_by: "popularity.desc",
          "vote_count.gte": 40,
          page: 1
        });
        const top = (res.results || []).slice(0, 14);
        for (const r of top) {
          const permId = `${type}_${r.id}`;
          if (!itemsById.has(permId)) {
            const firstGenre = (r.genre_ids || []).map(g => GENRE_MAP[g]).find(Boolean) || "Drama";
            itemsById.set(permId, {
              id: permId,
              tmdbId: r.id,
              type,
              title: type === "tv" ? r.name : r.title,
              synopsis: r.overview || "No spoiler-free overview available yet.",
              genre: firstGenre,
              score: r.vote_average ? Math.round(r.vote_average * 10) : null,
              poster: r.poster_path ? `https://image.tmdb.org/t/p/w500${r.poster_path}` : "",
              backdrop: r.backdrop_path ? `https://image.tmdb.org/t/p/w780${r.backdrop_path}` : "",
              providers: [prov.slug],
              airing: false,
              status: "",
              trailerKey: "",
              rtScore: null,
              imdbScore: null
            });
          } else {
            const existing = itemsById.get(permId);
            if (!existing.providers.includes(prov.slug)) existing.providers.push(prov.slug);
          }
        }
        await sleep(80);
      } catch (err) {
        console.warn(`[${regionCode}] Failed ${prov.label} (${type}):`, err.message);
      }
    }
  }

  const items = Array.from(itemsById.values());
  console.log(`[${regionCode}] Enriching ${items.length} unique titles...`);
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    try {
      const det = await getDetails(it.type, it.tmdbId);
      it.trailerKey = det.trailerKey;
      it.airing = det.airing;
      it.status = det.status;
      it.rtScore = det.rtScore;
      it.imdbScore = det.imdbScore;
      await sleep(50);
    } catch (e) {}
  }

  items.sort((a, b) => (b.rtScore || b.score || 0) - (a.rtScore || a.score || 0));

  const out = {
    region: regionCode,
    countryName: cfg.name,
    flag: cfg.flag,
    updatedAt: new Date().toISOString(),
    providers: providers.map(({ slug, label, logo }) => ({ slug, label, logo })),
    items
  };

  fs.mkdirSync(path.join("data"), { recursive: true });
  fs.writeFileSync(path.join("data", `${regionCode}.json`), JSON.stringify(out));
  console.log(`[${regionCode}] Saved data/${regionCode}.json (${items.length} titles).`);
}

async function main() {
  for (const [code, cfg] of Object.entries(REGIONS)) {
    await buildRegion(code, cfg);
  }
  console.log("\nAll regional catalogs updated!");
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
