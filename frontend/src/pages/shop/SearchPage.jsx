import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { autocompleteSearch, popularSearches, searchHistory, searchProducts } from "../../api/products";
import ProductCard from "../../components/products/ProductCard";
import { ProductCardSkeleton } from "../../components/common/Skeleton";
import EmptyState from "../../components/common/EmptyState";
import ErrorState from "../../components/common/ErrorState";
import { useAuthStore } from "../../store/authStore";
import { getProductName } from "../../utils/product";
import { autocompleteProducts, popularTerms } from "../../utils/search";

export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const q = params.get("q") || "";
  const [input, setInput] = useState(q);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [popular, setPopular] = useState([]);
  const [history, setHistory] = useState([]);

  useEffect(() => setInput(q), [q]);

  useEffect(() => {
    popularSearches(8).then((d) => setPopular(popularTerms(d))).catch(() => {});
    if (user) searchHistory(8).then((d) => setHistory(d.data || [])).catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!q) {
      setResult(null);
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    setError("");
    searchProducts({ q, page: 1, limit: 12, sort: "relevance" })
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
  }, [q]);

  useEffect(() => {
    if (!input.trim() || input === q) {
      setSuggestions([]);
      return undefined;
    }
    const t = setTimeout(() => {
      autocompleteSearch(input.trim())
        .then((d) => setSuggestions(autocompleteProducts(d)))
        .catch(() => setSuggestions([]));
    }, 200);
    return () => clearTimeout(t);
  }, [input, q]);

  const submit = (value) => {
    const next = (value ?? input).trim();
    const p = new URLSearchParams();
    if (next) p.set("q", next);
    setParams(p);
  };

  const products = result?.results || [];

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 md:px-8">
      <h1 className="font-serif text-5xl">Search</h1>
      <form
        className="relative mt-8 border-b border-charcoal/20"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="A scent, a vessel, a name…"
          className="w-full bg-transparent py-4 font-serif text-2xl outline-none"
          aria-label="Search"
        />
        {input ? (
          <button
            type="button"
            className="absolute right-0 top-4 text-xs uppercase tracking-[0.16em] text-muted"
            onClick={() => {
              setInput("");
              submit("");
            }}
          >
            Clear
          </button>
        ) : null}
      </form>

      {suggestions.length > 0 ? (
        <ul className="mt-3 border border-border bg-surface">
          {suggestions.slice(0, 6).map((item) => {
            const product = item.product || item;
            const id = product._id || item._id;
            return (
              <li key={id}>
                <button
                  type="button"
                  className="w-full px-4 py-3 text-left hover:bg-cream"
                  onClick={() => navigate(`/products/${id}`)}
                >
                  {getProductName(product)}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      {!q ? (
        <div className="mt-10 grid gap-8 md:grid-cols-2">
          <div>
            <p className="text-xs uppercase tracking-[0.22em] text-muted">Popular</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {(popular || []).map((item) => {
                const term = item.query || item.normalizedQuery || item;
                return (
                  <button
                    key={term}
                    type="button"
                    className="border border-border px-3 py-1 text-sm"
                    onClick={() => submit(String(term))}
                  >
                    {String(term)}
                  </button>
                );
              })}
            </div>
          </div>
          {history.length > 0 ? (
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-muted">Your recent searches</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {history.map((item) => {
                  const term = item.query || item;
                  return (
                    <button
                      key={term}
                      type="button"
                      className="border border-border px-3 py-1 text-sm"
                      onClick={() => submit(String(term))}
                    >
                      {String(term)}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {error ? <ErrorState message={error} /> : null}
      {loading ? (
        <div className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <ProductCardSkeleton key={i} />
          ))}
        </div>
      ) : null}
      {q && !loading && products.length === 0 && !error ? (
        <EmptyState title="No matches" body="The collection does not hold that phrase yet." />
      ) : null}
      {products.length > 0 ? (
        <div className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product, i) => (
            <ProductCard key={product._id} product={product} index={i} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
