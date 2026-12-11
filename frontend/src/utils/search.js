export function autocompleteProducts(payload) {
  const data = payload?.data ?? payload;
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.products)) return data.products;
  return [];
}

export function autocompleteBrands(payload) {
  const data = payload?.data ?? payload;
  return Array.isArray(data?.brands) ? data.brands : [];
}

export function autocompleteCategories(payload) {
  const data = payload?.data ?? payload;
  return Array.isArray(data?.categories) ? data.categories : [];
}

export function popularTerms(payload) {
  const data = payload?.data ?? payload;
  if (Array.isArray(data)) {
    return data.map((item) => (typeof item === "string" ? item : item.query || item.normalizedQuery)).filter(Boolean);
  }
  if (Array.isArray(data?.popular)) return data.popular.filter(Boolean);
  return [];
}
