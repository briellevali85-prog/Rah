# RIHLA integration setup

1. Copy `server/.env.example` to `server/.env`; replace every placeholder locally. Do not commit `.env`.
2. Keep provider secrets on the server. `VITE_*` variables are public browser values and must never contain a private key.
3. Start with test/sandbox credentials. Production settings are deliberately opt-in.

## Address lookup

- Create a Geoapify API key at https://www.geoapify.com/get-started-with-maps-api. Set it as `GEOAPIFY_API_KEY` in `server/.env` for server-side geocoding; never use a `VITE_*` variable for this key.
- Set `GEOCODING_REQUIRED=true` only after geocoding lookup works.
- Create a separate Geoapify API key for the client (or use the same one with appropriate restrictions), and set it as `VITE_GEOAPIFY_API_KEY` in `client/.env`. This key is used for map tiles and client-side geocoding if needed. Restrict it to the website's allowed URL origins.
- Customers confirm geocoded addresses. Public tracking never returns stored address coordinates: the server separately geocodes only origin/destination district-level names for map markers. It does not expose a live vehicle marker or fabricate a current position; the latest recorded milestone remains textual.

## Pricing and payments

- The values in `.env.example` are sample tariff inputs, not an approved RIHLA rate card.
- Review every rate and set `PRICING_CONFIGURED=true` only after business approval. Payments are blocked until then.
- Quote requests are rated by the RIHLA server using confirmed actual weight and, for packages, customer-confirmed dimensions. Descriptions classify shipment contents only; they do not determine package measurements or price.
- RIHLA calculates its tariff in AED. Configure supported Frankfurter display currencies and refresh/cache settings, then let an administrator maintain the approved AED-per-USD bridge in Operations → Exchange Rates. Converted quotes are unavailable until both a valid bridge and fresh Frankfurter snapshot exist; the system never invents or silently falls back from a requested conversion.
- Customers can pay only after operations approves the booking; pending, rejected, and cancelled bookings cannot start checkout.
- Configure a Stripe account, then set `PAYMENT_PROVIDER=stripe`, a test or live `STRIPE_SECRET_KEY`, and `STRIPE_WEBHOOK_SECRET`. Checkout remains disabled until signed webhook processing is configured.
- Register `POST https://<your-api-host>/api/payments/webhook/stripe` in Stripe. Subscribe to `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, and `charge.refunded`; set its signing secret as `STRIPE_WEBHOOK_SECRET`.
- Check webhook delivery in Stripe before going live. Unsigned or stale callbacks are rejected, and successful sessions must match the stored amount and currency. Refunds are staff/admin-only and full-refund only.
- Confirm supported currency and local provider availability before enabling payments. The current charge calculation uses a two-decimal minor-unit conversion.
- Card payments remain available through Stripe; crypto does not replace or silently disable the card flow.

### Direct crypto transfers (manual verification)

- Supported assets and networks are fixed: **BTC on Bitcoin mainnet**, **ETH on Ethereum mainnet**, **USDC ERC-20 on Ethereum mainnet**, and **USDT TRC-20 on Tron mainnet**. Never send an asset on another network.
- Supply merchant receiving addresses in `CRYPTO_ADDRESS_BTC`, `CRYPTO_ADDRESS_ETH`, `CRYPTO_ADDRESS_USDC_ERC20`, and `CRYPTO_ADDRESS_USDT_TRC20`. These are public receiving addresses; do not enter wallet seed phrases, private keys, or signing credentials.
- Supply business-approved asset-units-per-fiat-unit conversion rates in `CRYPTO_RATES_JSON`, keyed first by quote currency, then asset, e.g. `{"AED":{"BTC":"...","ETH":"...","USDC":"...","USDT":"..."}}`. Replace `...` only with current approved decimal rates, stored as JSON strings to preserve precision. Rates apply to one unit of the quote currency and must not be invented or copied from this example. Set `CRYPTO_RATES_UPDATED_AT` to a valid source/update timestamp. If a quote currency/asset pair has no rate or an address is missing/invalid, crypto payment creation is blocked.
- Customers see the approved quote and exact receiving address/network/asset amount, with copy fallbacks. BTC uses a BIP-21 URI; ETH and USDC use Ethereum request URIs. A universal USDT TRC-20 wallet URI is not assumed. Wallet support varies by app. The payment request uses the approved booking quote only and is blocked for indicative, expired, unapproved bookings.
- There is no chain RPC/monitoring integration in this release. A customer-supplied transaction hash moves payment only to `manual_review`; it never marks a shipment paid. Staff/admin can review up to 100 pending entries through `GET /api/payments/crypto/pending-review`. Independently verify the transaction's chain, receiving address, asset/token contract, amount, and adequate confirmations, then use the staff-only `POST /api/payments/crypto/:trackingNumber/confirm` endpoint with `{ "confirm": true, "txHash": "<matching hash>", "verificationNotes": "<verification record>" }`. That explicit action records the staff account/time and marks it paid. Do not confirm from a browser redirect or an unverified hash.
- Therefore, live crypto operation requires the approved rates and receiving addresses above **and** staff capacity to verify every transfer. On-chain automatic confirmation remains disabled until trustworthy read-only RPC/provider configuration and matching/confirmation logic are separately implemented and reviewed.

## Email, SMS and WhatsApp

- Email: verify a sender domain in Resend, then set `RESEND_API_KEY` and `NOTIFICATION_FROM_EMAIL`.
- SMS: configure Bird credentials (`BIRD_API_TOKEN`, `BIRD_API_REGION`, `BIRD_SMS_FROM`) and an approved sender in the target countries.
- WhatsApp: configure a Meta WhatsApp Business sender and an approved template that accepts one body text parameter. Set its access token, phone-number ID, template name, and language.
- Staff can send a customer notification through the authenticated notifications API. Delivery failures are saved in notification history and returned to the caller.
- Phone verification, authenticator/SMS two-factor authentication and persistent session management are implemented. Verify the configured Bird sender and Resend domain before enabling them in production.

## Customer support and Bulk Goods requests

- Support tickets and Bulk Goods quote/booking-assessment requests are stored in MongoDB in separate collections. Ticket status and bulk-request status are independent.
- Set `RESEND_API_KEY`, `NOTIFICATION_FROM_EMAIL`, and `SUPPORT_NOTIFICATION_EMAIL` to deliver guest verification links and alert the support team. The support notification recipient defaults to `rahilbusiness@rahil.com` when `SUPPORT_NOTIFICATION_EMAIL` is unset.
- Requests are saved even when email delivery is unavailable. The website reports that limitation and returns the request references; do not treat an unconfigured email as delivered. Signed-in customers can view their tickets in their account.
- Guest support-ticket links contain an unpredictable 256-bit token in the URL fragment; only its SHA-256 hash is stored. Links expire after 30 days. Ticket lookup uses a rate-limited POST endpoint and requires both the reference and token. Do not log or forward the token.
- Staff/admin-only support endpoints list tickets and change ticket status. Bulk request endpoints separately list/update assessment status and store a written quotation's service, charges, duties/taxes estimate, timeframe, conditions and validity. `quote_accepted` applies only to quote requests; `ready_to_book` applies only to booking assessments. Operations support and payment controls are available in the Operations dashboard.
- Bulk Goods forms require measured weights and dimensions for each cargo line and calculate total piece weight for assessment only. They do not price, accept goods, confirm capacity, create a shipment booking, schedule collection or promise a timeframe.
- Support attachments are stored in MongoDB GridFS. Downloads require authenticated customer/admin access or a valid guest support token.

## Business content and remaining adapters

- Set `COMPANY_LEGAL_NAME`, `COMPANY_ADDRESS`, and `COMPANY_TAX_ID` only to verified legal details. Customer policy drafts live in `client/src/content/businessContent.js`; replace them with approved text before publishing.
- Add genuine RIHLA photos and approved reviews to the same content module; the site currently avoids third-party stock photos and fabricated testimonials.
- RIHLA does not connect to DHL, FedEx, Aramex, EasyPost or another external carrier API. Internal route, transport-connection and movement records describe RIHLA-operated logistics. Frankfurter is the sole exchange-rate provider used for customer currency conversion.
- Rotate any credential that has previously been exposed. Keep local secrets out of screenshots, logs, source control, and support messages.
