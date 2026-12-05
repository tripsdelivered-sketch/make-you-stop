// Dedicated review capability: no access to downloads, account details or payment actions.
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
const hash=async value=>hex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))));
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,200}$/.test(x);
async function schema(env){
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS review_notification_queue(
    request_id TEXT PRIMARY KEY, priority TEXT NOT NULL CHECK(priority IN ('urgent','digest')),
    state TEXT NOT NULL DEFAULT 'pending', assessment_state TEXT NOT NULL DEFAULT 'awaiting_review',
    created_at TEXT NOT NULL DEFAULT(datetime('now'))
  )`).run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS delivery_review_tokens(
    token_hash TEXT PRIMARY KEY,order_id TEXT NOT NULL,job_id TEXT NOT NULL,expires_at TEXT NOT NULL,used_at TEXT
  )`).run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS delivery_review_requests(
    request_id TEXT PRIMARY KEY,token_hash TEXT NOT NULL UNIQUE,order_id TEXT NOT NULL,job_id TEXT NOT NULL,
    category TEXT NOT NULL,reason TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'requested',
    alert_status TEXT NOT NULL DEFAULT 'pending',created_at TEXT NOT NULL DEFAULT(datetime('now'))
  )`).run();
}
export async function createReviewLink(request,env,orderId,jobId){
  if(!id(orderId)||!id(jobId))throw Error("Review requires canonical job");
  const job=await env.DB.prepare("SELECT job_id FROM job_context WHERE order_id=? AND job_id=? AND job_role='primary'").bind(orderId,jobId).first();
  if(!job)throw Error("Review job missing");
  await schema(env);
  const token=hex(crypto.getRandomValues(new Uint8Array(32)));
  await env.DB.prepare("INSERT INTO delivery_review_tokens(token_hash,order_id,job_id,expires_at) VALUES(?,?,?,datetime('now','+30 days'))").bind(await hash(token),orderId,jobId).run();
  // Fragment prevents token exposure in ordinary HTTP request logs. Storefront integration required.
  return "https://makeyoustop.com/#review="+token;
}
export async function submitDeliveryReview(request,env){
  if(env.REVIEW_REQUESTS_ENABLED!=="true"||!env.TURNSTILE_SECRET_KEY||!env.REVIEW_TURNSTILE_HOSTNAME)return json({success:false,error:"Review submission unavailable"},503);
  let b;try{b=await request.json();}catch{return json({success:false,error:"Invalid request"},400);}
  if(!b||typeof b.token!=="string"||! /^[a-f0-9]{64}$/.test(b.token)||
    !["deliverable_correction","customer_revision","brief_change","technical_issue"].includes(b.category)||
    typeof b.reason!=="string"||!b.reason.trim()||b.reason.length>1000||
    typeof b.turnstile_token!=="string"||!b.turnstile_token||b.turnstile_token.length>2048)return json({success:false,error:"Invalid request"},400);
  let verification;
  try{
    const response=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",body:new URLSearchParams({secret:env.TURNSTILE_SECRET_KEY,response:b.turnstile_token})});
    if(!response.ok)throw Error("verification unavailable");
    verification=await response.json();
  }catch{return json({success:false,error:"Verification unavailable"},503);}
  if(verification.success!==true||verification.hostname!==env.REVIEW_TURNSTILE_HOSTNAME||verification.action!=="delivery_review")return json({success:false,error:"Verification failed"},403);
  await schema(env);
  const tokenHash=await hash(b.token);
  const requestId="rev_"+tokenHash.slice(0,24);
  // Atomic insert from a valid unused token, followed by consumption in the same D1 batch.
  await env.DB.batch([
    env.DB.prepare(`INSERT OR IGNORE INTO delivery_review_requests(request_id,token_hash,order_id,job_id,category,reason)
      SELECT ?,token_hash,order_id,job_id,?,? FROM delivery_review_tokens
      WHERE token_hash=? AND used_at IS NULL AND expires_at>datetime('now')`).bind(requestId,b.category,b.reason.trim(),tokenHash),
    // Classification is provisional; never dismiss a request or decide customer liability here.
    env.DB.prepare(`INSERT OR IGNORE INTO review_notification_queue(request_id,priority)
      SELECT request_id,CASE WHEN category IN ('technical_issue','deliverable_correction') THEN 'urgent' ELSE 'digest' END
      FROM delivery_review_requests WHERE token_hash=?`).bind(tokenHash),
    env.DB.prepare(`UPDATE delivery_review_tokens SET used_at=datetime('now') WHERE token_hash=? AND used_at IS NULL
      AND EXISTS(SELECT 1 FROM delivery_review_requests WHERE token_hash=?)`).bind(tokenHash,tokenHash)
  ]);
  const saved=await env.DB.prepare("SELECT request_id,category,reason FROM delivery_review_requests WHERE token_hash=?").bind(tokenHash).first();
  if(!saved)return json({success:false,error:"Review link unavailable"},404);
  if(saved.category!==b.category||saved.reason!==b.reason.trim())return json({success:false,error:"Review already submitted"},409);
  return json({success:true,message:"Your review request has been received."});
}

// Internal notification claim/acknowledge interface. No customer mail or payment actions.
export async function reviewNotifications(request,env,operation){
  if(!env.UPLOAD_SECRET||request.headers.get("Authorization")!=="Bearer "+env.UPLOAD_SECRET)return json({success:false,error:"Unauthorized"},401);
  if(env.REVIEW_NOTIFICATIONS_ENABLED!=="true")return json({success:false,error:"Notifications disabled"},503);
  let b;try{b=await request.json();}catch{return json({success:false,error:"Invalid JSON"},400);}
  if(!b||typeof b!=="object")return json({success:false,error:"Invalid request"},400);
  await schema(env);
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS review_notification_claims(
    request_id TEXT PRIMARY KEY,claim_id TEXT NOT NULL,claimed_at TEXT NOT NULL DEFAULT(datetime('now')),
    provider_message_id TEXT,sent_at TEXT
  )`).run();
  if(operation==="claim"){
    if(!["urgent","digest"].includes(b.priority))return json({success:false,error:"Invalid priority"},400);
    const claimId="claim_"+hex(crypto.getRandomValues(new Uint8Array(16)));
    // Never automatically reclaim an ambiguous send. Operator reconciliation prevents duplicate mail.
    await env.DB.prepare(`INSERT OR IGNORE INTO review_notification_claims(request_id,claim_id)
      SELECT request_id,? FROM review_notification_queue q WHERE priority=? AND state='pending'
      AND NOT EXISTS(SELECT 1 FROM review_notification_claims c WHERE c.request_id=q.request_id)
      ORDER BY created_at,request_id LIMIT 25`).bind(claimId,b.priority).run();
    const rows=await env.DB.prepare(`SELECT r.request_id,r.order_id,r.job_id,r.category,r.reason,r.created_at,q.priority
      FROM review_notification_claims c JOIN delivery_review_requests r ON r.request_id=c.request_id
      JOIN review_notification_queue q ON q.request_id=c.request_id
      WHERE c.claim_id=? AND c.sent_at IS NULL ORDER BY r.created_at,r.request_id`).bind(claimId).all();
    return json({success:true,claim_id:claimId,recipient:"hello@makeyoustop.com",priority:b.priority,notifications:rows.results||[]});
  }
  if(operation==="ack"){
    if(!id(b.claim_id)||typeof b.provider_message_id!=="string"||! /^[A-Za-z0-9_.-]{1,250}$/.test(b.provider_message_id)||b.recipient!=="hello@makeyoustop.com")return json({success:false,error:"Invalid send confirmation"},400);
    const claim=await env.DB.prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN sent_at IS NOT NULL AND provider_message_id<>? THEN 1 ELSE 0 END) AS conflicts FROM review_notification_claims WHERE claim_id=?").bind(b.provider_message_id,b.claim_id).first();
    if(!Number(claim?.total))return json({success:false,error:"Unknown claim"},404);
    if(Number(claim.conflicts))return json({success:false,error:"Conflicting send confirmation"},409);
    await env.DB.batch([
      env.DB.prepare("UPDATE review_notification_claims SET provider_message_id=?,sent_at=datetime('now') WHERE claim_id=? AND sent_at IS NULL").bind(b.provider_message_id,b.claim_id),
      env.DB.prepare("UPDATE review_notification_queue SET state='sent' WHERE request_id IN (SELECT request_id FROM review_notification_claims WHERE claim_id=? AND provider_message_id=? AND sent_at IS NOT NULL)").bind(b.claim_id,b.provider_message_id),
      env.DB.prepare("UPDATE delivery_review_requests SET alert_status='sent' WHERE request_id IN (SELECT request_id FROM review_notification_claims WHERE claim_id=? AND provider_message_id=? AND sent_at IS NOT NULL)").bind(b.claim_id,b.provider_message_id)
    ]);
    return json({success:true,claim_id:b.claim_id,confirmed_count:Number(claim.total)});
  }
  return json({success:false,error:"Unknown operation"},404);
}
