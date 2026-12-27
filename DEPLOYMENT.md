# RIHLA deployment handoff

## Architecture

- Vercel serves the Vite client from `client/`.
- Render runs the Express/MongoDB API from `server/`.
- Vercel rewrites `/api/*` to Render, so the client keeps same-origin API URLs.
- MongoDB Atlas stores persistent application data.

## First deployment

### 1. Deploy Render

1. In Render, choose **New -> Blueprint** and connect this repository.
2. Select the `render.yaml` Blueprint.
3. Enter the secret values requested by the Blueprint:
   - `CLIENT_URL`: the temporary Vercel domain, later the custom domain.
   - `CLIENT_ALLOWED_ORIGINS`: optional comma-separated Vercel preview/custom origins.
   - `MONGODB_URI`
   - `GEOAPIFY_API_KEY`
   - `RESEND_API_KEY`
   - `NOTIFICATION_FROM_EMAIL`
   - `SUPPORT_NOTIFICATION_EMAIL`
   - Bird and Stripe values when ready.
4. Render generates `JWT_SECRET`.
5. Record the generated service hostname. The configured rewrite expects:
   `https://rihla-api.onrender.com`
6. Verify `https://<render-host>/api/health`.

If Render assigns a different hostname, replace the destination in `client/vercel.json`.

### 2. Deploy Vercel

1. Create a Vercel project from the same repository.
2. Set **Root Directory** to `client`.
3. Framework preset: Vite.
4. Build command: `npm run build`.
5. Output directory: `dist`.
6. Add `VITE_GEOAPIFY_API_KEY`.
7. Deploy and record the generated Vercel hostname.
8. Return to Render and set `CLIENT_URL` to that hostname.

### 3. Verify temporary deployment

Test:

- Homepage and direct route refreshes.
- `/account`, `/account/shipments`, `/account/settings`.
- `/track/<tracking-number>`.
- API health through Vercel: `https://<vercel-host>/api/health`.
- Customer login, sessions and logout.
- Support conversations and attachments.
- Shipment route, payment and hold progression.

## Custom domain

Recommended structure:

- Website: `yourdomain.com`
- `www`: `yourdomain.com`
- API: `api.yourdomain.com`
- Sender email: `support@yourdomain.com`

Add the apex domain and `www` in Vercel. Add `api.yourdomain.com` in Render, applying the DNS records each platform provides.

After DNS:

1. Set Render `CLIENT_URL` to the final website domain.
2. Replace the Vercel API destination with:
   `https://api.yourdomain.com/api/:path*`
3. Redeploy Vercel.
4. Restrict the Geoapify browser key to the custom domains.

## Provider setup

### Resend

Add the domain, apply the provided SPF/DKIM/return-path records, then set:

- `RESEND_API_KEY`
- `NOTIFICATION_FROM_EMAIL`
- `SUPPORT_NOTIFICATION_EMAIL`

Test support, password-reset and email-verification messages.

### Bird

Approve a sender for the required countries, then set:

- `BIRD_API_TOKEN`
- `BIRD_API_REGION`
- `BIRD_SMS_FROM`
- `BIRD_SMS_CATEGORY=authentication`

Test phone verification and SMS two-factor authentication.

### Stripe

Register this webhook on the API domain:

`https://api.yourdomain.com/api/payments/webhook/stripe`

Set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`.
Keep `PRICING_CONFIGURED=false` until the tariff is approved.

### Geoapify

Use:

- Server key: `GEOAPIFY_API_KEY`
- Browser key: `VITE_GEOAPIFY_API_KEY`

The browser key is public and must be domain-restricted.

## Production checklist

- [ ] MongoDB Atlas user and network access configured.
- [ ] Render health check is green.
- [ ] Vercel `/api/health` rewrite works.
- [ ] `CLIENT_URL` exactly matches the website origin.
- [ ] Custom-domain HTTPS certificates are active.
- [ ] Resend domain is verified.
- [ ] Bird sender is approved.
- [ ] Stripe webhook is verified.
- [ ] Geoapify browser key is restricted.
- [ ] No `.env` file is committed.
- [ ] Company legal details are approved.
- [ ] Pricing remains disabled until approved.
- [ ] Support reminders are tested before enabling.
- [ ] Existing users sign in again because sessions are server-persistent.
