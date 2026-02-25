// Quick integration test for all services
// Run: bun test-services.ts

const DIVIDER = "=".repeat(60);

async function testTMDB() {
  console.log(`\n${DIVIDER}`);
  console.log("TEST: TMDB Service");
  console.log(DIVIDER);

  const { tmdb } = await import("./src/services/tmdb.service.js");

  // Test 1: Search
  console.log("\n1. searchMulti('Inception')...");
  try {
    const results = await tmdb.searchMulti("Inception");
    console.log(`   OK - ${results.length} results`);
    if (results[0]) {
      console.log(`   First: "${results[0].title}" (${results[0].year}) [${results[0].mediaType}] rating=${results[0].voteAverage}`);
    }
  } catch (e: any) {
    console.log(`   FAIL - ${e.message}`);
  }

  // Test 2: Movie details
  console.log("\n2. getMovieDetails(27205) [Inception]...");
  try {
    const detail = await tmdb.getMovieDetails(27205);
    console.log(`   OK - "${detail.title}" runtime=${detail.runtime}min imdb=${detail.imdbId}`);
    console.log(`   Genres: ${detail.genres.map(g => g.name).join(", ")}`);
    console.log(`   Cast: ${detail.credits.cast.slice(0,3).map(c => c.name).join(", ")}`);
  } catch (e: any) {
    console.log(`   FAIL - ${e.message}`);
  }

  // Test 3: Watch providers
  console.log("\n3. getWatchProviders(27205, 'movie', 'US')...");
  try {
    const providers = await tmdb.getWatchProviders(27205, "movie", "US");
    console.log(`   OK - flatrate: ${providers.flatrate.map(p => p.providerName).join(", ") || "none"}`);
    console.log(`   rent: ${providers.rent.map(p => p.providerName).join(", ") || "none"}`);
    console.log(`   buy: ${providers.buy.map(p => p.providerName).join(", ") || "none"}`);
  } catch (e: any) {
    console.log(`   FAIL - ${e.message}`);
  }

  // Test 4: Trending
  console.log("\n4. getTrending('all', 'week')...");
  try {
    const trending = await tmdb.getTrending("all", "week");
    console.log(`   OK - ${trending.length} trending items`);
    if (trending[0]) console.log(`   First: "${trending[0].title}" [${trending[0].mediaType}]`);
  } catch (e: any) {
    console.log(`   FAIL - ${e.message}`);
  }

  // Test 5: TV show details
  console.log("\n5. getTvShowDetails(1396) [Breaking Bad]...");
  try {
    const tv = await tmdb.getTvShowDetails(1396);
    console.log(`   OK - "${tv.title}" seasons=${tv.numberOfSeasons} episodes=${tv.numberOfEpisodes}`);
  } catch (e: any) {
    console.log(`   FAIL - ${e.message}`);
  }
}

async function testTorrents() {
  console.log(`\n${DIVIDER}`);
  console.log("TEST: Torrent Scrapers");
  console.log(DIVIDER);

  const { ytsScraper } = await import("./src/scrapers/yts.scraper.js");
  const { leetxScraper } = await import("./src/scrapers/leetx.scraper.js");
  const { eztvScraper } = await import("./src/scrapers/eztv.scraper.js");
  const { torrentService } = await import("./src/services/torrent.service.js");

  // Test 1: YTS
  console.log("\n1. YTS searchMovie('Inception')...");
  try {
    const results = await ytsScraper.searchMovie("Inception");
    console.log(`   OK - ${results.length} results`);
    for (const r of results.slice(0, 3)) {
      console.log(`   [${r.quality}] ${r.seeds} seeds | ${r.size} | ${r.source}`);
    }
  } catch (e: any) {
    console.log(`   FAIL - ${e.message}`);
  }

  // Test 2: 1337x
  console.log("\n2. 1337x searchMovie('Inception 2010')...");
  try {
    const results = await leetxScraper.searchMovie("Inception", { year: 2010 });
    console.log(`   OK - ${results.length} results`);
    for (const r of results.slice(0, 3)) {
      console.log(`   [${r.quality}] ${r.seeds} seeds | ${r.size} | magnet=${r.magnetUri ? "yes" : "NO"}`);
    }
  } catch (e: any) {
    console.log(`   FAIL - ${e.message}`);
  }

  // Test 3: EZTV
  console.log("\n3. EZTV searchTv('tt0903747') [Breaking Bad by IMDB ID]...");
  try {
    const results = await eztvScraper.searchTv("tt0903747", { season: 1, episode: 1 });
    console.log(`   OK - ${results.length} results`);
    for (const r of results.slice(0, 3)) {
      console.log(`   [${r.quality}] ${r.seeds} seeds | ${r.size}`);
    }
  } catch (e: any) {
    console.log(`   FAIL - ${e.message}`);
  }

  // Test 4: Aggregated search
  console.log("\n4. torrentService.searchMovie('Inception')...");
  try {
    const results = await torrentService.searchMovie("Inception", { year: 2010 });
    console.log(`   OK - ${results.length} total results (aggregated)`);
    const groups = torrentService.groupByQuality(results);
    console.log(`   4K: ${groups["4K"].length} | 1080p: ${groups["1080p"].length} | 720p: ${groups["720p"].length} | 480p: ${groups["480p"].length}`);
  } catch (e: any) {
    console.log(`   FAIL - ${e.message}`);
  }
}

async function testAI() {
  console.log(`\n${DIVIDER}`);
  console.log("TEST: AI Service (Claude)");
  console.log(DIVIDER);

  const { aiService } = await import("./src/services/ai.service.js");

  // Test 1: Search interpretation
  console.log("\n1. interpretSearch('something like Inception but scarier')...");
  try {
    const result = await aiService.interpretSearch("something like Inception but scarier");
    console.log(`   OK - searchTerms: ${JSON.stringify(result.searchTerms)}`);
    console.log(`   explanation: ${result.explanation}`);
  } catch (e: any) {
    console.log(`   FAIL - ${e.message}`);
  }

  // Test 2: Chat
  console.log("\n2. chat('What are 3 great sci-fi movies from 2023?')...");
  try {
    const result = await aiService.chat([
      { role: "user", content: "What are 3 great sci-fi movies from 2023?" }
    ]);
    console.log(`   OK - response length: ${result.response.length}`);
    console.log(`   recommendations: ${result.recommendations.length}`);
    console.log(`   response: ${result.response.slice(0, 200)}...`);
  } catch (e: any) {
    console.log(`   FAIL - ${e.message}`);
  }
}

async function testDB() {
  console.log(`\n${DIVIDER}`);
  console.log("TEST: Database Service");
  console.log(DIVIDER);

  const { db } = await import("./src/services/db.service.js");

  // Test 1: Available
  console.log("\n1. isAvailable()...");
  const available = db.isAvailable();
  console.log(`   ${available ? "OK - Prisma available" : "FAIL - Prisma not available"}`);

  // Test 2: Get/create user
  console.log("\n2. getOrCreateUser()...");
  try {
    const user = await db.getOrCreateUser();
    console.log(`   OK - user.id=${user.id} machineId=${user.machineId.slice(0, 16)}...`);
  } catch (e: any) {
    console.log(`   FAIL - ${e.message}`);
  }

  // Test 3: Preferences
  console.log("\n3. getPreferences()...");
  try {
    const prefs = await db.getPreferences();
    console.log(`   OK - quality=${(prefs as any).preferredQuality} region=${(prefs as any).region} lang=${(prefs as any).preferredLang}`);
  } catch (e: any) {
    console.log(`   FAIL - ${e.message}`);
  }

  // Test 4: Watch history (read)
  console.log("\n4. getWatchHistory()...");
  try {
    const history = await db.getWatchHistory({ limit: 5 });
    console.log(`   OK - ${history.length} entries`);
  } catch (e: any) {
    console.log(`   FAIL - ${e.message}`);
  }

  // Test 5: Watchlist (read)
  console.log("\n5. getWatchlist()...");
  try {
    const list = await db.getWatchlist();
    console.log(`   OK - ${list.length} items`);
  } catch (e: any) {
    console.log(`   FAIL - ${e.message}`);
  }

  await db.disconnect();
}

async function main() {
  console.log("JAMNS SERVICE TEST SUITE");
  console.log("========================\n");

  await testTMDB();
  await testTorrents();
  await testAI();
  await testDB();

  console.log(`\n${DIVIDER}`);
  console.log("ALL TESTS COMPLETE");
  console.log(DIVIDER);
}

main().catch(console.error);
