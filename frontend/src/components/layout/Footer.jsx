import { Link } from "react-router-dom";
import { BRAND } from "../../constants";

const CURRENT_YEAR = new Date().getFullYear();

export default function Footer() {
  return (
    <footer className="mt-24 border-t border-border bg-cream/60">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 md:grid-cols-4 md:px-8">
        <div className="md:col-span-2">
          <p className="font-serif text-4xl tracking-[0.06em]">{BRAND.wordmark}</p>
          <p className="mt-1 text-xs uppercase tracking-[0.28em] text-gold">
            {BRAND.subtitle} · {BRAND.tagline}
          </p>
          <p className="mt-4 max-w-md text-sm leading-7 text-muted">
            Sculptural 18k gold vermeil and cultured freshwater pearl pieces designed for quiet
            daily rituals, soft evening light, and enduring keepsakes.
          </p>
          <p className="mt-4 text-xs text-muted">
            Client Concierge: <span className="text-charcoal">{BRAND.supportEmail}</span>
          </p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-[0.22em] text-muted">Collections</p>
          <ul className="mt-4 space-y-2 text-sm">
            <li><Link to="/shop" className="hover:text-rose">All Jewellery</Link></li>
            <li><Link to="/shop?type=Necklaces" className="hover:text-rose">Necklaces</Link></li>
            <li><Link to="/shop?type=Earrings" className="hover:text-rose">Earrings</Link></li>
            <li><Link to="/shop?type=Rings" className="hover:text-rose">Rings</Link></li>
            <li><Link to="/shop?type=Bracelets" className="hover:text-rose">Bracelets &amp; Bangles</Link></li>
          </ul>
        </div>
        <div>
          <p className="text-xs uppercase tracking-[0.22em] text-muted">Client Care</p>
          <ul className="mt-4 space-y-2 text-sm text-muted">
            <li><Link to="/orders" className="text-charcoal hover:text-rose">Track an order</Link></li>
            <li><Link to="/wishlist" className="text-charcoal hover:text-rose">Saved wishlist</Link></li>
            <li><Link to="/account" className="text-charcoal hover:text-rose">Your account</Link></li>
            <li>14-day return &amp; refund review</li>
            <li>Live inventory reservation at checkout</li>
            <li>Secure card checkout &amp; Cash on Delivery</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-border px-4 py-4 text-center text-[11px] uppercase tracking-[0.2em] text-muted">
        © {CURRENT_YEAR} {BRAND.wordmark} {BRAND.subtitle} · All rights reserved
      </div>
    </footer>
  );
}
