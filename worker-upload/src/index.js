import * as FR from "./finished_reel_pilot.mjs";
import { registerPresentationCompletion } from "./presentation_completion.js";
import { authorizeProductionExecution } from "./production_execution_gate.js";
import { uploadUnboxingVisualFrame } from "./unboxing_visual_runtime.mjs";
import { verifiedImageManifest } from "./image_manifest.js";
import { serveNativeMedia } from "./native_media_access.js";
import { inspectNativeLane, prepareNativeSandboxDelivery, confirmNativeSandboxDelivery, classifyNativeDelivery } from "./native_sandbox_delivery.js";
import { serveNativeLane } from "./native_lane_access.js";
import { createNativeHookAccess, serveNativeHook } from "./native_hook_access.js";
import { submitDeliveryReview, reviewNotifications } from "./delivery_review.js";
import { recordRework } from "./rework_tracking.js";
import { registerPaidCheckout } from "./checkout_registration.js";
import { ensureCoreSchema } from "./core_schema.js";
import { resolveProduct, upsertStripeProductMapping, createShoppingIntent, expandOrder, startIntakeFromCheckout, createIntakeToken, resolveIntakeToken, submitIntake, jobContext, claimProductionJob, productionContext, previewReviewedProductionContext, redispatchProductionJob, readyJobs, commerceStatus, sweepReadyProductionJobs, ensureDispatchTracking } from "./commerce_orchestration.js";
import { canvaStatus, canvaAuthStart, canvaCallback, canvaCreateDesign, canvaBrandTemplates, canvaTemplateDataset, canvaAutofill, canvaExport, canvaExportStatus, canvaExportWait, canvaExportStore } from "./canva_bridge.js";
import { registerVisual, markVisualUsed, visualCandidates, recentVisualUsage } from "./visual_memory.js";
import { createUploadSession, uploadPage, uploadFile, orderAssets, finishUpload, claimUploadInvitation, confirmUploadInvitation, approveUploadedMaterials, reviewedAssetContext } from "./customer_uploads.js";
import { createRenderAssetReference, serveRenderAsset } from "./render_assets.js";
import { ensureAssetIntelligence, upsertAssetIntelligence, createVideoAnalysisSource, videoAnalysisStatus, cleanupVideoAnalysisSource } from "./asset_intelligence.js";
import { createTrackedLink, followTrackedLink, recordDeliveryEvent, upsertCreatorBrandProfile, orderTrace, paidOrderOverview, buildDeliveryEmail, packageDeliveryReadiness, buildPackageDeliveryEmail, claimPackageDelivery, confirmPackageDelivery } from "./delivery_experience.js";
import { buildHookPackPresentation, buildPresentation, presentationRegistry, presentationHandoff } from "./presentation_templates.js";

const BUCKET_NAME = "make-you-stop-deliverables";
const MAX_KEY_LENGTH = 512;
const RETURN_BASE = "https://make-you-stop-upload.make-you-stop.workers.dev";
const SHOP_BASE = "https://makeyoustop.com";

const FILE_RULES = {
  guides: { extensions: ["pdf"], mime: ["application/pdf"] },
  images: { extensions: ["png", "jpg", "jpeg", "webp"], mime: ["image/png", "image/jpeg", "image/webp"] },
  videos: { extensions: ["mp4"], mime: ["video/mp4"] },
  storyboards: { extensions: ["pdf"], mime: ["application/pdf"] },
  showcases: { extensions: ["pdf", "png", "jpg", "jpeg", "webp"], mime: ["application/pdf", "image/png", "image/jpeg", "image/webp"] },
  canva: { extensions: ["pdf", "png", "jpg", "jpeg", "gif", "pptx", "mp4", "zip", "html"], mime: ["application/pdf", "image/png", "image/jpeg", "image/gif", "application/vnd.openxmlformats-officedocument.presentationml.presentation", "video/mp4", "application/zip", "text/html", "application/octet-stream"] }
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

function html(body, status = 200) {
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer"
    }
  });
}

function safeId(value) {
  return typeof value === "string" && /^[A-Za-z0-9_-]+$/.test(value);
}

function safeText(value, max = 500) {
  return typeof value === "string" && value.length > 0 && value.length <= max;
}

function isAuthorized(request, env) {
  if (!env.UPLOAD_SECRET) return false;
  const authorization = request.headers.get("Authorization") || "";
  return authorization === `Bearer ${env.UPLOAD_SECRET}`;
}

function requireAuthorized(request, env) {
  if (!env.UPLOAD_SECRET) {
    return json({ success: false, error: "Upload secret is not configured" }, 500);
  }
  if (!isAuthorized(request, env)) {
    return json({ success: false, error: "Unauthorized" }, 401);
  }
  return null;
}

function parseObjectKey(key) {
  if (!key || key.length > MAX_KEY_LENGTH) return null;
  if (key.includes("\\") || key.includes("\u0000") || key.includes("//") || key.includes("..")) return null;

  const parts = key.split("/");
  if (parts.length !== 4) return null;

  const [kind, orderId, jobId, fileName] = parts;
  const rule = FILE_RULES[kind];
  if (!rule || !safeId(orderId) || !safeId(jobId)) return null;
  if (!/^[A-Za-z0-9_.-]+$/.test(fileName)) return null;

  const ext = fileName.includes(".") ? fileName.split(".").pop().toLowerCase() : "";
  if (!rule.extensions.includes(ext)) return null;

  return { kind, orderId, jobId, fileName, rule };
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

function randomToken(bytes = 32) {
  const data = new Uint8Array(bytes);
  crypto.getRandomValues(data);
  return btoa(String.fromCharCode(...data))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

async function sha256Hex(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function isoAfterDays(days) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString();
}

async function ensureSupportTables(env) {
  if (!env.DB) throw new Error("D1 binding is not configured");

  await env.DB.batch([
    env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS deliverable_components (
        component_id TEXT PRIMARY KEY,
        deliverable_id TEXT NOT NULL,
        order_id TEXT NOT NULL,
        job_id TEXT,
        component_type TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'completed',
        content_text TEXT,
        content_json TEXT,
        r2_key TEXT,
        mime_type TEXT,
        display_name TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        completed_at TEXT
      )
    `),
    env.DB.prepare(`
      CREATE INDEX IF NOT EXISTS idx_deliverable_components_order
      ON deliverable_components(order_id)
    `),
    env.DB.prepare(`
      CREATE INDEX IF NOT EXISTS idx_deliverable_components_deliverable
      ON deliverable_components(deliverable_id)
    `),
    env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS return_tokens (
        token_hash TEXT PRIMARY KEY,
        order_id TEXT NOT NULL,
        customer_id TEXT,
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        expires_at TEXT
      )
    `),
    env.DB.prepare(`
      CREATE INDEX IF NOT EXISTS idx_return_tokens_order
      ON return_tokens(order_id)
    `),
    env.DB.prepare(`
      CREATE TABLE IF NOT EXISTS download_tokens (
        token_hash TEXT PRIMARY KEY,
        order_id TEXT NOT NULL,
        r2_key TEXT NOT NULL,
        display_name TEXT,
        mime_type TEXT,
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        expires_at TEXT
      )
    `),
    env.DB.prepare(`
      CREATE INDEX IF NOT EXISTS idx_download_tokens_order
      ON download_tokens(order_id)
    `)
  ]);
}

async function recountOrder(env, orderId) {
  const countRow = await env.DB.prepare(`
    SELECT COUNT(DISTINCT deliverable_id) AS completed_deliverables
    FROM deliverables
    WHERE order_id = ?
      AND status = 'completed'
  `).bind(orderId).first();

  const completed = Number(countRow?.completed_deliverables || 0);

  await env.DB.prepare(`
    UPDATE orders
    SET
      completed_deliverables = ?,
      status = CASE
        WHEN status = 'complete' THEN 'complete'
        WHEN ? >= expected_deliverables THEN 'complete'
        ELSE 'in_progress'
      END,
      updated_at = datetime('now')
    WHERE order_id = ?
  `).bind(completed, completed, orderId).run();

  const order = await env.DB.prepare(`
    SELECT
      order_id,
      completed_deliverables,
      expected_deliverables,
      status,
      delivery_email_sent_at
    FROM orders
    WHERE order_id = ?
  `).bind(orderId).first();

  return order || null;
}

async function markNormalizedJobComplete(env, jobId) {
  if (!jobId || !safeId(jobId) || !env.DB) return;

  const table = await env.DB.prepare(
    "SELECT name FROM sqlite_master WHERE type='table' AND name='job_context'"
  ).first();

  if (!table) return;

  await env.DB.prepare(`
    UPDATE job_context
    SET status='complete', updated_at=datetime('now')
    WHERE job_id=?
  `).bind(jobId).run();
}

async function uploadObject(request, env) {
  const authError = requireAuthorized(request, env);
  if (authError) return authError;

  const objectKey = request.headers.get("X-Object-Key") || "";
  const parsed = parseObjectKey(objectKey);
  if (!parsed) return json({ success: false, error: "Invalid object key" }, 400);

  const mimeType = request.headers.get("Content-Type") || "application/octet-stream";
  if (!parsed.rule.mime.includes(mimeType)) {
    return json({ success: false, error: "Content type does not match object type" }, 400);
  }

  if (!env.BUCKET || typeof env.BUCKET.put !== "function") {
    return json({
      success: false,
      error: "R2 bucket binding is not configured",
      binding: "BUCKET",
      bucket: BUCKET_NAME
    }, 500);
  }

  try {
    const immutableShowcaseFrame = /^showcases\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\/showcase-frame-[1-5]\.png$/.test(objectKey);
    const stored = await env.BUCKET.put(objectKey, request.body, {
      httpMetadata: { contentType: mimeType },
      ...(immutableShowcaseFrame ? { onlyIf: { etagDoesNotMatch: "*" } } : {})
    });
    if (immutableShowcaseFrame && !stored) {
      return json({ success: false, error: "Showcase frame already exists; reconcile before reuse", r2_key: objectKey }, 409);
    }
  } catch (error) {
    return json({
      success: false,
      error: "R2 upload failed",
      detail: error instanceof Error ? error.message : String(error),
      binding: "BUCKET",
      bucket: BUCKET_NAME,
      r2_key: objectKey,
      mime_type: mimeType
    }, 500);
  }

  return json({
    success: true,
    bucket: BUCKET_NAME,
    r2_key: objectKey,
    mime_type: mimeType
  });
}

async function completeDeliverable(request, env) {
  const authError = requireAuthorized(request, env);
  if (authError) return authError;
  await ensureSupportTables(env);

  const body = await readJson(request);
  if (!body) return json({ success: false, error: "Invalid JSON" }, 400);

  const requiredIds = ["deliverable_id", "order_id", "job_id", "deliverable_type"];
  for (const field of requiredIds) {
    if (!safeId(body[field])) return json({ success: false, error: `Invalid ${field}` }, 400);
  }

  if (body.parent_job_id != null && body.parent_job_id !== "" && !safeId(body.parent_job_id)) {
    return json({ success: false, error: "Invalid parent_job_id" }, 400);
  }

  const deliveryOrder = Number.isFinite(Number(body.delivery_order)) ? Number(body.delivery_order) : 1;
  const displayName = typeof body.display_name === "string" ? body.display_name.slice(0, 300) : null;
  const contentText = typeof body.content_text === "string" ? body.content_text : null;
  let contentJson = body.content_json == null
    ? null
    : typeof body.content_json === "string"
      ? body.content_json
      : JSON.stringify(body.content_json);
  const r2Key = typeof body.r2_key === "string" && body.r2_key ? body.r2_key : null;
  const mimeType = typeof body.mime_type === "string" && body.mime_type ? body.mime_type : null;

  if (r2Key && !parseObjectKey(r2Key)) {
    return json({ success: false, error: "Invalid r2_key" }, 400);
  }

  if(body.product_key===FR.KEY||body.deliverable_type===FR.KEY){
    if(!await FR.verifyFinishedFile(env,body))return json({success:false,error:"Finished Unboxing canonical MP4 or permit not verified"},409);
    let c;try{c=JSON.parse(contentJson||"null")}catch{}
    if(!c||c.render_status!=="succeeded"||c.audio_mode!=="no_audio"||c.width!==1080||c.height!==1920)return json({success:false,error:"Finished Unboxing render metadata invalid"},409);
    // Never persist a temporary external download URL for a purchased private MP4.
    contentJson=JSON.stringify({render_status:"succeeded",audio_mode:"no_audio",width:1080,height:1920});
  }
  // Scope to the existing paid Sandbox Image / Words storefront flow.
  // Never infer order identity from filenames or repair other product lanes.
  if (body.deliverable_type === "image_words") {
    const paymentTable = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='checkout_payment_records'").first();
    const sandbox = paymentTable && await env.DB.prepare(`SELECT j.job_id FROM job_context j
      JOIN orders o ON o.order_id=j.order_id
      JOIN checkout_payment_records p ON p.order_id=o.order_id AND p.customer_id=o.customer_id AND p.checkout_session_id=o.checkout_session_id
      WHERE j.job_id=? AND j.order_id=? AND j.deliverable_id=? AND j.product_key='image_words'
      AND j.deliverable_type='image_words' AND o.product_key='image_words' AND o.payment_status='paid'
      AND p.payment_status='paid' AND p.livemode=0 AND p.currency='usd' AND p.amount_total=900
      AND p.checkout_session_id=o.stripe_checkout_session_id AND substr(p.checkout_session_id,1,8)='cs_test_'`).bind(body.job_id,body.order_id,body.deliverable_id).first();
    if (sandbox) {
      try { contentJson=JSON.stringify(await verifiedImageManifest(env,body,JSON.parse(contentJson||"null"))); }
      catch { return json({success:false,error:"Completed Image / Words file manifest requires reconciliation"},409); }
    }
  }

  await env.DB.prepare(`
    INSERT INTO deliverables (
      deliverable_id,
      order_id,
      job_id,
      parent_job_id,
      deliverable_type,
      status,
      file_url,
      display_name,
      delivery_order,
      content_text,
      content_json,
      r2_key,
      mime_type,
      created_at,
      completed_at
    )
    VALUES (?, ?, ?, ?, ?, 'completed', NULL, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
    ON CONFLICT(deliverable_id) DO UPDATE SET
      order_id = excluded.order_id,
      job_id = excluded.job_id,
      parent_job_id = excluded.parent_job_id,
      deliverable_type = excluded.deliverable_type,
      status = 'completed',
      file_url = NULL,
      display_name = excluded.display_name,
      delivery_order = excluded.delivery_order,
      content_text = excluded.content_text,
      content_json = excluded.content_json,
      r2_key = excluded.r2_key,
      mime_type = excluded.mime_type,
      completed_at = datetime('now')
  `).bind(
    body.deliverable_id,
    body.order_id,
    body.job_id,
    body.parent_job_id || null,
    body.deliverable_type,
    displayName,
    deliveryOrder,
    contentText,
    contentJson,
    r2Key,
    mimeType
  ).run();

  await markNormalizedJobComplete(env, body.job_id);

  const order = await recountOrder(env, body.order_id);

  return json({
    success: true,
    deliverable_id: body.deliverable_id,
    order
  });
}

async function upsertComponent(request, env) {
  const authError = requireAuthorized(request, env);
  if (authError) return authError;
  await ensureSupportTables(env);

  const body = await readJson(request);
  if (!body) return json({ success: false, error: "Invalid JSON" }, 400);

  for (const field of ["component_id", "deliverable_id", "order_id", "component_type"]) {
    if (!safeId(body[field])) return json({ success: false, error: `Invalid ${field}` }, 400);
  }

  if (body.job_id != null && body.job_id !== "" && !safeId(body.job_id)) {
    return json({ success: false, error: "Invalid job_id" }, 400);
  }

  const contentJson = body.content_json == null
    ? null
    : typeof body.content_json === "string"
      ? body.content_json
      : JSON.stringify(body.content_json);
  const r2Key = typeof body.r2_key === "string" && body.r2_key ? body.r2_key : null;

  if (r2Key && !parseObjectKey(r2Key)) {
    return json({ success: false, error: "Invalid r2_key" }, 400);
  }

  if (body.component_type === "showcase_frame") {
    let frame;
    try { frame = JSON.parse(contentJson || "null")?.frame_number; } catch {}
    if (!Number.isInteger(frame) || frame < 1 || frame > 5 ||
        body.mime_type !== "image/png" ||
        body.component_id !== body.deliverable_id + "_showcase_frame_" + frame ||
        r2Key !== "showcases/" + body.order_id + "/" + body.job_id + "/showcase-frame-" + frame + ".png") {
      return json({success:false,error:"Invalid Showcase frame identity"},400);
    }
    const eligible = await env.DB.prepare(`SELECT j.job_id FROM job_context j
      JOIN production_execution_permits p ON p.job_id=j.job_id AND p.order_id=j.order_id AND p.deliverable_id=j.deliverable_id AND p.product_key=j.product_key
      JOIN orders o ON o.order_id=j.order_id
      WHERE j.job_id=? AND j.order_id=? AND j.deliverable_id=? AND j.product_key='storyboard_showcase'
      AND j.status='production_claimed' AND o.payment_status='paid' AND o.delivery_email_sent_at IS NULL`)
      .bind(body.job_id,body.order_id,body.deliverable_id).first();
    if (!eligible) return json({success:false,error:"Showcase job not eligible"},409);
    const object = await env.BUCKET.head(r2Key);
    if (!object || object.size <= 0 || object.httpMetadata?.contentType !== "image/png")
      return json({success:false,error:"Showcase PNG not verified"},409);
    await env.DB.prepare(`INSERT OR IGNORE INTO deliverable_components
      (component_id,deliverable_id,order_id,job_id,component_type,status,content_json,r2_key,mime_type,created_at,completed_at)
      SELECT ?,?,?,?,'showcase_frame','completed',?,?,'image/png',datetime('now'),datetime('now')
      WHERE EXISTS (SELECT 1 FROM job_context WHERE job_id=? AND status='production_claimed')`)
      .bind(body.component_id,body.deliverable_id,body.order_id,body.job_id,JSON.stringify({frame_number:frame}),r2Key,body.job_id).run();
    const saved = await env.DB.prepare("SELECT * FROM deliverable_components WHERE component_id=?").bind(body.component_id).first();
    if (!saved || saved.job_id !== body.job_id || saved.order_id !== body.order_id ||
        saved.deliverable_id !== body.deliverable_id || saved.component_type !== "showcase_frame" ||
        saved.status !== "completed" || saved.r2_key !== r2Key || saved.mime_type !== "image/png" ||
        saved.content_json !== JSON.stringify({frame_number:frame}))
      return json({success:false,error:"Showcase component conflict; reconcile before reuse"},409);
    return json({success:true,component_id:body.component_id,counting:false});
  }

  await env.DB.prepare(`
    INSERT INTO deliverable_components (
      component_id,
      deliverable_id,
      order_id,
      job_id,
      component_type,
      status,
      content_text,
      content_json,
      r2_key,
      mime_type,
      display_name,
      created_at,
      completed_at
    )
    VALUES (?, ?, ?, ?, ?, 'completed', ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
    ON CONFLICT(component_id) DO UPDATE SET
      deliverable_id = excluded.deliverable_id,
      order_id = excluded.order_id,
      job_id = excluded.job_id,
      component_type = excluded.component_type,
      status = 'completed',
      content_text = excluded.content_text,
      content_json = excluded.content_json,
      r2_key = excluded.r2_key,
      mime_type = excluded.mime_type,
      display_name = excluded.display_name,
      completed_at = datetime('now')
  `).bind(
    body.component_id,
    body.deliverable_id,
    body.order_id,
    body.job_id || null,
    body.component_type,
    typeof body.content_text === "string" ? body.content_text : null,
    contentJson,
    r2Key,
    typeof body.mime_type === "string" ? body.mime_type : null,
    typeof body.display_name === "string" ? body.display_name.slice(0, 300) : null
  ).run();

  // Showcase frames are non-counting intermediate assets. Native presentation
  // completion verifies the full frame set before completing the paid job.
  if (body.component_type !== "showcase_frame") {
    await markNormalizedJobComplete(env, body.job_id || null);
  }

  return json({
    success: true,
    component_id: body.component_id,
    counting: false
  });
}

async function orderManifest(request, env, orderId) {
  const authError = requireAuthorized(request, env);
  if (authError) return authError;
  await ensureSupportTables(env);

  if (!safeId(orderId)) return json({ success: false, error: "Invalid order_id" }, 400);

  const order = await env.DB.prepare(`
    SELECT
      order_id,
      completed_deliverables,
      expected_deliverables,
      status,
      delivery_email_sent_at
    FROM orders
    WHERE order_id = ?
  `).bind(orderId).first();

  if (!order) return json({ success: false, error: "Order not found" }, 404);

  const deliverables = await env.DB.prepare(`
    SELECT
      deliverable_id,
      job_id,
      parent_job_id,
      deliverable_type,
      status,
      display_name,
      delivery_order,
      content_text,
      content_json,
      r2_key,
      mime_type,
      completed_at
    FROM deliverables
    WHERE order_id = ?
    ORDER BY delivery_order ASC, created_at ASC
  `).bind(orderId).all();

  const components = await env.DB.prepare(`
    SELECT
      component_id,
      deliverable_id,
      job_id,
      component_type,
      status,
      content_text,
      content_json,
      r2_key,
      mime_type,
      display_name,
      completed_at
    FROM deliverable_components
    WHERE order_id = ?
    ORDER BY created_at ASC
  `).bind(orderId).all();

  return json({
    success: true,
    ready:
      order.status === "complete" &&
      Number(order.completed_deliverables || 0) >= Number(order.expected_deliverables || 0) &&
      !order.delivery_email_sent_at,
    order,
    deliverables: deliverables.results || [],
    components: components.results || []
  });
}

async function createReturnToken(request, env) {
  const authError = requireAuthorized(request, env);
  if (authError) return authError;
  await ensureSupportTables(env);

  const body = await readJson(request);
  if (!body || !safeId(body.order_id)) {
    return json({ success: false, error: "Invalid order_id" }, 400);
  }

  const order = await env.DB.prepare("SELECT order_id, customer_id FROM orders WHERE order_id = ?")
    .bind(body.order_id)
    .first();

  if (!order) return json({ success: false, error: "Order not found" }, 404);

  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  const ttlDays = Math.min(Math.max(Number(body.ttl_days || 365), 1), 730);
  const expiresAt = isoAfterDays(ttlDays);

  await env.DB.prepare(`
    INSERT INTO return_tokens (token_hash, order_id, customer_id, active, created_at, expires_at)
    VALUES (?, ?, ?, 1, datetime('now'), ?)
  `).bind(tokenHash, order.order_id, order.customer_id || null, expiresAt).run();

  return json({
    success: true,
    return_url: `${RETURN_BASE}/return/${token}`,
    expires_at: expiresAt
  });
}

function offersForTypes(types) {
  const set = new Set(types);
  const offers = new Map();

  function add(slug, label) {
    if (!offers.has(slug)) offers.set(slug, label);
  }

  if (set.has("hooks")) {
    add("hooks", "Order another personalised Hook Pack");
    add("storyboard", "Turn a hook into a Storyboard");
    add("image_words", "Turn a hook into an Image / Words creative");
    add("video_reel", "Turn a hook into a Video / Reel");
  }
  if (set.has("storyboard")) {
    add("storyboard_showcase", "Add a Showcase to this Storyboard");
    add("video_reel", "Turn this Storyboard into a Video / Reel");
  }
  if (set.has("storyboard_showcase")) {
    add("video_reel", "Turn this concept into a Video / Reel");
  }
  if (set.has("image_words")) {
    add("video_reel", "Build this idea into a Video / Reel");
    add("storyboard", "Plan the next idea as a Storyboard");
  }
  if (set.has("video_reel")) {
    add("storyboard", "Plan another concept");
    add("guide_ebook", "Create a Guide / Playbook");
  }
  if (set.has("guide_ebook")) {
    add("guide_ebook", "Create another Guide / Playbook");
    add("storyboard", "Turn a topic into a Storyboard");
  }

  add("new_order", "Create for a different niche or campaign");
  return [...offers.entries()].map(([slug, label]) => ({ slug, label }));
}

async function resolveReturn(request, env, token) {
  await ensureSupportTables(env);
  if (!safeText(token, 200)) return html("<h1>Invalid return link</h1>", 400);

  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare(`
    SELECT order_id, expires_at
    FROM return_tokens
    WHERE token_hash = ?
      AND active = 1
  `).bind(tokenHash).first();

  if (!row) return html("<h1>This return link is not available.</h1>", 404);
  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
    return html("<h1>This return link has expired.</h1>", 410);
  }

  const result = await env.DB.prepare(`
    SELECT DISTINCT deliverable_type
    FROM deliverables
    WHERE order_id = ?
      AND status = 'completed'
  `).bind(row.order_id).all();

  const types = (result.results || []).map((r) => r.deliverable_type);
  const offers = offersForTypes(types);

  const cards = offers.map((offer) => {
    const href = offer.slug === "new_order" ? `${SHOP_BASE}/?return_token=${encodeURIComponent(token)}#shop` : `${SHOP_BASE}/?return_token=${encodeURIComponent(token)}&product=${encodeURIComponent(offer.slug)}#shop`;
    return `<a class="offer" href="${href}">${offer.label}<span>Continue →</span></a>`;
  }).join("");

  return html(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Continue with Make You Stop</title>
<style>
body{margin:0;background:#0b0b0d;color:#fff;font-family:Inter,Arial,sans-serif}
main{max-width:720px;margin:auto;padding:48px 20px}
small{letter-spacing:.14em;text-transform:uppercase;color:#9ca3af}
h1{font-size:clamp(34px,7vw,58px);line-height:1;margin:12px 0 16px}
p{color:#d1d5db;font-size:18px;line-height:1.6}
.grid{display:grid;gap:12px;margin-top:28px}
.offer{display:flex;justify-content:space-between;gap:20px;padding:18px 20px;border:1px solid #2b2b31;border-radius:16px;color:#fff;text-decoration:none;background:#151519}
.offer:hover{border-color:#fff}
.offer span{color:#ff5f4a;white-space:nowrap}
.note{font-size:13px;color:#9ca3af;margin-top:28px}
</style>
</head>
<body>
<main>
<small>MAKE YOU STOP</small>
<h1>Want to take it further?</h1>
<p>Choose a next step. Continue from your previous creative, order another personalised product, or start a different niche or campaign. Any new work is placed as a new order.</p>
<div class="grid">${cards}</div>
<p class="note">This link does not provide access to your private files or personal details.</p>
</main>
</body>
</html>`);
}

async function createDownloadToken(request, env) {
  const authError = requireAuthorized(request, env);
  if (authError) return authError;
  await ensureSupportTables(env);

  const body = await readJson(request);
  if (!body || !safeId(body.order_id) || typeof body.r2_key !== "string" || !parseObjectKey(body.r2_key)) {
    return json({ success: false, error: "Invalid download request" }, 400);
  }

  const matchDeliverable = await env.DB.prepare(`
    SELECT 1 AS ok
    FROM deliverables
    WHERE order_id = ? AND r2_key = ? AND status = 'completed'
    LIMIT 1
  `).bind(body.order_id, body.r2_key).first();

  const matchComponent = matchDeliverable ? null : await env.DB.prepare(`
    SELECT 1 AS ok
    FROM deliverable_components
    WHERE order_id = ? AND r2_key = ? AND status = 'completed'
    LIMIT 1
  `).bind(body.order_id, body.r2_key).first();

  if (!matchDeliverable && !matchComponent) {
    return json({ success: false, error: "Stored file does not belong to completed order output" }, 404);
  }

  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  const ttlDays = Math.min(Math.max(Number(body.ttl_days || 365), 1), 730);
  const expiresAt = isoAfterDays(ttlDays);

  await env.DB.prepare(`
    INSERT INTO download_tokens (
      token_hash, order_id, r2_key, display_name, mime_type, active, created_at, expires_at
    )
    VALUES (?, ?, ?, ?, ?, 1, datetime('now'), ?)
  `).bind(
    tokenHash,
    body.order_id,
    body.r2_key,
    typeof body.display_name === "string" ? body.display_name.slice(0, 300) : null,
    typeof body.mime_type === "string" ? body.mime_type : null,
    expiresAt
  ).run();

  return json({
    success: true,
    download_url: `${RETURN_BASE}/download/${token}`,
    expires_at: expiresAt
  });
}

async function serveDownload(env, token) {
  await ensureSupportTables(env);
  if (!safeText(token, 200)) return json({ success: false, error: "Invalid download link" }, 400);

  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare(`
    SELECT r2_key, display_name, mime_type, expires_at
    FROM download_tokens
    WHERE token_hash = ?
      AND active = 1
  `).bind(tokenHash).first();

  if (!row) return json({ success: false, error: "Download link not found" }, 404);
  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
    return json({ success: false, error: "Download link expired" }, 410);
  }

  const object = await env.BUCKET.get(row.r2_key);
  if (!object) return json({ success: false, error: "File not found" }, 404);

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("Cache-Control", "private, no-store");
  headers.set("Content-Type", row.mime_type || headers.get("Content-Type") || "application/octet-stream");
  const name = (row.display_name || row.r2_key.split("/").pop() || "download").replace(/["\r\n]/g, "");
  headers.set("Content-Disposition", `attachment; filename="${name}"`);

  return new Response(object.body, { headers });
}

async function recountEndpoint(request, env, orderId) {
  const authError = requireAuthorized(request, env);
  if (authError) return authError;
  if (!safeId(orderId)) return json({ success: false, error: "Invalid order_id" }, 400);
  const order = await recountOrder(env, orderId);
  if (!order) return json({ success: false, error: "Order not found" }, 404);
  return json({ success: true, order });
}

export default {
  async scheduled(controller, env, executionContext) {
    // Only the explicitly enabled Sandbox deployment runs this bounded sweep.
    executionContext.waitUntil(sweepReadyProductionJobs(env).then(result => {
      console.log("sandbox_production_sweep", JSON.stringify(result));
    }).catch(() => { console.error("sandbox_production_sweep_failed"); }));
  },
  async fetch(request, env, executionContext) {
    const url = new URL(request.url);
    const path = url.pathname;

    try {
      if (request.method === "GET" && path === "/preview/storefront") {
        const sourceUrl = "https://cdn.jsdelivr.net/gh/tripsdelivered-sketch/make-you-stop@selling-flow-v1/index.html";
        const sourceResponse = await fetch(sourceUrl, { cf: { cacheTtl: 0, cacheEverything: false } });
        if (!sourceResponse.ok) {
          return new Response("Unable to load storefront preview.", { status: 502 });
        }
        let html = await sourceResponse.text();
        const baseTag = '<base href="https://cdn.jsdelivr.net/gh/tripsdelivered-sketch/make-you-stop@selling-flow-v1/">';
        html = html.replace("<head>", "<head>" + baseTag);
        return new Response(html, {
          status: 200,
          headers: {
            "content-type": "text/html; charset=UTF-8",
            "cache-control": "no-store",
            "x-robots-tag": "noindex, nofollow"
          }
        });
      }

      if (request.method === "GET" && path === "/health") {
        await ensureCoreSchema(env);
        return json({
          success: true,
          service: "make-you-stop-backend",
          bucket: BUCKET_NAME,
          d1_configured: Boolean(env.DB),
          r2_configured: Boolean(env.BUCKET),
          core_schema_ready: true
        });
      }

      // Dedicated gated Unboxing visual Sandbox upload (not the generic uploader).
      if (request.method === "PUT" && /^\/api\/unboxing-visual-v1\/frames\/[123]$/.test(path)) return uploadUnboxingVisualFrame(request, env, Number(path.slice(-1)), productionContext);

      // Backward-compatible Guide upload: existing Make #410 can continue PUT /
      if (request.method === "PUT" && (path === "/" || path === "/upload")) {
        return uploadObject(request, env);
      }

      if (request.method === "POST" && path === "/api/reviews/notifications/claim") {
        return reviewNotifications(request, env, "claim");
      }
      if (request.method === "POST" && path === "/api/reviews/notifications/ack") {
        return reviewNotifications(request, env, "ack");
      }

      if (path === "/api/reviews/submit" || path === "/api/reviews/config") {
        const origin = request.headers.get("Origin");
        const allowedOrigin = env.REVIEW_TURNSTILE_HOSTNAME === "makeyoustop.com" ? "https://makeyoustop.com" : null;
        if (!allowedOrigin || origin !== allowedOrigin) return json({success:false,error:"Review origin not permitted"},403);
        const headers = {"Access-Control-Allow-Origin":allowedOrigin,"Access-Control-Allow-Methods":"GET, POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type","Vary":"Origin","Cache-Control":"no-store"};
        if (request.method === "OPTIONS") return new Response(null,{status:204,headers});
        let response;
        if (path === "/api/reviews/config" && request.method === "GET") {
          const enabled = env.REVIEW_REQUESTS_ENABLED === "true" && env.REVIEW_STOREFRONT_READY === "true" && Boolean(env.TURNSTILE_SECRET_KEY && env.REVIEW_TURNSTILE_SITE_KEY);
          response = json({success:true,enabled,site_key:enabled?env.REVIEW_TURNSTILE_SITE_KEY:null});
        } else if (path === "/api/reviews/submit" && request.method === "POST") {
          response = env.REVIEW_STOREFRONT_READY === "true" ? await submitDeliveryReview(request,env) : json({success:false,error:"Review submission unavailable"},503);
        } else { response = json({success:false,error:"Method not allowed"},405); }
        const result = new Response(response.body,response);
        for (const [key,value] of Object.entries(headers)) result.headers.set(key,value);
        return result;
      }

      if (request.method === "POST" && path === "/api/rework/events") {
        return recordRework(request, env);
      }

      if (request.method === "POST" && path === "/api/checkouts/register") {
        return registerPaidCheckout(request, env);
      }

      if (request.method === "POST" && path === "/api/deliverables/complete") {
        return completeDeliverable(request, env);
      }

      if (request.method === "POST" && path === "/api/components") {
        return upsertComponent(request, env);
      }

      const manifestMatch = path.match(/^\/api\/orders\/([A-Za-z0-9_-]+)\/manifest$/);
      if (request.method === "GET" && manifestMatch) {
        return orderManifest(request, env, manifestMatch[1]);
      }

      const recountMatch = path.match(/^\/api\/orders\/([A-Za-z0-9_-]+)\/recount$/);
      if (request.method === "POST" && recountMatch) {
        return recountEndpoint(request, env, recountMatch[1]);
      }

      if (request.method === "POST" && path === "/api/return-tokens") {
        return createReturnToken(request, env);
      }

      if (request.method === "POST" && path === "/api/delivery-links") {
        return createTrackedLink(request, env);
      }

      if (request.method === "POST" && path === "/api/delivery-events") {
        return recordDeliveryEvent(request, env);
      }

      if (request.method === "POST" && path === "/api/creator-brand-profile") {
        return upsertCreatorBrandProfile(request, env);
      }

      if (request.method === "POST" && path === "/api/package-delivery/claim") {
        return claimPackageDelivery(request, env);
      }
      if (request.method === "POST" && path === "/api/package-delivery/confirm") {
        return confirmPackageDelivery(request, env);
      }

      if (request.method === "POST" && path === "/api/package-delivery/preview") {
        return buildPackageDeliveryEmail(request, env);
      }

      if (request.method === "POST" && path === "/api/package-delivery/readiness") {
        return packageDeliveryReadiness(request, env);
      }

      if (request.method === "POST" && path === "/api/delivery-email/build") {
        return buildDeliveryEmail(request, env);
      }

      const nativeMediaMatch = path.match(/^\/native-media\/([a-f0-9]{64})\/(\d{1,3})\/(view|download)$/);
      if ((request.method === "GET" || request.method === "HEAD") && nativeMediaMatch) return serveNativeMedia(request, env, nativeMediaMatch[1], nativeMediaMatch[2], nativeMediaMatch[3]);

      if (request.method === "POST" && path === "/api/native-delivery/register-completion") return registerPresentationCompletion(request, env);
      if (request.method === "POST" && path === "/api/native-delivery/classify") return classifyNativeDelivery(request, env);
      if (request.method === "POST" && path === "/api/native-delivery/inspect") return inspectNativeLane(request, env);
      if (request.method === "POST" && path === "/api/native-delivery/prepare") return prepareNativeSandboxDelivery(request, env);
      if (request.method === "POST" && path === "/api/native-delivery/confirm") return confirmNativeSandboxDelivery(request, env);

      if (request.method === "POST" && path === "/api/presentations/hooks/native-access") {
        return createNativeHookAccess(request, env);
      }
      const nativePresentationMatch = path.match(/^\/native-presentation\/([a-f0-9]{64})$/);
      if (request.method === "GET" && nativePresentationMatch) return serveNativeLane(request, env, nativePresentationMatch[1]);
      const nativeHookMatch = path.match(/^\/native-hook\/([a-f0-9]{64})$/);
      if (request.method === "GET" && nativeHookMatch) {
        return serveNativeHook(env, nativeHookMatch[1]);
      }

      if (request.method === "POST" && path === "/api/presentations/hooks/build") {
        return buildHookPackPresentation(request, env);
      }

      if (request.method === "POST" && path === "/api/presentations/build") {
        return buildPresentation(request, env);
      }

      if (request.method === "GET" && path === "/api/presentations/registry") {
        return presentationRegistry(request, env);
      }

      if (request.method === "POST" && path === "/api/presentations/handoff") {
        return presentationHandoff(request, env);
      }

      if (request.method === "GET" && path === "/api/orders/paid-overview") {
        return paidOrderOverview(request, env);
      }

      const traceMatch = path.match(/^\/api\/orders\/([A-Za-z0-9_-]+)\/trace$/);
      if (request.method === "GET" && traceMatch) {
        return orderTrace(request, env, traceMatch[1]);
      }

      if (request.method === "POST" && path === "/api/download-tokens") {
        return createDownloadToken(request, env);
      }

      if (request.method === "POST" && path === "/api/assets/intelligence/ensure") {
        return ensureAssetIntelligence(request, env);
      }

      if (request.method === "POST" && path === "/api/assets/intelligence/upsert") {
        return upsertAssetIntelligence(request, env);
      }

      if (request.method === "POST" && path === "/api/assets/intelligence/video-source") {
        return createVideoAnalysisSource(request, env, RETURN_BASE);
      }

      if (request.method === "GET" && path === "/api/assets/intelligence/video-source/status") {
        return videoAnalysisStatus(request, env);
      }

      if (request.method === "POST" && path === "/api/assets/intelligence/video-source/cleanup") {
        return cleanupVideoAnalysisSource(request, env);
      }

      if (request.method === "POST" && path === "/api/assets/render-reference") {
        return createRenderAssetReference(request, env, RETURN_BASE);
      }


      if (request.method === "GET" && path === "/hook-pack-test") {
        return html(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Make You Stop — Hook Pack Sandbox Test</title>
<style>
body{font-family:Arial,sans-serif;max-width:760px;margin:40px auto;padding:0 20px;line-height:1.45}
h1{font-size:32px;margin-bottom:8px}.card{border:1px solid #ddd;border-radius:18px;padding:24px;margin-top:24px}
label{display:block;font-weight:700;margin-top:18px}textarea,input{width:100%;box-sizing:border-box;padding:12px;margin-top:7px;border:1px solid #bbb;border-radius:10px;font:inherit}
.row{display:flex;gap:14px;flex-wrap:wrap;margin-top:10px}.row label{font-weight:400;margin:0}
button{margin-top:24px;padding:14px 18px;border:0;border-radius:12px;background:#111;color:#fff;font-weight:700;font-size:16px;cursor:pointer}
button:disabled{opacity:.6;cursor:not-allowed}.note{font-size:14px;color:#555;margin-top:12px}.status{font-weight:700;margin-top:14px}
</style>
</head>
<body>
<h1>Hook Pack — Sandbox Test</h1>
<p>This page is only for the controlled selling-flow test on <strong>selling-flow-v1</strong>.</p>
<div class="card">
<label>What are you promoting?<textarea id="promotion" rows="3">My beauty creator page and my realistic, affordable beauty content</textarea></label>
<label>Tell us a little about your brand, business or page<textarea id="brand" rows="4">I create relatable beauty content for women who love makeup and skincare but do not want complicated routines or to buy every viral product. I share GRWM videos, affordable beauty finds, honest product opinions and simple makeup-prep routines that are realistic for everyday life.</textarea></label>
<label>What would you like people to know?<textarea id="message" rows="4">Beauty does not have to be complicated or expensive. I want to show people practical things they can try, products that may be worth looking at, and small routine changes that can make everyday makeup feel easier.</textarea></label>
<label>Where will you use it?</label>
<div class="row"><label><input type="checkbox" name="platform" value="TikTok" checked> TikTok</label><label><input type="checkbox" name="platform" value="Instagram / Reels" checked> Instagram / Reels</label></div>
<label>What should people do next?<input id="cta" value="Follow my page for realistic beauty routines, honest product finds and simple makeup ideas"></label>
<label>Approved link or destination<input id="url" value="https://makeyoustop.com"></label>
<label>Anything else you'd like us to know?<textarea id="notes" rows="3">I want the hooks to feel conversational and specific to real beauty frustrations or routines. They should create curiosity without sounding like clickbait and should lead naturally into showing a routine, product, comparison or result.</textarea></label>
<form method="POST" action="/hook-pack-checkout" id="hookCheckoutForm">
<input type="hidden" name="promotion_subject" id="f_promotion">
<input type="hidden" name="brand_summary" id="f_brand">
<input type="hidden" name="key_message" id="f_message">
<input type="hidden" name="platforms" id="f_platforms">
<input type="hidden" name="cta" id="f_cta">
<input type="hidden" name="destination_url" id="f_url">
<input type="hidden" name="extra_notes" id="f_notes">
<button id="go" type="submit">Continue to Stripe Sandbox</button>
</form>
<div id="status" class="status">Ready.</div>
<div class="note">No real money is used. This creates the shopping intent first, then opens the existing Hook Pack Stripe Sandbox checkout.</div>
</div>
<script>
const $=s=>document.querySelector(s);
document.querySelector('#hookCheckoutForm').addEventListener('submit',()=>{
  $('#status').textContent='Preparing secure checkout…';
  $('#go').disabled=true;
  $('#f_promotion').value=$('#promotion').value.trim();
  $('#f_brand').value=$('#brand').value.trim();
  $('#f_message').value=$('#message').value.trim();
  $('#f_platforms').value=[...document.querySelectorAll('input[name=platform]:checked')].map(x=>x.value).join('|');
  $('#f_cta').value=$('#cta').value.trim();
  $('#f_url').value=$('#url').value.trim();
  $('#f_notes').value=$('#notes').value.trim();
});
</script>
</body></html>`);
      }

      if (request.method === "POST" && path === "/hook-pack-checkout") {
        const form = await request.formData();
        const payload = {
          audience: "creator",
          niches: ["Beauty / Skincare"],
          product_key: "hooks",
          brief: {
            promotion_subject: String(form.get("promotion_subject") || "").trim(),
            brand_summary: String(form.get("brand_summary") || "").trim(),
            key_message: String(form.get("key_message") || "").trim(),
            platforms: String(form.get("platforms") || "").split("|").map((v) => v.trim()).filter(Boolean),
            cta: String(form.get("cta") || "").trim(),
            destination_url: String(form.get("destination_url") || "").trim(),
            extra_notes: String(form.get("extra_notes") || "").trim()
          },
          source: "website"
        };

        const intentRequest = new Request(new URL("/api/shop-intents", request.url), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        const intentResponse = await createShoppingIntent(intentRequest, env);
        const intentData = await intentResponse.json().catch(() => ({}));

        if (!intentResponse.ok || !intentData.success || !intentData.intent_id) {
          return html(`<!doctype html><html><body style="font-family:Arial,sans-serif;max-width:760px;margin:40px auto;padding:0 20px">
          <h1>Checkout setup error</h1>
          <p><strong>${String(intentData.error || "Unable to prepare checkout")}</strong></p>
          <pre style="white-space:pre-wrap;background:#f5f5f5;padding:16px;border-radius:12px">${String(intentData.detail || "No backend detail returned.")}</pre>
          <p><a href="/hook-pack-test">Back to Hook Pack test</a></p>
          </body></html>`, intentResponse.status || 500);
        }

        const stripe = new URL("https://buy.stripe.com/test_14A00i1Q1azJ2YE5b6fMA02");
        stripe.searchParams.set("client_reference_id", intentData.intent_id);
        return Response.redirect(stripe.toString(), 303);
      }


      if (request.method === "GET" && path === "/image-words-test") {
        return html(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Make You Stop — Image / Words Sandbox Test</title>
<style>
body{font-family:Arial,sans-serif;max-width:760px;margin:40px auto;padding:0 20px;line-height:1.45}
h1{font-size:32px;margin-bottom:8px}.card{border:1px solid #ddd;border-radius:18px;padding:24px;margin-top:24px}
label{display:block;font-weight:700;margin-top:18px}textarea,input{width:100%;box-sizing:border-box;padding:12px;margin-top:7px;border:1px solid #bbb;border-radius:10px;font:inherit}
.row{display:flex;gap:14px;flex-wrap:wrap;margin-top:10px}.row label{font-weight:400;margin:0}
button{margin-top:24px;padding:14px 18px;border:0;border-radius:12px;background:#111;color:#fff;font-weight:700;font-size:16px;cursor:pointer}
button:disabled{opacity:.6;cursor:not-allowed}.note{font-size:14px;color:#555;margin-top:12px}.status{font-weight:700;margin-top:14px}
</style>
</head>
<body>
<h1>Image / Words — Sandbox Test</h1>
<p>This page is only for the controlled selling-flow test on <strong>selling-flow-v1</strong>.</p>
<div class="card">
<label>What are you promoting?<textarea name="promotion_subject" form="imageWordsCheckoutForm" rows="3">Realistic, affordable beauty content for everyday women who want simple makeup and skincare ideas that are practical and easy to follow.</textarea></label>
<label>Tell us a little about your brand, business or page<textarea name="brand_summary" form="imageWordsCheckoutForm" rows="4">I create relatable Beauty / Skincare content for women who enjoy makeup and skincare but do not want complicated routines or to buy every viral product. I share realistic routines, affordable beauty finds, honest product opinions and simple everyday tips.</textarea></label>
<label>What would you like people to know?<textarea name="key_message" form="imageWordsCheckoutForm" rows="4">Beauty does not have to be complicated or expensive. Small changes to your routine can make everyday makeup and skincare feel easier, more achievable and more enjoyable.</textarea></label>
<label>Where will you use it?</label>
<div class="row"><label><input type="checkbox" name="platform_ui" value="TikTok" checked> TikTok</label><label><input type="checkbox" name="platform_ui" value="Instagram / Reels"> Instagram / Reels</label></div>
<label>What should people do next?<input name="cta" form="imageWordsCheckoutForm" value="Follow my page for realistic beauty routines, honest product finds and simple everyday beauty ideas."></label>
<label>Approved link or destination<input name="destination_url" form="imageWordsCheckoutForm" value="https://makeyoustop.com"></label>
<label>Anything else you'd like us to know?<textarea name="extra_notes" form="imageWordsCheckoutForm" rows="4">Keep it relatable and useful for everyday beauty audiences. I am happy for Make You Stop to decide the strongest creative angle and visual treatment.</textarea></label>
<form method="POST" action="/image-words-checkout" id="imageWordsCheckoutForm">
<input type="hidden" name="platforms" id="f_platforms">
<input type="hidden" name="asset_status" value="mys_decide">
<button id="go" type="submit">Continue to Stripe Sandbox</button>
</form>
<div id="status" class="status">Ready.</div>
<div class="note">Creator · Beauty / Skincare · 1 Image / Words Creative · Stripe Sandbox only.</div>
</div>
<script>
document.querySelector('#imageWordsCheckoutForm').addEventListener('submit',()=>{
  document.querySelector('#status').textContent='Preparing secure checkout…';
  document.querySelector('#go').disabled=true;
  document.querySelector('#f_platforms').value=[...document.querySelectorAll('input[name=platform_ui]:checked')].map(x=>x.value).join('|');
});
</script>
</body></html>`);
      }

      if (request.method === "POST" && path === "/image-words-checkout") {
        const form = await request.formData();
        const payload = {
          audience: "creator",
          niches: ["Beauty / Skincare"],
          product_key: "image_words",
          brief: {
            promotion_subject: String(form.get("promotion_subject") || "").trim(),
            brand_summary: String(form.get("brand_summary") || "").trim(),
            key_message: String(form.get("key_message") || "").trim(),
            platforms: String(form.get("platforms") || "").split("|").map((v) => v.trim()).filter(Boolean),
            cta: String(form.get("cta") || "").trim(),
            destination_url: String(form.get("destination_url") || "").trim(),
            asset_status: String(form.get("asset_status") || "mys_decide").trim(),
            extra_notes: String(form.get("extra_notes") || "").trim()
          },
          source: "website"
        };

        const intentRequest = new Request(new URL("/api/shop-intents", request.url), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        const intentResponse = await createShoppingIntent(intentRequest, env);
        const intentData = await intentResponse.json().catch(() => ({}));

        if (!intentResponse.ok || !intentData.success || !intentData.intent_id) {
          return html(`<!doctype html><html><body style="font-family:Arial,sans-serif;max-width:760px;margin:40px auto;padding:0 20px">
          <h1>Checkout setup error</h1>
          <p><strong>${String(intentData.error || "Unable to prepare checkout")}</strong></p>
          <pre style="white-space:pre-wrap;background:#f5f5f5;padding:16px;border-radius:12px">${String(intentData.detail || "No backend detail returned.")}</pre>
          <p><a href="/image-words-test">Back to Image / Words test</a></p>
          </body></html>`, intentResponse.status || 500);
        }

        const stripe = new URL("https://buy.stripe.com/test_28E5kC7alcHR8iY8nifMA03");
        stripe.searchParams.set("client_reference_id", intentData.intent_id);
        return Response.redirect(stripe.toString(), 303);
      }

      if (request.method === "GET" && path === "/api/commerce/status") {
        return commerceStatus(request, env);
      }

      if (request.method === "POST" && path === "/api/products/resolve") {
        return resolveProduct(request, env);
      }

      if (request.method === "OPTIONS" && path === "/api/shop-intents") {
        return new Response(null, {
          status: 204,
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type",
            "Access-Control-Max-Age": "86400"
          }
        });
      }

      if (request.method === "GET" && path === "/api/finished-unboxing/availability") {
        return FR.checkoutAvailability(request,env);
      }

      if (request.method === "POST" && path === "/api/shop-intents") {
        return createShoppingIntent(request, env);
      }

      if (request.method === "POST" && path === "/api/product-mappings") {
        return upsertStripeProductMapping(request, env);
      }

      const expandOrderMatch = path.match(/^\/api\/orders\/([A-Za-z0-9_-]+)\/expand$/);
      if (request.method === "POST" && expandOrderMatch) {
        return expandOrder(request, env, expandOrderMatch[1], executionContext);
      }

      if (request.method === "POST" && path === "/finished-unboxing-intake") {
        return FR.submitBrief(request,env,createUploadSession);
      }
      if (request.method === "POST" && path === "/api/finished-unboxing/release") {
        return FR.releaseReviewed(request,env,reviewedAssetContext,ensureDispatchTracking);
      }
      if (request.method === "GET" && path === "/intake-start") {
        return startIntakeFromCheckout(request, env, "https://tally.so/r/aQX80q");
      }

      if (request.method === "POST" && path === "/api/intake-tokens") {
        return createIntakeToken(request, env);
      }

      const resolveIntakeMatch = path.match(/^\/api\/intake-tokens\/([^/]+)$/);
      if (request.method === "GET" && resolveIntakeMatch) {
        return resolveIntakeToken(request, env, resolveIntakeMatch[1]);
      }

      const intakeSubmitMatch = path.match(/^\/intake\/([^/]+)$/);
      if (request.method === "POST" && intakeSubmitMatch) {
        return submitIntake(request, env, intakeSubmitMatch[1]);
      }

      const jobContextMatch = path.match(/^\/api\/jobs\/([A-Za-z0-9_-]+)\/context$/);
      if (request.method === "GET" && jobContextMatch) {
        return jobContext(request, env, jobContextMatch[1]);
      }

      if (request.method === "POST" && path === "/api/production/authorize-execution") return authorizeProductionExecution(request, env);

      const productionClaimMatch = path.match(/^\/api\/jobs\/([A-Za-z0-9_-]+)\/claim$/);
      if (request.method === "POST" && productionClaimMatch) {
        return claimProductionJob(request, env, productionClaimMatch[1]);
      }

      const productionRedispatchMatch = path.match(/^\/api\/jobs\/([A-Za-z0-9_-]+)\/redispatch$/);
      if (request.method === "POST" && productionRedispatchMatch) {
        return redispatchProductionJob(request, env, productionRedispatchMatch[1]);
      }

      // Preview-only controlled replay for the existing paid Hooks canary.
      // Re-sends canonical production context to FINAL SAFE without mutating job/order state.
      if (request.method === "GET" && path === "/test/replay-existing-hooks-canary") {
        try {
          const expectedHost = "selling-flow-v1-make-you-stop-upload.make-you-stop.workers.dev";
          const canaryJobId = "job_02ca17db91627381330247d5";
          const canaryOrderId = "ord_c77bbc78a180401cea0fa893";
  
          if (url.hostname !== expectedHost) {
            return html("<h1>Not available outside the preview Worker.</h1>", 404);
          }
          if (!env.UPLOAD_SECRET || !env.MAKE_PRODUCTION_INGRESS_URL || !env.MAKE_PRODUCTION_INGRESS_API_KEY) {
            return html("<h1>Replay is not configured.</h1>", 500);
          }
  
          const contextRequest = new Request(`https://internal.invalid/api/jobs/${canaryJobId}/production-context`, {
            method: "GET",
            headers: { "Authorization": `Bearer ${env.UPLOAD_SECRET}` }
          });
          const contextResponse = await productionContext(contextRequest, env, canaryJobId);
          const productionPayload = await contextResponse.json().catch(() => null);
  
          if (!contextResponse.ok || !productionPayload || productionPayload.contract !== "production_context_v1") {
            return html(`<h1>Replay blocked.</h1><p>Could not load canonical production context.</p>`, 409);
          }
  
          if (
            productionPayload?.job?.job_id !== canaryJobId ||
            productionPayload?.job?.order_id !== canaryOrderId ||
            productionPayload?.job?.product_key !== "hooks"
          ) {
            return html("<h1>Replay blocked.</h1><p>Canary identity did not match the locked Hooks test.</p>", 409);
          }
  
          let makeResponse;
          try {
            makeResponse = await fetch(env.MAKE_PRODUCTION_INGRESS_URL, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-make-apikey": env.MAKE_PRODUCTION_INGRESS_API_KEY
              },
              body: JSON.stringify(productionPayload)
            });
          } catch (error) {
            const detail = error instanceof Error ? error.message : String(error);
            return html(`<h1>Replay failed before FINAL SAFE accepted the canary.</h1><p>Make ingress fetch threw an exception.</p><pre>${detail.replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))}</pre>`, 502);
          }
  
          if (!makeResponse.ok) {
            const responseText = await makeResponse.text().catch(() => "");
            const safeDetail = responseText.slice(0, 1200).replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
            return html(`<h1>Replay failed.</h1><p>FINAL SAFE ingress returned HTTP ${makeResponse.status}.</p><pre>${safeDetail}</pre>`, 502);
          }
  
          return html("<!doctype html><html><body style='font-family:Arial;padding:40px;max-width:760px'><h1>Existing Hooks canary re-sent.</h1><p>The same canonical paid Hooks job was sent to FINAL SAFE v4. No new Stripe payment was created and canonical order/job state was not changed.</p><p>Now open FINAL SAFE v4 / Shared SAFE v2 History and inspect the new run.</p></body></html>");
        } catch (error) {
          const detail = error instanceof Error ? (error.stack || error.message) : String(error);
          const safeDetail = String(detail).slice(0, 4000).replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
          return html(`<h1>Replay helper exception captured.</h1><p>The preview Worker caught an exception before completion.</p><pre>${safeDetail}</pre>`, 500);
        }
      }


      // Preview-only controlled replay for the existing paid Image / Words canary.
      // Re-sends canonical production context to FINAL SAFE without mutating job/order state.
      if (request.method === "GET" && path === "/test/replay-existing-image-words-canary") {
        try {
          const expectedHost = "selling-flow-v1-make-you-stop-upload.make-you-stop.workers.dev";
          const canaryJobId = "job_4e3d9dfce1ff48a818ac5c1a";
          const canaryOrderId = "ord_c8599be30e01fe8019f010b7";

          if (url.hostname !== expectedHost) {
            return html("<h1>Not available outside the preview Worker.</h1>", 404);
          }
          if (!env.UPLOAD_SECRET || !env.MAKE_PRODUCTION_INGRESS_URL || !env.MAKE_PRODUCTION_INGRESS_API_KEY) {
            return html("<h1>Replay is not configured.</h1>", 500);
          }

          const contextRequest = new Request(`https://internal.invalid/api/jobs/${canaryJobId}/production-context`, {
            method: "GET",
            headers: { "Authorization": `Bearer ${env.UPLOAD_SECRET}` }
          });
          const contextResponse = await productionContext(contextRequest, env, canaryJobId);
          const productionPayload = await contextResponse.json().catch(() => null);

          if (!contextResponse.ok || !productionPayload || productionPayload.contract !== "production_context_v1") {
            return html("<h1>Replay blocked.</h1><p>Could not load canonical production context.</p>", 409);
          }

          if (
            productionPayload?.job?.job_id !== canaryJobId ||
            productionPayload?.job?.order_id !== canaryOrderId ||
            productionPayload?.job?.product_key !== "image_words"
          ) {
            return html("<h1>Replay blocked.</h1><p>Canary identity did not match the locked Image / Words paid order.</p>", 409);
          }

          let makeResponse;
          try {
            makeResponse = await fetch(env.MAKE_PRODUCTION_INGRESS_URL, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-make-apikey": env.MAKE_PRODUCTION_INGRESS_API_KEY
              },
              body: JSON.stringify(productionPayload)
            });
          } catch (error) {
            const detail = error instanceof Error ? error.message : String(error);
            return html(`<h1>Replay failed before FINAL SAFE accepted the canary.</h1><p>Make ingress fetch threw an exception.</p><pre>${detail.replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))}</pre>`, 502);
          }

          if (!makeResponse.ok) {
            const responseText = await makeResponse.text().catch(() => "");
            const safeDetail = responseText.slice(0, 1200).replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
            return html(`<h1>Replay failed.</h1><p>FINAL SAFE ingress returned HTTP ${makeResponse.status}.</p><pre>${safeDetail}</pre>`, 502);
          }

          return html("<!doctype html><html><body style='font-family:Arial;padding:40px;max-width:760px'><h1>Existing Image / Words canary re-sent.</h1><p>The same canonical paid Image / Words job was sent to FINAL SAFE v4. No new Stripe payment was created and canonical order/job state was not changed.</p><p>Now inspect FINAL SAFE v4 / Shared SAFE v2 History for the new run.</p></body></html>");
        } catch (error) {
          const detail = error instanceof Error ? (error.stack || error.message) : String(error);
          const safeDetail = String(detail).slice(0, 4000).replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
          return html(`<h1>Replay helper exception captured.</h1><p>The preview Worker caught an exception before completion.</p><pre>${safeDetail}</pre>`, 500);
        }
      }

      const productionContextMatch = path.match(/^\/api\/jobs\/([A-Za-z0-9_-]+)\/production-context$/);
      if (request.method === "GET" && productionContextMatch) {
        return productionContext(request, env, productionContextMatch[1]);
      }

      if (request.method === "GET" && path === "/api/jobs/ready") {
        return readyJobs(request, env);
      }

      if (request.method === "POST" && path === "/api/upload-sessions") {
        return createUploadSession(request, env);
      }

      if (request.method === "POST" && path === "/api/upload-invitations/claim") {
        return claimUploadInvitation(request, env);
      }

      if (request.method === "POST" && path === "/api/upload-invitations/confirm") {
        return confirmUploadInvitation(request, env);
      }

      if (request.method === "POST" && path === "/api/upload-materials/review") {
        return approveUploadedMaterials(request, env);
      }

      if (request.method === "POST" && path === "/api/upload-materials/test-context") {
        return reviewedAssetContext(request, env);
      }

      if (request.method === "POST" && path === "/api/upload-materials/test-production-context") {
        return previewReviewedProductionContext(request, env, reviewedAssetContext);
      }

      if (request.method === "GET" && path === "/api/canva/status") {
        return canvaStatus(request, env);
      }

      if (request.method === "GET" && path === "/api/canva/auth/start") {
        if (!env.UPLOAD_SECRET) {
          return json({ success: false, error: "Upload secret is not configured" }, 500);
        }
        const headers = new Headers(request.headers);
        headers.set("Authorization", `Bearer ${env.UPLOAD_SECRET}`);
        headers.set("Content-Type", "application/json");
        const internalRequest = new Request(request.url, {
          method: "POST",
          headers,
          body: "{}"
        });
        const authResponse = await canvaAuthStart(internalRequest, env);
        const authData = await authResponse.clone().json().catch(() => null);
        if (!authResponse.ok || !authData?.authorize_url) return authResponse;
        return Response.redirect(authData.authorize_url, 302);
      }

      if (request.method === "POST" && path === "/api/canva/auth/start") {
        return canvaAuthStart(request, env);
      }

      if (request.method === "GET" && path === "/canva/oauth/callback") {
        return canvaCallback(request, env);
      }

      if (request.method === "POST" && path === "/api/canva/designs") {
        return canvaCreateDesign(request, env);
      }

      if (request.method === "GET" && path === "/api/canva/brand-templates") {
        return canvaBrandTemplates(request, env);
      }

      const canvaDatasetMatch = path.match(/^\/api\/canva\/brand-templates\/([^/]+)\/dataset$/);
      if (request.method === "GET" && canvaDatasetMatch) {
        return canvaTemplateDataset(request, env, canvaDatasetMatch[1]);
      }

      if (request.method === "POST" && path === "/api/canva/autofills") {
        return canvaAutofill(request, env);
      }

      if (request.method === "POST" && path === "/api/canva/exports") {
        return canvaExport(request, env);
      }

      const canvaExportWaitMatch = path.match(/^\/api\/canva\/exports\/([^/]+)\/wait$/);
      if (request.method === "GET" && canvaExportWaitMatch) {
        return canvaExportWait(request, env, canvaExportWaitMatch[1]);
      }

      const canvaExportStoreMatch = path.match(/^\/api\/canva\/exports\/([^/]+)\/store$/);
      if (request.method === "POST" && canvaExportStoreMatch) {
        return canvaExportStore(request, env, canvaExportStoreMatch[1]);
      }

      const canvaExportMatch = path.match(/^\/api\/canva\/exports\/([^/]+)$/);
      if (request.method === "GET" && canvaExportMatch) {
        return canvaExportStatus(request, env, canvaExportMatch[1]);
      }

      if (request.method === "POST" && path === "/api/visuals") {
        return registerVisual(request, env);
      }

      if (request.method === "POST" && path === "/api/visuals/used") {
        return markVisualUsed(request, env);
      }

      if (request.method === "GET" && path === "/api/visuals/candidates") {
        return visualCandidates(request, env);
      }

      if (request.method === "GET" && path === "/api/visuals/recent-usage") {
        return recentVisualUsage(request, env);
      }


      const assetsMatch = path.match(/^\/api\/orders\/([A-Za-z0-9_-]+)\/assets$/);
      if (request.method === "GET" && assetsMatch) {
        return orderAssets(request, env, assetsMatch[1]);
      }

      const customerUploadFinishMatch = path.match(/^\/customer-upload\/([^/]+)\/finish$/);
      if (request.method === "POST" && customerUploadFinishMatch) {
        return finishUpload(request, env, customerUploadFinishMatch[1]);
      }

      const customerUploadFileMatch = path.match(/^\/customer-upload\/([^/]+)\/file$/);
      if (request.method === "PUT" && customerUploadFileMatch) {
        return uploadFile(request, env, customerUploadFileMatch[1]);
      }

      const customerUploadMatch = path.match(/^\/customer-upload\/([^/]+)$/);
      if (request.method === "GET" && customerUploadMatch) {
        return uploadPage(env, customerUploadMatch[1]);
      }

      const trackedLinkMatch = path.match(/^\/go\/([^/]+)$/);
      if (request.method === "GET" && trackedLinkMatch) {
        return followTrackedLink(request, env, trackedLinkMatch[1]);
      }

      const returnMatch = path.match(/^\/return\/([^/]+)$/);
      if (request.method === "GET" && returnMatch) {
        return resolveReturn(request, env, returnMatch[1]);
      }

      const downloadMatch = path.match(/^\/download\/([^/]+)$/);
      if (request.method === "GET" && downloadMatch) {
        return serveDownload(env, downloadMatch[1]);
      }

      const renderAssetMatch = path.match(/^\/render-asset\/([^/]+)$/);
      if ((request.method === "GET" || request.method === "HEAD") && renderAssetMatch) {
        return serveRenderAsset(request, env, renderAssetMatch[1]);
      }

      return json({ success: false, error: "Method or route not allowed" }, 405);
    } catch (error) {
      return json({
        success: false,
        error: "Internal error",
        detail: error instanceof Error ? error.message : String(error)
      }, 500);
    }
  }
};
