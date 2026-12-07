const assert = require("assert");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

const Product = require("../services/product-service/src/models/product.model");
const SearchLog = require("../services/product-service/src/models/search-log.model");
const UserActivity = require("../services/product-service/src/models/user-activity.model");
const OrderCooccurrence = require("../services/product-service/src/models/order-cooccurrence.model");
const productService = require("../services/product-service/src/services/product.service");
const searchService = require("../services/product-service/src/services/search.service");
const recommendationService = require("../services/product-service/src/services/recommendation.service");

async function run() {
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  console.log("Connected to in-memory MongoDB for Phase 2 & 3 tests");

  try {
    // Seed diverse catalog using productService.createProduct (which generates real MiniLM embeddings!)
    const runningShoe = await productService.createProduct(
      "Air Zoom Pegasus",
      "shoes",
      "Nike",
      "Lightweight cushioned trainers ideal for morning jogging and marathon road running",
      130,
      20,
      0,
      "",
      ["running", "athletic", "lightweight", "jogging"]
    );
    const bluetoothSpeaker = await productService.createProduct(
      "SoundLink Flex Bluetooth Speaker",
      "audio",
      "Bose",
      "Portable wireless waterproof speaker with deep bass for outdoor travel",
      149,
      15,
      10,
      "",
      ["bluetooth", "wireless", "speaker", "audio"]
    );
    const headphones = await productService.createProduct(
      "WH-1000XM5 Headphones",
      "audio",
      "Sony",
      "Over-ear noise cancelling wireless headphones with crystal clear microphone",
      350,
      10,
      0,
      "",
      ["headphones", "anc", "wireless", "audio"]
    );
    const laptop = await productService.createProduct(
      "ThinkPad X1 Carbon",
      "laptops",
      "Lenovo",
      "Ultralight business ultrabook laptop with 14 inch display",
      1500,
      5,
      0,
      "",
      ["laptop", "ultrabook", "work"]
    );
    const laptopBag = await productService.createProduct(
      "Urban Commuter Laptop Bag",
      "accessories",
      "Lenovo",
      "Padded protective sleeve and backpack for 14 inch laptops",
      60,
      25,
      0,
      "",
      ["bag", "laptop", "protective"]
    );

    // --- PHASE 2: HYBRID SEARCH TESTS ---
    // 1. Exact / Keyword search
    const exactRes = await searchService.hybridSearch({ q: "ThinkPad X1 Carbon" });
    assert.ok(exactRes.results.length >= 1);
    assert.strictEqual(String(exactRes.results[0]._id), String(laptop._id));
    assert.ok(exactRes.results[0].searchMeta.matchedBy.includes("keyword"));

    // 2. Fuzzy misspelled search ("Nkie shoes", "Headfone", "Bluetoth speaker")
    const fuzzy1 = await searchService.hybridSearch({ q: "Nkie shoes" });
    assert.ok(fuzzy1.results.length >= 1, "Fuzzy search should find Nike shoes for 'Nkie shoes'");
    assert.strictEqual(String(fuzzy1.results[0]._id), String(runningShoe._id));
    assert.ok(fuzzy1.results[0].searchMeta.matchedBy.includes("fuzzy"));

    const fuzzy2 = await searchService.hybridSearch({ q: "Headfone" });
    assert.ok(fuzzy2.results.some((r) => String(r._id) === String(headphones._id)), "Should match Headphones for 'Headfone'");

    const fuzzy3 = await searchService.hybridSearch({ q: "Bluetoth speaker" });
    assert.strictEqual(String(fuzzy3.results[0]._id), String(bluetoothSpeaker._id), "Should match Bluetooth speaker for 'Bluetoth speaker'");

    // 3. Semantic natural-language search (without exact keyword match!)
    const semanticRes = await searchService.hybridSearch({ q: "comfortable footwear for daily outdoor cardio" }, "user-search-1");
    assert.ok(semanticRes.results.length >= 1, "Semantic search should find running shoes for outdoor cardio footwear");
    assert.strictEqual(String(semanticRes.results[0]._id), String(runningShoe._id));
    assert.ok(semanticRes.results[0].searchMeta.matchedBy.includes("semantic"));

    // 4. Filters & Sorting
    const filtered = await searchService.hybridSearch({ category: "audio", maxPrice: 200, sort: "price_asc" });
    assert.strictEqual(filtered.total, 1);
    assert.strictEqual(String(filtered.results[0]._id), String(bluetoothSpeaker._id));

    // 5. Autocomplete, Popular Searches & User Search History
    const auto = await searchService.getAutocompleteSuggestions("Bluet");
    assert.ok(auto.products.some((p) => p.pname.includes("Bluetooth")));

    const popular = await searchService.getPopularSearches(5);
    assert.ok(popular.length >= 4);

    const history = await searchService.getUserSearchHistory("user-search-1", 10);
    assert.strictEqual(history.length, 1);
    assert.strictEqual(history[0].query, "comfortable footwear for daily outdoor cardio");

    // --- PHASE 3: RECOMMENDATIONS TESTS ---
    // 1. Similar products
    const similarAudio = await recommendationService.getSimilarProducts(bluetoothSpeaker._id, 3);
    assert.ok(similarAudio.length >= 1);
    assert.strictEqual(String(similarAudio[0]._id), String(headphones._id), "Headphones should be most similar to Bluetooth Speaker");

    // 2. Frequently bought together (fallback first, then co-occurrence!)
    const fbtFallback = await recommendationService.getFrequentlyBoughtTogether(laptop._id, 3);
    assert.strictEqual(fbtFallback.source, "category_fallback");
    assert.ok(fbtFallback.recommendations.length >= 1);

    await recommendationService.recordOrderCooccurrence({
      orderId: "ord-co-1",
      userId: "user-co-1",
      items: [{ productId: laptop._id }, { productId: laptopBag._id }],
    });
    await recommendationService.recordOrderCooccurrence({
      orderId: "ord-co-2",
      userId: "user-co-2",
      items: [{ productId: laptop._id }, { productId: laptopBag._id }],
    });
    const fbtLearned = await recommendationService.getFrequentlyBoughtTogether(laptop._id, 3);
    assert.strictEqual(fbtLearned.source, "co-occurrence");
    assert.strictEqual(String(fbtLearned.recommendations[0]._id), String(laptopBag._id));
    assert.strictEqual(fbtLearned.recommendations[0].recommendationMeta.confidence, 1);

    // 3. Trending products
    await recommendationService.trackActivity({ userId: "u1", productId: headphones._id, action: "view" });
    await recommendationService.trackActivity({ userId: "u1", productId: headphones._id, action: "cart_add" });
    await recommendationService.trackActivity({ userId: "u2", productId: headphones._id, action: "cart_add" });
    const trending = await recommendationService.getTrendingProducts(5);
    assert.ok(trending.length === 5);
    const topTrendingIds = trending.slice(0, 3).map((t) => String(t._id));
    assert.ok(topTrendingIds.includes(String(headphones._id)) || topTrendingIds.includes(String(laptop._id)));

    // 4. Personalized recommendations + New-user fallback
    const newUserRecs = await recommendationService.getPersonalizedRecommendations("brand-new-user", 3);
    assert.strictEqual(newUserRecs.fallbackUsed, true);
    assert.strictEqual(newUserRecs.recommendations.length, 3);

    await recommendationService.trackActivity({ userId: "audio-lover", productId: bluetoothSpeaker._id, action: "view" });
    await recommendationService.trackActivity({ userId: "audio-lover", productId: bluetoothSpeaker._id, action: "cart_add" });
    const personalized = await recommendationService.getPersonalizedRecommendations("audio-lover", 3);
    assert.strictEqual(personalized.fallbackUsed, false);
    assert.ok(
      personalized.recommendations.slice(0, 2).some((r) => r.type === "audio"),
      "Audio lover should receive audio recommendations at top"
    );

    console.log("ALL PHASE 2 & PHASE 3 TESTS PASSED!");
  } finally {
    await mongoose.disconnect();
    await mongod.stop();
  }
}

run().catch((err) => {
  console.error("Phase 2/3 test failed:", err);
  process.exit(1);
});
