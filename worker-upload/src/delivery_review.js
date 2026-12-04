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
