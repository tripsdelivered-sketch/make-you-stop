// Private development candidate. Dedicated Sandbox PNG endpoint + verification.
// No live checkout, dispatch, public bucket or email path is introduced.
const lane="unboxing_product_reveal";
export const ROLES=Object.freeze(["hook","reveal","payoff"]);
const labels=["Hook / anticipation","Reveal","Payoff / CTA"];
const safe=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,150}$/.test(v);
const text=(v,max=1800)=>typeof v==="string"&&v.trim()&&v.length<=max;
const idFields=["order_id","job_id","deliverable_id"];
const host="make-you-stop-upload.make-you-stop.workers.dev";
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
const deny=(error,status=409)=>reply({success:false,error},status);
const enabled=env=>env.UNBOXING_VISUAL_V1_SANDBOX_ENABLED==="true"&&env.NATIVE_HOOK_SANDBOX_ENABLED==="true";
// Three operator-supplied IDs, all required; no wildcard or implicit opt-in.
// Only the approved pilot can write or complete new visual content.
export const authorizedPilot=(env,b)=>enabled(env)&&b.product_key===lane&&idFields.every(k=>safe(b[k])&&b[k]===env["UNBOXING_VISUAL_V1_PILOT_"+k.toUpperCase()]);
async function hasUploadedAssets(env,b){
 const exists=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='uploaded_assets'").first();
 if(!exists)return false;
 return !!await env.DB.prepare("SELECT 1 FROM uploaded_assets WHERE order_id=? LIMIT 1").bind(b.order_id).first();
}
export function frameKey(b,n){
 if(!idFields.every(k=>safe(b[k]))||b.product_key!==lane||!Number.isInteger(n)||n<1||n>3)throw Error("Bad canonical frame ID");
 return "unboxing-visuals/"+b.order_id+"/"+b.job_id+"/"+b.deliverable_id+"/"+n+".png";
}
const table=env=>env.DB.prepare(`CREATE TABLE IF NOT EXISTS unboxing_visual_v1_frames (
 order_id TEXT NOT NULL, job_id TEXT NOT NULL, deliverable_id TEXT NOT NULL, frame_number INTEGER NOT NULL CHECK(frame_number BETWEEN 1 AND 3),
 r2_key TEXT NOT NULL UNIQUE, etag TEXT NOT NULL, byte_size INTEGER NOT NULL,
 provenance TEXT NOT NULL CHECK(provenance='approved_illustrative_mockup'),
 PRIMARY KEY(job_id,frame_number)
)`).run();
const eligibility=`SELECT j.job_id FROM job_context j JOIN orders o ON o.order_id=j.order_id
 JOIN checkout_payment_records p ON p.order_id=o.order_id AND p.customer_id=o.customer_id AND p.checkout_session_id=o.checkout_session_id
 JOIN production_execution_permits e ON e.job_id=j.job_id AND e.order_id=j.order_id AND e.deliverable_id=j.deliverable_id AND e.product_key=j.product_key
 JOIN production_dispatch_attempts a ON a.attempt_id=e.dispatch_attempt_id AND a.job_id=j.job_id AND a.order_id=j.order_id AND a.claim_id=j.production_claim_id
 WHERE j.job_id=? AND j.order_id=? AND j.deliverable_id=? AND j.product_key='unboxing_product_reveal'
 AND j.deliverable_type=j.product_key AND j.status='production_claimed' AND j.intake_status='complete' AND j.job_role='primary' AND j.counts_toward_expected=1
 AND o.product_key=j.product_key AND o.expected_deliverables=1 AND o.payment_status='paid' AND o.delivery_email_sent_at IS NULL
 AND p.payment_status='paid' AND p.livemode=0 AND p.currency='usd' AND p.amount_total=1900
 AND p.checkout_session_id=o.stripe_checkout_session_id AND substr(p.checkout_session_id,1,8)='cs_test_'
 AND a.submitted_at IS NOT NULL AND a.stage IN ('submitting','acknowledged','uncertain')
 AND (SELECT COUNT(*) FROM job_context x WHERE x.order_id=o.order_id AND x.job_role='primary' AND x.counts_toward_expected=1)=1
 AND EXISTS(SELECT 1 FROM shopping_intents i WHERE i.order_id=o.order_id AND i.checkout_session_id=o.checkout_session_id AND i.selected_product_key=o.product_key AND i.consumed_at IS NOT NULL)
 AND EXISTS(SELECT 1 FROM intake_submissions t WHERE t.order_id=j.order_id AND t.job_id=j.job_id AND t.token_hash='storefront')
 AND NOT EXISTS(SELECT 1 FROM deliverables d WHERE d.job_id=j.job_id AND d.status='completed')`;
const args=b=>[b.job_id,b.order_id,b.deliverable_id];
const eligible=(env,b)=>env.DB.prepare(eligibility).bind(...args(b)).first();
const maxBytes=12*1024*1024;
export function verifyPngHeader(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<33)throw Error("PNG truncated");
 if([137,80,78,71,13,10,26,10].some((v,i)=>bytes[i]!==v))throw Error("PNG signature invalid");
 const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(dv.getUint32(8)!==13||String.fromCharCode(...bytes.slice(12,16))!=="IHDR"||dv.getUint32(16)!==1080||dv.getUint32(20)!==1920)throw Error("Expected 1080×1920 PNG");
}
async function boundedBytes(request){
 if(!request.body)throw Error("Missing image");
 const reader=request.body.getReader(),parts=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>maxBytes){await reader.cancel();throw Error("Image exceeds byte limit");}parts.push(value);}}
 finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;for(const p of parts){bytes.set(p,offset);offset+=p.byteLength;}verifyPngHeader(bytes);return bytes;
}
// This endpoint accepts rendered, approved *illustrative mockups* only, not actual supplied photography.
// The authenticated renderer/orchestrator must review visual identity, claims, rights, and exact overlay wording before upload.
export async function uploadUnboxingVisualFrame(request,env,frameNumber,resolveProductionContext){
 if(!enabled(env)||new URL(request.url).hostname!==host)return deny("Visual Sandbox upload disabled",503);
 if(!env.UPLOAD_SECRET||request.headers.get("Authorization")!=="Bearer "+env.UPLOAD_SECRET)return deny("Unauthorized",401);
 const b={product_key:lane,order_id:request.headers.get("X-Order-Id"),job_id:request.headers.get("X-Job-Id"),deliverable_id:request.headers.get("X-Deliverable-Id")};
 let key;try{key=frameKey(b,frameNumber);}catch{return deny("Invalid canonical identity",400);}
 if(!authorizedPilot(env,b))return deny("Order not authorized for the visual pilot");
 if(request.headers.get("Content-Type")!=="image/png"||request.headers.get("X-Visual-Provenance")!=="approved_illustrative_mockup")return deny("Approved illustrative PNG required",400);
 try{
  if(!await eligible(env,b))return deny("Canonical paid execution permit required");
  if(typeof resolveProductionContext!=="function")return deny("Canonical brief unavailable");
  const cr=await resolveProductionContext(new Request(new URL("/api/jobs/"+b.job_id+"/production-context",request.url),{headers:{Authorization:"Bearer "+env.UPLOAD_SECRET}}),env,b.job_id);
  if(!cr.ok)return deny("Canonical brief unavailable");
  const ctx=(await cr.json()).execution_contract;
  if(!ctx||[...idFields,"product_key"].some(k=>ctx[k]!==b[k]))return deny("Canonical brief mismatch");
  assertIllustrativeContext(ctx);
  if(await hasUploadedAssets(env,b))return deny("This pilot does not accept uploaded assets");
  const bytes=await boundedBytes(request);
  await table(env);
  if(!await eligible(env,b)||await hasUploadedAssets(env,b))return deny("Execution no longer eligible");
  const stored=await env.BUCKET.put(key,bytes,{httpMetadata:{contentType:"image/png"},onlyIf:{etagDoesNotMatch:"*"}});
  if(!stored)return deny("Immutable frame already exists; reconcile before reuse");
  const object=await env.BUCKET.head(key);
  if(!object||object.size!==bytes.length||object.etag!==stored.etag||object.httpMetadata?.contentType!=="image/png")return deny("Stored image verification failed");
  const result=await env.DB.prepare(`INSERT OR IGNORE INTO unboxing_visual_v1_frames(order_id,job_id,deliverable_id,frame_number,r2_key,etag,byte_size,provenance)
   SELECT ?,?,?,?,?,?,?,'approved_illustrative_mockup' WHERE EXISTS (${eligibility})`).bind(b.order_id,b.job_id,b.deliverable_id,frameNumber,key,object.etag,object.size,...args(b)).run();
  if(result.meta?.changes!==1)return deny("Frame registration requires reconciliation");
  return reply({success:true,frame_number:frameNumber,registered:true});
 }catch{return deny("Frame upload or validation failed",422);}
}
// Approved content must be immutable and separate from access tokens and object keys.
// Include a strict opt-in marker added by the orchestrator, not inferred from model output.
export function validateUnboxingVisualPlan(c){
 if(c?.unboxing_visual_v1===undefined)return null;
 const plan=c.unboxing_visual_v1;
 if(!plan||plan.version!==1||plan.mode!=="illustrative_mockups"||!Array.isArray(plan.frames)||plan.frames.length!==3)throw Error("Exactly three approved visual scenes required");
 if(c.aspect_ratio!=="9:16"||c.width!==1080||c.height!==1920||!Array.isArray(c.scenes)||c.scenes.length<3)throw Error("Canonical vertical plan required");
 let prev=0;
 for(let i=0;i<3;i++){
  const f=plan.frames[i];
  if(!f||f.frame_number!==i+1||f.role!==ROLES[i]||!Number.isInteger(f.scene_number)||f.scene_number<=prev||f.scene_number>c.scenes.length||!text(f.caption,240)||!text(f.filming_note)||!text(f.alt_text,220))throw Error("Invalid approved visual scene");
  if((i===0&&f.scene_number!==1)||(i===2&&f.scene_number!==c.scenes.length))throw Error("Hook and payoff must map to opening and final scene");
  const scene=c.scenes[f.scene_number-1];
  if(scene?.scene_number!==f.scene_number||typeof f.overlay_text!=="string"||f.overlay_text.length>240||f.overlay_text!==scene.on_screen_text)throw Error("Visual wording must match approved scene");
  prev=f.scene_number;
 }
 return plan;
}
export async function verifiedUnboxingFiles(env,b){
 // Existing token-scoped Sandbox reads must survive closing the write pilot.
 if(env.NATIVE_HOOK_SANDBOX_ENABLED!=="true")throw Error("Native Sandbox media disabled");
 if(b.product_key!==lane||!idFields.every(k=>safe(b[k])))throw Error("Invalid Unboxing scope");
 await table(env);
 const {results}=await env.DB.prepare("SELECT * FROM unboxing_visual_v1_frames WHERE job_id=? ORDER BY frame_number").bind(b.job_id).all();
 if(!Array.isArray(results)||results.length!==3)throw Error("Three registered mockup files required");
 for(const [i,f] of results.entries()){
  const key=frameKey(b,i+1);
  if(f.order_id!==b.order_id||f.job_id!==b.job_id||f.deliverable_id!==b.deliverable_id||f.frame_number!==i+1||f.r2_key!==key||f.provenance!=="approved_illustrative_mockup"||!Number.isSafeInteger(f.byte_size)||f.byte_size<33||f.byte_size>maxBytes||!text(f.etag,200))throw Error("Canonical frame scope mismatch");
  const o=await env.BUCKET.head(key);
  if(!o||o.etag!==f.etag||o.size!==f.byte_size||o.httpMetadata?.contentType!=="image/png")throw Error("Private frame missing or changed");
  const part=await env.BUCKET.get(key,{range:{offset:0,length:33},onlyIf:{etagMatches:f.etag}});
  if(!part?.body||part.etag!==f.etag)throw Error("Private frame changed");
  verifyPngHeader(new Uint8Array(await part.arrayBuffer()));
 }
 return {files:results,type:{mime:"image/png",ext:".png"}};
}
export function assertIllustrativeContext(ctx){
 if(!ctx||ctx.asset_use_policy!=="You decide what works best"||
    !Array.isArray(ctx.asset_manifest)||ctx.asset_manifest.length!==0||
    !Array.isArray(ctx.supplied_assets)||ctx.supplied_assets.length!==0)
  throw Error("Illustrative-only pilot requires no uploaded assets and explicit flexible visual permission");
}
export async function requireUnboxingVisualCompletion(env,b,c,ctx){
 const p=validateUnboxingVisualPlan(c);
 // Disabled feature = legacy written contract only. Never silently downgrade an opted-in visual order.
 if(!p){
  if(authorizedPilot(env,b))throw Error("Designated pilot requires visual contract; no written-only fallback");
  const exists=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='unboxing_visual_v1_frames'").first();
  if(exists&&await env.DB.prepare("SELECT 1 FROM unboxing_visual_v1_frames WHERE job_id=? LIMIT 1").bind(b.job_id).first())throw Error("Visual files exist without approved visual contract");
  return false;
 }
 if(!authorizedPilot(env,b))throw Error("Visual pilot not authorized for completion");
 assertIllustrativeContext(ctx);
 if(await hasUploadedAssets(env,b))throw Error("Uploaded assets not supported by illustrative pilot");
 await verifiedUnboxingFiles(env,b);
 return true;
}
// Existing native presentation view: no storage key, internal generation instructions, or claims added.
export function attachUnboxingVisualView(base,plan,media){
 if(!plan){if(media?.length)throw Error("Unexpected visual media");return base;}
 if(!Array.isArray(media)||media.length!==3||media.some(m=>m.kind!=="image"))throw Error("Three secure visual media references required");
 // Completion adapter runs before token minting with kind-only placeholders; renderer uses actual paths.
 return {...base,unboxing_visual_v1:true,media:media.map((m,i)=>({...m,label:labels[i]+" — illustrative filming mockup",scene_number:plan.frames[i].scene_number,caption:plan.frames[i].caption,filming_note:plan.frames[i].filming_note,alt_text:plan.frames[i].alt_text}))};
}
