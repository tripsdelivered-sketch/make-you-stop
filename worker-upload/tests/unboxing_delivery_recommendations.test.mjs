import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {buildDeliveryEmail, followTrackedLink} from "../src/delivery_experience.js";
import {ensureCoreSchema} from "../src/core_schema.js";
const origin="https://make-you-stop-upload.make-you-stop.workers.dev";
async function fixture(key,{ready=false,livemode=0,active=true}={}){
 const sql=new DatabaseSync(":memory:");
 const db={prepare(q){const make=(a=[])=>({bind(...b){return make(b)},async first(){return sql.prepare(q).get(...a)||null},async all(){return {results:sql.prepare(q).all(...a)}},async run(){return {meta:{changes:Number(sql.prepare(q).run(...a).changes)}}}});return make()},async batch(stmts){sql.exec("BEGIN");try{const result=[];for(const s of stmts)result.push(await s.run());sql.exec("COMMIT");return result}catch(e){sql.exec("ROLLBACK");throw e}}};
 const env={DB:db,UPLOAD_SECRET:"fixture",NATIVE_HOOK_SANDBOX_ENABLED:"true",FINISHED_UNBOXING_SANDBOX_ENABLED:active?"true":"false",FINISHED_UNBOXING_CHECKOUT_ENABLED:"true",UPLOAD_INVITATION_TEST_ENABLED:"true",FINISHED_UNBOXING_STOREFRONT_READY:ready?"true":"false",FINISHED_UNBOXING_SANDBOX_PAYMENT_LINK_URL:"https://buy.stripe.com/test_fixture",FINISHED_UNBOXING_SANDBOX_PAYMENT_LINK_ID:"plink_fixture"};
 await ensureCoreSchema(env);
 sql.exec("CREATE TABLE job_context(job_id TEXT PRIMARY KEY,order_id TEXT,product_key TEXT,deliverable_type TEXT,job_role TEXT,counts_toward_expected INTEGER); CREATE TABLE checkout_payment_records(order_id TEXT,checkout_session_id TEXT,livemode INTEGER,payment_status TEXT,amount_total INTEGER,currency TEXT); CREATE TABLE download_tokens(token_hash TEXT PRIMARY KEY,order_id TEXT,r2_key TEXT,display_name TEXT,mime_type TEXT,active INTEGER,created_at TEXT,expires_at TEXT);");
 const session=livemode?"cs_live_fixture":"cs_test_fixture";
 sql.prepare("INSERT INTO orders(order_id,product_key,expected_deliverables,stripe_checkout_session_id,payment_status) VALUES(?,?,1,?,'paid')").run("ord_fixture",key,session);
 sql.prepare("INSERT INTO job_context VALUES(?,?,?,?,'primary',1)").run("job_fixture","ord_fixture",key,key);
 sql.prepare("INSERT INTO checkout_payment_records VALUES(?,?,?,'paid',1900,'usd')").run("ord_fixture",session,livemode);
 const formats={video_reel:["videos","mp4","video/mp4"],unboxing_finished_reel:["videos","mp4","video/mp4"],guide_ebook:["guides","pdf","application/pdf"],image_words:["images","png","image/png"]};
 const file=formats[key];
 if(file){
  const [kind,ext,mime]=file,r2=kind+"/ord_fixture/job_fixture/del_fixture."+ext;
  if(key==="image_words"){
   sql.exec("CREATE TABLE deliverable_components(component_id TEXT,deliverable_id TEXT,order_id TEXT,job_id TEXT,status TEXT,r2_key TEXT,mime_type TEXT);");
   sql.prepare("INSERT INTO deliverable_components VALUES('cmp_fixture','del_fixture','ord_fixture','job_fixture','completed',?,?)").run(r2,mime);
  }
  const c=key==="image_words"?JSON.stringify({images:[{component_id:"cmp_fixture",r2_key:r2,mime_type:mime}],image_count:1}):"{}";
  sql.prepare("INSERT INTO deliverables(deliverable_id,order_id,job_id,deliverable_type,status,r2_key,mime_type,content_json) VALUES('del_fixture','ord_fixture','job_fixture',?,'completed',?,?,?)").run(key,r2,mime,c);
  env.BUCKET={async head(k){return k===r2?{size:100,httpMetadata:{contentType:mime}}:null;}};
 }
 const req=new Request(origin+"/api/delivery-email/build",{method:"POST",headers:{Authorization:"Bearer fixture","Content-Type":"application/json"},body:JSON.stringify({order_id:"ord_fixture",job_id:"job_fixture",product_key:key,delivery_url:origin+"/native-presentation/"+"a".repeat(64),return_url:"https://makeyoustop.com/#shop"})});
 return {sql,env,req};
}
const rowOf=(f,type)=>f.sql.prepare("SELECT * FROM tracked_links WHERE link_type=?").get(type);
async function build(f){const response=await buildDeliveryEmail(f.req,f.env);assert.equal(response.status,200,await response.clone().text());return response.json();}
test("Finished Reel email uses tracked recommendations and private MP4 while keeping brand template",async()=>{
 const f=await fixture("unboxing_finished_reel"),r=await build(f);
 assert.match(r.subject,/Finished Unboxing Reel/i);
 assert.match(r.html,/Find your next hook/);assert.match(r.text,/Find your next hook/);
 assert.match(r.html,/Download finished Unboxing Reel/);assert.match(r.html,/@media\(max-width:480px\)/);
 assert.equal(rowOf(f,"creative_recommendation").destination_url,"https://makeyoustop.com/?creative=hooks#creativeProductPage");
 assert.equal(rowOf(f,"brand_ugc_interest").destination_url,"https://makeyoustop.com/#brand-path");
 assert.equal(rowOf(f,"upgrade").destination_url,"https://makeyoustop.com/#shop");
 assert.doesNotMatch(r.html,/ord_fixture|job_fixture|videos\/ord_fixture|render-asset/);
 const match=r.html.match(/href="([^"]+)"><strong>Find your next hook/);
 assert.ok(match);const url=new URL(match[1]);assert.match(url.pathname,/^\/go\/[A-Za-z0-9_-]{43}$/);
 const response=await followTrackedLink(new Request(url),f.env,url.pathname.split("/").at(-1));
 assert.equal(response.status,302);assert.equal(response.headers.get("location"),rowOf(f,"creative_recommendation").destination_url);
 assert.equal(rowOf(f,"creative_recommendation").click_count,1);
 assert.notEqual(rowOf(f,"creative_recommendation").token_hash,rowOf(f,"upgrade").token_hash);
});
test("Visual Plan offers the separate US$39 reel only to paid Sandbox customers when storefront and checkout are enabled",async()=>{
 const f=await fixture("unboxing_product_reveal",{ready:true}),r=await build(f);
 assert.match(r.html,/Turn your plan into a Finished Unboxing Reel/);assert.match(r.text,/Turn your plan into a Finished Unboxing Reel/);
 assert.equal(rowOf(f,"creative_recommendation").destination_url,"https://makeyoustop.com/?finished_unboxing_sandbox=1#quickShopGrid");
 assert.equal(rowOf(f,"creative_recommendation").order_id,"ord_fixture");
 assert.equal(rowOf(f,"creative_recommendation").job_id,"job_fixture");
 assert.doesNotMatch(r.html,/Download finished Unboxing Reel/);
});
test("No unfinished or Sandbox-only reel marketed to live orders or when gates are closed",async()=>{
 for(const options of [{ready:false},{ready:true,livemode:1},{ready:true,active:false}]){
  const f=await fixture("unboxing_product_reveal",options),r=await build(f);
  assert.doesNotMatch(r.html,/Turn your plan into a Finished Unboxing Reel/);
  assert.match(r.html,/Find your next hook/);
  assert.equal(rowOf(f,"creative_recommendation").destination_url,"https://makeyoustop.com/?creative=hooks#creativeProductPage");
 }
});
test("The seven protected lanes keep the existing generic recommendation and no new tracking types",async()=>{
 for(const key of ["hooks","image_words","what_to_say_guide","storyboard","storyboard_showcase","video_reel","guide_ebook"]){
  const f=await fixture(key),r=await build(f);
  assert.match(r.html,/Create something new/);
  assert.doesNotMatch(r.html,/Find your next hook|Turn your plan into a Finished Unboxing Reel/);
  assert.equal(rowOf(f,"creative_recommendation"),undefined);assert.equal(rowOf(f,"brand_ugc_interest"),undefined);
  assert.match(r.html,/href="https:\/\/makeyoustop.com\/#brand-path"/);
 }
});
