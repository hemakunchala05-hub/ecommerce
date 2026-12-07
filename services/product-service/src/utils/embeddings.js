let extractorPromise = null;

/**
 * Lazily load and cache the local all-MiniLM-L6-v2 feature-extraction pipeline.
 */
const getExtractor = async () => {
  if (!extractorPromise) {
    extractorPromise = (async () => {
      const { pipeline } = await import("@huggingface/transformers");
      return pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2");
    })().catch((err) => {
      extractorPromise = null;
      throw err;
    });
  }
  return extractorPromise;
};

/**
 * Generate a normalized 384-dimensional semantic embedding vector for text.
 */
const generateEmbedding = async (text) => {
  if (!text || typeof text !== "string" || !text.trim()) {
    return [];
  }

  const extractor = await getExtractor();
  const output = await extractor(text.trim(), {
    pooling: "mean",
    normalize: true,
  });

  return Array.from(output.data);
};

const buildProductEmbeddingText = (product) => {
  const tagsText = Array.isArray(product.tags) && product.tags.length > 0
    ? `Tags: ${product.tags.join(", ")}.`
    : "";
  return [
    product.pname,
    product.brand ? `Brand: ${product.brand}.` : "",
    product.type ? `Category: ${product.type}.` : "",
    tagsText,
    product.description || "",
  ]
    .filter(Boolean)
    .join(" ");
};

const cosineSimilarity = (vecA, vecB) => {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length === 0 || vecA.length !== vecB.length) {
    return 0;
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
};

module.exports = {
  generateEmbedding,
  buildProductEmbeddingText,
  cosineSimilarity,
};
