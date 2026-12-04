// Internal rework ledger. No automatic charges, dispatches or file overwrites.
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,200}$/.test(x);
const categories=new Set(["technical_retry","deliverable_correction","customer_revision","brief_change","new_variation"]);
const states=new Set(["requested","approved","in_progress","resolved","declined","cancelled"]);
const actors=new Set(["customer","operator","system"]);
const billing=new Set(["included","not_chargeable","review_required","separately_chargeable"]);
export async function recordRework(request,env){
  if(!env.UPLOAD_SECRET||request.headers.get("Authorization")!=="Bearer "+env.UPLOAD_SECRET)return json({success:false,error:"Unauthorized"},401);
  let b;try{b=await request.json();}catch{return json({success:false,error:"Invalid JSON"},400);}
  if(!b||![b.event_id,b.rework_id,b.order_id,b.job_id].every(id)||!categories.has(b.category)||!states.has(b.status)||!actors.has(b.requested_by)||!billing.has(b.billing_status)||
    typeof b.reason!=="string"||!b.reason.trim()||b.reason.length>1000)return json({success:false,error:"Invalid rework record"},400);
  for(const field of ["attempt_number","manual_minutes","incremental_cost_minor"]){
    if(b[field]!=null&&(!Number.isSafeInteger(b[field])||b[field]<0))return json({success:false,error:"Invalid "+field},400);
  }
  if(b.incremental_cost_minor!=null&&!/^[a-z]{3}$/.test(b.currency||""))return json({success:false,error:"Cost currency required"},400);
  if(b.currency!=null&&!/^[a-z]{3}$/.test(b.currency))return json({success:false,error:"Invalid currency"},400);
  if(b.revised_deliverable_id!=null&&!id(b.revised_deliverable_id))return json({success:false,error:"Invalid revised deliverable"},400);
  const job=await env.DB.prepare(`SELECT j.deliverable_id,o.customer_id FROM job_context j JOIN orders o ON o.order_id=j.order_id WHERE j.order_id=? AND j.job_id=?`).bind(b.order_id,b.job_id).first();
  if(!job||!id(job.customer_id))return json({success:false,error:"Order job not found"},404);
  if(b.revised_deliverable_id){
    const revised=await env.DB.prepare("SELECT deliverable_id FROM deliverables WHERE order_id=? AND job_id=? AND deliverable_id=? AND status='completed'").bind(b.order_id,b.job_id,b.revised_deliverable_id).first();
    if(!revised)return json({success:false,error:"Revised deliverable not found for job"},409);
  }
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS rework_events (
    event_id TEXT PRIMARY KEY,rework_id TEXT NOT NULL,order_id TEXT NOT NULL,job_id TEXT NOT NULL,
    customer_id TEXT NOT NULL,original_deliverable_id TEXT,revised_deliverable_id TEXT,
    category TEXT NOT NULL,status TEXT NOT NULL,requested_by TEXT NOT NULL,billing_status TEXT NOT NULL,
    reason TEXT NOT NULL,attempt_number INTEGER,manual_minutes INTEGER,incremental_cost_minor INTEGER,currency TEXT,
    payload_json TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT(datetime('now'))
  )`).run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_rework_order ON rework_events(order_id,rework_id)").run();
  const payload=JSON.stringify([b.rework_id,b.order_id,b.job_id,job.customer_id,job.deliverable_id||null,b.revised_deliverable_id||null,b.category,b.status,b.requested_by,b.billing_status,b.reason.trim(),b.attempt_number??null,b.manual_minutes??null,b.incremental_cost_minor??null,b.currency??null]);
  const owner=await env.DB.prepare("SELECT order_id,job_id FROM rework_events WHERE rework_id=? LIMIT 1").bind(b.rework_id).first();
  if(owner&&(owner.order_id!==b.order_id||owner.job_id!==b.job_id))return json({success:false,error:"Rework identity conflict"},409);
  await env.DB.prepare(`INSERT OR IGNORE INTO rework_events(event_id,rework_id,order_id,job_id,customer_id,original_deliverable_id,revised_deliverable_id,category,status,requested_by,billing_status,reason,attempt_number,manual_minutes,incremental_cost_minor,currency,payload_json)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(b.event_id,...JSON.parse(payload),payload).run();
  const saved=await env.DB.prepare("SELECT payload_json FROM rework_events WHERE event_id=?").bind(b.event_id).first();
  if(!saved||saved.payload_json!==payload)return json({success:false,error:"Event identity conflict"},409);
  return json({success:true,event_id:b.event_id,rework_id:b.rework_id,order_id:b.order_id,job_id:b.job_id,status:b.status,charge_created:false,production_dispatched:false});
}
