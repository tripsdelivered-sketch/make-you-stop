# Christmas coordinated release — controlled launch
Status: NOT RELEASED. Sandbox only. Do not merge or enable public checkout from this document.
## Existing assets
- index.html: 39 commercial offers, Academy-first collections, mobile swipe, disabled checkout.
- worker-upload/src/christmas_catalogue.json: authoritative Sandbox price and entitlement registry.
- worker-upload/src/christmas_prices.js: gated exact price matcher.
- worker-upload/src/commercial_fulfilment.js: existing ticket, prepare, confirm and secure resource routes.
- worker-upload/launch/make-commercial-ingress-module-3.js: staged Make gate, verify actual input bindings before installation.
- worker-upload/launch/christmas-contract.test.mjs: offline synthetic tests, run with Node.
## Release sequence (all gates required)
1. Run offline regression tests; fix failures. Review source diff against commercial-customer-experience-20261213. Browser-test landing page 375/768/1440 widths, all 39 prices, mobile swipe, original shop and dedicated routes. Actual resource previews and persistent hosted workbook functionality are not finished. Do not advertise them as available.
2. Verify final v15 resource release archive, checksum and registry delta. Stage immutable R2 objects first, read back hashes and sizes; verify all Academy packages and all 24 Vault resources. Retain previous resource versions and purchase snapshots. Apply guarded registry activation only after checks pass. Do not use prior v12-v14 SQL.
3. Deploy isolated preview only. Default new flags false; set preview-only PREBUILT_CHRISTMAS_SANDBOX_ENABLED and exact PREBUILT_SANDBOX_PRODUCTS only when approved. Hosted learning flag remains false until storage and isolation verified. Preserve original production Worker. Validate Stripe Sandbox account, test recipient and bindings.
4. Make scenario 7425365: verify actual #3 input/output names and filter, install staged gate; update #4 preview URL and verify existing bearer connection. Scenario 7422142: update #5/#8 preview URLs, preserve Zoho and provider messageId mapping. No queue replay or duplicate historical purchase. Protect Layer 1 scenarios.
5. Complete checkout creation/return and live-mode implementation, with exact live prices and entitlement mapping, server-controlled allowed return URLs, independently verified paid sessions, duplicate prevention, delivery recovery and authenticated ingress. Sandbox IDs cannot be used in live. Do not release merely by changing a flag.
6. Validate new representative paths (individual, bundle, Vault, Academy) and existing Layer 1 regression without repeating original historical Beauty purchase. Verify actual secure customer access and confirmation. No fake provider confirmations.
7. Obtain final owner review and explicit live-release approval. Activate only validated products; keep unproven routes and premium services disabled. Monitor payment-to-delivery reconciliation and preserve rollback.
## Rollback
Disable new checkout and new feature gates; revert preview/site deployment to previous known-good version as appropriate. Restore prior resource registry using guarded rollback only; never delete purchased immutable objects or reset purchase records. Review any accepted payment before disabling fulfilment/access. No automatic resend on ambiguous email outcomes.
## Outstanding blockers
No direct Make/Cloudflare connector or live Stripe access; actual resource release archive installation, real previews, hosted workbook isolation/persistence, public checkout, live-mode code/config, runtime tests and production validation remain outstanding. This document is a release coordination checklist, not evidence that these tasks are complete.
