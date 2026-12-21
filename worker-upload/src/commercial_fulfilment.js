import {PREBUILT_OFFERS,validatePrebuiltPurchase} from "./prebuilt_commerce_contract.js";
import {CHRISTMAS_OFFERS,matchSandboxPrice} from "./christmas_prices.js";
import {LIVE_COMMERCIAL_PRICES,matchLiveCommercialPrice,validateLiveCommercialPayment} from "./live_commercial_prices.js";
// Separate, fail-closed Sandbox route. No creative dispatch. No automatic resend after ambiguous email result.
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",typeof v==="string"?new TextEncoder().encode(v):v)),b=>b.toString(16).padStart(2,"0")).join("");
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
const esc=v=>String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

 // Presentation only: derived from the approved Layer 1 delivery email styling.
const COMMERCIAL_NAMES=Object.freeze({"ugc_creator_kit":"UGC Creator Kit","faceless_storytelling_kit":"Faceless Storytelling Creator Kit","live_creator_kit":"LIVE Creator Kit","beauty_grwm_kit":"Beauty, Skincare & GRWM Creator Kit","comedy_pov_kit":"Comedy & POV Creator Kit","fitness_transformation_kit":"Fitness & Transformation Creator Kit","travel_lifestyle_kit":"Travel & Lifestyle Creator Kit","diy_crafts_kit":"DIY & Crafts Creator Kit","small_business_toolkit":"Small Business Toolkit","food_recipe_kit":"Food & Recipe Creator Kit","finance_education_kit":"Finance Education Creator Kit","fashion_styling_kit":"Fashion & Styling Creator Kit","tech_ai_tutorial_kit":"Tech & AI Tutorial Creator Kit","social_setup":"Social Setup","creator_toolbox":"Creator Toolbox","ugc_business":"UGC Business","affiliate_starter":"Affiliate Starter","tiktok_shop_preparation":"TikTok Shop Preparation","marketing_starter":"Marketing Starter","pricing_launch":"Pricing & Launch","analytics_tracker":"Analytics Tracker","creator_challenge":"Creator Challenge","academy_creator":"Creator Academy","academy_ugc":"UGC Academy","academy_live":"LIVE Academy","academy_small_business":"Small Business Academy","academy_digital_business":"Digital Business Academy","academy_complete":"Complete Academy","beginner_creator_starter_bundle":"Beginner Creator Starter Bundle","ugc_business_creator_bundle":"UGC Business & Creator Bundle","faceless_creator_bundle":"Faceless Creator Bundle","affiliate_social_selling_bundle":"Affiliate & Social Selling Bundle","small_business_marketing_bundle":"Small Business Marketing Bundle","digital_business_launch_bundle":"Digital Business Launch Bundle","complete_visual_storyboard_library":"Complete Visual Storyboard Library","tiktok_ready_creator_ebook":"TikTok Ready Creator eBook","tiktok_ready_business_ebook":"TikTok Ready Business eBook","tiktok_ready_complete_bundle":"TikTok Ready Complete Bundle"});
const commercialName=key=>key==="2027_creative_vault"?"The 2027 Creative Vault":COMMERCIAL_NAMES[key.replace(/_package$/,"")]||"Purchased resource";
const commercialEmail=(key,url,count)=>{const name=esc(commercialName(key));return '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+"\nbody{margin:0;background:#111;color:#fff;font-family:Arial,Helvetica,sans-serif}\n.wrap{max-width:640px;margin:0 auto;padding:24px 14px}.card{background:#111;border:1px solid #2b2b2b;border-radius:24px;overflow:hidden;box-shadow:0 18px 50px rgba(0,0,0,.28)}\n.head{background:#111;color:#fff;padding:40px 28px 32px;text-align:center;border-bottom:1px solid #2b2b2b}\n.brand{display:inline-flex;align-items:center;gap:8px;font-size:12px;letter-spacing:.18em;font-weight:800}\n\n.head h1{font-size:32px;line-height:1.2;margin:20px auto 0;max-width:500px;word-break:normal;overflow-wrap:normal;hyphens:none}.head h1 span{color:#ff5f4a}\n.body{padding:30px 28px}.body p{font-size:17px;line-height:1.6;margin:0 0 18px;color:#f2ece7}\n.kicker{font-size:12px;letter-spacing:.14em;font-weight:800;color:#ff5f4a;text-transform:uppercase;text-align:center;margin-bottom:10px}\n.top3{background:#fff;border:1px solid #e8ddd0;border-radius:16px;padding:17px 18px;margin:22px 0;font-size:15px;line-height:1.5}\n.button{display:block;text-align:center;background:#ff5f4a;color:#fff!important;text-decoration:none;padding:18px 20px;border-radius:999px;font-weight:800;font-size:17px;margin:24px 0}\n.next{border-top:1px solid #2b2b2b;margin-top:34px;padding-top:30px}.next h2{font-size:25px;margin:0 0 10px;text-align:center}\n.next>p{text-align:center;color:#f2ece7}.next-grid{display:grid;gap:10px;margin-top:18px}\n.next-card{display:block;border:1px solid #3a3a3a;border-radius:16px;padding:17px 18px;text-decoration:none;color:#fff;background:#1a1a1a}\n.next-card strong{display:block;color:#ff5f4a;font-size:15px}.next-card small{display:block;font-weight:400;color:#f2ece7;margin-top:6px;font-size:13px;line-height:1.45}\n.footer{text-align:center;color:#756c64;font-size:12px;line-height:1.8;padding:22px 12px}.footer a{color:#756c64}\n@media(max-width:480px){.wrap{padding:0}.card{border-radius:0;border-left:0;border-right:0}.head{padding:32px 22px 26px}.head h1{font-size:26px;line-height:1.2}.body{padding:26px 18px}.body p{font-size:16px}}\n"+'</style></head><body style="margin:0;background:#111;color:#fff;font-family:Arial,Helvetica,sans-serif"><div class="wrap" style="max-width:640px;margin:auto;padding:24px 14px"><div class="card" style="background:#111;border:1px solid #2b2b2b;border-radius:24px"><div class="head" style="padding:32px 24px;text-align:center;border-bottom:1px solid #2b2b2b"><div class="brand" style="font-weight:bold;letter-spacing:.18em;color:#fff"><span style="color:#ff5f4a">&#9679;</span> MAKE YOU STOP</div><div class="kicker" style="color:#ff5f4a;font-size:12px;margin:12px 0">CREATIVE BUILT FOR THE SCROLL.</div><h1 style="color:#fff;font-size:30px;line-height:1.2">Your '+name+' is ready.</h1></div><div class="body" style="padding:28px;color:#f2ece7"><p>Thank you for choosing Make You Stop.</p><p>Access '+(count===1?'your purchased resource':'all '+count+' purchased resources')+' in your private library. Download your files and keep your purchase email for future access.</p><a class="button" style="display:block;text-align:center;background:#ff5f4a;color:#fff!important;text-decoration:none;padding:18px;border-radius:999px;font-weight:bold;margin:24px 0" href="'+esc(url)+'">Open your purchased resources</a><div class="next"><h2>What are you creating next?</h2><p>A new idea, a different niche or another creative for your brand? We’re ready when you are.</p><div class="next-grid"><a class="next-card" href="https://makeyoustop.com/#shop"><strong>Create something new →</strong><small>Choose a new creative, niche or campaign whenever you are ready.</small></a></div><p style="margin-top:20px;font-size:14px;text-align:center">Working on a bigger project? <a style="color:#ff7965" href="https://makeyoustop.com/#brand-path">Explore Brand / UGC →</a></p></div><p style="margin-top:24px;font-size:14px">Questions about your digital purchase? <a style="color:#ff7965" href="https://makeyoustop.com/digital-support.html">Digital Product Support</a> · <a style="color:#ff7965" href="mailto:hello@makeyoustop.com?subject=Digital%20Product%20Support">hello@makeyoustop.com</a></p></div></div><div class="footer">Make You Stop · makeyoustop.com<br><a href="https://makeyoustop.com/digital-terms.html">Terms &amp; Conditions</a> · <a href="https://makeyoustop.com/digital-refunds.html">Refund &amp; Access Policy</a> · <a href="https://makeyoustop.com/digital-privacy.html">Privacy Policy</a></div></div></body></html>';};
const commercialLibrary=(p,resources,t,hosted)=>'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Your Make You Stop library</title><style>*{box-sizing:border-box}body{margin:0;background:#f4eee5;color:#111;font:16px/1.55 system-ui,sans-serif}main{max-width:960px;margin:auto;padding:24px}header{background:#111;color:white;padding:30px;border-radius:20px}small{font-weight:800;letter-spacing:.12em;color:#ff5f4a}h1{font-size:clamp(26px,5vw,42px);line-height:1.1}article{background:#fff;border:1px solid #e8ddd0;border-radius:16px;padding:22px;margin:16px 0}a{color:#111}a.button{display:inline-block;background:#ff5f4a;color:#111;padding:13px 20px;border-radius:999px;font-weight:750;text-decoration:none}a:focus-visible{outline:3px solid #111;outline-offset:3px}footer{margin-top:32px;font-size:14px}@media(max-width:480px){main{padding:12px}header{padding:22px}article{padding:18px}}</style></head><body><main><header><small>● MAKE YOU STOP / YOUR LIBRARY</small><h1>'+esc(commercialName(p.product_key))+'</h1><p>Learn it. See it. Create it.</p></header><h2>Your purchased resources</h2><p>Access your purchased resources below. Download a copy for offline learning and persistent workbooks. Keep a backup of your workbook where supported.</p>'+resources.map((r,i)=>'<article><small>RESOURCE '+(i+1)+'</small><h2>'+esc(commercialName(r.key))+'</h2><p>'+(/\.html$/i.test(r.r2_key)?'Interactive HTML resource — learn in your browser or keep an offline copy.':/\.zip$/i.test(r.r2_key)?'Resource package — download and extract to explore its contents.':'Purchased resource — download to access.')+'</p>'+(hosted&&/\.html$/i.test(r.r2_key)?'<a class="button" href="/commercial-access/'+t+'/'+esc(r.key)+'?view=learn">Open interactive resource</a> ':'')+'<a class="button" href="/commercial-access/'+t+'/'+esc(r.key)+'">Download resource ↓</a></article>').join("")+'<footer>Need assistance? <a href="mailto:hello@makeyoustop.com">hello@makeyoustop.com</a><p>Keep your private purchase link secure.</p><p><a href="https://makeyoustop.com/digital-support.html">Digital Product Support</a> · <a href="https://makeyoustop.com/digital-terms.html">Terms &amp; Conditions</a> · <a href="https://makeyoustop.com/digital-refunds.html">Refund &amp; Access Policy</a> · <a href="https://makeyoustop.com/digital-privacy.html">Privacy Policy</a></p><a href="https://makeyoustop.com/#shop">Explore Make You Stop →</a></footer></main></body></html>';

export function commercialEnabled(env){return env.PREBUILT_SANDBOX_ENABLED==="true"&&!!env.UPLOAD_SECRET&&!!env.STRIPE_SANDBOX_SECRET&&!!env.COMMERCIAL_TEST_EMAIL&&!!env.DB&&!!env.BUCKET;}
export function approvedOffer(key,env){const o=PREBUILT_OFFERS.find(x=>x.key===key);return o&&commercialEnabled(env)&&String(env.PREBUILT_SANDBOX_PRODUCTS||"").split(",").includes(key)?{...o,enabled:true}:null;}
async function schema(db){await db.batch([
db.prepare("CREATE TABLE IF NOT EXISTS commercial_purchases (session_id TEXT PRIMARY KEY, product_key TEXT NOT NULL, email TEXT NOT NULL, amount INTEGER NOT NULL, currency TEXT NOT NULL, resources_json TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, state TEXT NOT NULL, claim_id TEXT, provider_message_id TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), sent_at TEXT)"),
db.prepare("CREATE TABLE IF NOT EXISTS commercial_resources (resource_key TEXT PRIMARY KEY, r2_key TEXT NOT NULL, sha256 TEXT NOT NULL, size INTEGER NOT NULL, owner TEXT NOT NULL, status TEXT NOT NULL)"),
db.prepare("CREATE TABLE IF NOT EXISTS commercial_ingress_tickets (ticket_hash TEXT PRIMARY KEY, session_id TEXT NOT NULL, expires_at INTEGER NOT NULL, consumed_at INTEGER)")] );}
async function stripeGet(env,path){const r=await fetch("https://api.stripe.com/v1/"+path,{headers:{Authorization:"Bearer "+env.STRIPE_SANDBOX_SECRET}});if(!r.ok)throw Error("Stripe verification failed");return r.json();}
async function verifyResource(env,r){if(!r||r.owner!=="make_you_stop"||r.status!=="verified"||!Number.isSafeInteger(r.size)||r.size<=0||r.size>20000000||!/^digital-library\/[a-z0-9_-]+\/v[1-9][0-9]*\/[a-z0-9_.-]+$/.test(r.r2_key)||! /^[a-f0-9]{64}$/.test(r.sha256))throw Error("Resource not approved");const obj=await env.BUCKET.get(r.r2_key);if(!obj||obj.size!==r.size)throw Error("Resource missing");const bytes=await obj.arrayBuffer();if(await hash(bytes)!==r.sha256)throw Error("Resource integrity mismatch");return bytes;}
export async function commercialRoute(request,env,path){
 const access=path.match(/^\/commercial-access\/([a-f0-9]{64})(?:\/([a-z0-9_]+))?$/);
 if(access&&request.method==="GET"){
  if(!env.DB||!env.BUCKET)return json({success:false,error:"Library temporarily unavailable"},503);
  await schema(env.DB);const p=await env.DB.prepare("SELECT * FROM commercial_purchases WHERE token_hash=? AND state IN ('claimed','sent')").bind(await hash(access[1])).first();
  if(!p)return json({success:false,error:"Access not found"},404);
  const resources=JSON.parse(p.resources_json);
  if(access[2]){const r=resources.find(x=>x.key===access[2]);if(!r)return json({success:false,error:"Resource not purchased"},404);try{const bytes=await verifyResource(env,r);
   if(new URL(request.url).searchParams.get("view")==="learn"&&/\.html$/i.test(r.r2_key)&&env.PREBUILT_HOSTED_LEARNING_ENABLED==="true"){
    // Same-origin interactive resources would share localStorage and credentials.
    // Serve only in a CSP-sandboxed document with opaque origin; offline download remains available for persistent workbooks.
    return new Response(bytes,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","Content-Security-Policy":"sandbox allow-scripts allow-downloads; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"}});
   }
   return new Response(bytes,{headers:{"Content-Type":"application/octet-stream","Content-Disposition":'attachment; filename="'+r.r2_key.split("/").pop()+'"',"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"}});}catch{return json({success:false,error:"Resource temporarily unavailable"},503);}}
  return new Response(commercialLibrary(p,resources,access[1],env.PREBUILT_HOSTED_LEARNING_ENABLED==="true"),{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'"}});
 }
 if(path==="/api/commercial/live/storefront-checkout")return commercialLiveStorefront(request,env);
 if(path==="/api/commercial/live/preview-readiness")return commercialPreviewReadiness(request,env);
 if(path.startsWith("/api/commercial/live/"))return commercialLiveRoute(request,env,path);
 if(!commercialEnabled(env))return json({success:false,error:"Commercial Sandbox disabled"},503);
 // Public Sandbox storefront adapter: explicit origin, Turnstile, fixed test recipient.
 if(path==="/api/commercial/storefront-checkout"){
  const origin=request.headers.get("Origin");
  if(!origin||origin!==env.COMMERCIAL_SANDBOX_STOREFRONT_ORIGIN)return json({success:false,error:"Origin denied"},403);
  const cors={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type","Vary":"Origin","Cache-Control":"no-store"};
  const reply=(value,status)=>new Response(JSON.stringify(value),{status,headers:{...cors,"Content-Type":"application/json"}});
  if(env.PREBUILT_CHECKOUT_SANDBOX_ENABLED!=="true"||env.PREBUILT_PUBLIC_SANDBOX_ENABLED!=="true"||!env.TURNSTILE_SECRET_KEY)return reply({success:false,error:"Checkout unavailable"},503);
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
  if(request.method!=="POST")return reply({success:false,error:"Method denied"},405);
  try{
   const raw=await request.text();if(raw.length>4096)return reply({success:false,error:"Request too large"},413);
   const body=JSON.parse(raw);
   if(typeof body.turnstile_token!=="string"||body.turnstile_token.length>2048||!body.turnstile_token)return reply({success:false,error:"Verification required"},400);
   const check=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",body:new URLSearchParams({secret:env.TURNSTILE_SECRET_KEY,response:body.turnstile_token})});
   const verified=await check.json();
   if(!check.ok||verified.success!==true||verified.hostname!==new URL(origin).hostname||verified.action!=="commercial_checkout")return reply({success:false,error:"Verification failed"},403);
   const internal=new Request(new URL("/api/commercial/create-checkout",request.url),{method:"POST",headers:{Authorization:"Bearer "+env.UPLOAD_SECRET,"Content-Type":"application/json"},body:JSON.stringify({product_key:body.product_key,request_id:body.request_id})});
   const result=await commercialRoute(internal,env,"/api/commercial/create-checkout");
   return reply(await result.json(),result.status);
  }catch{return reply({success:false,error:"Checkout unavailable"},409);}
 }
 if(request.method!=="POST"||request.headers.get("Authorization")!=="Bearer "+env.UPLOAD_SECRET)return json({success:false,error:"Unauthorized"},401);
 let b;try{b=await request.json();}catch{return json({success:false,error:"Invalid JSON"},400);}
 await schema(env.DB);
 // Only the authenticated Stripe ingress may issue a ticket. The public Make webhook
 // is not itself an authorization boundary. Tickets are short-lived, hashed at rest,
 // bound to one paid session, and atomically consumed before preparation.
 // Authenticated checkout preparation only. Never accept prices or redirect URLs from browser input.
 if(path==="/api/commercial/create-checkout"){
  if(env.PREBUILT_CHECKOUT_SANDBOX_ENABLED!=="true"||env.PREBUILT_CHRISTMAS_SANDBOX_ENABLED!=="true")return json({success:false,error:"Checkout disabled"},503);
  if(typeof b.product_key!=="string"||typeof b.request_id!=="string"||!/^[a-zA-Z0-9_-]{16,80}$/.test(b.request_id))return json({success:false,error:"Invalid checkout request"},400);
  const row=CHRISTMAS_OFFERS.find(o=>o.key===b.product_key);
  const offer=row&&matchSandboxPrice(row.christmas.id,env);
  if(!offer)return json({success:false,error:"Offer unavailable"},409);
  try{
   const success=new URL(env.COMMERCIAL_SANDBOX_SUCCESS_URL),cancel=new URL(env.COMMERCIAL_SANDBOX_CANCEL_URL);
   if(success.protocol!=="https:"||cancel.protocol!=="https:"||success.username||success.password||cancel.username||cancel.password||success.origin!==cancel.origin||success.hash||cancel.hash)throw Error("Invalid configured returns");
   for(const key of offer.resources){const r=await env.DB.prepare("SELECT * FROM commercial_resources WHERE resource_key=?").bind(key).first();await verifyResource(env,r);}
   const price=await stripeGet(env,"prices/"+offer.stripe_price_id);
   const product=await stripeGet(env,"products/"+offer.stripe_product_id);
   if(price.livemode!==false||price.active!==true||price.product!==offer.stripe_product_id||price.unit_amount!==offer.amount||price.currency!==offer.currency||price.type!=="one_time"||product.livemode!==false||product.active!==true)throw Error("Stripe catalogue mismatch");
   const fields=new URLSearchParams({mode:"payment","line_items[0][price]":offer.stripe_price_id,"line_items[0][quantity]":"1",customer_email:env.COMMERCIAL_TEST_EMAIL,success_url:success.href,cancel_url:cancel.href,"automatic_tax[enabled]":"false","adaptive_pricing[enabled]":"false",allow_promotion_codes:"false","payment_method_types[0]":"card"});
   const r=await fetch("https://api.stripe.com/v1/checkout/sessions",{method:"POST",headers:{Authorization:"Bearer "+env.STRIPE_SANDBOX_SECRET,"Content-Type":"application/x-www-form-urlencoded","Idempotency-Key":"mys-commercial-sandbox-"+offer.key+"-"+b.request_id},body:fields});
   if(!r.ok)throw Error("Stripe checkout creation failed");
   const checkout=await r.json();
   if(checkout.livemode!==false||!/^cs_test_[A-Za-z0-9_]+$/.test(checkout.id||"")||typeof checkout.url!=="string"||new URL(checkout.url).origin!=="https://checkout.stripe.com")throw Error("Unexpected checkout response");
   return json({success:true,checkout_url:checkout.url,session_id:checkout.id,product_key:offer.key});
  }catch{return json({success:false,error:"Checkout preparation failed; no payment requested"},409);}
 }
 if(path==="/api/commercial/issue-ticket"){
  if(!/^cs_test_[A-Za-z0-9_]{1,180}$/.test(b.session_id||""))return json({success:false,error:"Sandbox session required"},400);
  try{
   const s=await stripeGet(env,"checkout/sessions/"+b.session_id);
   const list=await stripeGet(env,"checkout/sessions/"+b.session_id+"/line_items?limit=2");
   if(s.id!==b.session_id||s.livemode!==false||s.status!=="complete"||s.payment_status!=="paid"||s.customer_details?.email?.toLowerCase()!==env.COMMERCIAL_TEST_EMAIL.toLowerCase()||list.has_more||!Array.isArray(list.data)||list.data.length!==1)throw Error("Sandbox payment mismatch");
   const line=list.data[0],offer=matchSandboxPrice(line.price?.id,env);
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
   const offer=matchSandboxPrice(list.data[0].price?.id,env);if(!offer)throw Error("Offer disabled");
   const manifest=[];for(const key of offer.resources){const r=await env.DB.prepare("SELECT * FROM commercial_resources WHERE resource_key=?").bind(key).first();if(!r)throw Error("Resource missing");const item={...r,key};await verifyResource(env,item);manifest.push(item);}
   validatePrebuiltPurchase(s,list.data,offer,manifest);
   const t=token(),claim=token();const inserted=await env.DB.prepare("INSERT INTO commercial_purchases(session_id,product_key,email,amount,currency,resources_json,token_hash,state,claim_id) VALUES(?,?,?,?,?,?,?,'claimed',?) ON CONFLICT(session_id) DO NOTHING").bind(s.id,offer.key,s.customer_details.email,offer.amount,offer.currency,JSON.stringify(manifest),await hash(t),claim).run();
   if(inserted.meta?.changes!==1)return json({success:true,send_email:false,status:"already_registered_review_if_unconfirmed"});
   const url=new URL(request.url).origin+"/commercial-access/"+t;
   return json({success:true,send_email:true,session_id:s.id,claim_id:claim,to:s.customer_details.email,subject:"Your "+commercialName(offer.key)+" is ready",html_body:commercialEmail(offer.key,url,manifest.length),dispatch_personalised_engine:false});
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

// Live-only additive schema; immutable checkout snapshots do not alter historical purchases.
async function liveIntentSchema(db){
 await db.batch([
 db.prepare("CREATE TABLE IF NOT EXISTS commercial_live_checkout_intents (request_id TEXT PRIMARY KEY, product_key TEXT NOT NULL, price_id TEXT NOT NULL, payload TEXT NOT NULL, created_at INTEGER NOT NULL, session_id TEXT UNIQUE, checkout_url TEXT)"),
 db.prepare("CREATE TABLE IF NOT EXISTS commercial_live_checkout_snapshots (request_id TEXT PRIMARY KEY, resources_json TEXT NOT NULL, amount INTEGER NOT NULL, currency TEXT NOT NULL, product_key TEXT NOT NULL, price_id TEXT NOT NULL)")
 ]);
}
function checkedLiveSnapshot(snapshot,offer){
 if(!snapshot||snapshot.amount!==offer.amount||snapshot.currency!=="usd"||snapshot.product_key!==offer.key||snapshot.price_id!==offer.stripe_price_id)throw Error("Checkout snapshot mismatch");
 const manifest=JSON.parse(snapshot.resources_json);
 if(!Array.isArray(manifest)||manifest.length!==offer.resources.length||new Set(manifest.map(r=>r.key)).size!==manifest.length||offer.resources.some(k=>!manifest.some(r=>r.key===k)))throw Error("Checkout entitlement mismatch");
 return manifest;
}
// Reconcile only a paid session with the original durable checkout reference.
function liveIntentBinding(intent,session,offer){
 if(!intent||intent.request_id!==session.client_reference_id||intent.product_key!==offer.key||intent.price_id!==offer.stripe_price_id||session.metadata?.mys_release!=="commercial_live_v1"||session.metadata?.mys_product_key!==offer.key)throw Error("Checkout reference mismatch");
 if(intent.session_id&&intent.session_id!==session.id)throw Error("Conflicting checkout session");
 const fields=new URLSearchParams(intent.payload);
 if(fields.get("client_reference_id")!==intent.request_id||fields.get("line_items[0][price]")!==offer.stripe_price_id||fields.get("line_items[0][quantity]")!=="1"||fields.get("metadata[mys_release]")!=="commercial_live_v1"||fields.get("metadata[mys_product_key]")!==offer.key||fields.get("mode")!=="payment")throw Error("Checkout payload mismatch");
 if(!Number.isSafeInteger(intent.created_at)||!Number.isSafeInteger(session.created)||session.created<intent.created_at-60||session.created>intent.created_at+23*3600)throw Error("Checkout creation window mismatch");
 return intent.session_id?"bound":"recover";
}
const focusedPrices=Object.freeze({
  academy_complete:"price_1UoAZwGZQVWpdUHRPnWmpXTG",
  tiktok_ready_business_ebook:"price_1UmU1yGZQVWpdUHRgVinxbGt",
  tiktok_ready_creator_ebook:"price_1UmUASGZQVWpdUHR47IjeOeR"
 });

// Restricted preview-only diagnostic. No checkout, email, database writes or token creation.
async function commercialPreviewReadiness(request,env){
 const hostname="christmas-launch-integration-20261214-make-you-stop-upload.make-you-stop.workers.dev";
 if(new URL(request.url).hostname!==hostname)return json({success:false,error:"Not found"},404);
 if(request.method!=="POST"||!env.COMMERCIAL_LIVE_INGRESS_SECRET||request.headers.get("Authorization")!=="Bearer "+env.COMMERCIAL_LIVE_INGRESS_SECRET)return json({success:false,error:"Unauthorized"},401);
 const gates=["PREBUILT_LIVE_ENABLED","PREBUILT_CHECKOUT_LIVE_ENABLED","PREBUILT_PUBLIC_LIVE_ENABLED","PREBUILT_HOSTED_LEARNING_ENABLED"];
 if(gates.some(k=>env[k]!=="false")||!env.DB||!env.BUCKET||!env.STRIPE_LIVE_SECRET)return json({success:false,error:"Preview readiness preconditions not met"},409);
 const allowed=String(env.PREBUILT_LIVE_PRODUCTS||"").split(",").map(x=>x.trim());
 const stripe=async path=>{
  const response=await fetch("https://api.stripe.com/v1/"+path,{method:"GET",headers:{Authorization:"Bearer "+env.STRIPE_LIVE_SECRET,"Stripe-Version":"2026-09-30.preview"}});
  if(!response.ok)throw Error("Stripe read failed");
  return response.json();
 };
 const results=[];
 for(const [key,id] of Object.entries(focusedPrices)){
  const row=LIVE_COMMERCIAL_PRICES.find(o=>o.key===key&&o.id===id);
  const result={product_key:key,resource_integrity:false,stripe_metadata:false,stripe_active:false,allowlisted:allowed.includes(key)};
  if(row){
   result.resource_checks=[];
   for(const resource of row.resources){
    const check={resource_key:resource,ok:false};
    try{
     const r=await env.DB.prepare("SELECT * FROM commercial_resources WHERE resource_key=?").bind(resource).first();
     if(!r){check.reason="registry_missing";}
     else{
      check.registered_size=r.size;
      check.registered_sha256=r.sha256;
      check.r2_key=r.r2_key;
      try{await verifyResource(env,r);check.ok=true;}
      catch(e){
       check.reason=["Resource not approved","Resource missing","Resource integrity mismatch"].includes(e.message)?e.message:"verification_error";
       if(check.reason!=="Resource not approved"){
        const obj=await env.BUCKET.get(r.r2_key);
        check.object_exists=!!obj;
        if(obj){check.actual_size=obj.size;if(obj.size<=20000000)check.actual_sha256=await hash(await obj.arrayBuffer());}
       }
      }
     }
    }catch{check.reason="diagnostic_read_failed";}
    result.resource_checks.push(check);
   }
   result.resource_integrity=result.resource_checks.length>0&&result.resource_checks.every(c=>c.ok);
   try{
    const price=await stripe("prices/"+row.id),product=await stripe("products/"+row.product);
    result.stripe_metadata=price.id===row.id&&price.livemode===true&&price.product===row.product&&price.unit_amount===row.amount&&price.currency==="usd"&&price.type==="one_time"&&product.id===row.product&&product.livemode===true;
    result.stripe_active=price.active===true&&product.active===true;
   }catch{}
  }
  results.push(result);
 }
 const passed=results.every(r=>r.resource_integrity&&r.stripe_metadata&&r.allowlisted);
 return json({success:passed,all_live_gates_closed:true,products:results,activation_ready:passed&&results.every(r=>r.stripe_active),registry_integrity_only:true},passed?200:409);
}

async function commercialLiveRoute(request,env,path){
 const action=path.slice("/api/commercial/live/".length);
 if(!env.DB||!env.BUCKET||!env.COMMERCIAL_LIVE_INGRESS_SECRET||!env.STRIPE_LIVE_SECRET||env.PREBUILT_LIVE_ENABLED!=="true")return json({success:false,error:"Live commercial disabled"},503);
 if(request.method!=="POST"||request.headers.get("Authorization")!=="Bearer "+env.COMMERCIAL_LIVE_INGRESS_SECRET)return json({success:false,error:"Unauthorized"},401);
 let b;try{b=await request.json();}catch{return json({success:false,error:"Invalid JSON"},400);}
 await schema(env.DB);
 const stripe=async path=>{const r=await fetch("https://api.stripe.com/v1/"+path,{headers:{Authorization:"Bearer "+env.STRIPE_LIVE_SECRET,"Stripe-Version":"2026-09-30.preview"}});if(!r.ok)throw Error("Stripe verification failed");return r.json();};
 if(action==="create-checkout")return commercialLiveCheckout(b,env,stripe);
 if(!/^cs_live_[A-Za-z0-9_]{1,180}$/.test(b.session_id||""))return json({success:false,error:"Live session required"},400);
 if(action==="confirm"){
  if(!/^[a-f0-9]{64}$/.test(b.claim_id||"")||typeof b.provider_message_id!=="string"||!b.provider_message_id.trim()||b.provider_message_id.length>250)return json({success:false,error:"Invalid confirmation"},400);
  await env.DB.prepare("UPDATE commercial_purchases SET state='sent',provider_message_id=?,sent_at=datetime('now') WHERE session_id=? AND claim_id=? AND state='claimed'").bind(b.provider_message_id,b.session_id,b.claim_id).run();
  const p=await env.DB.prepare("SELECT state,provider_message_id,claim_id FROM commercial_purchases WHERE session_id=?").bind(b.session_id).first();
  return p?.state==="sent"&&p.claim_id===b.claim_id&&p.provider_message_id===b.provider_message_id?json({success:true,confirmed:true}):json({success:false,error:"Confirmation mismatch"},409);
 }
 if(action==="delivery-status"){
  const p=await env.DB.prepare("SELECT state,provider_message_id FROM commercial_purchases WHERE session_id=?").bind(b.session_id).first();
  return json({success:true,status:!p?"not_registered":p.state==="sent"&&p.provider_message_id?"confirmed":"manual_review_required",automatic_resend:false});
 }
 if(!["issue-ticket","prepare"].includes(action))return json({success:false,error:"Not found"},404);
 try{
  const session=await stripe("checkout/sessions/"+b.session_id);
  const list=await stripe("checkout/sessions/"+b.session_id+"/line_items?limit=2");
  const offer=matchLiveCommercialPrice(list?.data?.[0]?.price?.id,env);
  if(session.id!==b.session_id)throw Error("Session mismatch");
  validateLiveCommercialPayment(session,list,offer);
  await liveIntentSchema(env.DB);
  const requestId=session.client_reference_id;
  if(typeof requestId!=="string"||!/^[a-zA-Z0-9_-]{16,80}$/.test(requestId)||session.metadata?.mys_release!=="commercial_live_v1"||session.metadata?.mys_product_key!==offer.key)throw Error("Checkout reference mismatch");
  const intent=await env.DB.prepare("SELECT * FROM commercial_live_checkout_intents WHERE request_id=?").bind(requestId).first();
  const binding=liveIntentBinding(intent,session,offer);
  const snapshot=await env.DB.prepare("SELECT * FROM commercial_live_checkout_snapshots WHERE request_id=?").bind(requestId).first();
  const manifest=checkedLiveSnapshot(snapshot,offer);
  if(binding==="recover"){
   await env.DB.prepare("UPDATE commercial_live_checkout_intents SET session_id=? WHERE request_id=? AND session_id IS NULL").bind(session.id,requestId).run();
   const recovered=await env.DB.prepare("SELECT * FROM commercial_live_checkout_intents WHERE request_id=?").bind(requestId).first();
   if(liveIntentBinding(recovered,session,offer)!=="bound")throw Error("Checkout reconciliation conflict");
  }
  if(action==="issue-ticket"){
   const t=token(),expires=Math.floor(Date.now()/1000)+300;
   await env.DB.prepare("INSERT INTO commercial_ingress_tickets(ticket_hash,session_id,expires_at) VALUES(?,?,?)").bind(await hash(t),session.id,expires).run();
   return json({success:true,session_id:session.id,ingress_ticket:t,expires_at:expires,mode:"MYS_COMMERCIAL_LIVE_FULFILMENT_V1"});
  }
  if(typeof b.ingress_ticket!=="string"||!/^[a-f0-9]{64}$/.test(b.ingress_ticket))return json({success:false,error:"Trusted ingress ticket required"},401);
  const now=Math.floor(Date.now()/1000);
  const consumed=await env.DB.prepare("UPDATE commercial_ingress_tickets SET consumed_at=? WHERE ticket_hash=? AND session_id=? AND expires_at>? AND consumed_at IS NULL").bind(now,await hash(b.ingress_ticket),session.id,now).run();
  if(consumed.meta?.changes!==1)return json({success:false,error:"Invalid, expired or used ingress ticket"},401);
  const existing=await env.DB.prepare("SELECT state,provider_message_id FROM commercial_purchases WHERE session_id=?").bind(session.id).first();
  if(existing)return json({success:true,send_email:false,status:existing.state==="sent"&&existing.provider_message_id?"already_confirmed":"already_registered_review_if_unconfirmed"});
  for(const item of manifest)await verifyResource(env,item);
  const origin=new URL(env.COMMERCIAL_LIVE_LIBRARY_ORIGIN);
  if(origin.protocol!=="https:"||origin.username||origin.password||origin.pathname!=="/"||origin.search||origin.hash)throw Error("Invalid library origin");
  const t=token(),claim=token();
  const inserted=await env.DB.prepare("INSERT INTO commercial_purchases(session_id,product_key,email,amount,currency,resources_json,token_hash,state,claim_id) VALUES(?,?,?,?,?,?,?,'claimed',?) ON CONFLICT(session_id) DO NOTHING").bind(session.id,offer.key,session.customer_details.email,offer.amount,offer.currency,JSON.stringify(manifest),await hash(t),claim).run();
  if(inserted.meta?.changes!==1)return json({success:true,send_email:false,status:"already_registered_review_if_unconfirmed"});
  const url=origin.origin+"/commercial-access/"+t;
  return json({success:true,send_email:true,session_id:session.id,claim_id:claim,to:session.customer_details.email,subject:"Your "+commercialName(offer.key)+" is ready",html_body:commercialEmail(offer.key,url,manifest.length),dispatch_personalised_engine:false});
 }catch{return json({success:false,error:"Live payment or resource verification failed; no delivery authorized"},409);}
}

async function commercialLiveStorefront(request,env){
 const origin=request.headers.get("Origin");
 if(!origin||origin!==env.COMMERCIAL_LIVE_STOREFRONT_ORIGIN)return json({success:false,error:"Origin denied"},403);
 const cors={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type","Vary":"Origin","Cache-Control":"no-store"};
 const reply=(v,status)=>new Response(JSON.stringify(v),{status,headers:{...cors,"Content-Type":"application/json"}});
 if(env.PREBUILT_LIVE_ENABLED!=="true"||env.PREBUILT_CHECKOUT_LIVE_ENABLED!=="true"||env.PREBUILT_PUBLIC_LIVE_ENABLED!=="true"||!env.TURNSTILE_SECRET_KEY||!env.COMMERCIAL_LIVE_INGRESS_SECRET)return reply({success:false,error:"Checkout unavailable"},503);
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(request.method!=="POST")return reply({success:false,error:"Method denied"},405);
 try{
  const raw=await request.text();if(raw.length>4096)return reply({success:false,error:"Request too large"},413);
  const b=JSON.parse(raw);
  if(typeof b.turnstile_token!=="string"||!b.turnstile_token||b.turnstile_token.length>2048)return reply({success:false,error:"Verification required"},400);
  const check=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",body:new URLSearchParams({secret:env.TURNSTILE_SECRET_KEY,response:b.turnstile_token})});
  const v=await check.json();
  if(!check.ok||v.success!==true||v.hostname!==new URL(origin).hostname||v.action!=="commercial_checkout")return reply({success:false,error:"Verification failed"},403);
  const path="/api/commercial/live/create-checkout";
  const internal=new Request(new URL(path,request.url),{method:"POST",headers:{Authorization:"Bearer "+env.COMMERCIAL_LIVE_INGRESS_SECRET,"Content-Type":"application/json"},body:JSON.stringify({product_key:b.product_key,request_id:b.request_id,expected_amount:b.expected_amount})});
  const result=await commercialLiveRoute(internal,env,path);return reply(await result.json(),result.status);
 }catch{return reply({success:false,error:"Checkout unavailable"},409);}
}
async function commercialLiveCheckout(b,env,stripe){
 if(env.PREBUILT_CHECKOUT_LIVE_ENABLED!=="true")return json({success:false,error:"Checkout disabled"},503);
 if(typeof b.product_key!=="string"||typeof b.request_id!=="string"||!/^[a-zA-Z0-9_-]{16,80}$/.test(b.request_id)||!Number.isSafeInteger(b.expected_amount))return json({success:false,error:"Invalid checkout request"},400);
 // Focused launch: exact server-owned price selection for new checkouts only.
 // Historical paid-session matching and resource snapshots remain unchanged.

 const priceId=Object.hasOwn(focusedPrices,b.product_key)?focusedPrices[b.product_key]:null;
 const row=priceId?LIVE_COMMERCIAL_PRICES.find(o=>o.key===b.product_key&&o.id===priceId):null;
 const offer=row&&matchLiveCommercialPrice(row.id,env);
 if(!offer||offer.amount!==b.expected_amount)return json({success:false,error:"Offer unavailable or price changed"},409);
 try{
  const origin=new URL(env.COMMERCIAL_LIVE_STOREFRONT_ORIGIN),success=new URL(env.COMMERCIAL_LIVE_SUCCESS_URL),cancel=new URL(env.COMMERCIAL_LIVE_CANCEL_URL);
  if(origin.protocol!=="https:"||origin.username||origin.password||origin.pathname!=="/"||origin.search||origin.hash||[success,cancel].some(u=>u.origin!==origin.origin||u.username||u.password||u.hash))throw Error("Invalid configured return URLs");
  // Block until the merchant has explicitly reviewed the current tax configuration.
  if(env.COMMERCIAL_LIVE_TAX_MODE!=="no_automatic_tax")throw Error("Tax configuration not approved");
  const fields=new URLSearchParams({mode:"payment","line_items[0][price]":offer.stripe_price_id,"line_items[0][quantity]":"1",success_url:success.href,cancel_url:cancel.href,"automatic_tax[enabled]":"false","adaptive_pricing[enabled]":"false",allow_promotion_codes:"false","allowed_payment_method_types[0]":"card",client_reference_id:b.request_id,"metadata[mys_release]":"commercial_live_v1","metadata[mys_product_key]":offer.key});
  const payload=fields.toString();
  await liveIntentSchema(env.DB);
  await env.DB.prepare("INSERT INTO commercial_live_checkout_intents(request_id,product_key,price_id,payload,created_at) VALUES(?,?,?,?,?) ON CONFLICT(request_id) DO NOTHING").bind(b.request_id,offer.key,offer.stripe_price_id,payload,Math.floor(Date.now()/1000)).run();
  const intent=await env.DB.prepare("SELECT * FROM commercial_live_checkout_intents WHERE request_id=?").bind(b.request_id).first();
  if(!intent||intent.payload!==payload||intent.product_key!==offer.key||intent.price_id!==offer.stripe_price_id)throw Error("Checkout request conflict");
  if(intent.session_id&&!intent.checkout_url)throw Error("Checkout already reconciled; do not create another session");
  if(intent.session_id&&intent.checkout_url){checkedLiveSnapshot(await env.DB.prepare("SELECT * FROM commercial_live_checkout_snapshots WHERE request_id=?").bind(b.request_id).first(),offer);const prior=await stripe("checkout/sessions/"+intent.session_id);if(prior.livemode!==true||prior.status!=="open"||prior.url!==intent.checkout_url)throw Error("Checkout no longer open");return json({success:true,checkout_url:prior.url,session_id:prior.id,product_key:offer.key});}
  // Do not retry unknown outcomes beyond Stripe's minimum idempotency retention.
  if(Math.floor(Date.now()/1000)-intent.created_at>23*3600)throw Error("Checkout intent requires reconciliation");
  let snapshot=await env.DB.prepare("SELECT * FROM commercial_live_checkout_snapshots WHERE request_id=?").bind(b.request_id).first();
  if(!snapshot){
   const manifest=[];
   for(const key of offer.resources){const r=await env.DB.prepare("SELECT * FROM commercial_resources WHERE resource_key=?").bind(key).first();await verifyResource(env,r);manifest.push({...r,key});}
   await env.DB.prepare("INSERT INTO commercial_live_checkout_snapshots(request_id,resources_json,amount,currency,product_key,price_id) VALUES(?,?,?,?,?,?) ON CONFLICT(request_id) DO NOTHING").bind(b.request_id,JSON.stringify(manifest),offer.amount,"usd",offer.key,offer.stripe_price_id).run();
   snapshot=await env.DB.prepare("SELECT * FROM commercial_live_checkout_snapshots WHERE request_id=?").bind(b.request_id).first();
  }
  for(const item of checkedLiveSnapshot(snapshot,offer))await verifyResource(env,item);
  const price=await stripe("prices/"+offer.stripe_price_id),product=await stripe("products/"+offer.stripe_product_id);
  if(price.livemode!==true||price.active!==true||price.product!==offer.stripe_product_id||price.unit_amount!==offer.amount||price.currency!=="usd"||price.type!=="one_time"||product.livemode!==true||product.active!==true)throw Error("Stripe catalogue mismatch");
  const response=await fetch("https://api.stripe.com/v1/checkout/sessions",{method:"POST",headers:{Authorization:"Bearer "+env.STRIPE_LIVE_SECRET,"Stripe-Version":"2026-09-30.preview","Content-Type":"application/x-www-form-urlencoded","Idempotency-Key":"mys-commercial-live-"+b.request_id},body:intent.payload});
  if(!response.ok)throw Error("Stripe checkout creation failed");
  const checkout=await response.json();
  if(checkout.livemode!==true||!/^cs_live_[A-Za-z0-9_]+$/.test(checkout.id||"")||checkout.status!=="open"||checkout.amount_total!==offer.amount||checkout.currency!=="usd"||typeof checkout.url!=="string"||new URL(checkout.url).origin!=="https://checkout.stripe.com")throw Error("Unexpected checkout response");
  await env.DB.prepare("UPDATE commercial_live_checkout_intents SET session_id=?,checkout_url=? WHERE request_id=? AND (session_id IS NULL OR session_id=?)").bind(checkout.id,checkout.url,b.request_id,checkout.id).run();
  const saved=await env.DB.prepare("SELECT session_id,checkout_url FROM commercial_live_checkout_intents WHERE request_id=?").bind(b.request_id).first();
  if(saved?.session_id!==checkout.id||saved.checkout_url!==checkout.url)throw Error("Checkout persistence failed");
  return json({success:true,checkout_url:checkout.url,session_id:checkout.id,product_key:offer.key});
 }catch{return json({success:false,error:"Checkout preparation unavailable; retry the same request or contact support"},409);}
}
