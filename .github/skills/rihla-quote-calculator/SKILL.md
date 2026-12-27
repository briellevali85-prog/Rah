---
name: rihla-quote-calculator
description: Use when designing, implementing, reviewing, or changing RIHLA shipment quoting, package rating, currency handling, or booking quote flows.
---

# RIHLA Quote Calculator

## Goal

Build an original, deterministic RIHLA tariff calculator. Do not connect to Aramex or claim carrier/live rates unless RIHLA explicitly approves a separate integration.

## Quote inputs

- Require the selected service, origin and destination countries, shipment type, and at least one package/document item.
- Require customer-confirmed weight for each item. For packages, also require customer-confirmed length, width, and height.
- Use a customer's description only to support classification, handling, and eligibility. Never infer weight, dimensions, declared value, or a price from free text.
- Preserve the selected address, route, geocode-confirmation, and account requirements in the existing booking workflow.
- Do not require an import destination to match the sender's billing country.

## Rating rules

- Calculate volumetric weight as `lengthCm * widthCm * heightCm / configuredDivisor`.
- For each package, calculate chargeable weight as the greater of actual and volumetric weight; multiply by its piece quantity, then sum across the shipment.
- Documents use confirmed actual weight and do not receive a package volumetric-weight charge.
- Apply one configured base charge per shipment, the configured per-kilogram rate, applicable cross-border and selected-service surcharges, and the existing business adjustment only when its rules are explicitly configured.
- Validate all numeric inputs and configuration. Reject invalid or incomplete inputs with an actionable error; never coerce them into a successful zero-weight quote.

## Currency and quote status

- Default the preferred currency from the sender's selected country where a mapping exists; allow a customer override from the supported currencies.
- Present weight and dimension fields in the destination's regional units, but normalize all values to kilograms and centimeters before sending them to the server.
- Only convert with a configured, positive exchange multiplier and disclose its configured update time. If conversion is unavailable, show the configured tariff currency and explain the fallback; never invent or silently assume an exchange rate.
- Mark quotes indicative until the RIHLA tariff is approved. Do not promise delivery dates or carrier service levels unless supported by configured data.
- Store the amount, currency, chargeable weight, expiry, indicative status, and calculation breakdown with a booking. Recalculate on the server when a booking is submitted; never trust a client-supplied amount.
- Keep sample tariff values visibly unapproved and keep payment disabled while the quote remains indicative.

## Implementation guidance

- Reuse `server/services/pricingService.js` for the shared calculation used by quote requests and booking creation.
- Keep the legacy single-`parcel` booking shape compatible while adding multi-package data; update consumers only as needed.
- Keep the booking flow progressive and accessible: reveal the next section after the current section is valid, preserve keyboard access and clear field errors, and provide compact illustrations for document/package choices.
- Capture a business VAT/Tax ID when the sender chooses a commercial shipment; do not ask individual senders for it.
- Keep Arabic limited to the global home page before a location is selected and the footer. Do not translate the booking flow as part of this work.
- Add focused tests for chargeable-weight boundaries, documents, multiple packages, invalid inputs, currency fallback/conversion, and indicative status.
