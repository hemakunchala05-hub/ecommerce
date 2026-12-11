import { SlidersHorizontal, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { listProducts, searchProducts } from "../../api/products";
import ProductCard from "../../components/products/ProductCard";
import { ProductCardSkeleton } from "../../components/common/Skeleton";
import ErrorState from "../../components/common/ErrorState";
import EmptyState from "../../components/common/EmptyState";
import Button from "../../components/common/Button";
import { FEATURED_COLLECTIONS, SORT_OPTIONS } from "../../constants";

export default function ShopPage() {
  const [params, setParams] = useSearchParams();
  const [result, setResult] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const q = params.get("q") || "";
  const type = params.get("type") || "";
  const brand = params.get("brand") || "";
  const tag = params.get("tag") || "";
  const sort = params.get("sort") || "newest";
  const minPrice = params.get("minPrice") || "";
  const maxPrice = params.get("maxPrice") || "";
  const inStock = params.get("inStock") === "true";
  const page = Number(params.get("page") || 1);

  const types = useMemo(() => [...new Set(catalog.map((p) => p.type).filter(Boolean))].sort(), [catalog]);
  const brands = useMemo(() => [...new Set(catalog.map((p) => p.brand).filter(Boolean))].sort(), [catalog]);

  const setFilter = (key, value) => {
    const next = new URLSearchParams(params);
    if (!value) next.delete(key);
    else next.set(key, value);
    if (key !== "page") next.delete("page");
    setParams(next);
  };

  useEffect(() => {
    listProducts()
      .then((data) => setCatalog(data.data || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    searchProducts({
      q,
      type,
      brand,
      tag: tag || undefined,
      sort,
      minPrice: minPrice || undefined,
      maxPrice: maxPrice || undefined,
      inStock: inStock || undefined,
      page,
      limit: 12,
    })
      .then((data) => {
        if (!cancelled) setResult(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [q, type, brand, tag, sort, minPrice, maxPrice, inStock, page]);

  const products = result?.results || [];
  const totalPages = result?.totalPages || 1;

  const FilterForm = (
    <div className="space-y-6">
      <fieldset>
        <legend className="text-xs uppercase tracking-[0.2em] text-muted">Type</legend>
        <div className="mt-3 space-y-2">
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" name="type" checked={!type} onChange={() => setFilter("type", "")} />
            All
          </label>
          {types.map((t) => (
            <label key={t} className="flex items-center gap-2 text-sm">
              <input type="radio" name="type" checked={type === t} onChange={() => setFilter("type", t)} />
              {t}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-xs uppercase tracking-[0.2em] text-muted">Collection</legend>
        <select
          className="mt-3 w-full border border-border bg-surface px-3 py-2 text-sm"
          value={tag}
          onChange={(e) => setFilter("tag", e.target.value)}
        >
          <option value="">All collections</option>
          {FEATURED_COLLECTIONS.map((col) => (
            <option key={col.slug} value={col.slug}>
              {col.title}
            </option>
          ))}
        </select>
      </fieldset>
      <fieldset>
        <legend className="text-xs uppercase tracking-[0.2em] text-muted">House</legend>
        <select
          className="mt-3 w-full border border-border bg-surface px-3 py-2 text-sm"
          value={brand}
          onChange={(e) => setFilter("brand", e.target.value)}
        >
          <option value="">All houses</option>
          {brands.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
      </fieldset>
      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="col-span-2 text-xs uppercase tracking-[0.2em] text-muted">Price</legend>
        <input
          type="number"
          min="0"
          placeholder="Min"
          value={minPrice}
          onChange={(e) => setFilter("minPrice", e.target.value)}
          className="border border-border bg-surface px-3 py-2 text-sm"
        />
        <input
          type="number"
          min="0"
          placeholder="Max"
          value={maxPrice}
          onChange={(e) => setFilter("maxPrice", e.target.value)}
          className="border border-border bg-surface px-3 py-2 text-sm"
        />
      </fieldset>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={inStock} onChange={(e) => setFilter("inStock", e.target.checked ? "true" : "")} />
        In stock only
      </label>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.28em] text-muted">Collection</p>
          <h1 className="font-serif text-4xl md:text-5xl">The shop</h1>
          {result ? (
            <p className="mt-2 text-sm text-muted">
              {result.total} pieces {q ? `for “${q}”` : ""}
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="inline-flex items-center gap-2 border border-border px-3 py-2 text-xs uppercase tracking-[0.16em] lg:hidden"
            onClick={() => setFiltersOpen(true)}
          >
            <SlidersHorizontal className="h-4 w-4" /> Filters
          </button>
          <select
            value={sort}
            onChange={(e) => setFilter("sort", e.target.value)}
            className="border border-border bg-surface px-3 py-2 text-sm"
            aria-label="Sort products"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-10 grid gap-10 lg:grid-cols-[240px_1fr]">
        <aside className="hidden lg:block">{FilterForm}</aside>
        <div>
          {error ? <ErrorState message={error} onRetry={() => setFilter("page", String(page))} /> : null}
          {loading ? (
            <div className="grid gap-8 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <ProductCardSkeleton key={i} />
              ))}
            </div>
          ) : null}
          {!loading && !error && products.length === 0 ? (
            <EmptyState
              title="Nothing in this light"
              body="Try a different filter, or wander the full collection."
            />
          ) : null}
          {!loading && products.length > 0 ? (
            <div className="grid gap-8 sm:grid-cols-2 xl:grid-cols-3">
              {products.map((product, i) => (
                <ProductCard key={product._id} product={product} index={i} />
              ))}
            </div>
          ) : null}
          {totalPages > 1 ? (
            <div className="mt-10 flex justify-center gap-2">
              <Button
                variant="outline"
                disabled={page <= 1}
                onClick={() => setFilter("page", String(page - 1))}
              >
                Previous
              </Button>
              <span className="px-4 py-2 text-sm text-muted">
                {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                disabled={page >= totalPages}
                onClick={() => setFilter("page", String(page + 1))}
              >
                Next
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      {filtersOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" className="absolute inset-0 bg-charcoal/40" onClick={() => setFiltersOpen(false)} />
          <div className="absolute right-0 top-0 h-full w-80 overflow-y-auto bg-surface p-6">
            <div className="mb-6 flex items-center justify-between">
              <h2 className="font-serif text-2xl">Filters</h2>
              <button type="button" onClick={() => setFiltersOpen(false)} aria-label="Close filters">
                <X />
              </button>
            </div>
            {FilterForm}
            <Button className="mt-8 w-full" onClick={() => setFiltersOpen(false)}>
              Apply filters
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
