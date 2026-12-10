# Make You Stop — reusable native delivery master (v1)
Approved design direction, 11 December 2026. Specification, not an enabled delivery route.

## Shared presentation shell
Reuse the proven native Hook Pack shell across Layer 1, Layer 2 and future products.
- Ink #111111; cream #F4EEE5; coral #FF5F4A; white #FFFFFF. Cream canvas, black content cards, coral headings and actions, white body text. Accessible contrast, responsive mobile-first layout.
- Brand mark, product title, niche, platform, concise instructions, top navigation (Your brief first), purchased deliverable prominently visible on the opening screen, then supporting guidance.
- Clear action text and chevrons on interactive cards; consistent back-to-contents and next/previous navigation where applicable.
- Native image/video previews and downloads, text copy controls, structured reading/filming views as appropriate. Never substitute a placeholder for a purchased deliverable.
- Preserve approved engine output, wording, media and claims. Educational additions must be labelled as guidance and grounded in the brief. Do not invent assets, results or permissions.

## Product registration template
Each new product must register these fields before delivery is implemented:
- product_key, display_name, template_key, schema_version, layer, allowed_channels, customer_promise.
- brief_schema and approved_output_schema (required content, counts, field meanings and validation).
- ordered_top_navigation (Your brief first; each entry has label, section_id, required content).
- primary_deliverable (kind, count, allowed MIME types, dimensions/duration where relevant, verified source, preview/download/copy actions).
- supporting_sections (creative thinking, usage, platform or lane-specific guidance).
- readiness_checks (canonical order/job/deliverable identity, payment, approved content, asset ownership, permission, availability, expiry, file integrity).
- delivery_profile, failure policy, test fixtures and acceptance criteria.
Unknown products or missing required content fail closed. No new renderer or Make scenario by default. Register new schemas/adapters and reuse existing engine, native renderer, secure storage and channel-aware delivery.

## Existing product navigation
| Product | Top navigation | Primary content |
|---|---|---|
| hooks | Your brief; Top 3; Testing & usage; CTA starters | Ten clickable hooks |
| image_words | Your brief; Creative thinking; How to use; Platform tips | Actual finished image and download |
| video_reel | Your brief; Creative thinking; Story flow; How to use | Actual playable video and MP4 download, no included audio |
| storyboard | Your brief; Creative directions; Story flow; Filming tips | Approved storyboard directions |
| storyboard_showcase | Your brief; Creative directions; Showcase; Filming tips | Approved storyboard and actual showcase frames |
| what_to_say_guide | Your brief; Opening options; Talking points; Delivery tips | Copyable approved speaking guidance |
| unboxing_product_reveal | Your brief; Reveal strategy; Shot direction; Filming tips | Approved reveal sequence |
| guide_ebook | Your brief; Contents; Key takeaways; Action steps | Finished guide and download |

## Channel profiles
Website: shared branded email and presentation footer. Logo -> https://makeyoustop.com/; Create something new -> https://makeyoustop.com/#shop; Explore Brand / UGC -> https://makeyoustop.com/#brand-path; Terms -> https://makeyoustop.com/#terms; Refund -> https://makeyoustop.com/#refund-policy; Privacy -> https://makeyoustop.com/#privacy. Use verified customer-specific return links when available. Centralize destinations and check actual page rendering and full policy documents before launch. All links must work on mobile and desktop. Do not mark an order delivered before confirmed delivery.

Etsy: reuse the same presentation and creative engine with an explicit separate channel profile. Default to a made-to-order digital listing for personalized creative files, subject to per-product eligibility review; use Etsy's fulfillment workflow and actual purchased files, not a link-only substitute. For ready-made items use instant download where appropriate. Keep order communication and further purchases on Etsy; omit direct website shopping, brand/UGC sales, discount or off-platform checkout links from Etsy customer artifacts. Etsy shop/listing, order support and applicable policies replace website sales/return destinations; actual URLs must be configured and verified, never guessed. Do not add Etsy buyers to marketing lists without appropriate consent. A native link may supplement the actual delivered file only after policy and security review. Review AI disclosure, seller creativity rules, services eligibility, file constraints and buyer privacy before listing each product. No Etsy listing, checkout or automated delivery is enabled by this specification.
References checked 2026-12-11: https://www.etsy.com/legal/policy/off-platform-transactions-policy/1254654515806 ; https://www.etsy.com/legal/sellers/ ; https://help.etsy.com/hc/en-gb/articles/115015628347-How-to-Manage-Your-Digital-Listings ; https://www.etsy.com/au/legal/policy/services/242665313101

## Reusable acceptance gate
1. Canonical paid test order and channel verified; correct product and approved content.
2. All required files and assets verified server-side; no cross-order access, invented URLs or unapproved transformations.
3. Render and review native presentation on mobile and desktop; check all top navigation, copy, media playback/download, back links, and legibility.
4. Check channel-specific links and policies, no blank destinations, no channel crossover.
5. Verify private access and expiration, fail-closed behavior, duplicate prevention and confirmed delivery event.
6. Run one controlled test, then require explicit approval before any live activation.
7. Keep existing proven routes protected; record test evidence and rollback point.

Current status: Hook Pack mobile delivery proven in isolated test; new card styling committed but deployment verification pending. Image/Words next. Remaining product adapters, shared footer, channel router, Etsy integration and storefront availability verification outstanding. This document does not enable, deploy or modify runtime code.
