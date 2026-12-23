import { checkoutAvailable } from "./finished_reel_pilot.mjs";
import { createReviewLink } from "./delivery_review.js";
const SHOP_BASE = "https://makeyoustop.com";
const BRAND = {
  cream:"#f4eee5",
  coral:"#ff5f4a",
  ink:"#111111",
  soft:"#fffaf4",
  line:"#e8ddd0"
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

function auth(request, env) {
  if (!env.UPLOAD_SECRET) return json({ success:false, error:"Backend secret is not configured" }, 500);
  if ((request.headers.get("Authorization") || "") !== `Bearer ${env.UPLOAD_SECRET}`) {
    return json({ success:false, error:"Unauthorized" }, 401);
  }
  return null;
}

function safeId(value) {
  return typeof value === "string" && /^[A-Za-z0-9_-]+$/.test(value);
}

function safeUrl(value) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")
    .replace(/"/g,"&quot;").replace(/'/g,"&#039;");
}

async function readJson(request) {
  try { return await request.json(); } catch { return null; }
}

function randomToken(bytes = 32) {
  const data = new Uint8Array(bytes);
  crypto.getRandomValues(data);
  return btoa(String.fromCharCode(...data)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(value)));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2,"0")).join("");
}

async function tableExists(env, name) {
  const row = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").bind(name).first();
  return Boolean(row);
}

async function ensureTables(env) {
  if (!env.DB) throw new Error("D1 binding is not configured");
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS delivery_events (
      event_id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      job_id TEXT,
      event_type TEXT NOT NULL,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_delivery_events_order ON delivery_events(order_id, created_at)"),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS tracked_links (
      token_hash TEXT PRIMARY KEY,
      order_id TEXT NOT NULL,
      job_id TEXT,
      link_type TEXT NOT NULL,
      label TEXT,
      destination_url TEXT NOT NULL,
      click_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_clicked_at TEXT,
      active INTEGER NOT NULL DEFAULT 1
    )`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_tracked_links_order ON tracked_links(order_id, link_type)"),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS creator_brand_profiles (
      profile_id TEXT PRIMARY KEY,
      customer_id TEXT,
      brand_id TEXT,
      display_name TEXT,
      context_json TEXT NOT NULL DEFAULT '{}',
      last_order_id TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_creator_brand_customer ON creator_brand_profiles(customer_id)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_creator_brand_brand ON creator_brand_profiles(brand_id)")
  ]);
}

async function insertEvent(env, orderId, jobId, eventType, metadata = {}) {
  const id = "evt_" + (await sha256Hex(`${orderId}:${jobId || ""}:${eventType}:${Date.now()}:${Math.random()}`)).slice(0,24);
  await env.DB.prepare(`INSERT INTO delivery_events
    (event_id, order_id, job_id, event_type, metadata_json, created_at)
    VALUES (?, ?, ?, ?, ?, datetime('now'))`)
    .bind(id, orderId, jobId || null, eventType, JSON.stringify(metadata || {})).run();
  return id;
}

async function makeTrackedUrl(request, env, { order_id, job_id, link_type, label, destination_url }) {
  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  await env.DB.prepare(`INSERT INTO tracked_links
    (token_hash, order_id, job_id, link_type, label, destination_url, click_count, created_at, active)
    VALUES (?, ?, ?, ?, ?, ?, 0, datetime('now'), 1)`)
    .bind(tokenHash, order_id, job_id || null, link_type, label || null, destination_url).run();
  return `${new URL(request.url).origin}/go/${token}`;
}

export async function createTrackedLink(request, env) {
  const e = auth(request, env); if (e) return e;
  await ensureTables(env);
  const body = await readJson(request);
  if (!body || !safeId(body.order_id)) return json({ success:false, error:"Invalid order_id" }, 400);
  if (body.job_id && !safeId(body.job_id)) return json({ success:false, error:"Invalid job_id" }, 400);
  const destination = safeUrl(body.destination_url);
  if (!destination) return json({ success:false, error:"A valid HTTPS destination_url is required" }, 400);
  const tracked_url = await makeTrackedUrl(request, env, {
    order_id: body.order_id,
    job_id: body.job_id || null,
    link_type: String(body.link_type || "other").slice(0,80),
    label: String(body.label || "").slice(0,200),
    destination_url: destination
  });
  return json({ success:true, tracked_url });
}

export async function followTrackedLink(request, env, token) {
  await ensureTables(env);
  if (!token || token.length > 300) return new Response("Invalid link", { status:400 });
  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare(`SELECT order_id, job_id, link_type, label, destination_url
    FROM tracked_links WHERE token_hash=? AND active=1`).bind(tokenHash).first();
  if (!row) return new Response("This link is not available.", { status:404 });
  await env.DB.prepare(`UPDATE tracked_links
    SET click_count=click_count+1, last_clicked_at=datetime('now') WHERE token_hash=?`)
    .bind(tokenHash).run();
  await insertEvent(env, row.order_id, row.job_id, "link_clicked", {
    link_type: row.link_type, label: row.label
  });
  return Response.redirect(row.destination_url, 302);
}

export async function recordDeliveryEvent(request, env) {
  const e = auth(request, env); if (e) return e;
  await ensureTables(env);
  const body = await readJson(request);
  if (!body || !safeId(body.order_id)) return json({ success:false, error:"Invalid order_id" }, 400);
  if (body.job_id && !safeId(body.job_id)) return json({ success:false, error:"Invalid job_id" }, 400);
  const eventType = String(body.event_type || "").trim();
  if (!eventType || eventType.length > 100) return json({ success:false, error:"Invalid event_type" }, 400);
  // Sandbox confirmation is recorded separately; never set the live order sent timestamp.
  if (eventType === "test_email_sent") {
    const metadata = body.metadata || {};
    if (!safeId(body.job_id) || metadata.test_mode !== true ||
        metadata.recipient !== "hello@makeyoustop.com" ||
        typeof metadata.provider_message_id !== "string" ||
        !/^[A-Za-z0-9_.-]{1,250}$/.test(metadata.provider_message_id)) {
      return json({ success:false, error:"Invalid test email confirmation" }, 400);
    }
    const job = await env.DB.prepare("SELECT job_id FROM job_context WHERE order_id=? AND job_id=?")
      .bind(body.order_id, body.job_id).first();
    if (!job) return json({ success:false, error:"Order job not found" }, 404);
    const built = await env.DB.prepare("SELECT event_id FROM delivery_events WHERE order_id=? AND job_id=? AND event_type='delivery_email_built' LIMIT 1")
      .bind(body.order_id, body.job_id).first();
    if (!built) return json({ success:false, error:"Delivery email has not been built" }, 409);
    const event_id = "evt_" + (await sha256Hex(JSON.stringify([body.order_id, body.job_id, eventType, metadata.provider_message_id]))).slice(0,24);
    await env.DB.prepare(`INSERT OR IGNORE INTO delivery_events
      (event_id, order_id, job_id, event_type, metadata_json, created_at)
      VALUES (?, ?, ?, ?, ?, datetime('now'))`)
      .bind(event_id, body.order_id, body.job_id, eventType, JSON.stringify({
        test_mode:true, recipient:metadata.recipient, provider_message_id:metadata.provider_message_id
      })).run();
    return json({ success:true, event_id, test_mode:true, live_order_marked_sent:false });
  }
  // Live confirmation must be implemented against a persisted, verified payment mode.
  // An authenticated caller cannot set a live delivery timestamp via this event interface.
  if (["email_sent","delivery_email_sent","live_email_sent","order_delivered"].includes(eventType)) {
    return json({ success:false, error:"Live delivery confirmation is not enabled" }, 409);
  }
  const event_id = await insertEvent(env, body.order_id, body.job_id || null, eventType, body.metadata || {});
  return json({ success:true, event_id });
}

export async function upsertCreatorBrandProfile(request, env) {
  const e = auth(request, env); if (e) return e;
  await ensureTables(env);
  const body = await readJson(request);
  if (!body) return json({ success:false, error:"Invalid JSON" }, 400);
  if (body.customer_id && !safeId(body.customer_id)) return json({ success:false, error:"Invalid customer_id" }, 400);
  if (body.brand_id && !safeId(body.brand_id)) return json({ success:false, error:"Invalid brand_id" }, 400);
  if (body.last_order_id && !safeId(body.last_order_id)) return json({ success:false, error:"Invalid last_order_id" }, 400);
  const seed = body.brand_id || body.customer_id || body.last_order_id;
  if (!seed) return json({ success:false, error:"customer_id, brand_id or last_order_id is required" }, 400);
  const profileId = "profile_" + (await sha256Hex(`${body.customer_id || ""}:${body.brand_id || ""}:${seed}`)).slice(0,24);
  await env.DB.prepare(`INSERT INTO creator_brand_profiles
    (profile_id, customer_id, brand_id, display_name, context_json, last_order_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
    ON CONFLICT(profile_id) DO UPDATE SET
      customer_id=COALESCE(excluded.customer_id, creator_brand_profiles.customer_id),
      brand_id=COALESCE(excluded.brand_id, creator_brand_profiles.brand_id),
      display_name=COALESCE(excluded.display_name, creator_brand_profiles.display_name),
      context_json=excluded.context_json,
      last_order_id=COALESCE(excluded.last_order_id, creator_brand_profiles.last_order_id),
      updated_at=datetime('now')`)
    .bind(profileId, body.customer_id || null, body.brand_id || null,
      body.display_name ? String(body.display_name).slice(0,300) : null,
      JSON.stringify(body.context || {}), body.last_order_id || null).run();
  return json({ success:true, profile_id:profileId });
}

// Read-only operational overview; paginate by order ID, including paid orders with no jobs.
export async function paidOrderOverview(request, env) {
  const e=auth(request,env); if(e)return e;
  const url=new URL(request.url);
  const after=url.searchParams.get("after") || "";
  if(after && !safeId(after))return json({success:false,error:"Invalid cursor"},400);
  const requested=Number(url.searchParams.get("limit") || 25);
  const limit=Number.isFinite(requested)?Math.min(50,Math.max(1,Math.floor(requested))):25;
  if(!await tableExists(env,"orders"))return json({success:true,orders:[],next_cursor:null});
  const orders=(await env.DB.prepare("SELECT order_id,customer_id,brand_id,product_key,payment_status FROM orders WHERE payment_status='paid' AND order_id>? ORDER BY order_id LIMIT ?").bind(after,limit+1).all()).results || [];
  const page=orders.slice(0,limit);
  const tables={};
  for(const name of ["job_context","checkout_payment_records","production_dispatch_attempts","native_sandbox_send_reservations","delivery_events","tracked_links"]){
    tables[name]=await tableExists(env,name);
  }
  const results=[];
  if(!page.length)return json({success:true,orders:[],next_cursor:null,tracking_tables:tables,scope:"paid_orders"});
  // One query per evidence table, not one per order. Bounded page and bound parameters.
  const ids=page.map(o=>o.order_id);
  const placeholders=ids.map(()=>"?").join(",");
  const readPage=async(table,columns,orderBy="")=>tables[table]?
    (await env.DB.prepare(`SELECT ${columns} FROM ${table} WHERE order_id IN (${placeholders}) ${orderBy}`).bind(...ids).all()).results || []:[];
  const allEvidence=await Promise.all([
    readPage("job_context","order_id,job_id,product_key,job_role,status,intake_status,production_claim_id,production_claimed_at,created_at,updated_at","ORDER BY sequence_index"),
    readPage("checkout_payment_records","order_id,checkout_session_id,payment_status,livemode,currency,amount_total"),
    readPage("production_dispatch_attempts","order_id,attempt_id,job_id,stage,reason,http_status,created_at,updated_at,submitted_at,acknowledged_at","ORDER BY created_at,attempt_id"),
    readPage("native_sandbox_send_reservations","order_id,job_id,state,provider_message_id,created_at"),
    readPage("delivery_events","order_id,job_id,event_type,created_at","ORDER BY created_at"),
    readPage("tracked_links","order_id,link_type,click_count,last_clicked_at")
  ]);
  for(const order of page){
    const [jobs,payments,attempts,reservations,events,links]=allEvidence.map(rows=>rows.filter(row=>row.order_id===order.order_id));
    const exceptions=[];
    if(!payments.some(p=>p.payment_status==="paid"))exceptions.push("payment_record_missing");
    if(!jobs.length)exceptions.push("no_jobs");
    const tracking=jobs.map(j=>{
      const a=attempts.filter(a=>a.job_id===j.job_id);
      const reservation=reservations.find(r=>r.job_id===j.job_id);
      const confirmed=reservation?.state==="sent" || events.some(e=>e.job_id===j.job_id && e.event_type==="test_email_sent");
      const acknowledged=a.some(x=>x.acknowledged_at);
      const age=j.production_claimed_at?Math.floor((Date.now()-Date.parse(j.production_claimed_at.replace(" ","T")+(j.production_claimed_at.endsWith("Z")?"":"Z")))/1000):null;
      const reasons=[];
      if(j.status==="production_claimed" && (!Number.isFinite(age)||age>=300))reasons.push(acknowledged?"acknowledged_production_overdue":"claim_receipt_unconfirmed");
      if(j.status==="production_ready" && a.some(x=>x.submitted_at))reasons.push("ready_with_previous_submission");
      if(j.status==="production_ready" && a.some(x=>["pending","claimed"].includes(x.stage)))reasons.push("ready_with_interrupted_attempt");
      if(j.status==="production_ready" && !a.length && Date.now()-Date.parse(j.updated_at.replace(" ","T")+(j.updated_at.endsWith("Z")?"":"Z"))>=300000)reasons.push("ready_dispatch_not_recorded");
      if(reservation && !confirmed)reasons.push("email_reservation_unconfirmed");
      if(j.status==="complete" && j.job_role==="primary" && !confirmed)reasons.push("delivery_confirmation_not_recorded");
      for(const reason of reasons)exceptions.push(j.job_id+":"+reason);
      return {...j,claim_age_seconds:Number.isFinite(age)?age:null,make_http_acknowledged:acknowledged,dispatch_attempts:a,email_reservation:reservation||null,email_confirmation_recorded:confirmed,exceptions:reasons};
    });
    results.push({...order,payment_records:payments,jobs:tracking,delivery_events:events,tracked_links:links,exceptions,attention_required:exceptions.length>0});
  }
  return json({success:true,orders:results,next_cursor:orders.length>limit?page[page.length-1].order_id:null,tracking_tables:tables,scope:"paid_orders",delivery_confirmation_is_not_inbox_receipt:true});
}

export async function orderTrace(request, env, orderId) {
  const e = auth(request, env); if (e) return e;
  await ensureTables(env);
  if (!safeId(orderId)) return json({ success:false, error:"Invalid order_id" }, 400);

  async function rows(table, sql, binds=[]) {
    if (!(await tableExists(env, table))) return [];
    return (await env.DB.prepare(sql).bind(...binds).all()).results || [];
  }

  const order = (await rows("orders", "SELECT * FROM orders WHERE order_id=?", [orderId]))[0] || null;
  const jobs = await rows("job_context", "SELECT * FROM job_context WHERE order_id=? ORDER BY sequence_index, created_at", [orderId]);
  const deliverables = await rows("deliverables", "SELECT * FROM deliverables WHERE order_id=? ORDER BY delivery_order, created_at", [orderId]);
  const components = await rows("deliverable_components", "SELECT * FROM deliverable_components WHERE order_id=? ORDER BY created_at", [orderId]);
  const intake = await rows("intake_submissions", "SELECT * FROM intake_submissions WHERE order_id=? ORDER BY created_at", [orderId]);
  const shopping = await rows("shopping_intents", "SELECT * FROM shopping_intents WHERE order_id=? ORDER BY created_at", [orderId]);
  const events = await rows("delivery_events", "SELECT * FROM delivery_events WHERE order_id=? ORDER BY created_at", [orderId]);
  const links = await rows("tracked_links", "SELECT link_type,label,click_count,created_at,last_clicked_at,active FROM tracked_links WHERE order_id=? ORDER BY created_at", [orderId]);

  const dispatchAttempts = await rows("production_dispatch_attempts", "SELECT * FROM production_dispatch_attempts WHERE order_id=? ORDER BY created_at, attempt_id", [orderId]);
  const sendReservations = await rows("native_sandbox_send_reservations", "SELECT job_id,order_id,deliverable_id,product_key,state,provider_message_id,created_at FROM native_sandbox_send_reservations WHERE order_id=?", [orderId]);
  const paymentRecords = await rows("checkout_payment_records", "SELECT checkout_session_id,order_id,payment_status,livemode,currency,amount_total FROM checkout_payment_records WHERE order_id=?", [orderId]);
  const productionTracking = jobs.map(job=>{
    const attempts=dispatchAttempts.filter(a=>a.job_id===job.job_id);
    const submitted=attempts.some(a=>a.submitted_at);
    const acknowledged=attempts.some(a=>a.acknowledged_at);
    const reservation=sendReservations.find(r=>r.job_id===job.job_id);
    const completed=job.status==="complete";
    const confirmed=reservation?.state==="sent" || events.some(e=>e.job_id===job.job_id && e.event_type==="test_email_sent");
    const claimAge=job.production_claimed_at ? Math.max(0,Math.floor((Date.now()-Date.parse(job.production_claimed_at.replace(" ","T")+"Z"))/1000)):null;
    return {job_id:job.job_id,status:job.status,intake_status:job.intake_status,claim_age_seconds:claimAge,submission_recorded:submitted,make_http_acknowledged:acknowledged,production_completed:completed,email_reserved:!!reservation,email_confirmed:confirmed,attention_required:(job.status==="production_claimed" && (claimAge===null || claimAge>=300)) || (!!reservation && !confirmed),attempt_count:attempts.length};
  });

  let profiles = [];
  if (order) {
    const customerId = order.customer_id || null;
    const brandId = order.brand_id || null;
    if (customerId || brandId) {
      const clauses = [], binds = [];
      if (customerId) { clauses.push("customer_id=?"); binds.push(customerId); }
      if (brandId) { clauses.push("brand_id=?"); binds.push(brandId); }
      profiles = await rows("creator_brand_profiles", `SELECT * FROM creator_brand_profiles WHERE ${clauses.join(" OR ")} ORDER BY updated_at DESC`, binds);
    }
  }

  return json({ success:true, order, jobs, deliverables, components, intake_submissions:intake, shopping_intents:shopping, delivery_events:events, tracked_links:links, creator_brand_profiles:profiles, payment_records:paymentRecords, dispatch_attempts:dispatchAttempts, send_reservations:sendReservations, production_tracking:productionTracking });
}


function productCopy(productKey) {
  const copy = {
    hooks: { name:"Hook Pack", subject:"Your personalised Hook Pack is ready", heading:"Your Hook Pack is ready", intro:"Your personalised Make You Stop Hook Pack is ready.", detail:"Inside are your 10 personalised hooks, Top 3 to test first, creative angles, opening direction, CTA starters and usage guidance." },
    image_words: { name:"Image / Words creative", subject:"Your finished Image / Words creative is ready", heading:"Your finished Image / Words creative is ready", intro:"Your personalised Make You Stop Image / Words creative is ready.", detail:"Open your finished creative and the supporting direction built around your brief and platform." },
    unboxing_finished_reel: { name:"Finished Unboxing Reel", subject:"Your finished Unboxing Reel is ready", heading:"Your finished Unboxing Reel is ready", intro:"Your personalised Make You Stop Finished Unboxing Reel is ready.", detail:"Watch and download your finished silent vertical video, created from your supplied product photos or clips." },
    video_reel: { name:"Video / Reel", subject:"Your finished Video / Reel is ready", heading:"Your finished Video / Reel is ready", intro:"Your personalised Make You Stop Video / Reel is ready.", detail:"Open your finished vertical creative and the supporting guidance for the hook, story progression, on-screen text and platform use." },
    what_to_say_guide: { name:"What to Say Guide", subject:"Your personalised What to Say Guide is ready", heading:"Your What to Say Guide is ready", intro:"Your personalised Make You Stop What to Say Guide is ready.", detail:"Open your guide for the message structure, opening direction and practical delivery guidance built around your brief." },
    storyboard: { name:"Storyboard Pack", subject:"Your personalised Storyboard Pack is ready", heading:"Your Storyboard Pack is ready", intro:"Your personalised Make You Stop Storyboard Pack is ready.", detail:"Open your storyboard to see the creative directions, hook, story flow, shot direction, payoff and filming notes." },
    storyboard_showcase: { name:"Storyboard + Showcase", subject:"Your Storyboard + Showcase is ready", heading:"Your Storyboard + Showcase is ready", intro:"Your personalised Make You Stop Storyboard + Showcase is ready.", detail:"Open your finished presentation to see the story directions, selected direction, showcase frames and filming guidance." },
    guide_ebook: { name:"Guide / eBook", subject:"Your personalised Guide / eBook is ready", heading:"Your Guide / eBook is ready", intro:"Your personalised Make You Stop Guide / eBook is ready.", detail:"Open your finished guide below." },
    unboxing_product_reveal: { name:"Unboxing / Product Reveal", subject:"Your Unboxing / Product Reveal creative is ready", heading:"Your Unboxing / Product Reveal creative is ready", intro:"Your personalised Make You Stop Unboxing / Product Reveal creative is ready.", detail:"Open your finished creative direction for the reveal, story beats, shot direction and payoff." }
  };
  return copy[productKey] || { name:"creative", subject:"Your Make You Stop creative is ready", heading:"Your Make You Stop creative is ready", intro:"Your Make You Stop creative is ready.", detail:"Open your finished creative below." };
}

function nextStepCards(productKey) {
  const different = ["Create for a different niche or campaign →","Start a new brief while keeping the creator/brand context already on file."];
  if (productKey === "hooks") return [
    ["Turn a hook into your next creative →","Take one of your strongest hooks into a Storyboard, Image / Words creative or Video / Reel."],
    ["Order another personalised Hook Pack →","Get a fresh set of personalised hooks for the same niche, a new campaign, or a different niche."],
    different
  ];
  if (productKey === "storyboard") return [["Add a visual Showcase →","Take the strongest storyboard direction into a visual showcase before filming."],["Turn the idea into a Video / Reel →","Move the strongest story into finished short-form creative."],different];
  if (productKey === "storyboard_showcase") return [["Turn this concept into a Video / Reel →","Move the selected story and visual direction into finished short-form creative."],["Create another Storyboard →","Plan a new idea with the same saved creator/brand context."],different];
  if (productKey === "image_words") return [["Build this idea into a Video / Reel →","Take the same creative idea into motion."],["Plan the next idea as a Storyboard →","See the next concept before filming or creating it."],different];
  if (productKey === "video_reel") return [["Plan another concept →","Use a Storyboard to shape the next idea before production."],["Create another finished creative →","Start another brief using your saved creator/brand context."],different];
  if (productKey === "guide_ebook") return [["Create another Guide / eBook →","Build another useful resource around a new topic or audience need."],["Turn a topic into a Storyboard →","Move an idea from written guidance into social-first creative direction."],different];
  if (productKey === "what_to_say_guide") return [["Turn the message into a Storyboard →","See how the message could become a visual social story."],["Create a Hook Pack →","Build personalised openings around the same niche and message."],different];
  if (productKey === "unboxing_product_reveal") return [["Turn the reveal into a Video / Reel →","Take the reveal direction into finished short-form creative."],["Plan another product story →","Use Storyboard / Showcase for the next product or campaign."],different];
  return [["Create another personalised creative →","Return to Make You Stop with your saved creator/brand context."],["Explore another format →","Choose the next format that fits your idea."],different];
}

// The only lane-specific recommendations added here are for the two Unboxing offers.
async function unboxingRecommendations(request, env, body, productKey) {
  if (!["unboxing_product_reveal","unboxing_finished_reel"].includes(productKey)) return [];
  let recommendation = {
    title:"Find your next hook →",
    detail:"Discover fresh openings for your next product or campaign.",
    destination:SHOP_BASE+"/?creative=hooks#creativeProductPage"
  };
  // Never suggest a test checkout to a live customer or before the new offer is ready.
  if (productKey === "unboxing_product_reveal" && checkoutAvailable(env) &&
      env.FINISHED_UNBOXING_STOREFRONT_READY === "true" &&
      new URL(request.url).origin === "https://make-you-stop-upload.make-you-stop.workers.dev" &&
      body.job_id && await tableExists(env,"checkout_payment_records")) {
    const paid = await env.DB.prepare(`SELECT 1 AS verified FROM orders o
      JOIN checkout_payment_records p ON p.order_id=o.order_id AND p.checkout_session_id=o.stripe_checkout_session_id
      WHERE o.order_id=? AND o.product_key='unboxing_product_reveal' AND o.payment_status='paid'
        AND p.livemode=0 AND p.payment_status='paid' AND p.amount_total=1900 AND p.currency='usd'
        AND substr(p.checkout_session_id,1,8)='cs_test_'`).bind(body.order_id).first();
    if (paid?.verified === 1) recommendation = {
      title:"Turn your plan into a Finished Unboxing Reel →",
      detail:"Use your own product photos or clips for a finished vertical reel. US$39 · Sandbox test.",
      destination:SHOP_BASE+"/?finished_unboxing_sandbox=1#quickShopGrid"
    };
  }
  const url = await makeTrackedUrl(request,env,{order_id:body.order_id,job_id:body.job_id||null,
    link_type:"creative_recommendation",label:recommendation.title,destination_url:recommendation.destination});
  return [{...recommendation,url}];
}

// Resolve actual finished files for lanes with a separate binary output.
// The existing presentation button and Hooks behavior remain unchanged.
export async function inspectFinishedFiles(env, body, productKey) {
  const types = {
    unboxing_finished_reel: { kind:"videos", mime:"video/mp4", ext:".mp4", label:"Download finished Unboxing Reel (MP4)" },
    video_reel: { kind:"videos", mime:"video/mp4", ext:".mp4", label:"Download finished video (MP4)" },
    image_words: { kind:"images", mime:"image/png", ext:".png", label:"Download finished image" },
    guide_ebook: { kind:"guides", mime:"application/pdf", ext:".pdf", label:"Download finished guide (PDF)" }
  };
  const type = types[productKey];
  if (!type) return {type:null,files:[]};
  if (!safeId(body.job_id)) throw new Error("A job ID is required for finished file delivery");
  const { results: rows } = await env.DB.prepare(`SELECT deliverable_id, r2_key, mime_type, content_json
    FROM deliverables WHERE order_id=? AND job_id=? AND deliverable_type=? AND status='completed'`)
    .bind(body.order_id, body.job_id, productKey).all();
  if (rows.length !== 1) throw new Error("Expected one completed deliverable for the job");
  const row = rows[0];
  let files;
  if (productKey === "image_words") {
    const manifest = JSON.parse(row.content_json || "{}");
    if (!Array.isArray(manifest.images) || !manifest.images.length ||
        Number(manifest.image_count) !== manifest.images.length) {
      throw new Error("Finished image manifest is incomplete");
    }
    files = [];
    for (const item of manifest.images) {
      if (!safeId(item.component_id)) throw new Error("Invalid image component");
      const component = await env.DB.prepare(`SELECT r2_key, mime_type FROM deliverable_components
        WHERE component_id=? AND deliverable_id=? AND order_id=? AND job_id=? AND status='completed'`)
        .bind(item.component_id, row.deliverable_id, body.order_id, body.job_id).first();
      if (!component || component.r2_key !== item.r2_key || component.mime_type !== item.mime_type) {
        throw new Error("Image component does not match the completed manifest");
      }
      files.push(component);
    }
  } else {
    files = [row];
  }
  const seen = new Set();
  for (const file of files) {
    const prefix = type.kind + "/" + body.order_id + "/" + body.job_id + "/";
    if (typeof file.r2_key !== "string" || !file.r2_key.startsWith(prefix) ||
        !/^[A-Za-z0-9_.-]+$/.test(file.r2_key.slice(prefix.length)) ||
        !file.r2_key.endsWith(type.ext) || file.mime_type !== type.mime || seen.has(file.r2_key)) {
      throw new Error("Invalid or duplicate finished file reference");
    }
    seen.add(file.r2_key);
    const object = await env.BUCKET.head(file.r2_key);
    if (!object || object.size <= 0 || object.httpMetadata?.contentType !== type.mime) {
      throw new Error("Finished file is missing or has unexpected metadata");
    }
  }
  return {type,files};
}

async function finishedFileLinks(request, env, body, productKey) {
  const {type,files} = await inspectFinishedFiles(env,body,productKey);
  if (!type) return [];
  const links = [];
  for (let i=0; i<files.length; i++) {
    const file = files[i];
    const token = randomToken();
    const tokenHash = await sha256Hex(token);
    const expires = new Date(Date.now() + 365 * 86400000).toISOString();
    const name = productKey === "image_words" ? `make-you-stop-image-${i+1}.png` : `make-you-stop-${productKey}${type.ext}`;
    await env.DB.prepare(`INSERT INTO download_tokens
      (token_hash, order_id, r2_key, display_name, mime_type, active, created_at, expires_at)
      VALUES (?, ?, ?, ?, ?, 1, datetime('now'), ?)`)
      .bind(tokenHash, body.order_id, file.r2_key, name, type.mime, expires).run();
    const label = productKey === "image_words" ? `${type.label} ${i+1} (PNG)` : type.label;
    const url = await makeTrackedUrl(request, env, {
      order_id:body.order_id, job_id:body.job_id, link_type:"finished_file_download",
      label, destination_url:`${new URL(request.url).origin}/download/${token}`
    });
    links.push({ label, url, mime_type:type.mime });
  }
  return links;
}

// Readiness is evaluated from canonical primary jobs and stored files, never from a caller's count.
async function inspectPackage(env, orderId) {
  const order=await env.DB.prepare("SELECT order_id,expected_deliverables,product_selected,status FROM orders WHERE order_id=?").bind(orderId).first();
  if(!order) return {ready:false,reason:"order_not_found"};
  const expected=Number(order.expected_deliverables);
  const {results:jobs}=await env.DB.prepare("SELECT job_id,deliverable_id,deliverable_type,status,delivery_order FROM job_context WHERE order_id=? AND job_role='primary' AND counts_toward_expected=1 ORDER BY delivery_order,sequence_index,job_id").bind(orderId).all();
  if(!Number.isSafeInteger(expected)||expected<2||jobs.length!==expected) return {ready:false,reason:"package_manifest_mismatch"};
  const ids=new Set(), items=[];
  for(const job of jobs){
    if(!safeId(job.job_id)||!safeId(job.deliverable_id)||ids.has(job.deliverable_id)) return {ready:false,reason:"package_identity_conflict"};
    ids.add(job.deliverable_id);
    const deliverable=await env.DB.prepare("SELECT deliverable_id FROM deliverables WHERE order_id=? AND job_id=? AND deliverable_id=? AND deliverable_type=? AND status='completed'").bind(orderId,job.job_id,job.deliverable_id,job.deliverable_type).first();
    if(!deliverable||job.status!=="complete") return {ready:false,reason:"creative_pending"};
    const presentation=await env.DB.prepare("SELECT r2_key,mime_type FROM deliverable_components WHERE component_id=? AND order_id=? AND job_id=? AND deliverable_id=? AND component_type='presentation' AND status='completed'").bind("presentation_"+job.job_id,orderId,job.job_id,job.deliverable_id).first();
    const prefix="canva/"+orderId+"/"+job.job_id+"/";
    if(!presentation||presentation.mime_type!=="application/pdf"||typeof presentation.r2_key!=="string"||!presentation.r2_key.startsWith(prefix)||!/^[A-Za-z0-9_.-]+\.pdf$/.test(presentation.r2_key.slice(prefix.length))) return {ready:false,reason:"presentation_pending"};
    const object=await env.BUCKET.head(presentation.r2_key);
    if(!object||object.size<=0||object.httpMetadata?.contentType!=="application/pdf") return {ready:false,reason:"presentation_file_pending"};
    let finished;
    try {
      finished=await inspectFinishedFiles(env,{order_id:orderId,job_id:job.job_id},job.deliverable_type);
    } catch {
      return {ready:false,reason:"finished_creative_file_pending",job_id:job.job_id};
    }
    items.push({job,presentation,finished_files:finished.files});
  }
  return {ready:true,order,items};
}

export async function packageDeliveryReadiness(request,env) {
  const e=auth(request,env);if(e)return e;
  const body=await readJson(request);
  if(!body||!safeId(body.order_id))return json({success:false,error:"Invalid order_id"},400);
  const result=await inspectPackage(env,body.order_id);
  return json({success:true,ready:result.ready,reason:result.reason||null,order_id:body.order_id,primary_count:result.items?.length||0,blocked_job_id:result.job_id||null,finished_file_count:result.items?.reduce((n,item)=>n+item.finished_files.length,0)||0,send_enabled:false});
}

// Package email preparation only. Sending will require a separate atomic claim.
export async function buildPackageDeliveryEmail(request,env) {
  const e=auth(request,env);if(e)return e;
  if(env.PACKAGE_EMAIL_PREVIEW_ENABLED!=="true")return json({success:false,error:"Package email preview disabled"},503);
  const body=await readJson(request);
  if(!body||!safeId(body.order_id)||body.test_mode!==true)return json({success:false,error:"Sandbox package preview required"},400);
  const result=await inspectPackage(env,body.order_id);
  if(!result.ready)return json({success:false,ready:false,reason:result.reason,send_enabled:false},409);
  await ensureTables(env);
  const names={hooks:"Hook Pack",image_words:"Image / Words",video_reel:"Video / Reel",unboxing_finished_reel:"Finished Unboxing Reel",what_to_say_guide:"What to Say Guide",storyboard:"Storyboard",storyboard_showcase:"Storyboard + Showcase",guide_ebook:"Guide / eBook",unboxing_product_reveal:"Unboxing / Product Reveal"};
  if(result.items.some(item=>!names[item.job.deliverable_type]))return json({success:false,error:"Unsupported package lane"},409);
  const origin=new URL(request.url).origin;
  const statements=[],sections=[],seen=new Set();
  for(const [index,item] of result.items.entries()){
    const title=(index+1)+". "+names[item.job.deliverable_type];
    const files=[{...item.presentation,label:"Open presentation (PDF)"},...item.finished_files.map((file,i)=>({...file,label:"Download finished "+({"video/mp4":"video (MP4)","image/png":"image "+(i+1)+" (PNG)","application/pdf":"guide (PDF)"}[file.mime_type])}))];
    const links=[];
    for(const [i,file] of files.entries()){
      if(seen.has(file.r2_key))return json({success:false,error:"Duplicate package file"},409);
      seen.add(file.r2_key);
      const token=randomToken(),hash=await sha256Hex(token);
      const ext={"application/pdf":".pdf","image/png":".png","video/mp4":".mp4"}[file.mime_type];
      if(!ext)return json({success:false,error:"Unsupported package file"},409);
      const filename="make-you-stop-"+(index+1)+"-"+(i===0?"presentation":"creative-"+i)+ext;
      statements.push(env.DB.prepare(`INSERT INTO download_tokens (token_hash,order_id,r2_key,display_name,mime_type,active,created_at,expires_at)
        VALUES (?,?,?,?,?,1,datetime('now'),?)`).bind(hash,body.order_id,file.r2_key,filename,file.mime_type,new Date(Date.now()+365*86400000).toISOString()));
      links.push({label:file.label,url:origin+"/download/"+token});
    }
    sections.push({title,links});
  }
  const html='<!doctype html><html><body style="margin:0;background:#111;color:#fff;font-family:Arial,sans-serif"><div style="max-width:620px;margin:auto;padding:24px"><p style="color:#fff;font-weight:bold;letter-spacing:2px"><span aria-hidden="true" style="color:#ff5f4a">&#9679;</span>&nbsp;MAKE YOU STOP</p><h1>Your creative package is ready.</h1><p>Your complete collection is here. Open each presentation and download the finished files below.</p>'+sections.map(section=>'<div style="padding:20px;margin:16px 0;border:1px solid #444;border-radius:16px"><h2 style="font-size:20px">'+escapeHtml(section.title)+'</h2>'+section.links.map(link=>'<a style="display:block;background:#ff5f4a;color:#111;padding:14px;margin:10px 0;border-radius:8px;font-weight:bold;text-decoration:none" href="'+escapeHtml(link.url)+'">'+escapeHtml(link.label)+'</a>').join("")+'</div>').join("")+'<p>Questions about your creative? Reply to this email.</p><p>Make You Stop · makeyoustop.com</p></div></body></html>';
  const text="Your creative package is ready.\n\n"+sections.map(section=>section.title+"\n"+section.links.map(link=>link.label+": "+link.url).join("\n")).join("\n\n")+"\n\nQuestions? Reply to this email.\nMake You Stop · makeyoustop.com";
  await env.DB.batch(statements);
  return json({success:true,ready:true,test_mode:true,recipient:"hello@makeyoustop.com",subject:"Your Make You Stop creative package is ready",html,text,creative_count:sections.length,file_count:seen.size,send_enabled:false,send_state:"preview_only"});
}

// At-most-one automatic send authorization per Sandbox order. No automatic lease expiry.
async function ensurePackageClaims(env) {
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS package_delivery_claims (
    order_id TEXT PRIMARY KEY, claim_id TEXT NOT NULL UNIQUE,
    recipient TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('claimed','sent')),
    provider_message_id TEXT, created_at TEXT NOT NULL DEFAULT(datetime('now')), sent_at TEXT
  )`).run();
}

export async function claimPackageDelivery(request,env) {
  const e=auth(request,env);if(e)return e;
  if(env.PACKAGE_TEST_SEND_ENABLED!=="true"||env.PACKAGE_EMAIL_PREVIEW_ENABLED!=="true")return json({success:false,error:"Package test sending disabled"},503);
  const body=await readJson(request);
  if(!body||!safeId(body.order_id)||body.test_mode!==true)return json({success:false,error:"Sandbox package claim required"},400);
  // Require persisted Sandbox payment, not just a caller's test-mode flag.
  if(!await tableExists(env,"checkout_payment_records"))return json({success:false,error:"Sandbox payment not registered"},409);
  const payment=await env.DB.prepare("SELECT order_id FROM checkout_payment_records WHERE order_id=? AND livemode=0 AND payment_status='paid'").bind(body.order_id).first();
  if(!payment)return json({success:false,error:"Sandbox payment not registered"},409);
  await ensurePackageClaims(env);
  const existing=await env.DB.prepare("SELECT state FROM package_delivery_claims WHERE order_id=?").bind(body.order_id).first();
  if(existing)return json({success:true,send_allowed:false,state:existing.state,reason:"already_claimed_or_sent"});
  const ready=await inspectPackage(env,body.order_id);
  if(!ready.ready)return json({success:true,send_allowed:false,reason:ready.reason});
  const claimId="pkg_"+randomToken();
  const inserted=await env.DB.prepare(`INSERT OR IGNORE INTO package_delivery_claims(order_id,claim_id,recipient,state)
    VALUES (?,?,'hello@makeyoustop.com','claimed')`).bind(body.order_id,claimId).run();
  if(Number(inserted.meta?.changes||0)!==1)return json({success:true,send_allowed:false,reason:"already_claimed_or_sent"});
  // Build after taking the claim. Any exception or ambiguous outcome requires operator review.
  const previewRequest=new Request(new URL("/api/package-delivery/preview",request.url),{
    method:"POST",headers:{"Authorization":"Bearer "+env.UPLOAD_SECRET,"Content-Type":"application/json"},
    body:JSON.stringify({order_id:body.order_id,test_mode:true})
  });
  const built=await buildPackageDeliveryEmail(previewRequest,env);
  const payload=await built.json();
  if(!built.ok||!payload.success)return json({success:false,send_allowed:false,state:"claimed",reason:"email_build_requires_review"},409);
  return json({...payload,claim_id:claimId,send_allowed:true,send_enabled:true,send_state:"claimed",recipient:"hello@makeyoustop.com"});
}

export async function confirmPackageDelivery(request,env) {
  const e=auth(request,env);if(e)return e;
  const body=await readJson(request);
  if(!body||!safeId(body.order_id)||!safeId(body.claim_id)||body.test_mode!==true||
    body.recipient!=="hello@makeyoustop.com"||typeof body.provider_message_id!=="string"||
    !/^[A-Za-z0-9_.-]{1,250}$/.test(body.provider_message_id))return json({success:false,error:"Invalid Sandbox package confirmation"},400);
  await ensurePackageClaims(env);
  const row=await env.DB.prepare("SELECT claim_id,state,provider_message_id FROM package_delivery_claims WHERE order_id=?").bind(body.order_id).first();
  if(!row||row.claim_id!==body.claim_id)return json({success:false,error:"Package claim not found"},409);
  if(row.state==="sent")return row.provider_message_id===body.provider_message_id?json({success:true,state:"sent",idempotent_replay:true,live_order_marked_sent:false}):json({success:false,error:"Provider confirmation conflict"},409);
  await env.DB.prepare(`UPDATE package_delivery_claims SET state='sent',provider_message_id=?,sent_at=datetime('now')
    WHERE order_id=? AND claim_id=? AND state='claimed'`).bind(body.provider_message_id,body.order_id,body.claim_id).run();
  const saved=await env.DB.prepare("SELECT state,provider_message_id FROM package_delivery_claims WHERE order_id=? AND claim_id=?").bind(body.order_id,body.claim_id).first();
  if(saved?.state!=="sent"||saved.provider_message_id!==body.provider_message_id)return json({success:false,error:"Provider confirmation conflict"},409);
  return json({success:true,state:"sent",live_order_marked_sent:false});
}

export async function buildDeliveryEmail(request, env) {
  const e = auth(request, env); if (e) return e;
  await ensureTables(env);
  const body = await readJson(request);
  if (!body || !safeId(body.order_id)) return json({ success:false, error:"Invalid order_id" }, 400);
  if (body.job_id && !safeId(body.job_id)) return json({ success:false, error:"Invalid job_id" }, 400);

  // Package fulfilment must not leak into the single-creative email path.
  // Check both the order expectation and canonical primary job count.
  const deliveryOrder = await env.DB.prepare("SELECT expected_deliverables FROM orders WHERE order_id=?").bind(body.order_id).first();
  if (!deliveryOrder) return json({success:false,error:"Order not found"},404);
  const primaryCount = await env.DB.prepare("SELECT COUNT(*) AS count FROM job_context WHERE order_id=? AND job_role='primary' AND counts_toward_expected=1").bind(body.order_id).first();
  if (Number(deliveryOrder.expected_deliverables)>1 || Number(primaryCount?.count||0)>1) {
    return json({success:false,error:"Package requires consolidated delivery",code:"package_delivery_required"},409);
  }

  // Resolve the child lane from canonical job context, not the purchased bundle key.
  const purchasedKey = String(body.product_key || "hooks");
  const supportedLanes = new Set(["hooks","image_words","video_reel","what_to_say_guide","storyboard","storyboard_showcase","guide_ebook","unboxing_product_reveal","unboxing_finished_reel"]);
  let productKey = purchasedKey;
  if (body.job_id) {
    const job = await env.DB.prepare(`SELECT product_key, deliverable_type, job_role, counts_toward_expected
      FROM job_context WHERE order_id=? AND job_id=?`).bind(body.order_id, body.job_id).first();
    if (!job || (job.product_key !== purchasedKey && job.deliverable_type !== purchasedKey) ||
        !supportedLanes.has(job.deliverable_type) || job.job_role !== "primary" ||
        Number(job.counts_toward_expected) !== 1) {
      return json({ success:false, error:"Canonical primary delivery job could not be verified" }, 409);
    }
    productKey = job.deliverable_type;
  } else if (!supportedLanes.has(purchasedKey)) {
    return json({ success:false, error:"A canonical job is required for package delivery" }, 400);
  }
  const copy = productCopy(productKey);
  const deliveryUrl = safeUrl(body.delivery_url);
  const returnUrl = safeUrl(body.return_url);
  if (!deliveryUrl) return json({ success:false, error:"delivery_url is required" }, 400);
  if (!returnUrl) return json({ success:false, error:"return_url is required" }, 400);

  let finishedFiles;
  try {
    finishedFiles = await finishedFileLinks(request, env, body, productKey);
  } catch (error) {
    await insertEvent(env, body.order_id, body.job_id || null, "delivery_files_not_ready", { product_key:productKey });
    return json({ success:false, error:"Finished file delivery is not ready" }, 409);
  }
  const finishedHtml = finishedFiles.map(file => `<a class="button" href="${escapeHtml(file.url)}">${escapeHtml(file.label)}</a>`).join("");
  const finishedText = finishedFiles.map(file => `${file.label}: ${file.url}`).join("\n");
  // Label the existing isolated native presentation accurately without altering legacy PDF delivery.
  const nativeOrigins = new Set(["https://layer1-native-presentation-preview-2026121-make-you-stop-upload.make-you-stop.workers.dev","https://make-you-stop-upload.make-you-stop.workers.dev"]);
  const nativePresentation = env.NATIVE_HOOK_SANDBOX_ENABLED === "true" &&
    nativeOrigins.has(new URL(request.url).origin) &&
    new URL(deliveryUrl).origin === new URL(request.url).origin &&
    /^\/native-(hook|presentation)\/[a-f0-9]{64}$/.test(new URL(deliveryUrl).pathname);
  const primaryLabel = finishedFiles.length && !nativePresentation ? "Open supporting presentation (PDF)" : `Open your ${copy.name}`;

  const openUrl = await makeTrackedUrl(request, env, {
    order_id:body.order_id, job_id:body.job_id || null, link_type:"delivery_open",
    label:`Open your ${copy.name}`, destination_url:deliveryUrl
  });
  const upgradeUrl = await makeTrackedUrl(request, env, {
    order_id:body.order_id, job_id:body.job_id || null, link_type:"upgrade",
    label:"Create something new", destination_url:returnUrl
  });

  // Only expose review links after the storefront and submission service are enabled.
  const reviewUrl = env.REVIEW_REQUESTS_ENABLED === "true" && env.REVIEW_STOREFRONT_READY === "true" && body.job_id
    ? await createReviewLink(request, env, body.order_id, body.job_id)
    : null;
  const reviewHtml = reviewUrl ? `<p><a style="color:#ff5944" href="${escapeHtml(reviewUrl)}">Need help with your order?</a></p>` : "";
  const reviewText = reviewUrl ? "\n\nNeed help with your order? " + reviewUrl : "";
  const terms = safeUrl(env.TERMS_URL) || `${SHOP_BASE}/#terms`;
  const refund = safeUrl(env.REFUND_POLICY_URL) || `${SHOP_BASE}/#refund-policy`;
  const privacy = safeUrl(env.PRIVACY_POLICY_URL) || `${SHOP_BASE}/#privacy`;
  const recommendations = await unboxingRecommendations(request,env,body,productKey);
  const recommendationHtml = recommendations.map(card => `<a class="next-card" href="${escapeHtml(card.url)}"><strong>${escapeHtml(card.title)}</strong><small>${escapeHtml(card.detail)}</small></a>`).join("");
  const cardsHtml = recommendationHtml + `<a class="next-card" href="${escapeHtml(upgradeUrl)}"><strong>Create something new →</strong><small>Choose a new creative, niche or campaign whenever you are ready.</small></a>`;
  const directBrandUrl = `${SHOP_BASE}/#brand-path`;
  const brandUrl = recommendations.length ? await makeTrackedUrl(request,env,{
    order_id:body.order_id,job_id:body.job_id||null,link_type:"brand_ugc_interest",
    label:"Explore Brand / UGC",destination_url:directBrandUrl
  }) : directBrandUrl;
  const recommendationText = recommendations.map(card => card.title+": "+card.url+"\n").join("");

  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
body{margin:0;background:#111;color:#fff;font-family:Arial,Helvetica,sans-serif}
.wrap{max-width:640px;margin:0 auto;padding:24px 14px}.card{background:#111;border:1px solid #2b2b2b;border-radius:24px;overflow:hidden;box-shadow:0 18px 50px rgba(0,0,0,.28)}
.head{background:#111;color:#fff;padding:40px 28px 32px;text-align:center;border-bottom:1px solid #2b2b2b}
.brand{display:inline-flex;align-items:center;gap:8px;font-size:12px;letter-spacing:.18em;font-weight:800}

.head h1{font-size:32px;line-height:1.2;margin:20px auto 0;max-width:500px;word-break:normal;overflow-wrap:normal;hyphens:none}.head h1 span{color:${BRAND.coral}}
.body{padding:30px 28px}.body p{font-size:17px;line-height:1.6;margin:0 0 18px;color:#f2ece7}
.kicker{font-size:12px;letter-spacing:.14em;font-weight:800;color:${BRAND.coral};text-transform:uppercase;text-align:center;margin-bottom:10px}
.top3{background:#fff;border:1px solid ${BRAND.line};border-radius:16px;padding:17px 18px;margin:22px 0;font-size:15px;line-height:1.5}
.button{display:block;text-align:center;background:${BRAND.coral};color:#fff!important;text-decoration:none;padding:18px 20px;border-radius:999px;font-weight:800;font-size:17px;margin:24px 0}
.next{border-top:1px solid #2b2b2b;margin-top:34px;padding-top:30px}.next h2{font-size:25px;margin:0 0 10px;text-align:center}
.next>p{text-align:center;color:#f2ece7}.next-grid{display:grid;gap:10px;margin-top:18px}
.next-card{display:block;border:1px solid #3a3a3a;border-radius:16px;padding:17px 18px;text-decoration:none;color:#fff;background:#1a1a1a}
.next-card strong{display:block;color:${BRAND.coral};font-size:15px}.next-card small{display:block;font-weight:400;color:#f2ece7;margin-top:6px;font-size:13px;line-height:1.45}
.footer{text-align:center;color:#756c64;font-size:12px;line-height:1.8;padding:22px 12px}.footer a{color:#756c64}
@media(max-width:480px){.wrap{padding:0}.card{border-radius:0;border-left:0;border-right:0}.head{padding:32px 22px 26px}.head h1{font-size:26px;line-height:1.2}.body{padding:26px 18px}.body p{font-size:16px}}
</style></head><body><div class="wrap"><div class="card">
<div class="head"><div class="brand" style="display:block;text-align:center;"><span aria-hidden="true" style="color:${BRAND.coral};font-size:14px;line-height:1;vertical-align:middle;">&#9679;</span>&nbsp;MAKE YOU STOP</div><div class="kicker">CREATIVE BUILT FOR THE SCROLL.</div><h1 style="word-break:normal;overflow-wrap:normal;hyphens:none;-webkit-hyphens:none;">${escapeHtml(copy.heading)}</h1></div>
<div class="body"><p>${escapeHtml(copy.intro)}</p><p>${escapeHtml(copy.detail)}</p>
<a class="button" href="${escapeHtml(openUrl)}">${escapeHtml(primaryLabel)}</a>${finishedHtml}${reviewHtml}
<div class="next"><h2>What are you creating next?</h2><p>A new idea, a different niche or another creative for your brand? We’re ready when you are.</p>
<div class="next-grid">${cardsHtml}</div><p style="margin-top:20px;font-size:14px">Working on a bigger project? <a style="color:#ff7965" href="${escapeHtml(brandUrl)}">Explore Brand / UGC →</a></p></div>
</div></div>
<div class="footer">Make You Stop · makeyoustop.com<br>
<a href="${escapeHtml(terms)}">Terms &amp; Conditions</a> · <a href="${escapeHtml(refund)}">Refund Policy</a> · <a href="${escapeHtml(privacy)}">Privacy Policy</a></div>
</div></body></html>`;

  const text = `${copy.intro}\n\n${copy.detail}\n\n${primaryLabel}: ${openUrl}${finishedText ? "\n" + finishedText : ""}${reviewText}\n\nWhat are you creating next?\n${recommendationText}Create something new: ${upgradeUrl}\nExplore Brand / UGC: ${brandUrl}\n\nTerms & Conditions: ${terms}\nRefund Policy: ${refund}\nPrivacy Policy: ${privacy}\n\nMake You Stop · makeyoustop.com`;

  await insertEvent(env, body.order_id, body.job_id || null, "delivery_email_built", { product_key:productKey });

  return json({
    success:true,
    delivery_contract_version:2,
    subject:copy.subject,
    html,
    text,
    links:{ delivery:openUrl, ...(finishedFiles.length ? { finished_files:finishedFiles } : {}), upgrade:upgradeUrl, ...(reviewUrl ? { review:reviewUrl } : {}), terms, refund_policy:refund, privacy_policy:privacy, shop:`${SHOP_BASE}/#shop` },
    presentation:{ brand:"make_you_stop", theme:"black_coral", mobile_first:true, desktop_friendly:true, max_email_width_px:620 },
    tracking:{ delivery_open:true, upgrade_click:true, trace_endpoint:`/api/orders/${body.order_id}/trace` },
    send_state:"not_sent"
  });
}
