// Read-only reference matching. No customer assets, writes, external providers or generation.
import { selectStoryboardReference } from "./storyboard_reference_selection.js";
export function storyboardNiche(value){
 const s=String(value||"").toLowerCase();
 for(const [key,re] of [["beauty",/beauty|skincare|skin care|makeup|cosmetic/],["travel",/travel|tourism|destination/],["fitness",/fitness|exercise|sport/],["wellness",/wellness|health/],["pet",/\b(pets?|animals?|dogs?|cats?)\b/],["technology",/\b(technology|saas|software|tech)\b/],["education",/education|teach|course/],["ugc",/ugc|user.generated/],["retail",/retail|ecommerce|e-commerce|shop/],["business",/business|service/],["lifestyle",/lifestyle|routine/]])if(re.test(s))return key;
 return "all";
}
export function storyboardShot(value){
 const s=String(value||"").toLowerCase();
 for(const [key,re] of [["overhead",/overhead|top.down|flat lay/],["unboxing",/unbox|opening.*parcel/],["pov",/\bpov\b|first.person/],["live",/live stream|livestream|live host/],["faceless",/faceless|laptop|desk shot/],["close_up",/close.up|detail shot/],["direct_to_camera",/direct.to.camera|face.to.camera|talking.head|eye.level/],["medium",/medium shot|wide shot/]])if(re.test(s))return key;
 return "";
}
export async function attachStoryboardReferences(model,assets,env,origin,niche){
 if(!env?.BUCKET||!Array.isArray(assets))throw Error("Reference library unavailable");
 const approved=[];
 for(const a of assets){
  if(a?.source!=="mys_owned_generated"||a.status!=="ready"||a.customer_id||a.brand_id||typeof a.r2_key!=="string"||!/^storyboard-reference\/[a-z0-9-]+\.(png|jpg|webp)$/.test(a.r2_key))continue;
  const o=await env.BUCKET.head(a.r2_key);
  const mime=a.r2_key.endsWith(".png")?"image/png":a.r2_key.endsWith(".jpg")?"image/jpeg":"image/webp";
  if(o?.size>0&&o.httpMetadata?.contentType===mime)approved.push(a);
 }
 const used=[];let matched=0,missing=0;
 for(const d of model.directions)for(const s of d.shots){
  if(s.image)continue;
  const role=String(s.role).toLowerCase()==="action"?"demo":String(s.role).toLowerCase();
  const chosen=selectStoryboardReference(approved,{niche:storyboardNiche(niche),shot:storyboardShot(s.camera),role},used);
  if(!chosen){missing++;continue}
  s.image=origin+"/"+chosen.r2_key;s.imageAlt=chosen.description;s.imageSource="Reusable illustrative reference";used.push(chosen.id);matched++;
 }
 return {matched,missing};
}
