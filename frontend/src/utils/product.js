const FALLBACK_BY_TYPE = {
  necklace: "linear-gradient(160deg, #efe8dc 0%, #dcc9a3 100%)",
  earring: "linear-gradient(160deg, #f3eee6 0%, #c9a39a 100%)",
  ring: "linear-gradient(160deg, #efe8dc 0%, #c4a574 100%)",
  bracelet: "linear-gradient(160deg, #e6ddd0 0%, #c4a574 100%)",
  bangle: "linear-gradient(160deg, #e6ddd0 0%, #c4a574 100%)",
};

export function getProductName(product) {
  return product?.pname || product?.name || "Untitled piece";
}

export function getAvailableStock(product) {
  const stock = product?.stock ?? product?.availableStock;
  return Number.isFinite(Number(stock)) ? Number(stock) : 0;
}

export function isInStock(product) {
  return getAvailableStock(product) > 0;
}

export function getProductImage(product) {
  const url = product?.imageUrl;
  if (url && typeof url === "string" && url.trim()) return url.trim();
  return null;
}

export function getFallbackStyle(product) {
  const type = String(product?.type || "").toLowerCase();
  const match = Object.keys(FALLBACK_BY_TYPE).find((key) => type.includes(key));
  return FALLBACK_BY_TYPE[match] || "linear-gradient(160deg, #efe8dc 0%, #dcc9a3 55%, #c4a574 100%)";
}

export function getCollectionLabel(product) {
  const tags = Array.isArray(product?.tags) ? product.tags : [];
  const collections = [
    "The Everyday Edit",
    "Golden Hour",
    "The Pearl Collection",
    "Sculptural Statements",
    "Timeless Essentials",
  ];
  return tags.find((t) => collections.includes(t)) || product?.type || "Fine Jewellery";
}

export function getEditorialBadge(product) {
  const tags = Array.isArray(product?.tags) ? product.tags : [];
  if (tags.includes("Limited Edition")) return "Limited Edition";
  if (tags.includes("Bestseller")) return "Bestseller";
  if (tags.includes("New Arrival")) return "New Arrival";
  return null;
}

export function getMaterialSummary(product) {
  const tags = Array.isArray(product?.tags) ? product.tags : [];
  const materials = tags.filter((t) =>
    ["18k Gold Vermeil", "Freshwater Pearl", "White Topaz"].includes(t)
  );
  return materials.length ? materials.join(" · ") : null;
}

export function cartCount(cart) {
  return (cart?.items || []).reduce((sum, item) => sum + Number(item.quantity || 0), 0);
}

export function cartSubtotal(cart) {
  return (cart?.items || []).reduce(
    (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0),
    0
  );
}
