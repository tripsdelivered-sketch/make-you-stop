// Dedicated Sandbox-only product identity. No default enablement, no live fallback.
export const KEY="unboxing_finished_reel";
export const LANE="Unboxing / Finished Reel";
export const PRODUCT="mys_unboxing_finished_reel_v1";
export const PRICE="price_1UpfBWAnwF3j2X3xcsgIal0W";
export const AMOUNT=3900;
export const enabled=env=>env.FINISHED_UNBOXING_SANDBOX_ENABLED==="true"&&env.NATIVE_HOOK_SANDBOX_ENABLED==="true";
export const checkoutEnabled=env=>enabled(env)&&env.FINISHED_UNBOXING_CHECKOUT_ENABLED==="true"&&env.UPLOAD_INVITATION_TEST_ENABLED==="true"&&!!env.UPLOAD_SECRET;
// Payment link stays in server configuration, not storefront code. No live links or redirects.
export function sandboxPaymentLink(env){
 const raw=env.FINISHED_UNBOXING_SANDBOX_PAYMENT_LINK_URL;
 const id=env.FINISHED_UNBOXING_SANDBOX_PAYMENT_LINK_ID;
 if(typeof raw!=="string"||!/^https:\/\/buy\.stripe\.com\/test_[A-Za-z0-9]+$/.test(raw)||typeof id!=="string"||!/^plink_[A-Za-z0-9]+$/.test(id))return null;
 return {url:raw,id};
}
export const checkoutAvailable=env=>checkoutEnabled(env)&&!!sandboxPaymentLink(env);
export function checkoutUrl(env,intentId){
 if(!checkoutAvailable(env)||typeof intentId!=="string"||!/^intent_[A-Za-z0-9_-]+$/.test(intentId))return null;
 const url=new URL(sandboxPaymentLink(env).url);
 url.searchParams.set("client_reference_id",intentId);
 return url.toString();
}
export function checkoutAvailability(request,env){
 const ready=new URL(request.url).hostname==="make-you-stop-upload.make-you-stop.workers.dev"&&checkoutAvailable(env);
 return new Response(JSON.stringify({product_key:KEY,available:ready,mode:"sandbox",amount:AMOUNT,currency:"usd"}),{headers:{"Content-Type":"application/json","Cache-Control":"no-store","Access-Control-Allow-Origin":"*"}});
}

export const manifest=Object.freeze({product_key:KEY,display_name:"Finished Unboxing Reel",manifest_version:1,
 offer_contract:{price:39,currency:"USD"},output_requirements:{width:1080,height:1920,format:"mp4",audio_mode:"no_audio",supplied_assets_only:true},
 jobs:[{job_key:KEY,role:"primary",deliverable_type:KEY,requested_lane:LANE,counts_toward_expected:true,sequence_index:1,delivery_order:1,intake_type:"creative_brief"}]});
export const mappingKeys=Object.freeze(["price:"+PRICE,"product:"+PRODUCT]);
export const isPurchase=(keys,product)=>product===KEY||keys.some(k=>mappingKeys.includes(k));
// Trusted, Stripe-retrieved, complete Checkout Session and expanded line items only.
export function exactPayment(body){
 const s=body?.checkout_session;
 const li=body?.stripe_line_items??body?.line_items??s?.line_items;
 const xs=Array.isArray(li)?li:li?.data;
 const item=xs?.[0],p=item?.price;
 const product=typeof p?.product==="string"?p.product:p?.product?.id;
 return s?.livemode===false&&s?.status==="complete"&&s?.payment_status==="paid"&&s?.currency==="usd"&&s?.amount_total===AMOUNT&&
 typeof s.id==="string"&&/^cs_test_[A-Za-z0-9_]+$/.test(s.id)&&Array.isArray(xs)&&xs.length===1&&
 (Array.isArray(li)?body.stripe_line_items_has_more===false:li.has_more===false)&&item.quantity===1&&p?.id===PRICE&&product===PRODUCT;
}
export function mentionsFinishedPurchase(body){
 const s=body?.checkout_session, li=body?.stripe_line_items??body?.line_items??s?.line_items;
 const xs=Array.isArray(li)?li:li?.data;
 return body?.stripe_price_id===PRICE||body?.stripe_product_id===PRODUCT||
 Array.isArray(xs)&&xs.some(x=>x?.price===PRICE||x?.price?.id===PRICE||x?.price?.product===PRODUCT||x?.price?.product?.id===PRODUCT);
}
export async function paidProof(env,b){
 if(!enabled(env))return null;
 return env.DB.prepare(`SELECT j.job_id,j.status,j.intake_status,j.delivery_order,j.parent_job_id FROM job_context j
 JOIN orders o ON o.order_id=j.order_id
 JOIN checkout_payment_records p ON p.order_id=o.order_id AND p.customer_id=o.customer_id AND p.checkout_session_id=o.checkout_session_id
 JOIN finished_unboxing_payments f ON f.order_id=o.order_id AND f.checkout_session_id=p.checkout_session_id
 WHERE j.order_id=? AND j.job_id=? AND j.deliverable_id=? AND j.product_key=? AND j.deliverable_type=? AND j.requested_lane=? AND j.job_role='primary'
 AND o.product_key=j.product_key AND o.payment_status='paid' AND o.amount_total=3900 AND o.currency='usd'
 AND p.livemode=0 AND p.payment_status='paid' AND p.amount_total=3900 AND p.currency='usd' AND substr(p.checkout_session_id,1,8)='cs_test_'
 AND p.checkout_session_id=o.stripe_checkout_session_id AND f.stripe_product_id=? AND f.stripe_price_id=?`).bind(b.order_id,b.job_id,b.deliverable_id,KEY,KEY,LANE,PRODUCT,PRICE).first();
}
export async function verifyFinishedFile(env,b){
 const row=await paidProof(env,b);
 if(!row||b.product_key!==KEY||b.deliverable_type!==KEY||row.intake_status!=="complete"||!["production_claimed","complete"].includes(row.status)||Number(b.delivery_order)!==Number(row.delivery_order)||String(b.parent_job_id||"")!==String(row.parent_job_id||""))return false;
 const permit=await env.DB.prepare("SELECT 1 FROM production_execution_permits WHERE job_id=? AND order_id=? AND deliverable_id=? AND product_key=?").bind(b.job_id,b.order_id,b.deliverable_id,KEY).first();
 if(!permit||b.mime_type!=="video/mp4"||b.r2_key!=="videos/"+b.order_id+"/"+b.job_id+"/"+b.deliverable_id+".mp4")return false;
 const file=await env.BUCKET.head(b.r2_key);
 return !!file&&file.size>0&&file.httpMetadata?.contentType==="video/mp4";
}

const safe=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,200}$/.test(v);
const json=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
const html=(v,status=200)=>new Response(v,{status,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Frame-Options":"DENY","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'"}});
const escape=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const host="make-you-stop-upload.make-you-stop.workers.dev";
const authed=(r,e)=>e.UPLOAD_SECRET&&r.headers.get("Authorization")==="Bearer "+e.UPLOAD_SECRET;
export const enrolled=(env,b)=>enabled(env)&&safe(b?.order_id)&&safe(b?.job_id)&&safe(b?.deliverable_id)&&b.order_id===env.FINISHED_UNBOXING_PILOT_ORDER_ID&&b.job_id===env.FINISHED_UNBOXING_PILOT_JOB_ID&&b.deliverable_id===env.FINISHED_UNBOXING_PILOT_DELIVERABLE_ID;
export async function paidIntent(env,session){
 if(!checkoutEnabled(env)||!/^cs_test_[A-Za-z0-9_]{1,210}$/.test(session||""))return null;
 const rows=(await env.DB.prepare(`SELECT i.intent_id,i.brief_json,i.audience,i.niches_json,i.goal,i.source,o.order_id,o.customer_id,o.brand_id,j.job_id,j.deliverable_id,j.status,j.intake_status
  FROM shopping_intents i JOIN orders o ON o.order_id=i.order_id AND o.checkout_session_id=i.checkout_session_id AND o.product_key=i.selected_product_key
  JOIN job_context j ON j.order_id=o.order_id AND j.product_key=o.product_key
  WHERE i.checkout_session_id=? AND i.selected_product_key=? AND i.source='finished_unboxing_payment_first' AND i.consumed_at IS NOT NULL AND i.active=1 AND j.job_role='primary' LIMIT 2`).bind(session,KEY).all()).results||[];
 if(rows.length!==1||!await paidProof(env,rows[0]))return null;
 return rows[0];
}
const page=(body)=>`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Make You Stop — Finished Unboxing Reel</title><style>body{background:#f7f3e9;color:#171717;font:16px system-ui;margin:0}main{max-width:620px;margin:40px auto;padding:24px}label{display:block;font-weight:600;margin:18px 0 5px}input,textarea,select{font:inherit;box-sizing:border-box;width:100%;padding:12px;border:1px solid #b5b3aa;border-radius:8px;background:white}button{margin-top:24px;background:#151515;color:white;padding:14px 24px;border:0;border-radius:8px;font:inherit}small{color:#555}</style></head><body><main><small>MAKE YOU STOP · SANDBOX</small>${body}</main></body></html>`;
export async function intakePage(request,env,session){
 const row=await paidIntent(env,session);
 if(!row)return html(page("<h1>Order not ready</h1><p>We are confirming your Sandbox purchase. Please return to your checkout confirmation. Do not pay again.</p>"),409);
 if(row.status!=="awaiting_intake"||row.intake_status!=="pending")return html(page("<h1>Your order is underway</h1><p>We already have your brief and materials. No further payment is required.</p>"));
 return html(page(`<h1>Personalise your Finished Unboxing Reel</h1><p>Tell us what to reveal. You will upload your own photos or video clips next.</p><form method="POST" action="/finished-unboxing-intake"><input type="hidden" name="session_id" value="${escape(session)}"><label for="brand">Brand or creator name</label><input id="brand" name="brand" maxlength="100" required><label for="product">What are we unboxing?</label><input id="product" name="product" maxlength="200" required><label for="audience">Audience</label><input id="audience" name="audience" maxlength="200" required><label for="niche">Industry / niche</label><input id="niche" name="niche" maxlength="80" required><label for="platform">Platform</label><select id="platform" name="platform"><option>TikTok</option><option>Instagram Reels</option><option>Facebook Reels</option></select><label for="message">What should the viewer notice?</label><textarea id="message" name="message" maxlength="1000" required></textarea><label for="cta">Call to action</label><input id="cta" name="cta" maxlength="200"><label><input style="width:auto" type="checkbox" name="rights" value="yes" required> I have permission to use the photos and clips I will upload.</label><button>Continue to private uploads</button></form>`));
}
export async function submitBrief(request,env,createUploadSession){
 if(!checkoutEnabled(env)||new URL(request.url).hostname!==host)return html(page("<h1>Sandbox checkout not available</h1>"),503);
 if(request.headers.get("Origin")&&request.headers.get("Origin")!==new URL(request.url).origin)return html(page("<h1>Invalid submission origin</h1>"),403);
 let form;try{form=await request.formData()}catch{return html(page("<h1>Invalid form</h1>"),400)}
 const session=form.get("session_id");
 const row=await paidIntent(env,session);
 if(!row||row.status!=="awaiting_intake"||row.intake_status!=="pending"||!row.customer_id||!row.brand_id)return html(page("<h1>Order not eligible for upload</h1><p>Contact support before making another payment.</p>"),409);
 const val=(name,len)=>typeof form.get(name)==="string"?form.get(name).trim().slice(0,len):"";
 const brand=val("brand",100),product=val("product",200),audience=val("audience",200),niche=val("niche",80),platform=val("platform",40),message=val("message",1000),cta=val("cta",200);
 if(![brand,product,audience,niche,message].every(Boolean)||!["TikTok","Instagram Reels","Facebook Reels"].includes(platform)||form.get("rights")!=="yes")return html(page("<h1>Complete all required brief fields and upload permission.</h1>"),400);
 const brief={brand_name:brand,promotion_subject:product,brand_summary:brand,key_message:message,audience_detail:audience,platforms:[platform],cta,asset_status:"supplied_assets",asset_reuse_permission:"current_order_only",upload_rights_confirmed:true};
 // Single immutable brief per paid intent. No replacement after upload starts.
 const saved=await env.DB.prepare(`UPDATE shopping_intents SET brief_json=?,audience='creator',niches_json=?,goal=?
 WHERE intent_id=? AND order_id=? AND checkout_session_id=? AND selected_product_key=? AND source='finished_unboxing_payment_first'
 AND json_extract(brief_json,'$.upload_rights_confirmed') IS NULL
 AND EXISTS(SELECT 1 FROM job_context WHERE job_id=? AND order_id=? AND status='awaiting_intake' AND intake_status='pending')`).bind(JSON.stringify(brief),JSON.stringify([niche]),cta||message.slice(0,160),row.intent_id,row.order_id,session,KEY,row.job_id,row.order_id).run();
 if(Number(saved.meta?.changes||0)!==1){
   const current=await env.DB.prepare("SELECT brief_json FROM shopping_intents WHERE intent_id=?").bind(row.intent_id).first();
   if(current?.brief_json!==JSON.stringify(brief))return html(page("<h1>Your brief is already saved</h1><p>Contact support if changes are needed.</p>"),409);
 }
 const response=await createUploadSession(new Request("https://internal.invalid/api/upload-sessions",{method:"POST",headers:{"Authorization":"Bearer "+env.UPLOAD_SECRET,"Content-Type":"application/json"},body:JSON.stringify({order_id:row.order_id,job_id:row.job_id,max_files:20,ttl_hours:48})}),env);
 const result=await response.json().catch(()=>null);
 if(!response.ok||typeof result?.upload_url!=="string"||!result.upload_url.startsWith("https://"+host+"/customer-upload/"))return html(page("<h1>Your brief is saved</h1><p>If you have not received your private upload link, contact support. Do not pay again.</p>"),409);
 return new Response(null,{status:303,headers:{Location:result.upload_url,"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
}
export async function ensureReleaseTable(env){
 await env.DB.prepare("CREATE TABLE IF NOT EXISTS finished_unboxing_releases(job_id TEXT PRIMARY KEY,order_id TEXT NOT NULL,deliverable_id TEXT NOT NULL,reviewed_json TEXT NOT NULL,expires_at TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT(datetime('now')))").run();
}
export async function released(env,b,{completed=false}={}){
 if(!enrolled(env,b))return null;
 const row=await env.DB.prepare("SELECT reviewed_json,expires_at FROM finished_unboxing_releases WHERE job_id=? AND order_id=? AND deliverable_id=?").bind(b.job_id,b.order_id,b.deliverable_id).first();
 if(!row)return null;
 let c;try{c=JSON.parse(row.reviewed_json)}catch{return null}
 if(!Array.isArray(c.supplied_assets)||!c.supplied_assets.length||c.order_id!==b.order_id||c.job_id!==b.job_id)return null;
 if(completed)return {...c,supplied_assets:[],asset_manifest:c.asset_manifest.map(({url,...m})=>m)};
 if(!Number.isFinite(Date.parse(row.expires_at))||Date.parse(row.expires_at)<=Date.now()+60000)return null;
 const review=await env.DB.prepare("SELECT asset_snapshot_json FROM upload_material_reviews WHERE order_id=? AND job_id=?").bind(b.order_id,b.job_id).first();
 let snap;try{snap=JSON.parse(review.asset_snapshot_json)}catch{return null}
 if(!Array.isArray(snap)||snap.length!==c.supplied_assets.length)return null;
 for(const a of snap){
  const file=await env.BUCKET.head(a.r2_key);
  if(!file||file.etag!==a.etag||file.size!==a.size_bytes||file.httpMetadata?.contentType!==a.mime_type||!c.supplied_assets.some(s=>s.id===a.asset_id))return null;
 }
 return c;
}
export async function releaseReviewed(request,env,reviewedAssetContext,ensureDispatchTracking){
 if(!enabled(env)||!authed(request,env)||new URL(request.url).hostname!==host)return json({success:false,error:"Not authorised"},403);
 let b;try{b=await request.json()}catch{return json({success:false,error:"Invalid JSON"},400)}
 if(b.test_mode!==true||b.review_confirmed!==true||!enrolled(env,b))return json({success:false,error:"Exact approved Sandbox pilot required"},409);
 const proof=await paidProof(env,b);
 if(!proof||proof.status!=="awaiting_intake"||proof.intake_status!=="pending")return json({success:false,error:"Paid pending pilot required"},409);
 const intent=await env.DB.prepare("SELECT brief_json,niches_json FROM shopping_intents WHERE order_id=? AND selected_product_key=? AND source='finished_unboxing_payment_first' AND consumed_at IS NOT NULL").bind(b.order_id,KEY).first();
 let brief;try{brief=JSON.parse(intent.brief_json)}catch{return json({success:false,error:"Intake not ready"},409)}
 if(brief.asset_status!=="supplied_assets"||brief.upload_rights_confirmed!==true||!brief.promotion_subject||!brief.key_message)return json({success:false,error:"Verified customer brief required"},409);
 const response=await reviewedAssetContext(new Request(request.url,{method:"POST",headers:{"Authorization":"Bearer "+env.UPLOAD_SECRET,"Content-Type":"application/json"},body:JSON.stringify({order_id:b.order_id,job_id:b.job_id,test_mode:true})}),env);
 if(!response.ok)return response;
 const c=await response.json();
 if(c.success!==true||c.test_mode!==true||c.order_id!==b.order_id||c.job_id!==b.job_id||!Array.isArray(c.supplied_assets)||!c.supplied_assets.length||c.supplied_assets.some(a=>a.verification_status!=="verified"||a.availability_status!=="available"||a.asset_role!=="customer_supplied"||!["image/jpeg","image/png","image/webp","video/mp4","video/quicktime"].includes(a.mime_type)||!Array.isArray(a.permitted_use)||!(a.mime_type.startsWith("video/")?a.permitted_use.includes("supplied_video"):a.permitted_use.includes("supplied_asset"))||a.order_id!==b.order_id||a.job_id!==b.job_id||a.customer_id!==c.customer_context.customer_id||a.brand_id!==c.customer_context.brand_id||!a.url?.startsWith("https://"+host+"/render-asset/")))return json({success:false,error:"Verified current-order photo/video asset contract required"},409);
 await ensureReleaseTable(env);await ensureDispatchTracking(env);
 const sub="finished_unboxing_"+b.job_id;
 const exact="EXISTS(SELECT 1 FROM finished_unboxing_releases WHERE job_id=? AND order_id=? AND deliverable_id=?)";
 const ids=[b.job_id,b.order_id,b.deliverable_id];
 // Atomic release only after explicit material review, paid proof and exact pilot.
 const q=await env.DB.batch([
  env.DB.prepare("INSERT OR IGNORE INTO finished_unboxing_releases(job_id,order_id,deliverable_id,reviewed_json,expires_at) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM job_context WHERE job_id=? AND order_id=? AND deliverable_id=? AND product_key=? AND status='awaiting_intake' AND intake_status='pending')").bind(...ids,JSON.stringify(c),c.expires_at,...ids,KEY),
  env.DB.prepare("INSERT OR IGNORE INTO intake_submissions(submission_id,token_hash,order_id,job_id,payload_json) SELECT ?,'storefront',?,?,? WHERE "+exact).bind(sub,b.order_id,b.job_id,JSON.stringify({source:"finished_unboxing_payment_first",brief,product_key:KEY}),...ids),
  env.DB.prepare("UPDATE job_context SET status='production_ready',intake_status='complete',updated_at=datetime('now') WHERE job_id=? AND order_id=? AND deliverable_id=? AND product_key=? AND status='awaiting_intake' AND intake_status='pending' AND "+exact).bind(...ids,KEY,...ids),
  env.DB.prepare("INSERT OR IGNORE INTO production_dispatch_work(job_id,order_id) SELECT job_id,order_id FROM job_context WHERE job_id=? AND order_id=? AND deliverable_id=? AND product_key=? AND status='production_ready' AND intake_status='complete' AND "+exact).bind(...ids,KEY,...ids)
 ]);
 return json({success:Number(q[2]?.meta?.changes||0)===1,status:"production_ready",order_id:b.order_id,job_id:b.job_id,expires_at:c.expires_at});
}
