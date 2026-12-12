import { STORYBOARD_REFERENCE_CATALOGUE } from "./storyboard_reference_catalogue.js";
const origin="https://layer1-native-presentation-preview-2026121-make-you-stop-upload.make-you-stop.workers.dev";
const missing=()=>new Response("Reference unavailable",{status:404,headers:{"Cache-Control":"no-store"}});
export async function serveStoryboardReference(request,env){
 const u=new URL(request.url);
 if(u.origin!==origin||env.STORYBOARD_INTERACTIVE_PREVIEW!=="true"||!["GET","HEAD"].includes(request.method))return missing();
 const key=u.pathname.slice(1);
 if(!/^storyboard-reference\/[a-z0-9-]+\.(png|jpg|webp)$/.test(key)||u.search)return missing();
 const a=STORYBOARD_REFERENCE_CATALOGUE.find(a=>a.r2_key===key&&a.source==="mys_owned_generated"&&a.status==="ready"&&!a.customer_id&&!a.brand_id);
 if(!a)return missing();
 const mime=key.endsWith(".png")?"image/png":key.endsWith(".jpg")?"image/jpeg":"image/webp";
 const o=await env.BUCKET.get(key);
 if(!o?.body||o.size<=0||o.httpMetadata?.contentType!==mime)return missing();
 return new Response(request.method==="HEAD"?null:o.body,{headers:{"Content-Type":mime,"Content-Length":String(o.size),"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; sandbox","Referrer-Policy":"no-referrer"}});
}
