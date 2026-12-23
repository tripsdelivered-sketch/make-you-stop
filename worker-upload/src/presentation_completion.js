import * as FR from "./finished_reel_pilot.mjs";
// Sandbox-only registration of already generated outputs, before read-only classification.
// Existing Hooks, Image / Words and Video / Reel completion paths are not changed.
import { productionContext } from "./commerce_orchestration.js";
import { canonicalPaidRow } from "./native_sandbox_delivery.js";
import { inspectFinishedFiles } from "./delivery_experience.js";
import { verifiedFiles } from "./native_media_access.js";
import { NATIVE_OUTPUT_ADAPTERS } from "./native_output_adapters.js";
import { requireUnboxingVisualCompletion } from "./unboxing_visual_runtime.mjs";
const prices={what_to_say_guide:900,storyboard:1200,unboxing_product_reveal:1900,storyboard_showcase:2200,guide_ebook:2900};
const existing=new Set(["hooks","image_words","video_reel"]);
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
const fail=(error,status=409)=>json({success:false,registration_allowed:false,error},status);
const safe=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,150}$/.test(v);
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const stringify=v=>JSON.stringify(canonical(v));
const asObject=v=>{const a=typeof v==="string"?JSON.parse(v):v;if(!a||typeof a!=="object"||Array.isArray(a))throw Error("Invalid approved output");return a};
const eligibility=`SELECT j.job_id,j.order_id,j.deliverable_id,j.product_key,j.delivery_order,j.parent_job_id,j.status AS job_status
 FROM job_context j JOIN orders o ON o.order_id=j.order_id
 JOIN checkout_payment_records p ON p.order_id=o.order_id AND p.customer_id=o.customer_id AND p.checkout_session_id=o.checkout_session_id
 JOIN production_execution_permits e ON e.job_id=j.job_id AND e.order_id=j.order_id AND e.deliverable_id=j.deliverable_id AND e.product_key=j.product_key
 JOIN production_dispatch_attempts a ON a.attempt_id=e.dispatch_attempt_id AND a.job_id=j.job_id AND a.order_id=j.order_id AND a.claim_id=j.production_claim_id
 WHERE j.job_id=? AND j.order_id=? AND j.deliverable_id=? AND j.product_key=? AND j.deliverable_type=j.product_key
 AND j.status IN ('production_claimed','complete') AND j.intake_status='complete' AND j.job_role='primary' AND j.counts_toward_expected=1
 AND o.product_key=j.product_key AND o.expected_deliverables=1 AND o.payment_status='paid' AND o.delivery_email_sent_at IS NULL
 AND p.payment_status='paid' AND p.livemode=0 AND p.currency='usd' AND p.amount_total=?
 AND p.checkout_session_id=o.stripe_checkout_session_id AND substr(p.checkout_session_id,1,8)='cs_test_'
 AND a.submitted_at IS NOT NULL AND a.stage IN ('submitting','acknowledged','uncertain')
 AND (SELECT COUNT(*) FROM job_context x WHERE x.order_id=o.order_id AND x.job_role='primary' AND x.counts_toward_expected=1)=1
 AND EXISTS(SELECT 1 FROM shopping_intents i WHERE i.order_id=o.order_id AND i.checkout_session_id=o.checkout_session_id AND i.selected_product_key=o.product_key AND i.consumed_at IS NOT NULL)
 AND EXISTS(SELECT 1 FROM intake_submissions t WHERE t.order_id=j.order_id AND t.job_id=j.job_id AND t.token_hash='storefront')`;
export async function registerPresentationCompletion(request,env){
 if(env.NATIVE_HOOK_SANDBOX_ENABLED!=="true"||new URL(request.url).hostname!=="make-you-stop-upload.make-you-stop.workers.dev")return fail("Sandbox registration disabled",503);
 if(!env.UPLOAD_SECRET||request.headers.get("Authorization")!=="Bearer "+env.UPLOAD_SECRET)return fail("Unauthorized",401);
 let b;try{b=await request.json()}catch{return fail("Invalid JSON",400)}
 if(!b||b.test_mode!==true||![b.order_id,b.job_id,b.deliverable_id].every(safe)||(!existing.has(b.product_key)&&b.product_key!==FR.KEY&&!Object.hasOwn(prices,b.product_key)))return fail("Invalid canonical Sandbox request",400);
 if(b.product_key===FR.KEY){
  const paid=await canonicalPaidRow(env,b);
  if(!paid||paid.job_status!=="complete"||b.deliverable_type!==FR.KEY)return fail("Canonical completed Finished Unboxing MP4 required");
  return json({success:true,registration_allowed:true,registration:"existing_completion_path"});
 }
 if(existing.has(b.product_key))return json({success:true,registration_allowed:true,registration:"existing_completion_path"});
 try{
  const args=[b.job_id,b.order_id,b.deliverable_id,b.product_key,prices[b.product_key]];
  const row=await env.DB.prepare(eligibility).bind(...args).first();
  if(!row||b.deliverable_type!==b.product_key||Number(b.delivery_order)!==Number(row.delivery_order)||String(b.parent_job_id||"")!==String(row.parent_job_id||""))return fail("Canonical paid execution permit or envelope mismatch");
  const c=asObject(b.structured_content);
  for(const k of ["order_id","job_id","deliverable_id","product_key","deliverable_type"])if(Object.hasOwn(c,k)&&c[k]!==b[k])return fail("Approved output identity mismatch");
  const snapshot=stringify(c);
  const readable=typeof b.readable_content==="string"?b.readable_content:"";
  if(snapshot.length>300000||readable.length>300000||!readable.trim())return fail("Approved output missing or oversized",422);
  const display=typeof b.display_name==="string"?b.display_name.trim().slice(0,300):"";
  if(!display)return fail("Display name missing",422);
  const {results:ds}=await env.DB.prepare("SELECT * FROM deliverables WHERE deliverable_id=? OR job_id=?").bind(b.deliverable_id,b.job_id).all();
  if(ds.length>1)return fail("Conflicting deliverable records");
  const old=ds[0];
  if(old&&(old.order_id!==b.order_id||old.job_id!==b.job_id||old.deliverable_id!==b.deliverable_id||old.deliverable_type!==b.product_key||old.status!=="completed"||stringify(asObject(old.content_json))!==snapshot))return fail("Existing deliverable differs; reconciliation required");
  const tableList=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('delivery_events','native_sandbox_send_reservations')").all();
  const tables=new Set(tableList.results.map(t=>t.name));
  if(tables.has("delivery_events")&&await env.DB.prepare("SELECT 1 FROM delivery_events WHERE order_id=? AND job_id=? AND event_type='test_email_sent' LIMIT 1").bind(b.order_id,b.job_id).first())return fail("Previously sent; do not resend");
  if(tables.has("native_sandbox_send_reservations")&&await env.DB.prepare("SELECT 1 FROM native_sandbox_send_reservations WHERE job_id=?").bind(b.job_id).first())return fail("Existing delivery reservation");
  const cr=await productionContext(new Request(new URL("/api/jobs/"+b.job_id+"/production-context",request.url),{headers:{"Authorization":"Bearer "+env.UPLOAD_SECRET}}),env,b.job_id);
  if(!cr.ok)return fail("Canonical brief unavailable",422);
  const ctx=(await cr.json()).execution_contract;
  if(!ctx||["order_id","job_id","deliverable_id","product_key"].some(k=>ctx[k]!==b[k]))return fail("Canonical brief identity mismatch");
  let media=[];
  if(b.product_key==="guide_ebook"){
   if(!old)return fail("Finished guide PDF registration missing",422);
   const verified=await inspectFinishedFiles(env,b,b.product_key);
   if(verified.files.length!==1||verified.files[0].deliverable_id!==b.deliverable_id)return fail("Verified finished guide required",422);
   media=[{kind:"document"}];
  }else if(b.product_key==="storyboard_showcase"){
   const verified=await verifiedFiles(env,b);
   // New Showcase completions require exactly three canonical frames.
   // Existing completed presentations retain their historical media contract.
   if(!old||row.job_status!=="complete"){
    if(verified.files.length!==3||c.showcase?.showcase_frames?.length!==3||
       verified.files.some((f,i)=>f.component_id!==b.deliverable_id+"_showcase_frame_"+(i+1)||
        f.r2_key!=="showcases/"+b.order_id+"/"+b.job_id+"/showcase-frame-"+(i+1)+".png"))
     return fail("Exactly three canonical Showcase frames required",422);
   }
   media=verified.files.map(()=>({kind:"image"}));
  }
  if(b.product_key==="unboxing_product_reveal"&&await requireUnboxingVisualCompletion(env,b,c,ctx))media=Array.from({length:3},()=>({kind:"image"}));
  // Reuse pure existing product validators, without generating presentation or media.
  NATIVE_OUTPUT_ADAPTERS[b.product_key](c,ctx,media);
  if(old&&row.job_status==="complete"){
   if(!await canonicalPaidRow(env,b))return fail("Existing completion not canonical");
   return json({success:true,registration_allowed:true,registration:"already_complete"});
  }
  if(row.job_status!=="production_claimed")return fail("Unexpected job state");
  const stored=old?old.content_json:snapshot;
  const guard=`EXISTS(SELECT 1 FROM (${eligibility}) eligible WHERE eligible.job_status='production_claimed')`;
  const exact="EXISTS(SELECT 1 FROM deliverables v WHERE v.deliverable_id=? AND v.order_id=? AND v.job_id=? AND v.deliverable_type=? AND v.status='completed' AND v.content_json=?)";
  const exactArgs=[b.deliverable_id,b.order_id,b.job_id,b.product_key,stored];
  const stmts=[];
  if(!old)stmts.push(env.DB.prepare(`INSERT OR IGNORE INTO deliverables(deliverable_id,order_id,job_id,parent_job_id,deliverable_type,status,file_url,display_name,delivery_order,content_text,content_json,r2_key,mime_type,created_at,completed_at)
    SELECT ?,?,?,?,?,'completed',NULL,?,?,?, ?,NULL,NULL,datetime('now'),datetime('now')
    WHERE ${guard} AND NOT EXISTS(SELECT 1 FROM deliverables WHERE job_id=? OR deliverable_id=?)`).bind(b.deliverable_id,b.order_id,b.job_id,row.parent_job_id||null,b.product_key,display,row.delivery_order,readable,stored,...args,b.job_id,b.deliverable_id));
  stmts.push(env.DB.prepare(`UPDATE job_context SET status='complete',updated_at=datetime('now') WHERE job_id=? AND ${guard} AND ${exact}`).bind(b.job_id,...args,...exactArgs));
  stmts.push(env.DB.prepare(`UPDATE orders SET completed_deliverables=(SELECT COUNT(DISTINCT deliverable_id) FROM deliverables WHERE order_id=? AND status='completed'),
    status=CASE WHEN status='complete' THEN 'complete' WHEN (SELECT COUNT(DISTINCT deliverable_id) FROM deliverables WHERE order_id=? AND status='completed')>=expected_deliverables THEN 'complete' ELSE 'in_progress' END,updated_at=datetime('now')
    WHERE order_id=? AND ${exact} AND EXISTS(SELECT 1 FROM (${eligibility}) eligible WHERE eligible.job_status='complete')`).bind(b.order_id,b.order_id,b.order_id,...exactArgs,...args));
  await env.DB.batch(stmts);
  const verified=await canonicalPaidRow(env,b);
  if(!verified||verified.job_status!=="complete"||verified.content_json!==stored)return fail("Completion registration requires reconciliation");
  return json({success:true,registration_allowed:true,registration:"completed",order_id:b.order_id,job_id:b.job_id,deliverable_id:b.deliverable_id,product_key:b.product_key});
 }catch{return fail("Approved output, media or registration verification failed",422)}
}
