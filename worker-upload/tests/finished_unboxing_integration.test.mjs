import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import * as FR from "../src/finished_reel_pilot.mjs";
import {registerPaidCheckout} from "../src/checkout_registration.js";
import {createShoppingIntent,resolveProduct,expandOrder,startIntakeFromCheckout,ensureDispatchTracking,productionContext,claimProductionJob} from "../src/commerce_orchestration.js";
import {ensureCoreSchema} from "../src/core_schema.js";
import {videoReelView,NATIVE_OUTPUT_ADAPTERS} from "../src/native_output_adapters.js";
import {renderApprovedPresentation} from "../src/presentation_native.js";
import {PRESENTATION_TEMPLATES} from "../src/presentation_templates.js";
const base="https://make-you-stop-upload.make-you-stop.workers.dev";
function fixture(){
 const sql=new DatabaseSync(":memory:");
 const db={prepare(q){const stmt=()=>sql.prepare(q);const make=(args=[])=>({bind(...a){return make(a)},async first(){return stmt().get(...args)||null},async all(){return {results:stmt().all(...args)}},async run(){return {meta:{changes:Number(stmt().run(...args).changes)}}}});return make()},async batch(stmts){sql.exec("BEGIN");try{const out=[];for(const s of stmts)out.push(await s.run());sql.exec("COMMIT");return out}catch(e){sql.exec("ROLLBACK");throw e}}};
 const env={DB:db,UPLOAD_SECRET:"fixture",NATIVE_HOOK_SANDBOX_ENABLED:"true",FINISHED_UNBOXING_SANDBOX_ENABLED:"true",FINISHED_UNBOXING_CHECKOUT_ENABLED:"true",UPLOAD_INVITATION_TEST_ENABLED:"true",FINISHED_UNBOXING_SANDBOX_PAYMENT_LINK_URL:"https://buy.stripe.com/test_fixture",FINISHED_UNBOXING_SANDBOX_PAYMENT_LINK_ID:"plink_fixture"};
 return {sql,env};
}
const req=(path,body)=>new Request(base+path,{method:"POST",headers:{Authorization:"Bearer fixture","Content-Type":"application/json"},body:JSON.stringify(body)});
const payment=(id="cs_test_123")=>({product_key:FR.KEY,checkout_session:{id,payment_link:"plink_fixture",livemode:false,status:"complete",payment_status:"paid",currency:"usd",amount_total:3900,customer:"cus_test",customer_details:{email:"fixture@example.com",name:"Fixture customer"},line_items:{has_more:false,data:[{quantity:1,price:{id:FR.PRICE,product:FR.PRODUCT}}]}}});
test("distinct one-time Sandbox payment, same-price Video cannot masquerade",async()=>{
 const f=fixture();const b=payment();assert.equal(FR.exactPayment(b),true);
 for(const change of [b=>b.checkout_session.livemode=true,b=>b.checkout_session.line_items.data[0].quantity=2,b=>b.checkout_session.line_items.has_more=true,b=>b.checkout_session.line_items.data[0].price.id="other",b=>b.checkout_session.line_items.data[0].price.product="video_reel"]){
  const x=payment();change(x);assert.equal(FR.exactPayment(x),false);assert.equal((await registerPaidCheckout(req("/api/checkouts/register",x),f.env)).status,409);
 }
 const wrongLink=payment();wrongLink.checkout_session.payment_link="plink_wrong";assert.equal((await registerPaidCheckout(req("/api/checkouts/register",wrongLink),f.env)).status,409);
 const wrong=payment();wrong.product_key="video_reel";assert.equal((await registerPaidCheckout(req("/api/checkouts/register",wrong),f.env)).status,409);
 const disabled={...f.env,FINISHED_UNBOXING_CHECKOUT_ENABLED:"false"};assert.equal((await registerPaidCheckout(req("/api/checkouts/register",b),disabled)).status,409);
});
test("actual commerce registration, payment-first intent, unique job held, post-payment upload page",async()=>{
 const f=fixture();await ensureCoreSchema(f.env);
 const r=await createShoppingIntent(req("/api/shopping-intents",{product_key:FR.KEY}),f.env);assert.equal(r.status,200);const i=await r.json();assert.equal(i.checkout_url,"https://buy.stripe.com/test_fixture?client_reference_id="+i.intent_id);
 const b=payment();b.checkout_session.client_reference_id=i.intent_id;
 let result=await registerPaidCheckout(req("/api/checkouts/register",b),f.env);assert.equal(result.status,200,await result.clone().text());const reg=await result.json();
 assert.equal(reg.product_key,FR.KEY);
 const reread=await registerPaidCheckout(req("/api/checkouts/register",b),f.env);assert.equal(reread.status,200);
 const res=await resolveProduct(req("/api/products/resolve",{stripe_price_id:FR.PRICE,stripe_product_id:FR.PRODUCT}),f.env);assert.equal((await res.json()).product_key,FR.KEY);
 result=await expandOrder(req("/api/orders/"+reg.order_id+"/expand",{product_key:FR.KEY,checkout_session_id:b.checkout_session.id,checkout_session:b.checkout_session}),f.env,reg.order_id,null);
 const expanded=await result.json();assert.equal(result.status,200,JSON.stringify(expanded));assert.equal(expanded.jobs.length,1);assert.equal(expanded.jobs[0].status,"awaiting_intake");assert.equal(expanded.jobs[0].deliverable_type,FR.KEY);assert.equal(expanded.jobs[0].requested_lane,FR.LANE);
 const proof=await FR.paidProof(f.env,expanded.jobs[0]);assert.ok(proof);
 const page=await startIntakeFromCheckout(new Request(base+"/intake-start?session_id="+b.checkout_session.id),f.env,"https://tally.invalid");assert.match(await page.text(),/Personalise your Finished Unboxing Reel/);
 // Customer submits the actual brief only after the authenticated paid order exists.
 const form=new URLSearchParams({session_id:b.checkout_session.id,brand:"Demo brand",product:"Demo product",audience:"New customers",niche:"Beauty",platform:"TikTok",message:"Show the actual packaging",rights:"yes"});
 let calls=0;
 const page2=await FR.submitBrief(new Request(base+"/finished-unboxing-intake",{method:"POST",body:form}),f.env,async(r)=>{calls++;const p=await r.json();assert.equal(p.order_id,reg.order_id);assert.equal(p.job_id,expanded.jobs[0].job_id);return Response.json({upload_url:base+"/customer-upload/fixture"})});
 assert.equal(page2.status,303,await page2.clone().text());assert.equal(calls,1);
 assert.equal(f.sql.prepare("SELECT status FROM job_context").get().status,"awaiting_intake");
 const j=expanded.jobs[0], ids={order_id:reg.order_id,job_id:j.job_id,deliverable_id:j.deliverable_id};
 Object.assign(f.env,{FINISHED_UNBOXING_PILOT_ORDER_ID:ids.order_id,FINISHED_UNBOXING_PILOT_JOB_ID:ids.job_id,FINISHED_UNBOXING_PILOT_DELIVERABLE_ID:ids.deliverable_id});
 const expires_at=new Date(Date.now()+3600000).toISOString();
 const asset={id:"asset_fixture",asset_id:"asset_fixture",order_id:ids.order_id,job_id:ids.job_id,customer_id:reg.customer_id,brand_id:reg.brand_id,verification_status:"verified",availability_status:"available",asset_role:"customer_supplied",mime_type:"video/mp4",mimeType:"video/mp4",permitted_use:["supplied_video"],url:base+"/render-asset/fixture",expires_at};
 const snapshot=[{asset_id:asset.id,r2_key:"assets/"+ids.order_id+"/"+ids.job_id+"/file.mp4",mime_type:"video/mp4",etag:"fixture",size_bytes:100}];
 f.sql.exec("CREATE TABLE upload_material_reviews(order_id TEXT,job_id TEXT,asset_snapshot_json TEXT)");
 f.sql.prepare("INSERT INTO upload_material_reviews VALUES(?,?,?)").run(ids.order_id,ids.job_id,JSON.stringify(snapshot));
 f.env.BUCKET={async head(){return {size:100,etag:"fixture",httpMetadata:{contentType:"video/mp4"}}}};
 const reviewed=async()=>Response.json({success:true,test_mode:true,production_released:false,...ids,customer_context:{customer_id:reg.customer_id,brand_id:reg.brand_id},supplied_assets:[asset],asset_manifest:[asset],expires_at});
 const release=await FR.releaseReviewed(req("/api/finished-unboxing/release",{...ids,test_mode:true,review_confirmed:true}),f.env,reviewed,ensureDispatchTracking);
 assert.equal(release.status,200,await release.clone().text());
 assert.equal(f.sql.prepare("SELECT status FROM job_context").get().status,"production_ready");
 assert.equal(f.sql.prepare("SELECT COUNT(*) n FROM production_dispatch_work").get().n,1);
 const claim=await claimProductionJob(req("/api/jobs/"+ids.job_id+"/claim",{claim_id:"fixture_claim"}),f.env,ids.job_id);
 assert.equal(claim.status,200,await claim.clone().text());
 const ctx=await productionContext(new Request(base+"/api/jobs/"+ids.job_id+"/production-context",{headers:{Authorization:"Bearer fixture"}}),f.env,ids.job_id);
 assert.equal(ctx.status,200,await ctx.clone().text());const c=await ctx.json();assert.equal(c.execution_contract.product_key,FR.KEY);assert.equal(c.supplied_assets[0].id,asset.id);assert.notEqual(c.diagnostic_only,true);
 f.env.BUCKET={async head(){return {size:100,etag:"changed",httpMetadata:{contentType:"video/mp4"}}}};
 assert.equal(await FR.released(f.env,ids),null);
 
});
test("disabled new offer does not create a shopping intent",async()=>{
 const f=fixture();f.env.FINISHED_UNBOXING_CHECKOUT_ENABLED="false";assert.equal((await createShoppingIntent(req("/api/shopping-intents",{product_key:FR.KEY}),f.env)).status,503);
});
test("existing Video/Reel renderer unchanged, new branded native presentation uses private video path",()=>{
 const contract={creative_contract:{hook:"Can you see it?",concept:"Unbox the real product",core_message:"Reveal",visual_direction:"Actual customer footage",platform:"TikTok",duration_seconds:6,audio_choice:{resolved_mode:"no_audio",voice_source:"none",music_required:false},scenes:[{scene_number:1,duration_seconds:3,story_role:"Hook",story_beat:"Open",visual_direction:"Product",on_screen_text:"Wait..."},{scene_number:2,duration_seconds:3,story_role:"Reveal",story_beat:"Show item",visual_direction:"Actual footage"}]},finished_video:{audio_mode:"no_audio"}};
 const ctx={niche:"Beauty",platform:"TikTok",brief:"Show real product",audience:"Beauty audience"};const path="/native-media/"+"a".repeat(64)+"/0/";const media=[{kind:"video",label:"Finished reel",view_path:path+"view",download_path:path+"download"}];
 assert.equal(NATIVE_OUTPUT_ADAPTERS.video_reel,videoReelView);
 const view=NATIVE_OUTPUT_ADAPTERS[FR.KEY](contract,ctx,media);
 const html=renderApprovedPresentation({template_key:PRESENTATION_TEMPLATES[FR.KEY].template_key,native_view:view},base);assert.match(html,/Finished Unboxing Reel/);assert.match(html,/<video/);assert.match(html,/\/native-media\//);
});

test("checkout availability and URL validate exact Sandbox host, gate and payment-link configuration",async()=>{
 const f=fixture();
 for(const change of [{FINISHED_UNBOXING_SANDBOX_PAYMENT_LINK_URL:""},{FINISHED_UNBOXING_SANDBOX_PAYMENT_LINK_URL:"https://buy.stripe.com/liveABC"},{FINISHED_UNBOXING_SANDBOX_PAYMENT_LINK_URL:"https://buy.stripe.com/test_fixture?client_reference_id=wrong"},{FINISHED_UNBOXING_SANDBOX_PAYMENT_LINK_URL:"https://buy.stripe.com.evil.invalid/test_fixture"},{FINISHED_UNBOXING_SANDBOX_PAYMENT_LINK_ID:""},{FINISHED_UNBOXING_CHECKOUT_ENABLED:"false"}]){
  const env={...f.env,...change};
  assert.equal((await FR.checkoutAvailability(new Request(base+"/api/finished-unboxing/availability"),env).json()).available,false);
  assert.equal((await createShoppingIntent(req("/api/shop-intents",{product_key:FR.KEY}),env)).status,503);
 }
 assert.equal((await FR.checkoutAvailability(new Request("https://preview.invalid/api/finished-unboxing/availability"),f.env).json()).available,false);
 assert.equal((await FR.checkoutAvailability(new Request(base+"/api/finished-unboxing/availability"),f.env).json()).available,true);
 assert.equal(FR.checkoutUrl(f.env,"invalid"),null);
 assert.equal(f.sql.prepare("SELECT COUNT(*) count FROM shopping_intents").get().count,0);
});

test("existing private upload functions handle both photo and video and hold production",async()=>{
 const {createUploadSession,uploadPage,uploadFile,finishUpload,approveUploadedMaterials,reviewedAssetContext}=await import("../src/customer_uploads.js");
 const f=fixture();await ensureCoreSchema(f.env);
 const i=await (await createShoppingIntent(req("/api/shop-intents",{product_key:FR.KEY}),f.env)).json();
 const b=payment("cs_test_upload_probe");b.checkout_session.client_reference_id=i.intent_id;
 const reg=await (await registerPaidCheckout(req("/api/checkouts/register",b),f.env)).json();assert.ok(reg.success);
 const exp=await (await expandOrder(req("/api/orders/"+reg.order_id+"/expand",{product_key:FR.KEY,checkout_session_id:b.checkout_session.id,checkout_session:b.checkout_session}),f.env,reg.order_id,null)).json();
 const j=exp.jobs[0],ids={order_id:reg.order_id,job_id:j.job_id,deliverable_id:j.deliverable_id};
 const form=new URLSearchParams({session_id:b.checkout_session.id,brand:"Fixture brand",product:"Fixture product",audience:"Creators",niche:"Beauty",platform:"TikTok",message:"Show the actual supplied materials",rights:"yes"});
 const response=await FR.submitBrief(new Request(base+"/finished-unboxing-intake",{method:"POST",body:form}),f.env,createUploadSession);
 assert.equal(response.status,303,await response.clone().text());
 const token=response.headers.get("location").split("/").pop();
 const page=await uploadPage(f.env,token);assert.equal(page.status,200);assert.match(await page.text(),/Upload your creative files/);
 const objects=new Map();
 f.env.BUCKET={async put(key,stream,opts){const data=await new Response(stream).arrayBuffer();objects.set(key,{size:data.byteLength,etag:"fixture_"+objects.size,httpMetadata:opts.httpMetadata})},async head(key){return objects.get(key)}};
 const body=Uint8Array.from([1,2,3,4,5,6,7,8]); // storage-only fixture; no claim of decoded image/video validity
 const upload=(type,name,t=token)=>uploadFile(new Request(base+"/customer-upload/"+t+"/file",{method:"POST",headers:{"Content-Type":type,"X-File-Size":String(body.length),"X-File-Name":name},body}),f.env,t);
 assert.equal((await upload("application/pdf","not-allowed.pdf")).status,400);
 assert.equal((await upload("image/png","fixture.png","x".repeat(43))).status,404);
 const files=[];for(const [m,n] of [["image/png","fixture.png"],["video/mp4","fixture.mp4"]]){const r=await upload(m,n);assert.equal(r.status,200,await r.clone().text());files.push((await r.json()).asset_id)}
 const done=await finishUpload(new Request(base+"/customer-upload/"+token+"/finish",{method:"POST"}),f.env,token);
 assert.equal(done.status,200);assert.deepEqual(await done.json(),{success:true,status:"awaiting_verification",asset_count:2,production_released:false});
 assert.equal((await upload("image/png","extra.png")).status,404);
 assert.equal(f.sql.prepare("SELECT status FROM job_context").get().status,"awaiting_intake");
 assert.equal(objects.size,2);assert.ok([...objects.keys()].every(k=>k.startsWith("assets/"+ids.order_id+"/"+ids.job_id+"/")));
 const review=await approveUploadedMaterials(req("/api/uploads/review",{...ids,test_mode:true,review_confirmed:true,review_notes:"Storage-only fixture",asset_ids:files}),f.env);
 assert.equal(review.status,200,await review.clone().text());
 assert.equal((await review.json()).production_released,false);
 f.sql.exec("CREATE TABLE render_asset_tokens(token_hash TEXT PRIMARY KEY,asset_id TEXT,order_id TEXT,job_id TEXT,r2_key TEXT,mime_type TEXT,size_bytes INTEGER,display_name TEXT,active INTEGER,created_at TEXT,expires_at TEXT)");
 Object.assign(f.env,{FINISHED_UNBOXING_PILOT_ORDER_ID:ids.order_id,FINISHED_UNBOXING_PILOT_JOB_ID:ids.job_id,FINISHED_UNBOXING_PILOT_DELIVERABLE_ID:ids.deliverable_id});
 const release=await FR.releaseReviewed(req("/api/finished-unboxing/release",{...ids,test_mode:true,review_confirmed:true}),f.env,reviewedAssetContext,ensureDispatchTracking);
 assert.equal(release.status,200,await release.clone().text());
 const verified=await FR.released(f.env,ids);assert.equal(verified.supplied_assets.length,2);
 assert.ok(verified.supplied_assets.some(a=>a.mime_type==="image/png"&&a.permitted_use.includes("supplied_asset")));
 assert.ok(verified.supplied_assets.some(a=>a.mime_type==="video/mp4"&&a.permitted_use.includes("supplied_video")));
});
