import * as FR from "./finished_reel_pilot.mjs";
// Receiver-side permission for the existing paid Sandbox production dispatcher.
// A successful dispatch is not an execution permit; one atomic insert grants that permit.
const prices={hooks:1900,image_words:900,what_to_say_guide:900,storyboard:1200,storyboard_showcase:2200,unboxing_product_reveal:1900,guide_ebook:2900,video_reel:3900,[FR.KEY]:3900};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
const deny=reason=>json({success:true,execution_allowed:false,reason});
const valid=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,150}$/.test(v);
export async function authorizeProductionExecution(request,env){
 if(env.NATIVE_HOOK_SANDBOX_ENABLED!=="true"||new URL(request.url).hostname!=="make-you-stop-upload.make-you-stop.workers.dev")return json({success:false,execution_allowed:false,reason:"sandbox_gate_disabled"},503);
 if(!env.UPLOAD_SECRET||request.headers.get("Authorization")!=="Bearer "+env.UPLOAD_SECRET)return json({success:false,execution_allowed:false,reason:"unauthorized"},401);
 let b;try{b=await request.json()}catch{return json({success:false,execution_allowed:false,reason:"invalid_json"},400)}
 if(!b||b.test_mode!==true||![b.order_id,b.job_id,b.deliverable_id].every(valid)||!Object.hasOwn(prices,b.product_key))return deny("invalid_canonical_request");
 if(b.product_key===FR.KEY){
  if(!await FR.paidProof(env,b)||!await FR.released(env,b))return deny("finished_unboxing_release_not_authorised");
 }
 try{
 await env.DB.prepare(`CREATE TABLE IF NOT EXISTS production_execution_permits (
 job_id TEXT PRIMARY KEY,order_id TEXT NOT NULL,deliverable_id TEXT NOT NULL,product_key TEXT NOT NULL,
 dispatch_attempt_id TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT(datetime('now')))`).run();
 // Recheck eligibility inside the atomic insert; submitting is valid because Make can
 // receive the request before the dispatcher's HTTP acknowledgement is persisted.
 const result=await env.DB.prepare(`INSERT OR IGNORE INTO production_execution_permits(job_id,order_id,deliverable_id,product_key,dispatch_attempt_id)
 SELECT j.job_id,j.order_id,j.deliverable_id,j.product_key,a.attempt_id FROM job_context j
 JOIN orders o ON o.order_id=j.order_id
 JOIN checkout_payment_records p ON p.order_id=o.order_id AND p.customer_id=o.customer_id AND p.checkout_session_id=o.checkout_session_id
 JOIN production_dispatch_attempts a ON a.job_id=j.job_id AND a.order_id=j.order_id AND a.claim_id=j.production_claim_id
 WHERE j.job_id=? AND j.order_id=? AND j.deliverable_id=? AND j.product_key=? AND j.deliverable_type=j.product_key
 AND j.job_role='primary' AND j.status='production_claimed' AND j.intake_status='complete'
 AND o.product_key=j.product_key AND o.payment_status='paid' AND p.payment_status='paid' AND p.livemode=0 AND p.currency='usd' AND p.amount_total=?
 AND p.checkout_session_id=o.stripe_checkout_session_id AND substr(p.checkout_session_id,1,8)='cs_test_'
 AND a.submitted_at IS NOT NULL AND a.stage IN ('submitting','acknowledged','uncertain')
 AND EXISTS(SELECT 1 FROM shopping_intents i WHERE i.order_id=o.order_id AND i.checkout_session_id=o.checkout_session_id AND i.selected_product_key=o.product_key AND i.consumed_at IS NOT NULL)
 AND EXISTS(SELECT 1 FROM intake_submissions t WHERE t.order_id=j.order_id AND t.job_id=j.job_id AND t.token_hash='storefront')
 AND NOT EXISTS(SELECT 1 FROM deliverables d WHERE d.job_id=j.job_id AND d.status='completed')
 ORDER BY a.created_at DESC,a.attempt_id DESC LIMIT 1`).bind(b.job_id,b.order_id,b.deliverable_id,b.product_key,prices[b.product_key]).run();
 if(result.meta?.changes!==1)return deny("already_permitted_or_ineligible");
 return json({success:true,execution_allowed:true,job_id:b.job_id,order_id:b.order_id,deliverable_id:b.deliverable_id,product_key:b.product_key});
 }catch{return json({success:false,execution_allowed:false,reason:"execution_gate_unavailable"},503)}
}
