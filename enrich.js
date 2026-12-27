#!/usr/bin/env node
/**
 * Enriches titles with IMDb IDs + poster art from Cinemeta (Stremio's own
 * IMDb-backed metadata addon — free, no API key).
 *
 * For every unique title known to the addon (alerts in titles.json +
 * per-platform titles in catalog-data.json) it searches Cinemeta by name,
 * accepts a candidate only when the normalized name matches exactly and
 * the year is within 1, then stores { imdbId, poster, background,
 * imdbRating, genres, runtime, videos } in enrich-cache.json.
 *
 * With an IMDb ID, a title's Stremio detail page is the standard one:
 * the user's installed metadata addons (e.g. AIO Metadata) and stream
 * addons can attach to it. The poster is also embedded in our own
 * catalog responses so Discover rows show art immediately.
 *
 * Cached results (including misses, as { imdbId: null }) are not
 * re-queried; run with --force to redo everything.
 *
 * Usage: node enrich.js [--force]   (part of `npm run build`)
 */
const fs = require("fs");
const path = require("path");
const { parseRawTitle, loadOtherBaseline } = require("./addon");

const DIR = __dirname;
const CACHE_PATH = path.join(DIR, "enrich-cache.json");
const CINEMETA = "https://v3-cinemeta.strem.io";
const FORCE = process.argv.includes("--force");

const keyOf = (t) => `${t.type}|${t.name.toLowerCase()}|${t.year || ""}`;
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// Full episode shape for series metas: Stremio/Nuvio render the season
// and episode picker from the meta's videos array, and stream addons
// attach to each episode's id (tt…:season:episode). Storing only
// id/season/episode (the pre-2026-11-30 shape) leaves series pages with
// no episodes and nothing to play.
const mapVideo = (v) => ({
  id: v.id,
  title: v.title || v.name || `Episode ${v.episode}`,
  season: v.season,
  episode: v.episode,
  released: v.released || null,
  overview: v.overview || null,
  thumbnail: v.thumbnail || null,
});

function collectTitles() {
  const out = new Map();
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(DIR, "titles.json"), "utf8"));
    for (const r of raw) {
      const t = parseRawTitle(r.title, r.platform, {});
      out.set(keyOf(t), t);
    }
  } catch (_) {}
  try {
    const data = JSON.parse(fs.readFileSync(path.join(DIR, "catalog-data.json"), "utf8"));
    for (const k of Object.keys(data)) {
      for (const t of data[k].titles || []) out.set(keyOf(t), t);
    }
  } catch (_) {}
  for (const t of loadOtherBaseline()) out.set(keyOf(t), t);
  return [...out.values()];
}

async function getJson(url) {
  const r = await fetch(url, { headers: { "User-Agent": "access-bollywood-addon/1.2" } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

// Manual fixes where Cinemeta/IMDb uses a different title
// (key format: type|lowercased name|year).
const OVERRIDES = {
  "movie|manmarziyaan|2018": "tt5474036", // Cinemeta lists it as "Husband Material"
  "movie|sardaarji 3|": "tt33022037", // Cinemeta search lists it as "Sardaar Ji 3"
  "movie|the vvaan: force of the forest|2026": "tt34498564", // Cinemeta/IMDb spell it "Forrest" (double r)
  "movie|the vvaan|2026": "tt34498564", // short-name entry in other-baseline.json, same film
  "movie|aadarsha kutumbam house no: 47 - ak47|": "tt30768979", // Cinemeta spells it "AK 47" (with a space)
  "movie|ishaara – a campus beats movie|": "tt52595852", // Cinemeta/IMDb spell it "Ishaara: A Campus Beats Movie" (colon, not en-dash)
  "movie|sarvagunn sampann|": "tt28091134", // Cinemeta/IMDb spell it "Sarvgunn Sampann" (one 'a' after Sarv)
  "series|the curse of parnashavari|": "tt29496725", // Cinemeta lists it as "Parnashavarir Shaap" (Bengali title)
  "series|the curse of parnashavari|2023": "tt29496725", // same, year variant
  "series|parineeta: a love story|": "tt33014566", // Cinemeta/IMDb list it as "Parineeta" (2024 hoichoi series)
  "series|parineeta: a love story|2024": "tt33014566", // same, year variant
  "movie|cult|": "tt33334281", // Kannada Cult (Zaid Khan/Rachita Ram, JioHotstar Nov 30 Hindi-dubbed); bare-name search matched Telugu #Cult tt36915004
  "movie|courage|": "tt31465096", // 2025 Indo-American film (Sharib Hashmi); bare-name search matched a 2011 Polish film tt2062714
};

// Plot summaries for matched titles whose Cinemeta/IMDb entry has no
// description yet (keyed by IMDb id). Applied only when the cached
// description is empty, so a real IMDb description replaces these
// automatically once one exists upstream. Added 2026-12-18 after
// Udta Teer showed the "New on Netflix" fallback on the TV.
const DESCRIPTION_OVERRIDES = {
  tt39139918: "Samson Joseph, an aspiring screenwriter working part-time as a pizza delivery agent, has his ordinary life upended when mysterious powers thrust him into a fantasy adventure. Sandeep Pradeep, Mukesh and Miya George star in this Malayalam superhero film, streaming in Hindi dub too.", // Cosmic Samson
  tt44090225: "Madhu, a school bus driver in Kochi about to marry Annie and build a quiet life with her and her young daughter, has his past dragged back when police reopen a 23-year-old missing-girl cold case that points at him. Kunchacko Boban, Suraj Venjaramoodu and Anu Sithara star in this Malayalam crime mystery, streaming in Hindi dub too.", // Hail Mary
  tt31806773: "Bilal Ahmed, a Pakistani spy living in India as counter-terrorism officer Major Vikrant Thapar, loses his memory in an accident and wakes up believing he truly is the Indian officer he was impersonating. Now hunting his own sleeper network while his marriage strains, he has to work out which side he belongs to. Ayushmann Khurrana and Sara Ali Khan star in this spy comedy.", // Udta Teer
  tt30768979: "Chittibabu, a debt-ridden bank employee whose family is drowning in problems, wins a ₹100 crore lottery and moves them into a gated-community villa before the money even arrives. The celebration draws a dacoit gang that targets wealthy families, and the ordinary-looking household has to fight for survival inside its own home. Venkatesh and Srinidhi Shetty star.", // Aadarsha Kutumbam House No: 47 - AK47
  tt35682855: "Surya and Iyal, hotel-management graduates married against their families' wishes, sink their savings and loans into a heritage bungalow in a hill station to open a homestay. A powerful local figure who wants the property subjects them to intimidation and threats, until one violent night turns their dream home into a fight for survival. Ashok Selvan and Preity Mukhundhan star.", // Anbil Avan
  tt32324552: "In 1870s Rayalaseema, warrior Ranabaali — said to be born for a purpose and to live only until he fulfils it — marries Jayamma as famine devastates the region. When British officials keep exporting grain to London while people starve, he rises in armed rebellion against the colonial administration. Vijay Deverakonda, Rashmika Mandanna and Arnold Vosloo star.", // Ranabaali
  tt2137241: "Eight years after Magik's comeback, the band has drifted apart: Adi has exiled himself to Meghalaya, haunted by the failure of their music label and a young artist's death, while Joe and KD run a Mumbai club. A young programmer's recording, carried in by a sarod student, pulls the old friends back together with new members. Farhan Akhtar, Arjun Rampal, Shraddha Kapoor and Purab Kohli star.", // Rock On 2
  tt32634611: "After a young woman is raped and murdered, DCP Raman Kumar's team arrests four suspects — who are then shot dead during a late-night crime reconstruction, officially in self-defence. As the public hails him a hero, vigilance officer DCP Ajooni Kohli investigates whether the encounter was staged, pitting due process against instant justice. Kareena Kapoor Khan and Prithviraj Sukumaran star in Meghna Gulzar's thriller.", // Daayra
  tt34339725: "Set during the first season of the series: Kaleen Bhaiya needs election funds and expands the drug trade, sending Guddu and Bablu to strike a deal with Jaisalmer druglord Babban Yadav — who secretly plans to kill Kaleen and take Mirzapur's throne, while Beena plots her own betrayal at home. Pankaj Tripathi, Ali Fazal, Jitendra Kumar and Divyenndu return.", // Mirzapur: The Movie
  tt34284946: "Dan John, a wealthy compulsive gambler deep in debt to a cricket-betting syndicate, loses his hand in a crash and receives a transplant. The new hand seems to have a will of its own — it belonged to a cricketer who died with unfinished business, and it drags Dan into settling the dead man's scores. Dulquer Salmaan and Antony Varghese star.", // I'm Game
  tt38990864: "Kuttan, finally marrying Sharmila after years of waiting, is killed by masked intruders on his wedding night — then wakes up on the morning of the wedding day again. With a once-in-3,000-years comet over Kerala, he relives the day in a loop, trying to protect his bride and survive until sunrise. Sajin Gopu and Nikhila Vimal star in this time-loop comedy.", // Dhoomakethu
  tt22797990: "Aamir Ali, a quiet textile-shop owner in Kozhikode, sees his father framed in a gold-smuggling case and discovers his estranged grandfather was once a feared name in the gold trade. Forced into that world to clear his family, he builds an international smuggling empire and takes on the rivals who destroyed his home. Prithviraj Sukumaran and Mohanlal star.", // Khalifa
};

// Descriptions Cinemeta/IMDb currently gets wrong for the matched ID, so
// the manual summary must replace (not just fill) the cached text.
// Added 2026-12-18 after a full-catalog audit (the Courage fix prompted
// checking every entry, not just the flagged ones).
const FORCE_DESCRIPTION_OVERRIDES = {
  // Dalimb (Zee5, Jitendra Kumar): poster and ID are right, but Cinemeta's
  // meta text is for a 2012 documentary, "Sex in the Comix".
  tt40415766: "Suraaj, a folk artist and widowed father, moves to a Mumbai high-rise with his young son Adi — who then vanishes inside the building. As Inspector Nimisha investigates, Suraaj's grief, guilt and the folklore he performs blur into the search, and every answer raises a darker question. Jitendra Kumar and Priya Bapat star in this Hindi psychological thriller.",
  // Love, Scam aur Dhokha: IMDb text says "200 Indian rupees" — the
  // alleged fraud was ₹200 crore.
  tt52595848: "The story of Sukesh Chandrashekhar, the alleged conman accused of running a ₹200 crore extortion and impersonation racket — reportedly from inside Delhi's Tihar jail — with Bollywood names drawn into the investigation. From the team behind Curry & Cyanide.",
};

async function enrichOne(t) {
  const override = OVERRIDES[keyOf(t)];
  if (override) {
    const full = await getJson(`${CINEMETA}/meta/${t.type}/${override}.json`);
    const meta = full.meta || {};
    return {
      imdbId: override,
      poster: meta.poster || null,
      background: meta.background || null,
      imdbRating: meta.imdbRating || null,
      genres: meta.genres || null,
      runtime: meta.runtime || null,
      description: meta.description || null,
      videos: (meta.videos || []).map(mapVideo).slice(0, 500),
    };
  }
  const q = encodeURIComponent(t.name);
  const search = await getJson(`${CINEMETA}/catalog/${t.type}/top/search=${q}.json`);
  const metas = search.metas || [];
  const wantYear = t.year ? parseInt(t.year, 10) : null;
  const candidates = metas
    .filter((m) => norm(m.name) === norm(t.name))
    .map((m) => {
      const y = parseInt(String(m.releaseInfo || "").slice(0, 4), 10);
      return { m, yearDiff: wantYear && Number.isFinite(y) ? Math.abs(y - wantYear) : 99 };
    })
    // Movies: our year is the release year, require it within 1.
    // Series: our year is the alerted season's year while Cinemeta's is
    // the show's start year, so accept any year, closest first.
    .filter((c) => t.type === "series" || !wantYear || c.yearDiff <= 1)
    .sort((a, b) => a.yearDiff - b.yearDiff);
  if (!candidates.length) return { imdbId: null };
  const best = candidates[0].m;
  const full = await getJson(`${CINEMETA}/meta/${t.type}/${best.id}.json`);
  const meta = full.meta || {};
  return {
    imdbId: best.id,
    poster: meta.poster || best.poster || null,
    background: meta.background || null,
    imdbRating: meta.imdbRating || null,
    genres: meta.genres || null,
    runtime: meta.runtime || null,
    description: meta.description || null,
    videos: (meta.videos || []).map(mapVideo).slice(0, 500),
  };
}

(async () => {
  let cache = {};
  if (!FORCE) {
    try { cache = JSON.parse(fs.readFileSync(CACHE_PATH, "utf8")); } catch (_) {}
  }
  const titles = collectTitles();
  let matched = 0, missed = 0, skipped = 0;
  for (const t of titles) {
    const key = keyOf(t);
    if (cache[key]) { skipped++; if (cache[key].imdbId) matched++; else missed++; continue; }
    try {
      cache[key] = await enrichOne(t);
    } catch (e) {
      cache[key] = { imdbId: null, error: String(e.message || e) };
    }
    if (cache[key].imdbId) { matched++; console.log(`  ✓ ${t.name} (${t.year || "?"}) → ${cache[key].imdbId}`); }
    else { missed++; console.log(`  ✗ ${t.name} (${t.year || "?"}) — no Cinemeta match`); }
    fs.writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 1));
    await sleep(120);
  }
  fs.writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 1));
  console.log(`Enrichment: ${matched} matched, ${missed} unmatched, ${skipped} cached (${titles.length} titles)`);

  // Series episode refresh (2026-11-30): cache entries enriched before
  // mapVideo stored videos without titles, which isn't enough for
  // Stremio/Nuvio to render an episode list. Re-fetch the Cinemeta meta
  // for any matched series whose stored videos lack titles and store
  // the full episode shape.
  let refreshed = 0;
  for (const t of titles) {
    if (t.type !== "series") continue;
    const e = cache[keyOf(t)];
    if (!e || !e.imdbId) continue;
    if (e.videos && e.videos.length && e.videos.every((v) => v.title)) continue;
    try {
      const full = await getJson(`${CINEMETA}/meta/series/${e.imdbId}.json`);
      e.videos = ((full.meta || {}).videos || []).map(mapVideo).slice(0, 500);
      refreshed++;
      console.log(`  ↻ ${t.name} — episode list refreshed (${e.videos.length} episodes)`);
    } catch (_) {}
    await sleep(120);
  }
  if (refreshed) fs.writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 1));
  console.log(`Series episode refresh: ${refreshed} series updated`);

  // Description backfill (user request, 2026-12-13): catalog shows the
  // IMDb/Cinemeta plot description instead of "New on <platform>".
  let descFilled = 0;
  for (const t of titles) {
    const e = cache[keyOf(t)];
    if (!e || !e.imdbId || e.description) continue;
    try {
      const full = await getJson(`${CINEMETA}/meta/${t.type}/${e.imdbId}.json`);
      e.description = (full.meta || {}).description || null;
      if (e.description) descFilled++;
    } catch (_) {}
    await sleep(60);
  }
  // Manual plot summaries where Cinemeta still has none (see
  // DESCRIPTION_OVERRIDES). Only fills empty descriptions.
  let descOverridden = 0;
  for (const key of Object.keys(cache)) {
    const e = cache[key];
    if (!e || !e.imdbId) continue;
    const forced = FORCE_DESCRIPTION_OVERRIDES[e.imdbId];
    if (forced && e.description !== forced) { e.description = forced; descOverridden++; continue; }
    if (e.description) continue;
    const manual = DESCRIPTION_OVERRIDES[e.imdbId];
    if (manual) { e.description = manual; descOverridden++; }
  }
  if (descFilled || descOverridden) fs.writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 1));
  console.log(`Description backfill: ${descFilled} descriptions added, ${descOverridden} manual summaries applied`);

  // Poster liveness (user request, 2026-11-30): the catalog drops titles
  // whose poster doesn't actually load. Metahub 307-redirects missing
  // posters to a 404 on its live host; a missing poster URL is dead too.
  // Only a definitive 404 (or no URL) marks a poster dead — a network
  // error keeps the title. Checked fresh on every build, so a title
  // whose poster appears upstream re-enters the catalog automatically.
  const withImdb = Object.keys(cache).filter((k) => cache[k] && cache[k].imdbId);
  let posterDead = 0;
  for (let i = 0; i < withImdb.length; i += 10) {
    await Promise.all(withImdb.slice(i, i + 10).map(async (key) => {
      const e = cache[key];
      if (!e.poster) {
        e.posterOk = false;
        posterDead++;
        console.log(`  🖼✗ ${key} — no poster`);
        return;
      }
      try {
        const r = await fetch(e.poster, { method: "HEAD", headers: { "User-Agent": "access-bollywood-addon/1.2" } });
        e.posterOk = r.status !== 404;
      } catch (_) {
        e.posterOk = true;
      }
      if (!e.posterOk) {
        posterDead++;
        console.log(`  🖼✗ ${key} — poster 404`);
      }
    }));
  }
  fs.writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 1));
  console.log(`Poster check: ${posterDead} dead posters across ${withImdb.length} matched titles`);
})().catch((e) => { console.error("enrich failed:", e); process.exit(1); });
