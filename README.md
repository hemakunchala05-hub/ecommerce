# Intelligent E-Commerce Platform (Microservices Architecture)

An e-commerce backend built with **Node.js, Express, MongoDB (Mongoose), Socket.IO, Fuse.js, `@huggingface/transformers` (`Xenova/all-MiniLM-L6-v2`), Nodemailer, and Docker**.

---

## Architecture Overview

```mermaid
flowchart LR
    Client[Client / Frontend / WebSocket] -->|HTTP| GW[API Gateway :5003]
    Client -->|Socket.IO JWT| OS[Order Service :5005]

    GW -->|/users| US[User Service :5001]
    GW -->|/cart| CS[Cart Service :5002]
    GW -->|/products| PS[Product Service :5004]
    GW -->|/orders| OS
    GW -->|/payments| PAY[Payment Service :5006]
    GW -->|/notifications| NS[Notification Service :5007]

    CS -->|HTTP| PS
    OS -->|HTTP + Internal Auth| CS
    OS -->|Reserve / Release / Co-occurrence| PS
    OS -->|Internal Events| NS
    PAY -->|Verify Order / Status| OS
    PAY -->|Commit / Release Stock| PS
    PAY -->|Internal Events| NS
    PS -->|Purchase Verification| OS
```

---

## Port Allocation & Services

| Service | Port | Responsibility | Database |
| :--- | :--- | :--- | :--- |
| **User Service** | `5001` | Registration, login, JWT, profile, wishlist | `ecommerce_user_db` |
| **Cart Service** | `5002` | User-isolated shopping cart, stock/price validation | `ecommerce_cart_db` |
| **API Gateway** | `5003` | Centralized REST routing, header forwarding, timeouts | N/A |
| **Product Service** | `5004` | Catalog, atomic inventory locking & expiration, hybrid search, 4 recommendation engines, verified reviews | `ecommerce_product_db` |
| **Order Service** | `5005` | Idempotent checkout saga, lifecycle state machine, cancellation, Socket.IO real-time updates, admin analytics | `ecommerce_order_db` |
| **Payment Service** | `5006` | Payment initiation, provider adapter, HMAC-SHA256 webhook verification, COD, refunds | `ecommerce_payment_db` |
| **Notification Service** | `5007` | Authenticated internal event emails (Nodemailer / dev console fallback) & notification history | `ecommerce_notification_db` |

---

## Key Capabilities

1. **Atomic Inventory Locking & Expiration (`services/product-service`)**:
   - Maintains `Total = Available (stock) + Reserved (reservedStock) + Sold (soldStock)`.
   - Conditional `$gte` atomic updates prevent overselling under concurrent checkout requests.
   - `StockReservation` tracks `reserved`, `committed`, `released`, `expired` with `expiresAt` and an automated background expiration worker (`server.js`).
   - Full `InventoryMovement` audit trail and admin inventory endpoints.

2. **Intelligent Hybrid Product Search (`services/product-service`)**:
   - **Keyword**: tokenized case-insensitive scoring across `pname`, `brand`, `type`, `tags`, `description`.
   - **Fuzzy**: `fuse.js` approximate matching for typos (`"Nkie shoes"`, `"Headfone"`, `"Bluetoth speaker"`).
   - **Semantic**: local 384-dim embeddings via `Xenova/all-MiniLM-L6-v2` (`@huggingface/transformers`) with cosine similarity.
   - Configurable hybrid scoring (`FinalScore = w1*Keyword + w2*Fuzzy + w3*Semantic`), filters, sorting, pagination, autocomplete, popular searches, and authenticated search history.

3. **Automatic Product Recommendation Engine (`services/product-service`)**:
   - **Similar Products**: weighted category, brand, price proximity, tag overlap, and semantic cosine similarity.
   - **Frequently Bought Together**: association rules (`support`, `confidence`, `lift`) computed from confirmed order co-occurrences, with explicit `category_fallback` for sparse catalogs.
   - **Trending Products**: recency-decayed interaction scores (`purchase`, `cart_add`, `view`) with TTL caching.
   - **Personalized Recommendations**: content-based + semantic centroid user profiles, with trending fallback for new users.

4. **Order Lifecycle, Payment Adapter & Real-Time Updates**:
   - Idempotent checkout (`x-idempotency-key`), Saga rollback on failure, strict state-machine transitions (`pending`, `payment_processing`, `confirmed`, `processing`, `shipped`, `delivered`, `cancelled`, `payment_failed`, `refund_pending`, `refunded`).
   - Payment adapter with HMAC-SHA256 webhook verification (`x-webhook-signature`), `eventId` deduplication, COD flow, and refunds.
   - Socket.IO server in `order-service` with JWT handshake authentication and strict `user:<userId>` room isolation.

5. **Supporting Features**:
   - Wishlist (`/users/wishlist`) with product validation and duplicate prevention.
   - Verified-purchaser product reviews & ratings (`/products/:id/reviews`).
   - Admin analytics (`/orders/admin/analytics`, `/products/analytics/overview`).

---

## Environment Setup & Running Locally

1. Copy `.env.example` to `.env` inside `api-gateway/` and each `services/*/` directory and set matching `JWT_SECRET`, `INTERNAL_SERVICE_SECRET`, `PAYMENT_WEBHOOK_SECRET`, and valid `MONGO_URI` values.
2. Install dependencies:
   ```bash
   npm run install:all
   ```
3. Copy `frontend/.env.example` to `frontend/.env`.
4. Run everything locally (seven services + Vite storefront):
   ```bash
   npm run dev
   ```
   Storefront: `http://localhost:5173` · Gateway: `http://localhost:5003`

   Individual processes: `npm run dev:user`, `dev:cart`, `dev:product`, `dev:order`, `dev:payment`, `dev:notification`, `dev:gateway`, `dev:frontend`.
5. Docker Compose (services only; still run `npm run dev:frontend` for the UI):
   ```bash
   docker-compose up --build
   ```

Frontend architecture, auth, payments, and known API limits: [frontend/README.md](frontend/README.md).

---

## Production Deployment

### Frontend on Vercel

The repository root includes `vercel.json` for a Vercel deployment from the repository root. Set these Vercel environment variables:

- `VITE_API_BASE_URL` — public HTTPS API Gateway URL
- `VITE_ORDER_SOCKET_URL` — public HTTPS/WSS order-service URL
- `VITE_STRIPE_PUBLISHABLE_KEY` — optional Stripe publishable key

The frontend build output is `frontend/dist`. The SPA rewrite sends application routes to `index.html`.

### Backend with Docker Compose

Copy `.env.example` to `.env.production` at the repository root and provide the required secrets and MongoDB Atlas URIs:

- `JWT_SECRET`
- `INTERNAL_SERVICE_SECRET`
- `PAYMENT_WEBHOOK_SECRET`
- `RESEND_API_KEY`
- `EMAIL_FROM`
- `CORS_ORIGIN`
- `USER_MONGO_URI`
- `CART_MONGO_URI`
- `PRODUCT_MONGO_URI`
- `ORDER_MONGO_URI`
- `PAYMENT_MONGO_URI`
- `NOTIFICATION_MONGO_URI`

The Atlas URIs should use the six production database names shown in `.env.example`.
Create a dedicated Atlas database user for production and grant it access only to those databases.
Do not commit `.env` or production credentials.

Then run:

```bash
docker compose up --build
```

For the production environment file, explicitly load it:

```bash
docker compose --env-file .env.production up --build
```

The backend services are exposed on ports `5001`–`5007`. Deploy the API Gateway behind HTTPS and set `CORS_ORIGIN` to the final frontend origin.
The MongoDB containers are only enabled for local Compose use:

```bash
docker compose --profile local up --build
```

### Backend on Render

The repository root includes `render.yaml`, a Render Blueprint for the seven backend
services. In Render, select **New > Blueprint**, choose this repository, and keep the
Blueprint path as `render.yaml`.

When Render prompts for environment variables, use the values from the local
`.env.production` file:

- Set one `MONGO_URI` value for each service.
- Set the shared secrets from `ecommerce-shared-secrets`.
- Set `CORS_ORIGIN` to the frontend URL after the frontend is deployed.

Render uses private service names for backend-to-backend URLs. The API Gateway is
the public entry point for the frontend.

---

## Testing

The automated test suite runs against real `MongoMemoryServer` instances and boots all 6 microservices + API Gateway + Socket.IO clients:

```bash
npm test
```

Individual suites:
- `npm run test:inventory` — Concurrent stock locking, rollback, commit, release, TTL expiration, admin inventory.
- `npm run test:search` — Keyword, fuzzy, semantic (`all-MiniLM-L6-v2`), hybrid search, autocomplete, and all 4 recommendation engines.
- `npm run test:e2e` — Full end-to-end checkout, HMAC webhooks, Socket.IO room isolation, cancellation, refunds, notifications, wishlist, reviews, and analytics through API Gateway.

---

## Known Limitations & Simulation Notes

- **Payment Provider**: Configured with a local Sandbox/Testing adapter (`payment-provider.adapter.js`) and HMAC-SHA256 webhook verification when live `STRIPE_SECRET_KEY` credentials are not set.
- **Email Verification**: Uses Resend when `RESEND_API_KEY` and `EMAIL_FROM` are configured in the user service.
- **In-App Notifications**: Order, payment, and account updates are persisted in the notification service and displayed in the storefront inbox.
- **MongoDB Atlas Credentials**: Current local `.env` files point to an Atlas cluster that returned `bad auth : authentication failed` during connectivity testing; update `MONGO_URI` in each service's `.env` with valid Atlas credentials or a local `mongod` URI before starting services manually.
- **Redis Caching**: Recommendation caching currently uses an in-memory TTL cache with automatic invalidation rather than an external Redis server.
