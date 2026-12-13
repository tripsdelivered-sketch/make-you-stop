import {PREBUILT_OFFERS,validatePrebuiltPurchase} from "./prebuilt_commerce_contract.js";
// Separate, fail-closed Sandbox route. No creative dispatch. No automatic resend after ambiguous email result.
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",typeof v==="string"?new TextEncoder().encode(v):v)),b=>b.toString(16).padStart(2,"0")).join("");
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
const esc=v=>String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function commercialEnabled(env){return env.PREBUILT_SANDBOX_ENABLED==="true"&&!!env.UPLOAD_SECRET&&!!env.STRIPE_SANDBOX_SECRET&&!!env.COMMERCIAL_TEST_EMAIL&&!!env.DB&&!!env.BUCKET;}
export function approvedOffer(key,env){const o=PREBUILT_OFFERS.find(x=>x.key===key);return o&&commercialEnabled(env)&&String(env.PREBUILT_SANDBOX_PRODUCTS||"").split(",").includes(key)?{...o,enabled:true}:null;}
async function schema(db){await db.batch([
db.prepare("CREATE TABLE IF NOT EXISTS commercial_purchases (session_id TEXT PRIMARY KEY, product_key TEXT NOT NULL, email TEXT NOT NULL, amount INTEGER NOT NULL, currency TEXT NOT NULL, resources_json TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, state TEXT NOT NULL, claim_id TEXT, provider_message_id TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), sent_at TEXT)"),
db.prepare("CREATE TABLE IF NOT EXISTS commercial_resources (resource_key TEXT PRIMARY KEY, r2_key TEXT NOT NULL, sha256 TEXT NOT NULL, size INTEGER NOT NULL, owner TEXT NOT NULL, status TEXT NOT NULL)"),
db.prepare("CREATE TABLE IF NOT EXISTS commercial_ingress_tickets (ticket_hash TEXT PRIMARY KEY, session_id TEXT NOT NULL, expires_at INTEGER NOT NULL, consumed_at INTEGER)")] );}
async function stripeGet(env,path){const r=await fetch("https://api.stripe.com/v1/"+path,{headers:{Authorization:"Bearer "+env.STRIPE_SANDBOX_SECRET}});if(!r.ok)throw Error("Stripe verification failed");return r.json();}
async function verifyResource(env,r){if(!r||r.owner!=="make_you_stop"||r.status!=="verified"||!Number.isSafeInteger(r.size)||r.size<=0||r.size>20000000||!/^digital-library\/[a-z0-9_-]+\/v[1-9][0-9]*\/[a-z0-9_.-]+$/.test(r.r2_key)||! /^[a-f0-9]{64}$/.test(r.sha256))throw Error("Resource not approved");const obj=await env.BUCKET.get(r.r2_key);if(!obj||obj.size!==r.size)throw Error("Resource missing");const bytes=await obj.arrayBuffer();if(await hash(bytes)!==r.sha256)throw Error("Resource integrity mismatch");return bytes;}
export async function commercialRoute(request,env,path){
 if(!commercialEnabled(env))return json({success:false,error:"Commercial Sandbox disabled"},503);
 const access=path.match(/^\/commercial-access\/([a-f0-9]{64})(?:\/([a-z0-9_]+))?$/);
 if(access&&request.method==="GET"){
  await schema(env.DB);const p=await env.DB.prepare("SELECT * FROM commercial_purchases WHERE token_hash=? AND state IN ('claimed','sent')").bind(await hash(access[1])).first();
  if(!p)return json({success:false,error:"Access not found"},404);
  const resources=JSON.parse(p.resources_json);
  if(access[2]){const r=resources.find(x=>x.key===access[2]);if(!r)return json({success:false,error:"Resource not purchased"},404);try{const bytes=await verifyResource(env,r);return new Response(bytes,{headers:{"Content-Type":"application/octet-stream","Content-Disposition":'attachment; filename="'+r.r2_key.split("/").pop()+'"',"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}});}catch{return json({success:false,error:"Resource temporarily unavailable"},503);}}
  return new Response('<!doctype html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Your Make You Stop library</title><style>body{background:#F4EEE5;color:#111;font:18px system-ui;padding:24px;max-width:760px;margin:auto}h1{color:#111}a{display:block;background:#111;color:#fff;padding:16px;margin:12px 0;border-radius:8px}</style><h1>MAKE YOU STOP</h1><h2>Your purchased resources</h2>'+resources.map(r=>'<a href="/commercial-access/'+access[1]+'/'+esc(r.key)+'">'+esc(r.key.replace(/^lesson_/,"").replaceAll("_"," "))+'</a>').join("")+'<p>Support: hello@makeyoustop.com</p></html>',{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'"}});
 }
 if(request.method!=="POST"||request.headers.get("Authorization")!=="Bearer "+env.UPLOAD_SECRET)return json({success:false,error:"Unauthorized"},401);
 let b;try{b=await request.json();}catch{return json({success:false,error:"Invalid JSON"},400);}
 await schema(env.DB);
 // Only the authenticated Stripe ingress may issue a ticket. The public Make webhook
 // is not itself an authorization boundary. Tickets are short-lived, hashed at rest,
 // bound to one paid session, and atomically consumed before preparation.
 if(path==="/api/commercial/issue-ticket"){
  if(!/^cs_test_[A-Za-z0-9_]{1,180}$/.test(b.session_id||""))return json({success:false,error:"Sandbox session required"},400);
  try{
   const s=await stripeGet(env,"checkout/sessions/"+b.session_id);
   const list=await stripeGet(env,"checkout/sessions/"+b.session_id+"/line_items?limit=2");
   if(s.id!==b.session_id||s.livemode!==false||s.status!=="complete"||s.payment_status!=="paid"||s.customer_details?.email?.toLowerCase()!==env.COMMERCIAL_TEST_EMAIL.toLowerCase()||list.has_more||!Array.isArray(list.data)||list.data.length!==1)throw Error("Sandbox payment mismatch");
   const line=list.data[0],offer=approvedOffer(PREBUILT_OFFERS.find(o=>o.stripe_price_id===line.price?.id)?.key,env);
   if(!offer||line.quantity!==1||line.price?.product!==offer.stripe_product_id||line.price?.unit_amount!==offer.amount||line.price?.currency!==offer.currency||s.amount_total!==offer.amount||s.currency!==offer.currency)throw Error("Offer mismatch");
   const t=token(),expires=Math.floor(Date.now()/1000)+300;
   await env.DB.prepare("INSERT INTO commercial_ingress_tickets(ticket_hash,session_id,expires_at) VALUES(?,?,?)").bind(await hash(t),s.id,expires).run();
   return json({success:true,session_id:s.id,ingress_ticket:t,expires_at:expires,mode:"MYS_COMMERCIAL_SANDBOX_FULFILMENT_V1"});
  }catch{return json({success:false,error:"Ticket authorization failed"},409);}
 }
 if(path==="/api/commercial/prepare"){
  if(!/^cs_test_[A-Za-z0-9_]{1,180}$/.test(b.session_id||""))return json({success:false,error:"Sandbox session required"},400);
  if(typeof b.ingress_ticket!=="string"||!/^[a-f0-9]{64}$/.test(b.ingress_ticket))return json({success:false,error:"Trusted ingress ticket required"},401);
  const now=Math.floor(Date.now()/1000);
  const consumed=await env.DB.prepare("UPDATE commercial_ingress_tickets SET consumed_at=? WHERE ticket_hash=? AND session_id=? AND expires_at>? AND consumed_at IS NULL").bind(now,await hash(b.ingress_ticket),b.session_id,now).run();
  if(consumed.meta?.changes!==1)return json({success:false,error:"Invalid, expired or used ingress ticket"},401);
  try{
   const s=await stripeGet(env,"checkout/sessions/"+b.session_id);const list=await stripeGet(env,"checkout/sessions/"+b.session_id+"/line_items?limit=2");
   if(s.id!==b.session_id||list.has_more||!Array.isArray(list.data)||list.data.length!==1||s.customer_details?.email?.toLowerCase()!==env.COMMERCIAL_TEST_EMAIL.toLowerCase())throw Error("Sandbox test recipient or session mismatch");
   const offer=approvedOffer(PREBUILT_OFFERS.find(o=>o.stripe_price_id===list.data[0].price?.id)?.key,env);if(!offer)throw Error("Offer disabled");
   const manifest=[];for(const key of offer.resources){const r=await env.DB.prepare("SELECT * FROM commercial_resources WHERE resource_key=?").bind(key).first();if(!r)throw Error("Resource missing");const item={...r,key};await verifyResource(env,item);manifest.push(item);}
   validatePrebuiltPurchase(s,list.data,offer,manifest);
   const t=token(),claim=token();const inserted=await env.DB.prepare("INSERT INTO commercial_purchases(session_id,product_key,email,amount,currency,resources_json,token_hash,state,claim_id) VALUES(?,?,?,?,?,?,?,'claimed',?) ON CONFLICT(session_id) DO NOTHING").bind(s.id,offer.key,s.customer_details.email,offer.amount,offer.currency,JSON.stringify(manifest),await hash(t),claim).run();
   if(inserted.meta?.changes!==1)return json({success:true,send_email:false,status:"already_registered_review_if_unconfirmed"});
   const url=new URL(request.url).origin+"/commercial-access/"+t;const name=offer.key.replaceAll("_"," ");
   return json({success:true,send_email:true,session_id:s.id,claim_id:claim,to:s.customer_details.email,subject:"Your Make You Stop resources are ready",html_body:'<h1>MAKE YOU STOP</h1><p>Your '+esc(name)+' is ready.</p><p><a href="'+esc(url)+'">Open your purchased resources</a></p><p>Questions? hello@makeyoustop.com</p><p><a href="https://makeyoustop.com">Explore Make You Stop</a></p>',dispatch_personalised_engine:false});
  }catch{return json({success:false,error:"Payment or resource verification failed; no delivery authorized"},409);}
 }
 if(path==="/api/commercial/confirm"){
  if(!/^cs_test_[A-Za-z0-9_]{1,180}$/.test(b.session_id||"")||! /^[a-f0-9]{64}$/.test(b.claim_id||"")||typeof b.provider_message_id!=="string"||!b.provider_message_id.trim()||b.provider_message_id.length>250)return json({success:false,error:"Invalid confirmation"},400);
  await env.DB.prepare("UPDATE commercial_purchases SET state='sent',provider_message_id=?,sent_at=datetime('now') WHERE session_id=? AND claim_id=? AND state='claimed'").bind(b.provider_message_id,b.session_id,b.claim_id).run();
  const p=await env.DB.prepare("SELECT state,provider_message_id,claim_id FROM commercial_purchases WHERE session_id=?").bind(b.session_id).first();
  return p?.state==="sent"&&p.claim_id===b.claim_id&&p.provider_message_id===b.provider_message_id?json({success:true,confirmed:true}):json({success:false,error:"Confirmation mismatch"},409);
 }
 return json({success:false,error:"Not found"},404);
}
