import { verifiedImageManifest } from "./image_manifest.js";
// Shared paid-Sandbox delivery gate. No live payment or email sender is enabled.
import { inspectFinishedFiles, buildDeliveryEmail, recordDeliveryEvent } from "./delivery_experience.js";
import { createNativeHookAccess } from "./native_hook_access.js";
import { productionContext } from "./commerce_orchestration.js";
import { storeNativeLane } from "./native_lane_access.js";
import { createNativeMedia } from "./native_media_access.js";
import { NATIVE_OUTPUT_ADAPTERS } from "./native_output_adapters.js";
import { buildStoryboardEditorModel } from "./storyboard_editor_model.js";
import { attachStoryboardReferences } from "./storyboard_reference_binding.js";
import { STORYBOARD_REFERENCE_CATALOGUE } from "./storyboard_reference_catalogue.js";
const prices={hooks:1900,image_words:900,video_reel:3900,storyboard:1200,storyboard_showcase:2200,what_to_say_guide:900,unboxing_product_reveal:1900,guide_ebook:2900};
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
const safe=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,150}$/.test(v);
const hosts=new Set(["layer1-native-presentation-preview-2026121-make-you-stop-upload.make-you-stop.workers.dev","layer1-interactive-storyboard-20261213-make-you-stop-upload.make-you-stop.workers.dev","make-you-stop-upload.make-you-stop.workers.dev"]);
const recipient="hello@makeyoustop.com";
async function input(request,env){
 if(env.NATIVE_HOOK_SANDBOX_ENABLED!=="true"||!hosts.has(new URL(request.url).hostname))return {error:json({success:false,error:"Sandbox delivery disabled for this origin"},503)};
 if(!env.UPLOAD_SECRET||request.headers.get("Authorization")!=="Bearer "+env.UPLOAD_SECRET)return {error:json({success:false,error:"Unauthorized"},401)};
 let b;try{b=await request.json()}catch{return {error:json({success:false,error:"Invalid JSON"},400)}}
 if(!b||b.test_mode!==true||![b.order_id,b.job_id,b.deliverable_id].every(safe)||!Object.hasOwn(prices,b.product_key))return {error:json({success:false,error:"Invalid canonical Sandbox request"},400)};
 const row=await canonicalPaidRow(env,b);
 if(!row)return {error:json({success:false,error:"Canonical completed paid Sandbox deliverable required"},409)};
 return {b,row};
}
export async function canonicalPaidRow(env,b){
 if(!b||![b.order_id,b.job_id,b.deliverable_id].every(safe)||!Object.hasOwn(prices,b.product_key))return null;
 const row=await env.DB.prepare(`SELECT v.content_json,v.content_text,v.r2_key,v.mime_type,j.status AS job_status,o.delivery_email_sent_at
 FROM deliverables v JOIN job_context j ON j.order_id=v.order_id AND j.job_id=v.job_id AND j.deliverable_id=v.deliverable_id
 JOIN orders o ON o.order_id=v.order_id JOIN checkout_payment_records p ON p.order_id=o.order_id AND p.checkout_session_id=o.checkout_session_id AND p.customer_id=o.customer_id
 WHERE v.order_id=? AND v.job_id=? AND v.deliverable_id=? AND v.deliverable_type=? AND v.status='completed'
 AND j.product_key=? AND j.deliverable_type=? AND j.job_role='primary' AND j.counts_toward_expected=1
 AND o.product_key=? AND o.expected_deliverables=1 AND p.livemode=0 AND p.payment_status='paid' AND p.currency='usd' AND p.amount_total=? AND substr(p.checkout_session_id,1,8)='cs_test_'
 AND (SELECT COUNT(*) FROM job_context x WHERE x.order_id=o.order_id AND x.job_role='primary' AND x.counts_toward_expected=1)=1`).bind(b.order_id,b.job_id,b.deliverable_id,b.product_key,b.product_key,b.product_key,b.product_key,prices[b.product_key]).first();
 return row;
}

// Read-only routing authority. A consumed storefront intent plus server-created
// storefront intake is required; incoming preference is deliberately ignored.
// Unclassified or legacy orders are held, not automatically authorised for Canva.
export async function verifiedWebsiteOrigin(env,b){
 const record=await env.DB.prepare(`SELECT 1 AS verified FROM orders o
 JOIN shopping_intents i ON i.order_id=o.order_id AND i.checkout_session_id=o.checkout_session_id AND i.selected_product_key=o.product_key
 JOIN intake_submissions t ON t.order_id=o.order_id AND t.job_id=?
 JOIN job_context j ON j.order_id=o.order_id AND j.job_id=t.job_id
 WHERE o.order_id=? AND o.product_key=? AND o.payment_status='paid'
 AND o.stripe_checkout_session_id=o.checkout_session_id
 AND i.consumed_at IS NOT NULL AND t.token_hash='storefront'
 AND j.deliverable_id=? AND j.intake_status='complete'
 LIMIT 1`).bind(b.job_id,b.order_id,b.product_key,b.deliverable_id).first();
 return record?.verified===1;
}
export async function classifyNativeDelivery(request,env){
 const {b,row,error}=await input(request,env);if(error)return error;
 const base={success:true,order_id:b.order_id,job_id:b.job_id,deliverable_id:b.deliverable_id,product_key:b.product_key,payment_verified:true,send_allowed:false,canva_fallback_allowed:false};
 const hold=reason=>json({...base,routing_decision:"blocked",native_delivery_allowed:false,eligibility_verified:false,reason});
 if(row.job_status!=="complete")return hold("job_not_complete");
 if(row.delivery_email_sent_at)return hold("order_already_delivered");
 try{
  if(!await verifiedWebsiteOrigin(env,b))return hold("website_origin_unverified");
  const tables=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('delivery_events','native_sandbox_send_reservations')").all();
  const names=new Set(tables.results.map(x=>x.name));
  if(names.has("delivery_events")&&await env.DB.prepare("SELECT 1 FROM delivery_events WHERE order_id=? AND job_id=? AND event_type='test_email_sent' LIMIT 1").bind(b.order_id,b.job_id).first())return hold("previously_sent");
  if(names.has("native_sandbox_send_reservations")&&await env.DB.prepare("SELECT 1 FROM native_sandbox_send_reservations WHERE job_id=?").bind(b.job_id).first())return hold("existing_reservation");
  return json({...base,routing_decision:"native",native_delivery_allowed:true,eligibility_verified:true});
 }catch{return hold("eligibility_lookup_failed")}
}

const schema=env=>env.DB.batch([env.DB.prepare(`CREATE TABLE IF NOT EXISTS delivery_events (event_id TEXT PRIMARY KEY, order_id TEXT NOT NULL, job_id TEXT, event_type TEXT NOT NULL, metadata_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL DEFAULT (datetime('now'))) `),env.DB.prepare(`CREATE TABLE IF NOT EXISTS native_sandbox_send_reservations (
 job_id TEXT PRIMARY KEY, order_id TEXT NOT NULL, deliverable_id TEXT NOT NULL, product_key TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('reserved','sent')), provider_message_id TEXT, created_at TEXT NOT NULL DEFAULT(datetime('now'))
 )`)]);
const subrequest=(request,env,path,body)=>new Request(new URL(path,request.url),{method:"POST",headers:{"Authorization":"Bearer "+env.UPLOAD_SECRET,"Content-Type":"application/json"},body:JSON.stringify(body)});
// Reports shapes only, never private content, asset keys or customer email.
export async function inspectNativeLane(request,env){
 const {b,row,error}=await input(request,env);if(error)return error;
 let content;try{content=JSON.parse(row.content_json||"null")}catch{return json({success:false,error:"Stored JSON invalid"},422)}
 const shape=(v,depth=0)=>depth>=3?typeof v:Array.isArray(v)?{count:v.length,item:v.length?shape(v[0],depth+1):null}:v&&typeof v==="object"?Object.fromEntries(Object.keys(v).slice(0,80).map(k=>[k,shape(v[k],depth+1)])):typeof v;
 let fileCheck;try{const f=await inspectFinishedFiles(env,b,b.product_key);fileCheck={verified:true,count:f.files.length,mime:f.type?.mime||null}}catch{fileCheck={verified:false}};
 return json({success:true,product_key:b.product_key,job_status:row.job_status,content_shape:shape(content),content_text_present:!!row.content_text,finished_files:fileCheck,send_allowed:false});
}
// Existing native Hooks implementation is reused, with an atomic send reservation.
// Other lanes accept approved content from the authenticated production handoff; no caller media URLs.
export async function prepareNativeSandboxDelivery(request,env){
 const {b,row,error}=await input(request,env);if(error)return error;

 if(row.job_status!=="complete")return json({success:false,error:"Job not complete"},409);
 if(row.delivery_email_sent_at)return json({success:false,error:"Order already delivered",send_allowed:false},409);
 try{if(!await verifiedWebsiteOrigin(env,b))return json({success:false,error:"Verified website origin required",send_allowed:false},409)}catch{return json({success:false,error:"Website eligibility lookup failed",send_allowed:false},409)}
 await schema(env);
 const prior=await env.DB.prepare("SELECT event_id FROM delivery_events WHERE order_id=? AND job_id=? AND event_type='test_email_sent' LIMIT 1").bind(b.order_id,b.job_id).first();
 if(prior)return json({success:false,error:"Previously sent; do not resend"},409);
 const existing=await env.DB.prepare("SELECT state FROM native_sandbox_send_reservations WHERE job_id=?").bind(b.job_id).first();
 if(existing)return json({success:false,error:"Existing reservation; reconcile before retry",state:existing.state},409);
 let link;
 if(b.product_key==="hooks"){
  const access=await createNativeHookAccess(subrequest(request,env,"/api/presentations/hooks/native-access",b),env);
  if(!access.ok)return json({success:false,error:"Native presentation not ready"},422);
  link=await access.json();
 }else{
  // Keep manifest and approved creative separate. Only the authenticated production handoff may supply content.
  // These persisted contracts must be populated by the existing authenticated production handoff.
  let stored;
  try{stored=JSON.parse(row.content_json||"null")}catch{return json({success:false,error:"Stored approved output invalid"},422)}
  // A previously completed image job may have an all-empty manifest from the old handoff.
  // Recover only from its canonical R2 components; never generate or accept caller file URLs.
  if(b.product_key==="image_words" && Array.isArray(stored?.images) &&
    stored.images.every(x=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===0)){
   try{
    const repaired=await verifiedImageManifest(env,b,stored);
    const updated=await env.DB.prepare(`UPDATE deliverables SET content_json=?
      WHERE order_id=? AND job_id=? AND deliverable_id=? AND deliverable_type='image_words'
      AND status='completed' AND content_json=?
      AND NOT EXISTS (SELECT 1 FROM native_sandbox_send_reservations WHERE job_id=?)
      AND NOT EXISTS (SELECT 1 FROM delivery_events WHERE order_id=? AND job_id=? AND event_type='test_email_sent')`)
      .bind(JSON.stringify(repaired),b.order_id,b.job_id,b.deliverable_id,row.content_json,b.job_id,b.order_id,b.job_id).run();
    if(updated.meta?.changes!==1)return json({success:false,error:"Image manifest changed; reconcile before retry",send_allowed:false},409);
    stored=repaired;
   }catch{return json({success:false,error:"Completed Image / Words files require reconciliation",send_allowed:false},409)}
  }
  // The authenticated existing Make production handoff may provide structured_content.
  // Store it separately from the completed file manifest; immutable per canonical job.
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS native_approved_outputs (
   job_id TEXT PRIMARY KEY, order_id TEXT NOT NULL, deliverable_id TEXT NOT NULL,
   product_key TEXT NOT NULL, content_json TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT(datetime('now'))
  )`).run();
  const previous=await env.DB.prepare("SELECT * FROM native_approved_outputs WHERE job_id=?").bind(b.job_id).first();
  if(previous&&(previous.order_id!==b.order_id||previous.deliverable_id!==b.deliverable_id||previous.product_key!==b.product_key))return json({success:false,error:"Approved output identity conflict"},409);
  const canonicalize=v=>Array.isArray(v)?v.map(canonicalize):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonicalize(v[k])])):v;
  let approved;
  try{
   const persisted=previous?JSON.parse(previous.content_json):stored?.approved_output;
   const incoming=typeof b.structured_content==="string"?JSON.parse(b.structured_content):b.structured_content;
   if(persisted&&incoming&&JSON.stringify(canonicalize(persisted))!==JSON.stringify(canonicalize(incoming)))return json({success:false,error:"Approved output conflict"},409);
   approved=persisted??incoming;
   if(!approved||typeof approved!=="object"||Array.isArray(approved)||JSON.stringify(approved).length>300000)return json({success:false,error:"Canonical approved output missing or oversized"},422);
  }catch{return json({success:false,error:"Invalid approved output"},422)}
  const ctxResponse=await productionContext(new Request(new URL("/api/jobs/"+b.job_id+"/production-context",request.url),{headers:{"Authorization":"Bearer "+env.UPLOAD_SECRET}}),env,b.job_id);
  if(!ctxResponse.ok)return json({success:false,error:"Stored brief unavailable"},422);
  const ctx=(await ctxResponse.json()).execution_contract;
  if(!ctx||ctx.job_id!==b.job_id||ctx.order_id!==b.order_id||ctx.deliverable_id!==b.deliverable_id||ctx.product_key!==b.product_key)return json({success:false,error:"Stored brief identity mismatch"},409);
  try{
   const media=["image_words","video_reel","guide_ebook","storyboard_showcase"].includes(b.product_key)?await createNativeMedia(request,env,b):[];
   const view=NATIVE_OUTPUT_ADAPTERS[b.product_key](approved,ctx,media);
   // Opt-in on the isolated native preview host only. Production stays unchanged.
   const origin=new URL(request.url).origin;
   if(env.STORYBOARD_INTERACTIVE_PREVIEW==="true"&&origin==="https://layer1-interactive-storyboard-20261213-make-you-stop-upload.make-you-stop.workers.dev"&&["storyboard","storyboard_showcase"].includes(b.product_key)){
    view.storyboard_editor=buildStoryboardEditorModel(b.product_key,approved,media,origin,b.job_id);
    const refs=await attachStoryboardReferences(view.storyboard_editor,STORYBOARD_REFERENCE_CATALOGUE,env,origin,ctx.niche);
    if(refs.missing!==0)throw Error("Required storyboard references unavailable");
   }
   // Validate and render before freezing the approved snapshot.
   link=await storeNativeLane(request,env,b,view);
   const snapshot=JSON.stringify(canonicalize(approved));
   await env.DB.prepare("INSERT OR IGNORE INTO native_approved_outputs(job_id,order_id,deliverable_id,product_key,content_json) VALUES(?,?,?,?,?)").bind(b.job_id,b.order_id,b.deliverable_id,b.product_key,snapshot).run();
   const saved=await env.DB.prepare("SELECT * FROM native_approved_outputs WHERE job_id=?").bind(b.job_id).first();
   if(!saved||saved.order_id!==b.order_id||saved.deliverable_id!==b.deliverable_id||saved.product_key!==b.product_key||JSON.stringify(canonicalize(JSON.parse(saved.content_json)))!==snapshot)return json({success:false,error:"Approved output persistence conflict"},409);
  }catch{return json({success:false,error:"Approved output or verified purchased media not ready",send_allowed:false},422)}
 }
 const email=await buildDeliveryEmail(subrequest(request,env,"/api/delivery-email/build",{order_id:b.order_id,job_id:b.job_id,product_key:b.product_key,delivery_url:link.open_url,return_url:"https://makeyoustop.com/#shop"}),env);
 if(!email.ok)return json({success:false,error:"Delivery email not ready"},422);
 const message=await email.json();
 if(message.success!==true||message.send_state!=="not_sent"||!message.subject||!message.html)return json({success:false,error:"Invalid delivery email"},422);
 const claim=await env.DB.prepare("INSERT OR IGNORE INTO native_sandbox_send_reservations(job_id,order_id,deliverable_id,product_key,state) VALUES(?,?,?,?,'reserved')").bind(b.job_id,b.order_id,b.deliverable_id,b.product_key).run();
 if(claim.meta?.changes!==1)return json({success:false,error:"Send already reserved"},409);
 return json({success:true,test_mode:true,send_allowed:true,recipient,order_id:b.order_id,job_id:b.job_id,deliverable_id:b.deliverable_id,product_key:b.product_key,subject:message.subject,html:message.html});
}
export async function confirmNativeSandboxDelivery(request,env){
 const {b,error}=await input(request,env);if(error)return error;
 if(typeof b.provider_message_id!=="string"||!/^[A-Za-z0-9_.-]{1,250}$/.test(b.provider_message_id))return json({success:false,error:"Invalid provider message ID"},400);
 await schema(env);
 const row=await env.DB.prepare("SELECT * FROM native_sandbox_send_reservations WHERE job_id=? AND order_id=? AND deliverable_id=? AND product_key=?").bind(b.job_id,b.order_id,b.deliverable_id,b.product_key).first();
 if(!row)return json({success:false,error:"No send reservation"},409);
 if(row.state==="sent")return row.provider_message_id===b.provider_message_id?json({success:true,test_mode:true,already_confirmed:true}):json({success:false,error:"Confirmation conflict"},409);
 // Bind the first provider ID before writing the idempotent event; competing IDs fail closed.
 const claim=await env.DB.prepare("UPDATE native_sandbox_send_reservations SET provider_message_id=? WHERE job_id=? AND state='reserved' AND (provider_message_id IS NULL OR provider_message_id=?)").bind(b.provider_message_id,b.job_id,b.provider_message_id).run();
 if(claim.meta?.changes!==1)return json({success:false,error:"Confirmation conflict"},409);
 const event=await recordDeliveryEvent(subrequest(request,env,"/api/delivery-events",{order_id:b.order_id,job_id:b.job_id,event_type:"test_email_sent",metadata:{test_mode:true,recipient,provider_message_id:b.provider_message_id}}),env);
 if(!event.ok)return json({success:false,error:"Email confirmation requires reconciliation; do not resend"},409);
 await env.DB.prepare("UPDATE native_sandbox_send_reservations SET state='sent' WHERE job_id=? AND provider_message_id=?").bind(b.job_id,b.provider_message_id).run();
 return json({success:true,test_mode:true,live_order_marked_sent:false});
}
