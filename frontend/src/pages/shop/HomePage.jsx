import { motion } from "framer-motion";
import { ArrowRight, Gem, Shield, Sparkles, Truck } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getPersonalized, getTrending, listProducts } from "../../api/products";
import Button from "../../components/common/Button";
import { ProductCardSkeleton } from "../../components/common/Skeleton";
import ProductCard from "../../components/products/ProductCard";
import { FEATURED_COLLECTIONS, JEWELLERY_CATEGORIES } from "../../constants";
import { useAuthStore } from "../../store/authStore";

export default function HomePage() {
  const user = useAuthStore((s) => s.user);
  const [catalog, setCatalog] = useState([]);
  const [trending, setTrending] = useState([]);
  const [forYou, setForYou] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [all, trend, personal] = await Promise.allSettled([
          listProducts(),
          getTrending(8),
          user ? getPersonalized(8) : Promise.resolve({ data: [] }),
        ]);
        if (cancelled) return;
        const allProducts = all.status === "fulfilled" ? all.value.data || [] : [];
        setCatalog(allProducts);
        setTrending(trend.status === "fulfilled" ? trend.value.data || [] : []);
        setForYou(personal.status === "fulfilled" ? personal.value.data || [] : []);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const bestsellers = (() => {
    const tagged = catalog.filter((p) => Array.isArray(p.tags) && p.tags.includes("Bestseller"));
    if (tagged.length >= 4) return tagged.slice(0, 4);
    if (trending.length >= 4) return trending.slice(0, 4);
    return catalog.slice(0, 4);
  })();

  const newArrivals = (() => {
    const tagged = catalog.filter((p) => Array.isArray(p.tags) && p.tags.includes("New Arrival"));
    if (tagged.length >= 4) return tagged.slice(0, 4);
    return catalog.slice(-4).reverse();
  })();

  return (
    <div>
      {/* Campaign Hero */}
      <section className="relative overflow-hidden">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 md:grid-cols-2 md:px-8 md:py-22">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55 }}>
            <p className="text-xs uppercase tracking-[0.32em] text-gold">
              Lunara · Maison de Joaillerie
            </p>
            <h1 className="mt-4 font-serif text-5xl leading-[1.04] md:text-7xl">
              Sculpted in
              <br />
              <em>quiet gold &amp; pearl.</em>
            </h1>
            <p className="mt-6 max-w-md text-lg leading-8 text-muted">
              Fine 18k gold vermeil silhouettes and cultured freshwater pearls designed for daily
              rituals, soft evening light, and enduring keepsakes.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button as={Link} to="/shop" size="lg">
                Shop the collection
              </Button>
              <Button as="a" href="#story" variant="outline" size="lg">
                Discover the story
              </Button>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6 }}
            className="relative aspect-[4/5] overflow-hidden bg-cream"
          >
            <img
              src="/images/products/solstice-sculptural-necklace.jpg"
              alt="Solstice sculptural 18k gold vermeil collar necklace"
              className="h-full w-full object-cover"
            />
            <div className="pointer-events-none absolute inset-6 border border-ivory/45" />
            <div className="absolute bottom-8 left-8 right-8 bg-ivory/88 p-6 backdrop-blur-sm">
              <p className="font-serif text-2xl italic md:text-3xl">
                “Jewellery meant to be lived in, never saved only for occasion.”
              </p>
              <p className="mt-2 text-xs uppercase tracking-[0.22em] text-muted">
                Autumn · Winter Capsule
              </p>
            </div>
            <Sparkles className="sparkle absolute right-7 top-7 h-4 w-4 text-gold" />
          </motion.div>
        </div>
      </section>

      {/* Maison Promises */}
      <section className="border-y border-border bg-cream/45">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 md:grid-cols-4 md:px-8">
          {[
            { icon: Gem, title: "18k Gold Vermeil & Pearl", body: "Thick vermeil over sterling silver & freshwater pearls." },
            { icon: Truck, title: "Reserved at checkout", body: "Live inventory locking so your piece is held for you." },
            { icon: Shield, title: "Verified payments", body: "Stripe test-mode card checkout or Cash on Delivery." },
            { icon: Sparkles, title: "Real-time parcel tracking", body: "Live order status updates from confirmation to delivery." },
          ].map((item) => (
            <div key={item.title} className="flex gap-3">
              <item.icon className="mt-1 h-5 w-5 shrink-0 text-gold" />
              <div>
                <p className="text-sm font-medium">{item.title}</p>
                <p className="text-sm text-muted">{item.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Category Discovery */}
      <section className="mx-auto max-w-7xl px-4 py-16 md:px-8">
        <div className="mb-8 flex items-end justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.28em] text-muted">Silhouettes</p>
            <h2 className="font-serif text-4xl">Browse by category</h2>
          </div>
          <Link to="/shop" className="text-xs uppercase tracking-[0.2em] text-muted hover:text-charcoal">
            View all ({catalog.length})
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {JEWELLERY_CATEGORIES.map((category) => (
            <Link
              key={category}
              to={`/shop?type=${encodeURIComponent(category)}`}
              className="group border border-border bg-surface p-7 transition hover:border-gold"
            >
              <p className="font-serif text-3xl">{category}</p>
              <p className="mt-3 inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-muted group-hover:text-rose">
                Explore <ArrowRight className="h-3 w-3" />
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured Collections */}
      <section id="collections" className="mx-auto max-w-7xl px-4 py-8 md:px-8">
        <div className="mb-8">
          <p className="text-xs uppercase tracking-[0.28em] text-muted">Curated Edits</p>
          <h2 className="font-serif text-4xl">Featured collections</h2>
        </div>
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {FEATURED_COLLECTIONS.map((col, idx) => (
            <motion.div
              key={col.slug}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-40px" }}
              transition={{ delay: idx * 0.05, duration: 0.45 }}
              className={idx === 0 ? "md:col-span-2 lg:col-span-1" : ""}
            >
              <Link
                to={`/shop?tag=${encodeURIComponent(col.slug)}`}
                className="group block border border-border bg-surface transition hover:border-gold"
              >
                <div className="aspect-[4/3] overflow-hidden bg-cream">
                  <img
                    src={col.image}
                    alt={col.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                </div>
                <div className="p-6">
                  <p className="text-[11px] uppercase tracking-[0.24em] text-gold">{col.eyebrow}</p>
                  <h3 className="mt-1 font-serif text-2xl">{col.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{col.description}</p>
                  <span className="mt-4 inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-charcoal group-hover:text-rose">
                    Shop edit <ArrowRight className="h-3 w-3" />
                  </span>
                </div>
              </Link>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Bestsellers */}
      <section className="mx-auto max-w-7xl px-4 py-16 md:px-8">
        <div className="mb-8 flex items-end justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.28em] text-muted">Most Coveted</p>
            <h2 className="font-serif text-4xl">Bestsellers</h2>
          </div>
          <Link to="/shop" className="text-xs uppercase tracking-[0.2em] text-muted hover:text-charcoal">
            Shop all
          </Link>
        </div>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {loading
            ? Array.from({ length: 4 }).map((_, i) => <ProductCardSkeleton key={i} />)
            : bestsellers.map((product, i) => <ProductCard key={product._id} product={product} index={i} />)}
        </div>
      </section>

      {/* New Arrivals */}
      <section className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <div className="mb-8 flex items-end justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.28em] text-muted">Just Arrived</p>
            <h2 className="font-serif text-4xl">New arrivals</h2>
          </div>
          <Link to="/shop?sort=newest" className="text-xs uppercase tracking-[0.2em] text-muted hover:text-charcoal">
            View newest
          </Link>
        </div>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {loading
            ? Array.from({ length: 4 }).map((_, i) => <ProductCardSkeleton key={i} />)
            : newArrivals.map((product, i) => <ProductCard key={product._id} product={product} index={i} />)}
        </div>
      </section>

      {/* Personalized For You (when logged in) */}
      {user && forYou.length > 0 ? (
        <section className="mx-auto max-w-7xl px-4 py-12 md:px-8">
          <div className="mb-8">
            <p className="text-xs uppercase tracking-[0.28em] text-muted">Selected for you</p>
            <h2 className="font-serif text-4xl">In your orbit</h2>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {forYou.slice(0, 4).map((product, i) => (
              <ProductCard key={product._id} product={product} index={i} />
            ))}
          </div>
        </section>
      ) : null}

      {/* Brand Story */}
      <section id="story" className="mx-auto my-8 max-w-7xl px-4 md:px-8">
        <div className="grid items-center gap-10 border border-border bg-cream/60 p-8 md:grid-cols-2 md:p-14">
          <div>
            <p className="text-xs uppercase tracking-[0.28em] text-gold">The Lunara Philosophy</p>
            <h2 className="mt-3 font-serif text-4xl leading-tight md:text-5xl">
              Intimate proportions, sculpted for stillness and light.
            </h2>
            <p className="mt-5 text-sm leading-7 text-muted">
              Lunara approaches modern jewellery as quiet architecture for the body. Every collar,
              band, and pearl drop is balanced for weightless comfort—pairing warm 18k gold vermeil
              over sterling silver with organically formed freshwater pearls and clean-cut white topaz.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button as={Link} to="/shop?tag=The+Pearl+Collection" variant="outline">
                Explore Pearl Collection
              </Button>
              <Button as={Link} to="/shop?tag=Sculptural+Statements" variant="ghost">
                Sculptural Statements
              </Button>
            </div>
          </div>
          <div className="aspect-[4/3] overflow-hidden bg-surface">
            <img
              src="/images/products/lumiere-pearl-pendant.jpg"
              alt="Lumière baroque freshwater pearl pendant on ivory linen"
              loading="lazy"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </section>
    </div>
  );
}
