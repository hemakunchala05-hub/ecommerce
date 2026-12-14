# Lunara storefront

React + Vite frontend for the Intelligent E-Commerce Platform. It talks **only** to the API Gateway (`http://localhost:5003` by default). Socket.IO for live order status connects to the order service (`http://localhost:5005`) because the gateway does not proxy WebSockets.

## Stack

- React 19, Vite 8, React Router 7
- Axios, Zustand, React Hook Form, Zod
- Tailwind CSS 4, Framer Motion, Lucide, Sonner
- Stripe.js / React Stripe.js when a publishable key is present

## Architecture

| Path | Role |
| :--- | :--- |
| `src/api/` | Gateway client and per-domain request helpers |
| `src/store/` | Auth, cart, wishlist, UI drawers |
| `src/pages/` | Customer and admin routes (lazy-loaded) |
| `src/components/` | Layout, catalog, cart, checkout, orders |
| `src/routes/guards.jsx` | Session, guest, and admin gates |
| `src/hooks/useOrderSocket.js` | JWT Socket.IO listener for `order:status_updated` |

Bearer tokens are stored in `localStorage` under `lunara.auth.token` and attached by the Axios interceptor. Logout and 401 responses clear the session. Admin UI is gated on `user.role === "admin"`; the backend still enforces admin middleware.

## Install and run

From the repository root:

```bash
npm run install:frontend
cp frontend/.env.example frontend/.env
npm run seed:jewellery
npm run dev:frontend
```

Or from `frontend/`:

```bash
npm install
npm run dev
```

Production build:

```bash
npm run build:frontend
```

The app expects microservices + gateway to already be running. Root `npm run dev` starts all eight processes (seven Node services + Vite).

## Environment

Copy `frontend/.env.example`. Placeholders only — never commit secrets.

| Variable | Purpose |
| :--- | :--- |
| `VITE_API_BASE_URL` | API Gateway origin (`http://localhost:5003`) |
| `VITE_ORDER_SOCKET_URL` | Order service Socket.IO origin (`http://localhost:5005`) |
| `VITE_STRIPE_PUBLISHABLE_KEY` | Stripe **publishable** key for Payment Element. Leave empty to skip client Stripe UI. |

The Stripe **secret** and webhook signing secrets belong only on the payment service.

## Email verification

Password registration requires a valid email address and mobile number. The user receives a 6-digit code and must verify it before signing in. Email delivery is handled by Resend in the user service; the website owner configures `RESEND_API_KEY` and `EMAIL_FROM`.

The mobile number is stored in the profile and is used as a shopping contact detail. It is not an authentication method.

## Authentication

- Register: `POST /users/register` `{ name, email, password }` — no token is returned; the user signs in next.
- Login: `POST /users/login` returns `{ token, user }`.
- Profile: `GET/PUT /users/profile`.
- Role is never chosen in the UI. Admin accounts must already exist in the user service.

## Customer features

- Home, shop (hybrid search + filters), product details, autocomplete search
- Cart (server-validated prices and stock), mini-cart drawer
- Checkout from the **server cart** (`POST /orders` + `x-idempotency-key`). No shipping-address API exists.
- Payments: `card` / `upi` / `netbanking` / `cod` via `POST /payments`. Stripe confirm + `POST /payments/:id/verify`. Sandbox mode never pretends success without a backend status of `success`.
- Orders, live status, cancel when allowed, refund **request**
- Wishlist (`/users/wishlist`)
- Notifications (persisted records + email `sent` / `failed` / `pending`)

## Admin (Studio)

Protected by `role === "admin"` and backend 403s.

- Dashboard from inventory summary, product analytics, order analytics, recent admin orders, low stock, open refunds
- Product CRUD (image URL only — no upload endpoint)
- Inventory add/set stock, movements, reservations, expire holds
- Order list, allowed status transitions
- Payments overview + refund approve/reject + reconcile

There is **no** admin “list all payments” route. `/admin/payments` summarizes refund buckets from `GET /payments/admin/refunds`.

## Payment setup

1. Set `STRIPE_SECRET_KEY` on the payment service for live PaymentIntents.
2. Set `VITE_STRIPE_PUBLISHABLE_KEY` in `frontend/.env`.
3. Webhooks still go to the gateway (`POST /payments/webhook/stripe`) — not the browser.

Without Stripe keys, the storefront offers a payment-status refresh and does not mark an order paid locally.

## Known backend limitations (not faked in the UI)

- No address book, shipping rates, or newsletter API
- No image upload or media host
- Register response has no JWT
- Socket.IO is not on the gateway
- Admin order detail loads via paginated `GET /orders/admin/all` because `GET /orders/:id` is customer-scoped
- Notification list has no read/unread flag
- Email send can fail while the notification row still exists

## Testing

1. Start Mongo-backed services and the gateway (Atlas URIs in each service `.env`, or Docker Compose).
2. `npm run dev:frontend` and open `http://localhost:5173`.
3. Register, sign in, browse `/shop`, add to cart, checkout COD or card.
4. Confirm `/orders/:id` timeline; admin flows require an existing `admin` user.
5. `npm run build` in `frontend/` must succeed.

If the gateway or a service is down, the UI shows retryable error states rather than dummy catalogs.
