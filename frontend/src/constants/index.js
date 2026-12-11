export const BRAND = {
  name: "Lunara",
  wordmark: "LUNARA",
  subtitle: "Maison de Joaillerie",
  tagline: "Sculpted in quiet gold & pearl",
  supportEmail: "concierge@lunara-maison.example",
};

export const TOKEN_STORAGE_KEY = "lunara.auth.token";

export const JEWELLERY_CATEGORIES = [
  "Necklaces",
  "Earrings",
  "Rings",
  "Bracelets",
];

export const FEATURED_COLLECTIONS = [
  {
    slug: "The Everyday Edit",
    title: "The Everyday Edit",
    eyebrow: "Daily Signatures",
    description: "Weightless vermeil chains, fine stacking bands, and effortless hoops made to live in from dawn to dusk.",
    image: "/images/products/vesper-layered-chain.jpg",
  },
  {
    slug: "Golden Hour",
    title: "Golden Hour",
    eyebrow: "Warm Luminescence",
    description: "Sun-warmed silhouettes, celestial medallions, and fluid links that catch late-afternoon light.",
    image: "/images/products/solstice-sculptural-necklace.jpg",
  },
  {
    slug: "The Pearl Collection",
    title: "The Pearl Collection",
    eyebrow: "Organic Lustre",
    description: "Baroque and cultured freshwater pearls paired with brushed gold settings.",
    image: "/images/products/lumiere-pearl-pendant.jpg",
  },
  {
    slug: "Sculptural Statements",
    title: "Sculptural Statements",
    eyebrow: "Architectural Form",
    description: "Molten collars, bold cuffs, and gallery-inspired silhouettes cast in small batches.",
    image: "/images/products/solstice-sculptural-necklace.jpg",
  },
  {
    slug: "Timeless Essentials",
    title: "Timeless Essentials",
    eyebrow: "House Icons",
    description: "Classic hinged bangles, bezel solitaires, and enduring keepsakes for every chapter.",
    image: "/images/products/lumiere-pearl-pendant.jpg",
  },
];

export const ORDER_STATUSES = [
  "pending",
  "payment_processing",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
  "payment_failed",
  "refund_pending",
  "refunded",
];

export const VALID_TRANSITIONS = {
  pending: ["payment_processing", "confirmed", "payment_failed", "cancelled"],
  payment_processing: ["confirmed", "payment_failed", "cancelled"],
  payment_failed: ["payment_processing", "cancelled"],
  confirmed: ["processing", "shipped", "cancelled", "refund_pending", "refunded"],
  processing: ["shipped", "cancelled", "refund_pending", "refunded"],
  shipped: ["delivered", "refund_pending"],
  delivered: ["refund_pending", "refunded"],
  refund_pending: ["refunded"],
  cancelled: [],
  refunded: [],
};

export const CANCELLABLE_STATUSES = [
  "pending",
  "payment_processing",
  "payment_failed",
  "confirmed",
  "processing",
];

export const PAYMENT_METHODS = [
  { id: "card", label: "Card", description: "Secure card payment via Stripe when configured." },
  { id: "upi", label: "UPI", description: "UPI through the payment provider or sandbox." },
  { id: "netbanking", label: "Net banking", description: "Bank transfer through the payment provider." },
  { id: "cod", label: "Cash on delivery", description: "Pay when your parcel arrives. Confirmed immediately." },
];

export const SORT_OPTIONS = [
  { value: "relevance", label: "Curated" },
  { value: "price_asc", label: "Price · low to high" },
  { value: "price_desc", label: "Price · high to low" },
  { value: "newest", label: "New arrivals" },
  { value: "rating", label: "Highest rated" },
];
