// Isolated Sandbox-only native presentation storage and token access.
// No email send, job dispatch, payment, or changes to existing PDF downloads.
import { buildHookPackPresentation } from "./presentation_templates.js";
import { productionContext } from "./commerce_orchestration.js";
import { renderApprovedPresentation } from "./presentation_native.js";
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
const id=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,150}$/.test(v);
const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
const enabled=env=>env.NATIVE_HOOK_SANDBOX_ENABLED==="true";
const schema=env=>env.DB.prepare(`CREATE TABLE IF NOT EXISTS native_hook_access (
 token_hash TEXT PRIMARY KEY, order_id TEXT NOT NULL, job_id TEXT NOT NULL, deliverable_id TEXT NOT NULL,
 r2_key TEXT NOT NULL, expires_at TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1
)`).run();
const paid=async(env,o,j,d)=>env.DB.prepare(`SELECT v.content_json FROM deliverables v
 JOIN job_context j ON j.job_id=v.job_id AND j.order_id=v.order_id AND j.deliverable_id=v.deliverable_id
 JOIN orders o ON o.order_id=v.order_id
 JOIN checkout_payment_records p ON p.order_id=o.order_id AND p.checkout_session_id=o.checkout_session_id AND p.customer_id=o.customer_id
 WHERE v.order_id=? AND v.job_id=? AND v.deliverable_id=? AND v.status='completed'
 AND j.product_key='hooks' AND j.deliverable_type='hooks' AND j.job_role='primary' AND j.counts_toward_expected=1
 AND o.product_key='hooks' AND o.expected_deliverables=1 AND p.livemode=0 AND p.payment_status='paid'
 AND p.currency='usd' AND p.amount_total=1900 AND p.checkout_session_id LIKE 'cs_test_%'`).bind(o,j,d).first();
export async function createNativeHookAccess(request,env){
 if(!enabled(env)||!["layer1-native-presentation-preview-2026121-make-you-stop-upload.make-you-stop.workers.dev","make-you-stop-upload.make-you-stop.workers.dev"].includes(new URL(request.url).hostname))return json({success:false,error:"Native Sandbox access disabled"},503);
 if(!env.UPLOAD_SECRET||request.headers.get("Authorization")!=="Bearer "+env.UPLOAD_SECRET)return json({success:false,error:"Unauthorized"},401);
 let b;try{b=await request.json()}catch{return json({success:false,error:"Invalid JSON"},400)}
 if(!b||b.test_mode!==true||![b.order_id,b.job_id,b.deliverable_id].every(id))return json({success:false,error:"Invalid Sandbox request"},400);
 const stored=await paid(env,b.order_id,b.job_id,b.deliverable_id);
 if(!stored)return json({success:false,error:"Completed paid Sandbox Hook Pack required"},409);
 let approved;try{approved=JSON.parse(stored.content_json)}catch{return json({success:false,error:"Approved content unavailable"},409)}
 if(!approved||!Array.isArray(approved.hooks)||approved.hooks.length!==10)return json({success:false,error:"Stored approved output needs schema review"},422);
 const headers={"Authorization":"Bearer "+env.UPLOAD_SECRET,"Content-Type":"application/json"};
 const ctxResponse=await productionContext(new Request(new URL("/api/jobs/"+b.job_id+"/production-context",request.url),{headers}),env,b.job_id);
 if(!ctxResponse.ok)return json({success:false,error:"Stored brief unavailable"},422);
 const ctx=(await ctxResponse.json()).execution_contract;
 if(!ctx||ctx.job_id!==b.job_id||ctx.order_id!==b.order_id||ctx.deliverable_id!==b.deliverable_id||ctx.product_key!=="hooks")return json({success:false,error:"Stored brief identity mismatch"},409);
 const clean=v=>typeof v==="string"?v.trim():"";
 const hasItems=(v,n)=>Array.isArray(v)&&v.length>=n&&v.every(x=>clean(x));
 const originalTop=Array.isArray(approved.top_3_ranks)&&approved.top_3_ranks.length===3&&new Set(approved.top_3_ranks.map(Number)).size===3&&approved.top_3_ranks.every(x=>approved.hooks.some(h=>Number(h.rank)===Number(x)));
 const originalCtas=hasItems(approved.cta_starters,3),originalUsage=hasItems(approved.usage_notes,1);
 const goal=clean(ctx.desired_outcome);
 const ctas=originalCtas?approved.cta_starters:["Save this for the next time you need it.","Which part feels most familiar to you? Tell me below.","Follow along for more on this topic."];
 const usage=originalUsage?approved.usage_notes:["Choose a hook that fits your actual story and audience. Use its opening visual and platform guidance.","Reveal the answer promised by the hook; use only claims you can support.","Test the ranked openings with a similar message and compare the response.",...(goal?["Use a closing action that fits your stated goal: "+goal.slice(0,300)]:[])];
 const body={...approved,order_id:b.order_id,job_id:b.job_id,product_key:"hooks",niche:clean(ctx.niche),audience:clean(ctx.audience),platforms:clean(ctx.platform)?[clean(ctx.platform)]:[],promoted_subject:clean(ctx.promoted_subject),key_message:clean(ctx.brief),brand_summary:clean(ctx.customer_context?.brand_context),creative_direction:clean(ctx.production_direction),top_3_ranks:originalTop?approved.top_3_ranks:[],cta_starters:ctas,usage_notes:usage};
 const built=await buildHookPackPresentation(new Request(new URL("/api/presentations/hooks/build",request.url),{method:"POST",headers,body:JSON.stringify(body)}),env);
 if(!built.ok)return json({success:false,error:"Stored presentation contract rejected"},422);
 const contract=await built.json();
 contract.presentation.guidance_provenance={top_3:originalTop?"stored":"ranked_fallback",cta:originalCtas?"stored":"suggested_fallback",usage:originalUsage?"stored":"suggested_fallback"};
 const briefPage=contract.presentation.pages.find(p=>p.page_key==="your_brief");
 if(briefPage)briefPage.desired_outcome=goal;
 let html;try{html=renderApprovedPresentation(contract)}catch{return json({success:false,error:"Approved content cannot be rendered without review"},422)}
 if(html.length>500000)return json({success:false,error:"Presentation exceeds preview limit"},422);
 const digest=await hash(html);
 const key="native-hooks/"+b.order_id+"/"+b.job_id+"/"+digest+".html";
 const snapshot=JSON.stringify(contract);
 if(snapshot.length>500000)return json({success:false,error:"Presentation contract exceeds preview limit"},422);
 await env.BUCKET.put(key.replace(/\.html$/,".json"),snapshot,{httpMetadata:{contentType:"application/json"}});
 await env.BUCKET.put(key,html,{httpMetadata:{contentType:"text/html; charset=utf-8"}});
 await schema(env);
 const raw=crypto.getRandomValues(new Uint8Array(32));
 const token=Array.from(raw,x=>x.toString(16).padStart(2,"0")).join("");
 const expires=new Date(Date.now()+7*86400000).toISOString();
 await env.DB.prepare("INSERT INTO native_hook_access(token_hash,order_id,job_id,deliverable_id,r2_key,expires_at) VALUES(?,?,?,?,?,?)").bind(await hash(token),b.order_id,b.job_id,b.deliverable_id,key,expires).run();
 return json({success:true,test_mode:true,open_url:new URL("/native-hook/"+token,request.url).href,expires_at:expires,content_hash:digest,email_sent:false});
}
export async function serveNativeHook(env,token){
 if(!enabled(env)||!/^[a-f0-9]{64}$/.test(token))return json({success:false,error:"Not available"},404);
 await schema(env);
 const row=await env.DB.prepare("SELECT * FROM native_hook_access WHERE token_hash=? AND active=1").bind(await hash(token)).first();
 if(!row||!Number.isFinite(Date.parse(row.expires_at))||Date.parse(row.expires_at)<=Date.now())return json({success:false,error:"Link unavailable or expired"},404);
 if(![row.order_id,row.job_id,row.deliverable_id].every(id)||!await paid(env,row.order_id,row.job_id,row.deliverable_id))return json({success:false,error:"Link unavailable"},404);
 const prefix="native-hooks/"+row.order_id+"/"+row.job_id+"/";
 if(!row.r2_key.startsWith(prefix)||!/^[a-f0-9]{64}\.html$/.test(row.r2_key.slice(prefix.length)))return json({success:false,error:"Link unavailable"},404);
 const object=await env.BUCKET.get(row.r2_key);
 if(!object)return json({success:false,error:"Link unavailable"},404);
 const html=await object.text();
 if(await hash(html)!==row.r2_key.slice(prefix.length,-5))return json({success:false,error:"File integrity check failed"},409);
 // Isolate active HTML from the Worker origin. Only generated inline scripts/styles are allowed.
 return new Response(html,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","X-Robots-Tag":"noindex, nofollow, noarchive","Content-Security-Policy":"sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"}});
}
