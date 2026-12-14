const STORAGE_KEY = "lunara.recentlyViewed";
const MAX_ITEMS = 8;

export function getRecentlyViewed() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function recordRecentlyViewed(product) {
  if (!product?._id) return;
  try {
    const existing = getRecentlyViewed().filter(
      (item) => String(item._id) !== String(product._id)
    );
    const snapshot = {
      _id: product._id,
      pname: product.pname,
      brand: product.brand,
      type: product.type,
      price: product.price,
      stock: product.stock,
      imageUrl: product.imageUrl,
      tags: product.tags || [],
    };
    const next = [snapshot, ...existing].slice(0, MAX_ITEMS);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* ignore storage errors */
  }
}
