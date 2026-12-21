import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
// Execute real registration SQL against SQLite; substitute only the canonical brief
// lookup with a fixture, leaving the actual paid-row, media and output validators.
const file=new URL('../src/presentation_completion.js',import.meta.url);
let source=readFileSync(file,'utf8').replace('import { productionContext } from "./commerce_orchestration.js";','const productionContext=async(_request,env)=>Response.json({execution_contract:env.fixtureContext});');
source=source.replace(/from "(\.\/[^"]+)"/g,(_,p)=>'from '+JSON.stringify(new URL(p,file).href));
const {registerPresentationCompletion}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const {classifyNativeDelivery}=await import('../src/native_sandbox_delivery.js');
const url='https://make-you-stop-upload.make-you-stop.workers.dev';
const prices={what_to_say_guide:900,storyboard:1200,unboxing_product_reveal:1900,storyboard_showcase:2200,guide_ebook:2900};
const schema=`
CREATE TABLE job_context(job_id TEXT PRIMARY KEY,order_id TEXT,deliverable_id TEXT,product_key TEXT,deliverable_type TEXT,delivery_order INTEGER,parent_job_id TEXT,status TEXT,intake_status TEXT,job_role TEXT,counts_toward_expected INTEGER,production_claim_id TEXT,updated_at TEXT);
CREATE TABLE orders(order_id TEXT PRIMARY KEY,customer_id TEXT,checkout_session_id TEXT,stripe_checkout_session_id TEXT,product_key TEXT,expected_deliverables INTEGER,payment_status TEXT,delivery_email_sent_at TEXT,completed_deliverables INTEGER,status TEXT,updated_at TEXT);
CREATE TABLE checkout_payment_records(order_id TEXT,customer_id TEXT,checkout_session_id TEXT,payment_status TEXT,livemode INTEGER,currency TEXT,amount_total INTEGER);
CREATE TABLE production_execution_permits(job_id TEXT PRIMARY KEY,order_id TEXT,deliverable_id TEXT,product_key TEXT,dispatch_attempt_id TEXT);
CREATE TABLE production_dispatch_attempts(attempt_id TEXT,job_id TEXT,order_id TEXT,claim_id TEXT,submitted_at TEXT,stage TEXT);
CREATE TABLE shopping_intents(order_id TEXT,checkout_session_id TEXT,selected_product_key TEXT,consumed_at TEXT);
CREATE TABLE intake_submissions(order_id TEXT,job_id TEXT,token_hash TEXT);
CREATE TABLE deliverables(deliverable_id TEXT PRIMARY KEY,order_id TEXT,job_id TEXT,parent_job_id TEXT,deliverable_type TEXT,status TEXT,file_url TEXT,display_name TEXT,delivery_order INTEGER,content_text TEXT,content_json TEXT,r2_key TEXT,mime_type TEXT,created_at TEXT,completed_at TEXT);
CREATE TABLE deliverable_components(component_id TEXT,order_id TEXT,job_id TEXT,deliverable_id TEXT,component_type TEXT,status TEXT,r2_key TEXT,mime_type TEXT,content_json TEXT);
CREATE TABLE delivery_events(order_id TEXT,job_id TEXT,event_type TEXT);
CREATE TABLE native_sandbox_send_reservations(job_id TEXT);
`;
const direction={direction_name:'Direction',hook:'Opening',emotional_angle:'Angle',payoff:'Payoff',cta_direction:'Follow',five_stage_flow:Array.from({length:5},()=>({story_beat:'Beat',shot_visual_direction:'Shot',filming_guidance:'Film'})),filming_notes:['Film']};
const guide={title:'Guide',introduction:'Intro',sections:[{heading:'Chapter',purpose:'Purpose',teaching_points:['Teach'],practical_examples:['Example'],actions:['Action']}],checklists:[{title:'List',items:['Check']}],callouts:[],conclusion:'Conclusion',guide_markdown:'Guide content',knowledge_protection:{internal_system_details_excluded:true},current_information_status:{requires_current_verification:false,source_placeholders:[]}};
const content={
 what_to_say_guide:{title:'Say',what_to_say:'Say this',opening:'Opening',objective:'Objective',audience:'Audience',key_points:['Point'],show_or_do:['Show'],timing_pacing:'Pacing',direct_to_camera_moments:['Camera'],delivery_guidance:['Delivery'],natural_voice_guidance:['Natural']},
 storyboard:{directions:[direction,direction]},
 unboxing_product_reveal:{hook:'Hook',concept:'Concept',core_message:'Message',visual_direction:'Visual',duration_seconds:3,on_screen_text:['Text'],scenes:Array.from({length:3},(_,i)=>({scene_number:i+1,duration_seconds:1,story_role:'Role',story_beat:'Beat',visual_direction:'Visual',product_or_subject_focus:'Focus',visual_intent:'Intent',transition:'Transition',transition_logic:'Logic',retention_purpose:'Purpose'}))},
 storyboard_showcase:{directions:[direction,direction],selected_direction_index:1,selection_reason:'Reason',showcase:{showcase_frames:Array.from({length:3},(_,i)=>({frame_number:i+1,visual_description:'Visual',subject_action:'Action',camera_shot_direction:'Shot',framing:'Frame',filming_guidance:'Film'})),camera_shot_guide:['Camera'],phone_filming_tips:['Phone']}},
 guide_ebook:guide
};
function fixture(key){
 const db=new DatabaseSync(':memory:');db.exec(schema);
 db.prepare("INSERT INTO job_context VALUES ('job','ord','del',?,?,1,NULL,'production_claimed','complete','primary',1,'claim',NULL)").run(key,key);
 db.prepare("INSERT INTO orders VALUES ('ord','cust','cs_test_fixture','cs_test_fixture',?,1,'paid',NULL,0,'in_progress',NULL)").run(key);
 db.prepare("INSERT INTO checkout_payment_records VALUES ('ord','cust','cs_test_fixture','paid',0,'usd',?)").run(prices[key]??1900);
 db.prepare("INSERT INTO production_execution_permits VALUES ('job','ord','del',?,'attempt')").run(key);
 db.exec("INSERT INTO production_dispatch_attempts VALUES ('attempt','job','ord','claim','now','acknowledged'); INSERT INTO intake_submissions VALUES ('ord','job','storefront')");
 db.prepare("INSERT INTO shopping_intents VALUES ('ord','cs_test_fixture',?,'now')").run(key);
 const files=new Map();
 const D1={prepare(sql){const s=db.prepare(sql);const bound=(args=[])=>({bind:(...a)=>bound(a),first:async()=>s.get(...args)??null,all:async()=>({results:s.all(...args)}),run:async()=>({meta:{changes:Number(s.run(...args).changes)}})});return bound()},async batch(stmts){db.exec('BEGIN');try{const results=[];for(const s of stmts)results.push(await s.run());db.exec('COMMIT');return results}catch(e){db.exec('ROLLBACK');throw e}}};
 const env={DB:D1,UPLOAD_SECRET:'fixture',NATIVE_HOOK_SANDBOX_ENABLED:'true',BUCKET:{head:async key=>files.get(key)??null},fixtureContext:{order_id:'ord',job_id:'job',deliverable_id:'del',product_key:key,brief:'Brief',niche:'Beauty',platform:'TikTok'}};
 const payload={test_mode:true,order_id:'ord',job_id:'job',deliverable_id:'del',delivery_order:1,parent_job_id:'',product_key:key,deliverable_type:key,display_name:'Title',readable_content:'Readable',structured_content:structuredClone(content[key]??{})};
 const req=(body=payload,secret='fixture',path='/api/native-delivery/register-completion')=>new Request(url+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+secret},body:JSON.stringify(body)});
 return {db,files,env,payload,req,run:async(body=payload,secret='fixture')=>registerPresentationCompletion(req(body,secret),env),count:()=>db.prepare('SELECT count(*) AS n FROM deliverables').get().n,status:()=>db.prepare('SELECT status FROM job_context').get().status};
}
for(const key of ['what_to_say_guide','storyboard','unboxing_product_reveal']){
 const f=fixture(key);assert.equal((await f.run()).status,200,key);assert.equal(f.count(),1);assert.equal(f.status(),'complete');assert.equal(f.db.prepare('SELECT completed_deliverables FROM orders').get().completed_deliverables,1);
 const cls=await classifyNativeDelivery(f.req(f.payload,'fixture','/api/native-delivery/classify'),f.env);
 assert.equal(cls.status,200);assert.equal((await cls.json()).native_delivery_allowed,true);
 assert.equal((await (await f.run()).json()).registration,'already_complete');
 assert.equal((await f.run({...f.payload,structured_content:{...f.payload.structured_content,extra:'changed'}})).status,409);assert.equal(f.count(),1);
}
for(const sql of ["DELETE FROM production_execution_permits","UPDATE checkout_payment_records SET amount_total=1","UPDATE checkout_payment_records SET livemode=1","UPDATE job_context SET status='awaiting_intake'","UPDATE shopping_intents SET consumed_at=NULL","INSERT INTO native_sandbox_send_reservations VALUES ('job')"]){
 const f=fixture('what_to_say_guide');f.db.exec(sql);assert.notEqual((await f.run()).status,200,sql);assert.equal(f.count(),0);
}
{const f=fixture('what_to_say_guide');assert.equal((await f.run(f.payload,'wrong')).status,401);assert.equal((await f.run({...f.payload,test_mode:false})).status,400);assert.equal((await f.run({...f.payload,structured_content:{title:'Incomplete'}})).status,422);assert.equal(f.count(),0);}
for(const key of ['hooks','image_words','video_reel']){const f=fixture(key);assert.equal((await (await f.run()).json()).registration,'existing_completion_path');assert.equal(f.count(),0);}
{const f=fixture('storyboard_showcase');assert.equal((await f.run()).status,422);assert.equal(f.count(),0);
 for(let i=1;i<=3;i++){const key='showcases/ord/job/showcase-frame-'+i+'.png';f.db.prepare("INSERT INTO deliverable_components VALUES (?,'ord','job','del','showcase_frame','completed',?,'image/png',?)").run('del_showcase_frame_'+i,key,JSON.stringify({frame_number:i}));f.files.set(key,{size:20,httpMetadata:{contentType:'image/png'}})}
 f.db.exec("UPDATE deliverable_components SET component_id='wrong' WHERE component_id='del_showcase_frame_1'");
 assert.equal((await f.run()).status,422);assert.equal(f.count(),0);
 f.db.exec("UPDATE deliverable_components SET component_id='del_showcase_frame_1' WHERE component_id='wrong'");
 const four=structuredClone(f.payload);four.structured_content.showcase.showcase_frames.push({...four.structured_content.showcase.showcase_frames[2],frame_number:4});
 assert.equal((await f.run(four)).status,422);assert.equal(f.count(),0);
 assert.equal((await f.run()).status,200);assert.equal(f.status(),'complete');}
{const f=fixture('guide_ebook');assert.equal((await f.run()).status,422);assert.equal(f.count(),0);
 f.db.prepare("INSERT INTO deliverables(deliverable_id,order_id,job_id,deliverable_type,status,delivery_order,content_json,r2_key,mime_type) VALUES ('del','ord','job','guide_ebook','completed',1,?,'guides/ord/job/del.pdf','application/pdf')").run(JSON.stringify(guide));
 assert.equal((await f.run()).status,422);assert.equal(f.status(),'production_claimed');
 f.files.set('guides/ord/job/del.pdf',{size:20,httpMetadata:{contentType:'application/pdf'}});
 assert.equal((await f.run()).status,200);assert.equal(f.status(),'complete');assert.equal(f.count(),1);}
console.log('Presentation completion SQLite fixtures passed');
