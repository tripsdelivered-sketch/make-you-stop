// Reconstruct only the completed Image / Words file manifest, never creative content.
export async function verifiedImageManifest(env, ids, manifest) {
 const {order_id,job_id,deliverable_id}=ids;
 if (![order_id,job_id,deliverable_id].every(v=>typeof v==="string"&&/^[A-Za-z0-9_-]+$/.test(v))) throw Error("Invalid manifest identity");
 if (!manifest || manifest.deliverable_type!=="image_words" || ![2,3].includes(manifest.image_count) || !Array.isArray(manifest.images) || manifest.images.length!==manifest.image_count) throw Error("Invalid image manifest shape");
 const {results}=await env.DB.prepare("SELECT component_id,r2_key,mime_type,content_json FROM deliverable_components WHERE order_id=? AND job_id=? AND deliverable_id=? AND component_type='image_words_slide' AND status='completed'").bind(order_id,job_id,deliverable_id).all();
 if (!Array.isArray(results)||results.length!==manifest.image_count) throw Error("Incomplete image components");
 const prefix="images/"+order_id+"/"+job_id+"/";
 const seen=new Set(), componentIds=new Set();
 const files=results.map(r=>{
  const m=JSON.parse(r.content_json||"null");
  if(!m||!Number.isSafeInteger(m.sequence_index)||m.sequence_index!==m.source_position||!/^slide-[1-3]\.png$/.test(m.source_filename)||!/^slide-[1-3](?:-[1-4])?\.png$/.test(m.output_filename)) throw Error("Invalid image order metadata");
  const position=Number(m.source_filename.match(/\d+/)[0]);
  if(typeof r.component_id!=="string"||!/^[-A-Za-z0-9_]+$/.test(r.component_id)||componentIds.has(r.component_id)||r.mime_type!=="image/png"||r.r2_key!==prefix+m.output_filename||seen.has(r.r2_key)) throw Error("Invalid image component reference");
  componentIds.add(r.component_id); seen.add(r.r2_key);
  return {position,index:m.sequence_index,component_id:r.component_id,r2_key:r.r2_key,mime_type:r.mime_type};
 }).sort((a,b)=>a.position-b.position);
 const offset=files[0].index-1;
 if(![0,1].includes(offset)||files.some((f,i)=>f.position!==i+1||f.index!==i+1+offset))throw Error("Ambiguous image ordering");
 const empty=manifest.images.every(x=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===0);
 for(const [i,f] of files.entries()){
  const old=manifest.images[i];
  if(!empty&&(!old||old.component_id!==f.component_id||old.r2_key!==f.r2_key||old.mime_type!==f.mime_type))throw Error("Conflicting image manifest");
  const obj=await env.BUCKET.head(f.r2_key);
  if(!obj||!Number.isSafeInteger(obj.size)||obj.size<=0||obj.httpMetadata?.contentType!=="image/png")throw Error("Image object unavailable");
 }
 return {...manifest,images:files.map((f,i)=>({...manifest.images[i],component_id:f.component_id,r2_key:f.r2_key,mime_type:f.mime_type}))};
}
