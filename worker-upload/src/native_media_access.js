import * as FR from "./finished_reel_pilot.mjs";
// Private canonical finished-file access for the Sandbox native renderer.
// Tokens are scoped to one completed paid job; raw R2 keys never reach the browser.
import { inspectFinishedFiles } from "./delivery_experience.js";
import { canonicalPaidRow } from "./native_sandbox_delivery.js";
import { verifiedUnboxingFiles } from "./unboxing_visual_runtime.mjs";
const hosts=new Set(["layer1-native-presentation-preview-2026121-make-you-stop-upload.make-you-stop.workers.dev","make-you-stop-upload.make-you-stop.workers.dev"]);
const enabled=(request,env)=>env.NATIVE_HOOK_SANDBOX_ENABLED==="true"&&hosts.has(new URL(request.url).hostname);
const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,"0")).join("");
const random=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
const missing=()=>new Response("File unavailable",{status:404,headers:{"Cache-Control":"no-store","Content-Type":"text/plain; charset=utf-8","X-Content-Type-Options":"nosniff"}});
const table=env=>env.DB.prepare(`CREATE TABLE IF NOT EXISTS native_media_access (
 token_hash TEXT PRIMARY KEY, order_id TEXT NOT NULL, job_id TEXT NOT NULL, deliverable_id TEXT NOT NULL,
 product_key TEXT NOT NULL, files_json TEXT NOT NULL, expires_at TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1
)`).run();
const kinds={image_words:"image",video_reel:"video",[FR.KEY]:"video",guide_ebook:"document",storyboard_showcase:"image",unboxing_product_reveal:"image"};
// Showcase uses completed, numbered PNG components in the existing R2 showcase namespace.
// Do not interpret text frame descriptions or presentation PDFs as visual assets.
export async function verifiedFiles(env,b){
 if(b.product_key==="unboxing_product_reveal")return verifiedUnboxingFiles(env,b);
 if(b.product_key!=="storyboard_showcase")return inspectFinishedFiles(env,b,b.product_key);
 const {results}=await env.DB.prepare("SELECT component_id,r2_key,mime_type,content_json FROM deliverable_components WHERE order_id=? AND job_id=? AND deliverable_id=? AND component_type='showcase_frame' AND status='completed'").bind(b.order_id,b.job_id,b.deliverable_id).all();
 if(!Array.isArray(results)||results.length<3||results.length>5)throw Error("Expected 3–5 completed showcase frames");
 const files=results.map(r=>({...r,frame_number:JSON.parse(r.content_json||"{}").frame_number})).sort((a,b)=>a.frame_number-b.frame_number);
 const prefix="showcases/"+b.order_id+"/"+b.job_id+"/";
 const seen=new Set();
 for(const [i,f] of files.entries()){
  if(f.frame_number!==i+1||f.mime_type!=="image/png"||typeof f.r2_key!=="string"||!f.r2_key.startsWith(prefix)||!/^[A-Za-z0-9_-]+\.png$/.test(f.r2_key.slice(prefix.length))||seen.has(f.r2_key))throw Error("Invalid showcase frame reference");
  seen.add(f.r2_key);
  const o=await env.BUCKET.head(f.r2_key);
  if(!o||o.size<=0||o.httpMetadata?.contentType!=="image/png")throw Error("Showcase frame missing");
 }
 return {files,type:{mime:"image/png",ext:".png"}};
}
// Internal function only; authenticated delivery adapter must call this.
export async function createNativeMedia(request,env,b){
 if(!enabled(request,env)||!Object.hasOwn(kinds,b?.product_key))throw Error("Native media lane not enabled");
 const row=await canonicalPaidRow(env,b);if(!row||row.job_status!=="complete")throw Error("Canonical completed paid Sandbox job required");
 const {files,type}=await verifiedFiles(env,b);
 if(!type||(b.product_key==="image_words"?![2,3].includes(files.length):b.product_key==="storyboard_showcase"?![3,4,5].includes(files.length):b.product_key==="unboxing_product_reveal"?files.length!==3:files.length!==1))throw Error("Unexpected finished purchased file count");
 const snapshot=[];
 for(const file of files){
  const object=await env.BUCKET.head(file.r2_key);
  if(!object||!object.etag||!Number.isSafeInteger(object.size)||object.size<=0||object.httpMetadata?.contentType!==type.mime)throw Error("File identity unavailable");
  snapshot.push({key:file.r2_key,mime:type.mime,etag:object.etag,size:object.size,extension:type.ext});
 }
 await table(env);
 const token=random(),expires=new Date(Date.now()+7*86400000).toISOString();
 await env.DB.prepare("INSERT INTO native_media_access(token_hash,order_id,job_id,deliverable_id,product_key,files_json,expires_at) VALUES(?,?,?,?,?,?,?)").bind(await digest(token),b.order_id,b.job_id,b.deliverable_id,b.product_key,JSON.stringify(snapshot),expires).run();
 return snapshot.map((_,i)=>{
  const path="/native-media/"+token+"/"+i+"/";
  return {kind:kinds[b.product_key],label:b.product_key==="unboxing_product_reveal"?"Unboxing mockup "+(i+1):b.product_key==="storyboard_showcase"?"showcase frame "+(i+1):b.product_key==="image_words"?"finished image "+(i+1):[FR.KEY,"video_reel"].includes(b.product_key)?"finished video":"finished guide",view_path:path+"view",download_path:path+"download"};
 });
}
export function parseSingleRange(value,size){
 if(!value)return null;
 const m=/^bytes=(\d*)-(\d*)$/.exec(value);
 if(!m||(!m[1]&&!m[2]))return false;
 let start,end;
 if(!m[1]){const suffix=Number(m[2]);if(!Number.isSafeInteger(suffix)||suffix<=0)return false;start=Math.max(0,size-suffix);end=size-1;}
 else{start=Number(m[1]);end=m[2]?Math.min(Number(m[2]),size-1):size-1;}
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=size||end<start)return false;
 return {offset:start,length:end-start+1,end};
}
export async function serveNativeMedia(request,env,token,index,mode){
 if(!enabled(request,env)||!/^[a-f0-9]{64}$/.test(token)||!/^[0-4]$/.test(index)||!["view","download"].includes(mode))return missing();
 await table(env);
 const row=await env.DB.prepare("SELECT * FROM native_media_access WHERE token_hash=? AND active=1").bind(await digest(token)).first();
 if(!row||!Number.isFinite(Date.parse(row.expires_at))||Date.parse(row.expires_at)<=Date.now())return missing();
 if(!Object.hasOwn(kinds,row.product_key))return missing();
 const paid=await canonicalPaidRow(env,row);if(!paid||paid.job_status!=="complete")return missing();
 let entry,verified,snapshot;
 try{snapshot=JSON.parse(row.files_json);entry=snapshot[Number(index)];verified=await verifiedFiles(env,row)}catch{return missing()}
 if(!entry||verified.files.length!==snapshot.length||verified.files[Number(index)]?.r2_key!==entry.key||verified.type?.mime!==entry.mime||verified.type?.ext!==entry.extension)return missing();
 const meta=await env.BUCKET.head(entry.key);
 if(!meta||meta.etag!==entry.etag||meta.size!==entry.size||meta.httpMetadata?.contentType!==entry.mime)return missing();
 const range=parseSingleRange(request.headers.get("Range"),entry.size);
 if(range===false)return new Response(null,{status:416,headers:{"Content-Range":"bytes */"+entry.size,"Cache-Control":"no-store"}});
 const headers=new Headers({"Content-Type":entry.mime,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow, noarchive","Accept-Ranges":"bytes","Content-Length":String(range?range.length:entry.size),"Content-Disposition":(mode==="download"||entry.mime==="application/pdf"?"attachment":"inline")+'; filename="make-you-stop-'+row.product_key+(["image_words","storyboard_showcase","unboxing_product_reveal"].includes(row.product_key)?"-"+(Number(index)+1):"")+entry.extension+'"',"Content-Security-Policy":"default-src 'none'; sandbox"});
 if(range)headers.set("Content-Range","bytes "+range.offset+"-"+range.end+"/"+entry.size);
 if(request.method==="HEAD")return new Response(null,{status:range?206:200,headers});
 const object=await env.BUCKET.get(entry.key,{onlyIf:{etagMatches:entry.etag},...(range?{range:{offset:range.offset,length:range.length}}:{})});
 if(!object?.body||object.etag!==entry.etag)return missing();
 return new Response(object.body,{status:range?206:200,headers});
}
