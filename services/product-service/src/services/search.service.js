const Fuse = require("fuse.js");
const Product = require("../models/product.model");
const SearchLog = require("../models/search-log.model");
const UserActivity = require("../models/user-activity.model");
const {
  generateEmbedding,
  buildProductEmbeddingText,
  cosineSimilarity,
} = require("../utils/embeddings");

const escapeRegex = (val) => val.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const singularize = (word) => {
  const w = String(word || "").toLowerCase();
  if (w.length > 4 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
};

const tokenizeWords = (text) =>
  String(text || "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

const wordListMatchesToken = (words, rawToken) => {
  const token = String(rawToken || "").toLowerCase();
  const singularToken = singularize(token);
  let exact = false;
  let prefix = false;

  for (const w of words) {
    const sw = singularize(w);
    if (w === token || sw === singularToken) {
      exact = true;
      break;
    }
    if (token.length >= 3 && (w.startsWith(token) || sw.startsWith(singularToken))) {
      prefix = true;
    }
  }
  return { exact, prefix };
};

const CATEGORY_CONFLICTS = {
  ring: ["earrings", "necklaces", "bracelets"],
  earring: ["rings", "necklaces", "bracelets"],
  necklace: ["rings", "earrings", "bracelets"],
  bracelet: ["rings", "earrings", "necklaces"],
  bangle: ["rings", "earrings", "necklaces"],
};

const buildFilterQuery = (filters = {}) => {
  const query = { isActive: { $ne: false } };
  const category = filters.category || filters.type;
  if (category && String(category).trim()) {
    query.type = {
      $regex: `^${escapeRegex(String(category).trim())}$`,
      $options: "i",
    };
  }
  if (filters.brand && String(filters.brand).trim()) {
    query.brand = {
      $regex: `^${escapeRegex(String(filters.brand).trim())}$`,
      $options: "i",
    };
  }
  if (filters.tag && String(filters.tag).trim()) {
    query.tags = {
      $regex: `^${escapeRegex(String(filters.tag).trim())}$`,
      $options: "i",
    };
  }
  if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
    query.price = {};
    if (filters.minPrice !== undefined && filters.minPrice !== "") {
      query.price.$gte = Number(filters.minPrice);
    }
    if (filters.maxPrice !== undefined && filters.maxPrice !== "") {
      query.price.$lte = Number(filters.maxPrice);
    }
  }
  if (filters.inStock === true || filters.inStock === "true") {
    query.stock = { $gt: 0 };
  }
  if (filters.minRating !== undefined && filters.minRating !== "") {
    query.rating = { $gte: Number(filters.minRating) };
  }
  return query;
};

/**
 * Compute normalized [0, 1] keyword relevance score for a product.
 */
const computeKeywordScore = (product, rawQuery, tokens) => {
  if (!tokens.length) return 0;

  const pname = (product.pname || "").toLowerCase();
  const brand = (product.brand || "").toLowerCase();
  const type = (product.type || "").toLowerCase();
  const desc = (product.description || "").toLowerCase();
  const tagsText = Array.isArray(product.tags) ? product.tags.join(" ").toLowerCase() : "";
  const qLower = rawQuery.toLowerCase().trim();
  const qSingular = singularize(qLower);

  const pnameWords = tokenizeWords(pname);
  const brandWords = tokenizeWords(brand);
  const typeWords = tokenizeWords(type);
  const tagWords = tokenizeWords(tagsText);
  const descWords = tokenizeWords(desc);

  let points = 0;
  const maxPointsPerToken = 11; // pname(5) + type(2.5) + brand(2) + tags(1.5) + desc(0.5)

  for (const token of tokens) {
    const pMatch = wordListMatchesToken(pnameWords, token);
    if (pMatch.exact) points += 5;
    else if (pMatch.prefix) points += 3;

    const tMatch = wordListMatchesToken(typeWords, token);
    if (tMatch.exact) points += 2.5;
    else if (tMatch.prefix) points += 1.5;

    const bMatch = wordListMatchesToken(brandWords, token);
    if (bMatch.exact) points += 2;
    else if (bMatch.prefix) points += 1.25;

    const tagMatch = wordListMatchesToken(tagWords, token);
    if (tagMatch.exact) points += 1.5;
    else if (tagMatch.prefix) points += 0.75;

    const dMatch = wordListMatchesToken(descWords, token);
    if (dMatch.exact) points += 0.5;
    else if (dMatch.prefix) points += 0.25;
  }

  const phraseRegex = new RegExp(`(?:^|\\s)${escapeRegex(qLower)}(?:s?)(?:$|\\s)`);
  let exactBonus = 0;
  if (pname === qLower) exactBonus += 5;
  else if (phraseRegex.test(pnameWords.join(" "))) exactBonus += 3;
  else if (singularize(type) === qSingular || brand === qLower) exactBonus += 2.5;
  else if (phraseRegex.test(tagWords.join(" "))) exactBonus += 1.5;

  const maxPossible = tokens.length * maxPointsPerToken + 5;
  return Math.min(1, (points + exactBonus) / maxPossible);
};

/**
 * Lazily ensure products in the candidate list have semantic embeddings persisted.
 */
const ensureProductEmbeddings = async (products) => {
  const missing = products.filter(
    (p) => !Array.isArray(p.embedding) || p.embedding.length === 0
  );
  if (missing.length === 0) return;

  for (const prod of missing) {
    try {
      const vec = await generateEmbedding(buildProductEmbeddingText(prod));
      if (vec.length > 0) {
        prod.embedding = vec;
        await Product.updateOne({ _id: prod._id }, { $set: { embedding: vec } });
      }
    } catch (err) {
      console.warn(`Failed to generate embedding for ${prod._id}:`, err.message);
    }
  }
};

/**
 * Hybrid product search combining Keyword + Fuzzy (Fuse.js) + Semantic (all-MiniLM-L6-v2).
 */
const hybridSearch = async (params = {}, userId = null) => {
  const {
    q = "",
    page = 1,
    limit = 12,
    sort = "relevance",
    w1 = 0.35,
    w2 = 0.25,
    w3 = 0.40,
    ...filters
  } = params;

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 12));
  const weightKeyword = Number(w1) >= 0 ? Number(w1) : 0.35;
  const weightFuzzy = Number(w2) >= 0 ? Number(w2) : 0.25;
  const weightSemantic = Number(w3) >= 0 ? Number(w3) : 0.40;
  const totalWeight = weightKeyword + weightFuzzy + weightSemantic || 1;

  const mongoFilter = buildFilterQuery(filters);
  const candidates = await Product.find(mongoFilter).select("+embedding").lean();

  const rawQuery = typeof q === "string" ? q.trim() : "";

  // Filter-only browsing mode when q is empty
  if (!rawQuery) {
    const sorted = sortProducts(candidates, sort);
    const total = sorted.length;
    const paged = sorted
      .slice((safePage - 1) * safeLimit, safePage * safeLimit)
      .map((p) => {
        const { embedding, ...rest } = p;
        return rest;
      });

    return {
      query: "",
      results: paged,
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit),
      methodsUsed: ["filter"],
    };
  }

  const tokens = rawQuery
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  // 1. Fuzzy search via Fuse.js (multi-field + combined searchText for multi-word typos like "Nkie shoes")
  const fuseDocs = candidates.map((p) => ({
    ...p,
    searchText: [
      p.pname,
      p.brand,
      p.type,
      Array.isArray(p.tags) ? p.tags.join(" ") : "",
    ]
      .filter(Boolean)
      .join(" "),
  }));

  const fuse = new Fuse(fuseDocs, {
    keys: [
      { name: "pname", weight: 0.4 },
      { name: "brand", weight: 0.2 },
      { name: "type", weight: 0.2 },
      { name: "tags", weight: 0.1 },
      { name: "searchText", weight: 0.1 },
    ],
    threshold: 0.34,
    includeScore: true,
    ignoreLocation: true,
    minMatchCharLength: 2,
  });

  const fuzzyMap = new Map();
  for (const res of fuse.search(rawQuery)) {
    const score = Math.max(0, Math.min(1, 1 - (res.score ?? 1)));
    fuzzyMap.set(String(res.item._id), score);
  }
  // Also fuse-search individual tokens so multi-word queries with one typo match single-field brands/names
  if (tokens.length > 1) {
    for (const token of tokens) {
      for (const res of fuse.search(token)) {
        const id = String(res.item._id);
        const tokenScore = Math.max(0, Math.min(1, 1 - (res.score ?? 1))) / tokens.length;
        fuzzyMap.set(id, Math.min(1, (fuzzyMap.get(id) || 0) + tokenScore * 0.75));
      }
    }
  }

  // 2. Semantic search via local all-MiniLM-L6-v2
  let queryVec = [];
  try {
    await ensureProductEmbeddings(candidates);
    queryVec = await generateEmbedding(rawQuery);
  } catch (err) {
    console.warn("Semantic search embedding error:", err.message);
  }

  // 3. Combine scores and rank
  const querySingulars = tokens.map(singularize);
  const conflictingTypes = new Set(
    querySingulars.flatMap((t) => CATEGORY_CONFLICTS[t] || [])
  );

  const scored = [];
  for (const product of candidates) {
    const id = String(product._id);
    const keywordScore = computeKeywordScore(product, rawQuery, tokens);
    const fuzzyScore = fuzzyMap.get(id) || 0;

    let rawCosine = 0;
    let semanticScore = 0;
    if (queryVec.length > 0 && Array.isArray(product.embedding) && product.embedding.length > 0) {
      rawCosine = cosineSimilarity(queryVec, product.embedding);
      // all-MiniLM-L6-v2 cosine similarity typically ranges 0.20-0.75 for relevant text
      semanticScore = rawCosine > 0.22 ? Math.min(1, Math.max(0, rawCosine / 0.65)) : 0;
    }

    const matchedBy = [];
    if (keywordScore > 0.05) matchedBy.push("keyword");
    if (fuzzyScore > 0.3) matchedBy.push("fuzzy");
    if (rawCosine >= 0.32) matchedBy.push("semantic");

    // Prevent category cross-contamination (e.g., "earring" matching "Rings" or "ring" matching "Earrings")
    const prodTypeLower = String(product.type || "").toLowerCase();
    if (conflictingTypes.has(prodTypeLower)) {
      const pnameTokens = tokenizeWords(product.pname);
      const hasExactNameToken = tokens.some((t) => wordListMatchesToken(pnameTokens, t).exact);
      if (!hasExactNameToken) continue;
    }

    // Exclude completely irrelevant products
    if (matchedBy.length === 0) continue;

    const finalScore =
      (weightKeyword * keywordScore +
        weightFuzzy * fuzzyScore +
        weightSemantic * semanticScore) /
      totalWeight;

    const { embedding, ...cleanProduct } = product;
    scored.push({
      ...cleanProduct,
      searchMeta: {
        matchedBy,
        scores: {
          keyword: Number(keywordScore.toFixed(4)),
          fuzzy: Number(fuzzyScore.toFixed(4)),
          semantic: Number(semanticScore.toFixed(4)),
          rawCosine: Number(rawCosine.toFixed(4)),
          final: Number(finalScore.toFixed(4)),
        },
      },
    });
  }

  const sorted = sortProducts(scored, sort);
  const total = sorted.length;
  const paged = sorted.slice((safePage - 1) * safeLimit, safePage * safeLimit);

  // Persist search log & user search activity (non-blocking)
  SearchLog.create({
    query: rawQuery,
    normalizedQuery: rawQuery.toLowerCase(),
    userId: userId ? String(userId) : null,
    resultCount: total,
  }).catch(() => {});

  if (userId) {
    UserActivity.create({
      userId: String(userId),
      action: "search",
      query: rawQuery,
      weight: 1.5,
    }).catch(() => {});
  }

  return {
    query: rawQuery,
    results: paged,
    total,
    page: safePage,
    limit: safeLimit,
    totalPages: Math.ceil(total / safeLimit),
    weights: {
      keyword: weightKeyword,
      fuzzy: weightFuzzy,
      semantic: weightSemantic,
    },
    methodsUsed: ["keyword", "fuzzy", "semantic"],
  };
};

const sortProducts = (items, sort) => {
  const copy = [...items];
  switch (sort) {
    case "price_asc":
      return copy.sort((a, b) => (a.price || 0) - (b.price || 0));
    case "price_desc":
      return copy.sort((a, b) => (b.price || 0) - (a.price || 0));
    case "newest":
      return copy.sort(
        (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
      );
    case "rating":
      return copy.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    case "relevance":
    default:
      return copy.sort(
        (a, b) =>
          (b.searchMeta?.scores?.final || 0) - (a.searchMeta?.scores?.final || 0)
      );
  }
};

const getAutocompleteSuggestions = async (prefix = "", limit = 8) => {
  const clean = String(prefix || "").trim();
  const safeLimit = Math.min(20, Math.max(1, Number(limit) || 8));

  if (!clean) {
    const popular = await getPopularSearches(safeLimit);
    return {
      products: [],
      brands: [],
      categories: [],
      popular: popular.map((p) => p.query),
    };
  }

  const wordPrefixRegex = new RegExp(`(?:^|\\s|-)${escapeRegex(clean)}`, "i");

  const [products, brands, categories, popularLogs] = await Promise.all([
    Product.find({ pname: wordPrefixRegex, isActive: { $ne: false } }).select("pname type brand").limit(safeLimit).lean(),
    Product.distinct("brand", { brand: wordPrefixRegex, isActive: { $ne: false } }),
    Product.distinct("type", { type: wordPrefixRegex, isActive: { $ne: false } }),
    SearchLog.aggregate([
      { $match: { normalizedQuery: wordPrefixRegex } },
      { $group: { _id: "$normalizedQuery", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: safeLimit },
    ]),
  ]);

  return {
    products: products.map((p) => ({ _id: p._id, pname: p.pname, type: p.type, brand: p.brand })),
    brands: brands.slice(0, safeLimit),
    categories: categories.slice(0, safeLimit),
    popular: popularLogs.map((l) => l._id),
  };
};

const getPopularSearches = async (limit = 10) => {
  const safeLimit = Math.min(30, Math.max(1, Number(limit) || 10));
  const rows = await SearchLog.aggregate([
    {
      $group: {
        _id: "$normalizedQuery",
        count: { $sum: 1 },
        lastSearchedAt: { $max: "$createdAt" },
      },
    },
    { $sort: { count: -1, lastSearchedAt: -1 } },
    { $limit: safeLimit },
  ]);

  return rows.map((r) => ({
    query: r._id,
    count: r.count,
    lastSearchedAt: r.lastSearchedAt,
  }));
};

const getUserSearchHistory = async (userId, limit = 20) => {
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 20));
  return SearchLog.find({ userId: String(userId) })
    .sort({ createdAt: -1 })
    .limit(safeLimit)
    .select("query resultCount createdAt");
};

module.exports = {
  hybridSearch,
  getAutocompleteSuggestions,
  getPopularSearches,
  getUserSearchHistory,
  computeKeywordScore,
};
