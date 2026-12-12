// Internal storage primitive; callers must build native_view from verified approved output.
// No public creation endpoint, no live access, no email dispatch.
import { canonicalPaidRow } from "./native_sandbox_delivery.js";
import { renderApprovedPresentation } from "./presentation_native.js";
import { PRESENTATION_TEMPLATES } from "./presentation_templates.js";
const hosts=new Set(["layer1-native-presentation-preview-2026121-make-you-stop-upload.make-you-stop.workers.dev","layer1-interactive-storyboard-20261213-make-you-stop-upload.make-you-stop.workers.dev","make-you-stop-upload.make-you-stop.workers.dev"]);
const enabled=(request,env)=>env.NATIVE_HOOK_SANDBOX_ENABLED==="true"&&hosts.has(new URL(request.url).hostname);
const hash=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,"0")).join("");
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
const table=env=>env.DB.prepare(`CREATE TABLE IF NOT EXISTS native_lane_access (
 token_hash TEXT PRIMARY KEY, order_id TEXT NOT NULL, job_id TEXT NOT NULL, deliverable_id TEXT NOT NULL,
 product_key TEXT NOT NULL, r2_key TEXT NOT NULL, expires_at TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1
)`).run();
const missing=()=>new Response("Presentation unavailable",{status:404,headers:{"Cache-Control":"no-store","Content-Type":"text/plain; charset=utf-8","X-Content-Type-Options":"nosniff"}});
export async function storeNativeLane(request,env,b,view){
 if(!enabled(request,env)||b?.product_key==="hooks"||!Object.hasOwn(PRESENTATION_TEMPLATES,b?.product_key))throw Error("Native lane unavailable");
 const row=await canonicalPaidRow(env,b);
 if(!row||row.job_status!=="complete")throw Error("Completed paid Sandbox job required");
 const contract={template_key:PRESENTATION_TEMPLATES[b.product_key].template_key,native_view:view};
 const html=renderApprovedPresentation(contract,new URL(request.url).origin);
 const snapshot=JSON.stringify(contract);
 if(html.length>500000||snapshot.length>500000)throw Error("Presentation too large");
 const digest=await hash(html);
 const key="native-presentations/"+b.order_id+"/"+b.job_id+"/"+digest+".html";
 await env.BUCKET.put(key,html,{httpMetadata:{contentType:"text/html; charset=utf-8"}});
 await env.BUCKET.put(key.replace(/\.html$/,".json"),snapshot,{httpMetadata:{contentType:"application/json"}});
 await table(env);
 const raw=token(),expires=new Date(Date.now()+7*86400000).toISOString();
 await env.DB.prepare("INSERT INTO native_lane_access(token_hash,order_id,job_id,deliverable_id,product_key,r2_key,expires_at) VALUES(?,?,?,?,?,?,?)").bind(await hash(raw),b.order_id,b.job_id,b.deliverable_id,b.product_key,key,expires).run();
 return {open_url:new URL("/native-presentation/"+raw,request.url).href,expires_at:expires,content_hash:digest};
}
export async function serveNativeLane(request,env,raw){
 if(!enabled(request,env)||!/^[a-f0-9]{64}$/.test(raw))return missing();
 await table(env);
 const row=await env.DB.prepare("SELECT * FROM native_lane_access WHERE token_hash=? AND active=1").bind(await hash(raw)).first();
 if(!row||!Number.isFinite(Date.parse(row.expires_at))||Date.parse(row.expires_at)<=Date.now())return missing();
 const paid=await canonicalPaidRow(env,row);
 if(!paid||paid.job_status!=="complete")return missing();
 const prefix="native-presentations/"+row.order_id+"/"+row.job_id+"/";
 if(!row.r2_key.startsWith(prefix)||!/^[a-f0-9]{64}\.html$/.test(row.r2_key.slice(prefix.length)))return missing();
 const object=await env.BUCKET.get(row.r2_key);
 if(!object)return missing();
 const html=await object.text();
 if(await hash(html)!==row.r2_key.slice(prefix.length,-5))return missing();
 const origin=new URL(request.url).origin;
 const interactive=env.STORYBOARD_INTERACTIVE_PREVIEW==="true"&&origin==="https://layer1-interactive-storyboard-20261213-make-you-stop-upload.make-you-stop.workers.dev"&&["storyboard","storyboard_showcase"].includes(row.product_key)&&html.includes('<div id="mys-storyboard-editor"></div>');
 // Only the opt-in preview storyboard is given a non-opaque origin for local storage.
 // No upload endpoint, forms, frames, or script-initiated connections are permitted.
 const sandbox=interactive?"sandbox allow-scripts allow-same-origin allow-downloads; ":"sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox allow-downloads; ";
 const imageSources=origin+"/native-media/"+(interactive?" "+origin+"/storyboard-reference/ data: blob:":"");
 return new Response(html,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","X-Robots-Tag":"noindex, nofollow, noarchive","Content-Security-Policy":sandbox+"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src "+imageSources+"; media-src "+origin+"/native-media/; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"}});
}
