# RIHLA production deployment

## Current production architecture

- Website: `https://rihlaworldwide.com`
- Support subdomain: `https://support.rihlaworldwide.com`
- Frontend: Vercel project with root directory `client`
- Backend: Render service `rihla-api`
- API service: `https://rah-nsfs.onrender.com`
- Database: MongoDB Atlas, connected database `rihla`
- Client routing: Vercel keeps `/api/*` same-origin and rewrites it to Render

## Existing Vercel configuration

The repository is configured as follows:

- Framework: Vite
- Root directory: `client`
- Build command: `npm run build`
- Output directory: `dist`
- Public client variable: `VITE_GEOAPIFY_API_KEY`

`client/vercel.json` already:

- proxies `/api/:path*` to `https://rah-nsfs.onrender.com/api/:path*`;
- sends `support.rihlaworldwide.com` to the public Contact/Support workflow without changing the displayed hostname; and
- falls back application routes to `index.html`.

Keep the apex and `www` domains assigned to the production Vercel project. Keep `support.rihlaworldwide.com` assigned to the same project.

## Existing Render configuration

Render runs `server/` with:

- Build command: `npm ci`
- Start command: `npm start`
- Health check: `/api/health`
- Node environment: `production`
- Branch-triggered deploys enabled

Production environment values in `render.yaml` include:

```text
CLIENT_URL=https://rihlaworldwide.com
CLIENT_ALLOWED_ORIGINS=https://rihlaworldwide.com,https://www.rihlaworldwide.com
GEOCODING_REQUIRED=true
ACCESS_TOKEN_MINUTES=15
JWT_SESSION_DAYS=30
PRICING_CONFIGURED=false
SUPPORT_REMINDERS_ENABLED=false
```

`PRICING_CONFIGURED=false` is intentional until the RIHLA tariff is approved. `SUPPORT_REMINDERS_ENABLED=false` remains intentional until production reminder delivery is tested.

The Render environment must retain the existing secrets for:

- `MONGODB_URI`
- `JWT_SECRET`
- `GEOAPIFY_API_KEY`
- `RESEND_API_KEY`
- `NOTIFICATION_FROM_EMAIL`
- `SUPPORT_NOTIFICATION_EMAIL`
- `OPERATIONS_NOTIFICATION_EMAIL`

The public WhatsApp contact number may be configured in Operations -> Communications or through `WHATSAPP_CONTACT_NUMBER`. It is not used for automated messaging and requires no Meta/Bird credentials.

## MongoDB Atlas

The existing Atlas cluster is active. Do not create a replacement cluster unless recovery is actually required.

Use the current production connection with database `rihla`:

```text
mongodb+srv://<ATLAS_USER>:<ATLAS_PASSWORD>@<ATLAS_HOST>/rihla
```

Requirements:

1. The Atlas database user has read/write access.
2. Atlas Network Access allows Render's outbound connections.
3. Render `MONGODB_URI` uses the same `/rihla` database.
4. Local development `server/.env` also uses `/rihla` when you need production-equivalent local access.

The `users`, shipment, route, support, payment, session and attachment records belong to MongoDB. Creating indexes does not replace or erase those collections.

The server creates required indexes at startup. The database warning previously shown for duplicate Mongoose indexes has been fixed.

## Authentication session model

- Access JWTs last 15 minutes and are held in browser memory only.
- Refresh tokens are opaque random values stored in separate `HttpOnly`, `Secure`, `SameSite=Lax` cookies.
- Refresh cookies are scoped to `/api/auth` and rotate on every refresh request.
- MongoDB stores only hashes of active access and refresh credentials.
- Customer and Operations use separate refresh cookies.
- Logout revokes the active MongoDB session and clears the corresponding cookies.
- Password reset revokes every existing session for that account.
- Production requires HTTPS for `Secure` refresh cookies; Vercel's same-origin `/api` rewrite is the intended deployment path.

No authentication token should be added to `localStorage` or `sessionStorage`. Existing browser copies are cleared after the security upgrade; users must sign in once to establish the new access/refresh session.

## Operations access

Operations login:

```text
https://rihlaworldwide.com/operations/login
```

Successful login redirects to:

```text
https://rihlaworldwide.com/operations
```

If the database is new or an admin account is missing and Render Shell is unavailable on the current plan:

1. Generate a long random `ADMIN_BOOTSTRAP_KEY` and temporarily set it in Render.
2. Deploy the service.
3. Submit the bootstrap request once:

```http
POST https://rah-nsfs.onrender.com/api/system/bootstrap-admin
X-RIHLA-Bootstrap-Key: <temporary-key>
Content-Type: application/json

{
  "fullName": "Administrator Name",
  "email": "admin@example.com",
  "password": "a-new-password-at-least-12-characters"
}
```

4. Remove `ADMIN_BOOTSTRAP_KEY` from Render immediately and redeploy.
5. Sign in through `/operations/login`.

This route returns not-found while the key is absent and cannot update an existing account. The command `npm run create-admin` remains available for paid environments or local development.

The server stores persistent sessions in MongoDB. A changed `JWT_SECRET`, account removal, suspended account, expired session or new database prevents old operations sessions from continuing.

## Payment configuration

Payment credentials are not entered in Render or Vercel. Configure them through:

```text
Operations -> Payment Config
```

Supported stored configurations:

- Bank transfers
- ATM/cash deposits
- Cryptocurrency by asset and network
- Quick Banking methods

Customer submissions and evidence remain unconfirmed until an authorised operator verifies them. Operations review is available under:

```text
Operations -> Payments
```

Stripe is no longer part of the active customer payment flow. Old Stripe routes may remain only for compatibility and should not be presented to customers.

## Providers already configured in the repository

### Resend

Required:

- `RESEND_API_KEY`
- `NOTIFICATION_FROM_EMAIL`
- `SUPPORT_NOTIFICATION_EMAIL`
- `OPERATIONS_NOTIFICATION_EMAIL`

Verify that the SPF, DKIM and return-path records for the sending domain remain valid in DNS.

Additional notification configuration:

```text
EMAIL_ENABLED=true
EMAIL_FROM_NAME=RIHLA Global
EMAIL_FROM=RIHLA Global <notifications@rihlaworldwide.com>
EMAIL_SECURITY_FROM=RIHLA Global <notifications@rihlaworldwide.com>
EMAIL_BILLING_FROM=RIHLA Global Billing <billing@rihlaworldwide.com>
EMAIL_SUPPORT_FROM=RIHLA Global Support <support@rihlaworldwide.com>
EMAIL_OPERATIONS_FROM=RIHLA Global <notifications@rihlaworldwide.com>
EMAIL_REPLY_TO=support@rihlaworldwide.com
RESEND_WEBHOOK_SECRET=
```

Configure the Resend webhook URL as:

```text
https://rah-nsfs.onrender.com/api/notifications/webhook/resend
```

Subscribe to sent, delivered, bounced, complained and failed events. Keep the signing secret server-side in `RESEND_WEBHOOK_SECRET`.

### Geoapify

- Server key: `GEOAPIFY_API_KEY`
- Browser key: `VITE_GEOAPIFY_API_KEY`

Restrict the browser key to:

- `rihlaworldwide.com`
- `www.rihlaworldwide.com`
- `support.rihlaworldwide.com`

### Frankfurter

The server manages the supported display currencies and AED exchange-rate handling. The AED/USD anchor is maintained in the Operations dashboard.

### WhatsApp contact

RIHLA uses ordinary `wa.me` links for direct customer contact. Configure the international-format number without `+` in Operations -> Communications. Messages are not sent automatically; the customer completes and sends them manually.

## Deployment verification

After a backend or configuration change, check in this order:

1. `https://rah-nsfs.onrender.com/api/health`
   - Expected: `status: "operational"` and `database: "connected"`.
2. `https://rihlaworldwide.com/api/health`
   - Confirms the Vercel proxy reaches Render.
3. `https://rihlaworldwide.com/operations/login`
4. Customer login at `https://rihlaworldwide.com/account`
5. Shipment tracking and direct-route refresh
6. Payment configuration and verification
7. Support forms and attachments
8. `support.rihlaworldwide.com`

## Troubleshooting

### Vite reports 502 locally

The frontend is running, but the local server on port `5000` is not available. Start it separately:

```bash
cd server
npm run dev
```

Then verify:

```text
http://localhost:5000/api/health
```

### Render returns 503

The Render process is not healthy. Check:

- `MONGODB_URI`
- Atlas user/network access
- database name in the URI
- Render logs for startup/index errors
- `/api/health`

The frontend can display an API-unavailable message only after its request timeout; it cannot complete authentication while Render or MongoDB is offline.

### Vercel opens a login page

Vercel Deployment Protection is enabled for that domain/project. Disable it for the production domain if the public website should be accessible, or explicitly grant the intended viewer access.
