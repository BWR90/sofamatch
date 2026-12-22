// =========================================================================
// SOFAMATCH — LIVE TMDB PROXY v4 (Cloudflare Worker — Hardened + Rich Details)
// Security upgrades:
//  - Strict Origin / Referer allowlist (blocks unauthorized third-party use)
//  - Strict parameter validation before calling TMDB
//  - Always sorts by highest TMDB rating (vote_average.desc) with 150-vote
//    quality floor + true totalResults passthrough
// =========================================================================

// Add your custom domain here later (e.g. "https://sofamatch.app", "https://www.sofamatch.app")
const ALLOWED_ORIGINS = [
  "https://youbothlike.com",
  "https://www.youbothlike.com",
  "https://bwr90.github.io"
];

const GENRE_TO_TMDB = {
  action:      { movie: [28, 12], tv: [10759] },
  animation:   { movie: [16],     tv: [16] },
  comedy:      { movie: [35],     tv: [35] },
  crime:       { movie: [80],     tv: [80] },
  documentary: { movie: [99],     tv: [99] },
  drama:       { movie: [18],     tv: [18] },
  family:      { movie: [10751],  tv: [10751, 10762] },
  fantasy:     { movie: [14],     tv: [10765] },
  history:     { movie: [36],     tv: [10768] },
  horror:      { movie: [27],     tv: [27] },
  musical:     { movie: [10402],  tv: [10402] },
  mystery:     { movie: [9648],   tv: [9648] },
  reality:     { movie: [],       tv: [10764, 10767] },
  romance:     { movie: [10749],  tv: [10749] },
  scifi:       { movie: [878],    tv: [10765] },
  thriller:    { movie: [53],     tv: [53, 9648] },
  war:         { movie: [10752],  tv: [10768] },
  western:     { movie: [37],     tv: [37] }
};

const TMDB_GENRE_LABEL = {
  28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy", 80: "Crime",
  99: "Documentary", 18: "Drama", 10751: "Family", 14: "Fantasy", 36: "History",
  27: "Horror", 10402: "Musical", 9648: "Mystery", 10749: "Romance",
  878: "Sci-Fi", 53: "Thriller", 10752: "War", 37: "Western",
  10759: "Action", 10762: "Kids", 10764: "Reality", 10765: "Sci-Fi",
  10766: "Soap", 10767: "Talk", 10768: "Drama"
};

function getMatchedOrigin(request) {
  const origin = request.headers.get("Origin");
  if (origin && ALLOWED_ORIGINS.includes(origin)) return origin;
  const referer = request.headers.get("Referer");
  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (ALLOWED_ORIGINS.includes(refOrigin)) return refOrigin;
    } catch (e) {}
  }
  return null;
}

function buildHeaders(matchedOrigin, maxAge = 1800) {
  const h = {
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    "Vary": "Origin",
    "Cache-Control": maxAge > 0 ? `public, max-age=${maxAge}` : "no-store"
  };
  if (matchedOrigin) {
    h["Access-Control-Allow-Origin"] = matchedOrigin;
    h["Access-Control-Allow-Methods"] = "GET, OPTIONS";
    h["Access-Control-Allow-Headers"] = "Content-Type";
  }
  return h;
}

function jsonRes(data, status = 200, maxAge = 1800, matchedOrigin = null) {
  return new Response(JSON.stringify(data), {
    status,
    headers: buildHeaders(matchedOrigin, maxAge)
  });
}

function cleanRegion(raw) {
  const cc = String(raw || "GB").toUpperCase().replace(/[^A-Z]/g, "");
  return cc.length === 2 ? cc : "GB";
}

function cleanProviders(raw) {
  const parts = String(raw || "")
    .split("|")
    .map(p => p.replace(/[^0-9]/g, ""))
    .filter(Boolean)
    .slice(0, 20);
  return parts;
}

function cleanLangs(raw) {
  const v = String(raw || "").trim().toLowerCase();
  if (!v || v === "all") return [""];
  const parts = v.split(",")
    .map(l => l.replace(/[^a-z]/g, ""))
    .filter(l => l.length === 2)
    .slice(0, 4);
  return parts.length ? parts : [""];
}

function cleanExcludeGenres(raw) {
  return String(raw || "")
    .toLowerCase()
    .split(",")
    .map(s => s.replace(/[^a-z]/g, ""))
    .filter(s => Boolean(GENRE_TO_TMDB[s]))
    .slice(0, 15);
}

async function tmdbFetch(path, params, apiKey, cacheTtl = 3600) {
  const url = new URL(`https://api.themoviedb.org/3${path}`);
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("language", "en-US");
  for (const [k, v] of Object.entries(params || {})) {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, String(v));
  }
  const res = await fetch(url.toString(), { cf: { cacheTtl, cacheEverything: true } });
  if (!res.ok) throw new Error(`TMDB HTTP ${res.status}`);
  return res.json();
}

function getEraDates(era, recent) {
  const today = new Date();
  const fmt = d => d.toISOString().slice(0, 10);
  if (recent === "1" || recent === "true") {
    const past = new Date(today.getTime() - 35 * 86400000);
    return { gte: fmt(past), lte: fmt(today) };
  }
  if (era === "2025-2026") return { gte: "2025-01-01", lte: fmt(today) };
  if (era === "2020s")     return { gte: "2020-01-01", lte: fmt(today) };
  if (era === "2010s")     return { gte: "2010-01-01", lte: "2019-12-31" };
  if (era === "2000s")     return { gte: "2000-01-01", lte: "2009-12-31" };
  if (era === "pre2000")   return { gte: "",           lte: "1999-12-31" };
  return { gte: "", lte: "" };
}

function mapExcludedIds(slugList, mediaType) {
  const ids = new Set();
  for (const slug of slugList) {
    const entry = GENRE_TO_TMDB[slug];
    if (entry && entry[mediaType]) entry[mediaType].forEach(id => ids.add(id));
  }
  return Array.from(ids).join(",");
}

function normalizeItem(r, mediaType, selectedProviders) {
  const rawDate = mediaType === "tv" ? (r.first_air_date || "") : (r.release_date || "");
  const year = rawDate ? rawDate.slice(0, 4) : "";
  const genreIds = r.genre_ids || [];
  const firstGenre = genreIds.map(g => TMDB_GENRE_LABEL[g]).find(Boolean) || "Drama";
  const exactScore = typeof r.vote_average === "number" ? Number(r.vote_average.toFixed(3)) : 0;
  return {
    id: `${mediaType}_${r.id}`,
    tmdbId: r.id,
    type: mediaType,
    title: mediaType === "tv" ? (r.name || r.original_name || "Untitled") : (r.title || r.original_title || "Untitled"),
    synopsis: r.overview || "Tap Info for full details and trailer.",
    genre: firstGenre,
    genreIds,
    lang: r.original_language || "en",
    year,
    releaseDate: rawDate,
    score: exactScore ? Math.round(exactScore * 10) : null,
    exactScore,
    voteCount: r.vote_count || 0,
    popularity: r.popularity || 0,
    poster: r.poster_path ? `https://image.tmdb.org/t/p/w500${r.poster_path}` : "",
    backdrop: r.backdrop_path ? `https://image.tmdb.org/t/p/w780${r.backdrop_path}` : "",
    providers: selectedProviders,
    status: year ? `${year} · ${mediaType === "tv" ? "TV Series" : "Movie"}` : (mediaType === "tv" ? "TV Series" : "Movie"),
    airing: false,
    trailerKey: ""
  };
}

async function runDiscoverBatch({ region, providersParam, selectedProviders, mediaTypes, langs, excludeSlugs, minScore, dates, page, minVotes, apiKey }) {
  const calls = [];
  for (const mt of mediaTypes) {
    const withoutGenres = mapExcludedIds(excludeSlugs, mt);
    for (const lang of langs) {
      const p = {
        watch_region: region,
        with_watch_monetization_types: "flatrate|free|ads",
        sort_by: "vote_average.desc",
        page,
        include_adult: "false",
        "vote_count.gte": minVotes
      };
      if (providersParam) p.with_watch_providers = providersParam;
      if (lang) p.with_original_language = lang;
      if (withoutGenres) p.without_genres = withoutGenres;
      if (minScore > 0) p["vote_average.gte"] = minScore;
      if (dates.gte) p[mt === "tv" ? "first_air_date.gte" : "primary_release_date.gte"] = dates.gte;
      if (dates.lte) p[mt === "tv" ? "first_air_date.lte" : "primary_release_date.lte"] = dates.lte;

      calls.push(
        tmdbFetch(`/discover/${mt}`, p, apiKey, 1800)
          .then(res => ({ mt, res }))
          .catch(() => ({ mt, res: { results: [], total_pages: 0, total_results: 0 } }))
      );
    }
  }

  const results = await Promise.all(calls);
  const seen = new Map();
  let maxPages = 0;
  let totalResults = 0;

  for (const { mt, res } of results) {
    const tp = Math.min(res.total_pages || 0, 500);
    if (tp > maxPages) maxPages = tp;
    totalResults += Math.min(res.total_results || 0, 10000);
    for (const r of (res.results || [])) {
      const item = normalizeItem(r, mt, selectedProviders);
      if (!seen.has(item.id)) seen.set(item.id, item);
    }
  }

  const items = Array.from(seen.values()).sort(
    (a, b) => (b.exactScore || 0) - (a.exactScore || 0)
           || (b.voteCount || 0) - (a.voteCount || 0)
           || (b.popularity || 0) - (a.popularity || 0)
  );

  return { items, maxPages, totalResults };
}

export default {
  async fetch(request, env) {
    const matchedOrigin = getMatchedOrigin(request);
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    // Preflight CORS
    if (request.method === "OPTIONS") {
      if (!matchedOrigin) return new Response(null, { status: 403 });
      return new Response(null, { status: 204, headers: buildHeaders(matchedOrigin, 0) });
    }

    if (request.method !== "GET") {
      return jsonRes({ error: "Method not allowed" }, 405, 0, matchedOrigin);
    }

    const apiKey = env.TMDB_API_KEY;

    // Public health check (so you can click your .workers.dev link in Chrome to verify status)
    if (path === "/" || path === "/health") {
      return jsonRes({
        ok: true,
        version: "4.0",
        service: "SofaMatch Live TMDB Proxy",
        originLocked: true,
        allowedOrigins: ALLOWED_ORIGINS,
        sortBy: "vote_average.desc",
        hasApiKey: Boolean(apiKey)
      }, 200, 60, matchedOrigin);
    }

    // Strict origin enforcement on all TMDB data endpoints
    if (!matchedOrigin) {
      return jsonRes({
        error: "Forbidden: this SofaMatch proxy only accepts requests from authorised SofaMatch origins."
      }, 403, 0, null);
    }

    if (!apiKey) {
      return jsonRes({ error: "Missing TMDB_API_KEY secret in Cloudflare Worker Settings." }, 500, 0, matchedOrigin);
    }

    try {
      if (path === "/regions") {
        const data = await tmdbFetch("/watch/providers/regions", {}, apiKey, 86400);
        const regions = (data.results || [])
          .map(r => ({ code: r.iso_3166_1, name: r.english_name || r.native_name || r.iso_3166_1 }))
          .sort((a, b) => a.name.localeCompare(b.name));
        return jsonRes({ regions }, 200, 86400, matchedOrigin);
      }

      if (path === "/providers") {
        const region = cleanRegion(url.searchParams.get("region"));
        const [tvRes, mvRes] = await Promise.all([
          tmdbFetch("/watch/providers/tv", { watch_region: region }, apiKey, 43200),
          tmdbFetch("/watch/providers/movie", { watch_region: region }, apiKey, 43200)
        ]);
        const byId = new Map();
        for (const p of [...(tvRes.results || []), ...(mvRes.results || [])]) {
          const prio = (p.display_priorities && p.display_priorities[region] !== undefined)
            ? p.display_priorities[region]
            : (p.display_priority ?? 999);
          const existing = byId.get(p.provider_id);
          if (!existing || prio < existing.priority) {
            byId.set(p.provider_id, {
              id: String(p.provider_id),
              name: p.provider_name,
              logo: p.logo_path ? `https://image.tmdb.org/t/p/w92${p.logo_path}` : "",
              priority: prio
            });
          }
        }
        const providers = Array.from(byId.values()).sort((a, b) => a.priority - b.priority || a.name.localeCompare(b.name));
        return jsonRes({ region, providers }, 200, 43200, matchedOrigin);
      }

      if (path === "/discover") {
        const region = cleanRegion(url.searchParams.get("region"));
        const selectedProviders = cleanProviders(url.searchParams.get("providers"));
        const providersParam = selectedProviders.join("|");
        const rawType = url.searchParams.get("type") || "all";
        const type = ["all", "tv", "movie"].includes(rawType) ? rawType : "all";
        const page = Math.max(1, Math.min(500, parseInt(url.searchParams.get("page") || "1", 10) || 1));
        const langs = cleanLangs(url.searchParams.get("langs"));
        const excludeSlugs = cleanExcludeGenres(url.searchParams.get("excludeGenres"));
        const minScore = Math.max(0, Math.min(10, parseFloat(url.searchParams.get("minScore") || "0") || 0));
        const rawEra = url.searchParams.get("era") || "all";
        const era = ["all", "2025-2026", "2020s", "2010s", "2000s", "pre2000"].includes(rawEra) ? rawEra : "all";
        const recent = url.searchParams.get("recent") === "1" ? "1" : "0";

        const dates = getEraDates(era, recent);
        const mediaTypes = type === "tv" ? ["tv"] : type === "movie" ? ["movie"] : ["tv", "movie"];

        let minVotes = recent === "1" ? 15 : 150;
        let batch = await runDiscoverBatch({
          region, providersParam, selectedProviders, mediaTypes, langs,
          excludeSlugs, minScore, dates, page, minVotes, apiKey
        });

        if (batch.items.length === 0 && page === 1 && minVotes > 25) {
          minVotes = 25;
          batch = await runDiscoverBatch({
            region, providersParam, selectedProviders, mediaTypes, langs,
            excludeSlugs, minScore, dates, page, minVotes, apiKey
          });
        }

        return jsonRes({
          region,
          page,
          totalPages: batch.maxPages,
          totalResults: batch.totalResults,
          hasMore: page < batch.maxPages,
          sortBy: "vote_average.desc",
          minVotes,
          items: batch.items
        }, 200, 1800, matchedOrigin);
      }

      if (path === "/details") {
        const type = url.searchParams.get("type") === "movie" ? "movie" : "tv";
        const id = (url.searchParams.get("id") || "").replace(/[^0-9]/g, "");
        const region = cleanRegion(url.searchParams.get("region"));
        if (!id || id.length > 10) return jsonRes({ error: "Invalid id" }, 400, 0, matchedOrigin);

        const extraAppend = type === "tv"
          ? "videos,watch/providers,credits,content_ratings"
          : "videos,watch/providers,credits,release_dates";
        const d = await tmdbFetch(`/${type}/${id}`, { append_to_response: extraAppend }, apiKey, 21600);

        const vids = (d.videos && d.videos.results) || [];
        const yt = vids.find(v => v.site === "YouTube" && v.type === "Trailer" && v.official)
                || vids.find(v => v.site === "YouTube" && v.type === "Trailer")
                || vids.find(v => v.site === "YouTube" && v.type === "Teaser")
                || vids.find(v => v.site === "YouTube");

        const regWatch = (d["watch/providers"] && d["watch/providers"].results && d["watch/providers"].results[region]) || {};
        const flatProvs = [...(regWatch.flatrate || []), ...(regWatch.free || []), ...(regWatch.ads || [])];
        const provNames = Array.from(new Set(flatProvs.map(p => p.provider_name))).slice(0, 6);

        const genres = (d.genres || []).map(g => g.name).filter(Boolean);
        const cast = ((d.credits && d.credits.cast) || []).slice(0, 6).map(c => ({
          name: c.name || "",
          character: c.character || ""
        })).filter(c => c.name);

        let creatorsLabel = type === "tv" ? "Created by" : "Directed by";
        let creators = [];
        if (type === "tv") {
          creators = (d.created_by || []).map(c => c.name).filter(Boolean).slice(0, 4);
        } else {
          creators = ((d.credits && d.credits.crew) || [])
            .filter(c => c.job === "Director")
            .map(c => c.name)
            .filter(Boolean)
            .slice(0, 3);
        }

        const writers = ((d.credits && d.credits.crew) || [])
          .filter(c => c.job === "Writer" || c.job === "Screenplay" || c.job === "Story")
          .map(c => c.name)
          .filter((v, idx, arr) => v && arr.indexOf(v) === idx)
          .slice(0, 3);

        let ageRating = "";
        if (type === "tv" && d.content_ratings && Array.isArray(d.content_ratings.results)) {
          const list = d.content_ratings.results;
          const pick = list.find(x => x.iso_3166_1 === region && x.rating)
                    || list.find(x => x.iso_3166_1 === "GB" && x.rating)
                    || list.find(x => x.iso_3166_1 === "US" && x.rating);
          if (pick) ageRating = pick.rating;
        } else if (type === "movie" && d.release_dates && Array.isArray(d.release_dates.results)) {
          const list = d.release_dates.results;
          const findCert = cc => {
            const entry = list.find(x => x.iso_3166_1 === cc);
            if (!entry || !Array.isArray(entry.release_dates)) return "";
            const withCert = entry.release_dates.find(r => r.certification && r.certification.trim());
            return withCert ? withCert.certification.trim() : "";
          };
          ageRating = findCert(region) || findCert("GB") || findCert("US");
        }

        let status = "";
        let runtimeText = "";
        let yearsSpan = "";
        let seriesState = d.status || "";
        let networks = [];

        if (type === "tv") {
          const n = d.number_of_seasons;
          const eps = d.number_of_episodes;
          const startYr = (d.first_air_date || "").slice(0, 4);
          const endYr = (d.last_air_date || "").slice(0, 4);
          if (startYr) {
            if (seriesState === "Ended" || seriesState === "Canceled") {
              yearsSpan = (endYr && endYr !== startYr) ? `${startYr}–${endYr}` : startYr;
            } else {
              yearsSpan = `${startYr}–Present`;
            }
          }
          const epRt = (Array.isArray(d.episode_run_time) && d.episode_run_time[0])
            || (d.last_episode_to_air && d.last_episode_to_air.runtime)
            || 0;
          if (epRt) runtimeText = `~${epRt}m / ep`;
          networks = (d.networks || []).map(x => x.name).filter(Boolean).slice(0, 3);
          const parts = [];
          if (n) parts.push(`${n} Season${n === 1 ? "" : "s"}`);
          if (eps) parts.push(`${eps} Episodes`);
          if (yearsSpan) parts.push(yearsSpan);
          status = parts.join(" · ") || "TV Series";
        } else {
          const yr = (d.release_date || "").slice(0, 4);
          yearsSpan = yr;
          if (d.runtime) {
            const hrs = Math.floor(d.runtime / 60);
            const mins = d.runtime % 60;
            runtimeText = hrs ? `${hrs}h ${mins}m` : `${mins}m`;
          }
          status = [yr, runtimeText].filter(Boolean).join(" · ") || "Movie";
        }

        return jsonRes({
          id: `${type}_${id}`,
          trailerKey: yt ? yt.key : "",
          status,
          tagline: d.tagline || "",
          synopsis: d.overview || "",
          genres,
          cast,
          creatorsLabel,
          creators,
          writers,
          networks,
          runtimeText,
          yearsSpan,
          seriesState,
          ageRating,
          seasonsCount: d.number_of_seasons || null,
          episodesCount: d.number_of_episodes || null,
          voteAverage: typeof d.vote_average === "number" ? Number(d.vote_average.toFixed(1)) : null,
          voteCount: d.vote_count || 0,
          backdrop: d.backdrop_path ? `https://image.tmdb.org/t/p/w780${d.backdrop_path}` : "",
          providerNames: provNames
        }, 200, 21600, matchedOrigin);
      }

      return jsonRes({ error: "Unknown endpoint" }, 404, 60, matchedOrigin);
    } catch (err) {
      return jsonRes({ error: err.message || "Proxy error" }, 502, 0, matchedOrigin);
    }
  }
};
