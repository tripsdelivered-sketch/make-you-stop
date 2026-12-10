# Native delivery integration — FINAL SAFE v4 blueprint
Source: saved 6 December 2026 FINAL SAFE v4 export, inspected 11 December. No Make runtime changes.
Existing handoffs (preserve upstream creative generation):
| Lane | Engine | Payload builder | Shared HTTP |
|---|---:|---:|---:|
| hooks | 160 | 540 | 541 |
| image_words | 193 | 542 | 543 |
| video_reel | 23 | 603 | 604 |
| storyboard | 473 | 487 | 505 |
| storyboard_showcase | 474 | 489 | 523 |
| what_to_say_guide | 524 | 526 | 527 |
| unboxing_product_reveal | 525 | 601 | 602 |
| guide_ebook | 300 | 544 | 545 |

All payloads have canonical IDs, test_mode true, product key and structured_content. Preserve these and route to a single authenticated native delivery ingress, not eight new scenarios. Blueprint labels shared_canva/canva_requested describe legacy destination; do not treat as native approval.

## Actual contracts
- Hooks #606/#605 persists structured hooks before #541. #540 passes hooks and readable text. Reuse native Hooks adapter, preserve original wording.
- Image #458/#628 persists manifest with image_count, images (component_id, r2_key, mime_type, content_json). #542 passes full #193 contract separately: platform, format_type, slide_count (2–3), overall_angle, story_pattern, slides (role, overlay_text, visual_direction, asset_preference, text_position, max_words), cta, design_notes, safety_claim_notes. Existing native renderer/media code incorrectly assumes exactly one PNG; amend to match actual approved slide count. Caption/topic suggestions are not in #193 schema: verify other approved output or add explicit grounded guidance separately, do not pretend original suggestions exist.
- Video #603 passes creative_contract and finished_video (url, render_id, audio_mode no_audio). #522 stores URL metadata, not proof of R2 MP4. Preserve scene fields, hook, concept, core_message, CTA, visual direction, timing, text. Complete actual MP4 storage using #65 output and verify no-audio contract; no external URL as private delivery substitute.
- Storyboard #487 passes directions (exactly two), each direction_name, hook, emotional_angle, five_stage_flow (stage, story_beat, shot_visual_direction, on_screen_text, filming_guidance), payoff, cta_direction, filming_notes. Map all content into approved native sections. Confirm canonical persistence; blueprint only shows shared handoff.
- Showcase #489 passes directions, selected_direction_index, selection_reason, storyboard and showcase objects. showcase includes 3–5 structured frame descriptions, camera_shot_guide, phone_filming_tips (source schema typo phone_f filming_tips), payoff_cta_guidance. No rendered visual files evidenced by this branch; verify actual purchased promise and existing visual generation before accepting as complete. Do not label text descriptions as finished images.
- What to Say #526 passes title, audience, objective, opening, what_to_say, key_points, show_or_do, direct_to_camera_moments, delivery_guidance, timing_pacing, cta, natural_voice_guidance, readable_content. Exact copyable wording. Confirm canonical persistence before sending.
- Guide #544 passes title, subtitle, introduction, sections (heading, purpose, teaching_points, practical_examples, actions), checklists, callouts, conclusion, CTA, guide_markdown, verification status. PDF chain #407/#408/#410/#411 etc remains unproven; verify actual stored PDF, no source placeholders presented as facts.
- Unboxing #601 passes concept, hook, core_message, scenes (at least three), on_screen_text, visual_direction, CTA, timing, audio choice; direction product, not automatically a finished MP4. Production quality remains unproven.

## Integration requirements
Persist approved output alongside canonical manifest without overwriting file ownership metadata; verify identity/payment and schema; resolve actual files; render/store HTML separately; reserve send atomically; use shared email sender and confirm. Sandbox recipient fixed. No live enablement. Existing six engine lanes considered established per owner; this export proves contract shape, not current runtime or end-to-end success. All eight checkout tests remain required.
