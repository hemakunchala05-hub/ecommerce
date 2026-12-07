# Next Steps (Manual / Deployment Actions)

1. **Database Credentials**: Update `MONGO_URI` in each service's `.env` file with valid MongoDB Atlas credentials (or use local/Docker MongoDB) before starting services manually.
2. **External Credentials (Optional for Live Mode)**:
   - Configure real `STRIPE_SECRET_KEY` and `PAYMENT_WEBHOOK_SECRET` in `services/payment-service/.env` to switch from the Sandbox adapter to live Stripe processing.
   - Configure real `EMAIL_USER` and `EMAIL_PASS` in `services/notification-service/.env` to send live SMTP emails instead of simulated console logs.
3. **Containerized Verification**: On a host with Docker installed, run `docker-compose up --build` to verify containerized startup.
4. **Commit Changes**: Review `git status` and commit your changes when ready (do NOT commit `.env` files).
