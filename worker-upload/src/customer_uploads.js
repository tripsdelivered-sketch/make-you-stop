const MAX_FILE_BYTES = 50 * 1024 * 1024;
const DEFAULT_MAX_FILES = 10;
const BASE_URL = "https://make-you-stop-upload.make-you-stop.workers.dev";

const TYPES = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "application/pdf": "pdf"
};

function j(data, status) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: {"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}
  });
}

function h(body, status) {
  return new Response(body, {
    status: status || 200,
    headers: {
      "Content-Type":"text/html; charset=utf-8",
      "Cache-Control":"no-store",
      "X-Frame-Options":"DENY",
      "Referrer-Policy":"no-referrer"
    }
  });
}

function safeId(v) {
  return typeof v === "string" && /^[A-Za-z0-9_-]+$/.test(v);
}

function randomToken(bytes) {
  const data = new Uint8Array(bytes || 32);
  crypto.getRandomValues(data);
  return btoa(String.fromCharCode(...data)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");
}

async function hash(v) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v));
  return [...new Uint8Array(d)].map(function(b){return b.toString(16).padStart(2,"0");}).join("");
}

function auth(request, env) {
  if (!env.UPLOAD_SECRET) return j({success:false,error:"Upload secret is not configured"},500);
  if ((request.headers.get("Authorization") || "") !== "Bearer " + env.UPLOAD_SECRET) {
    return j({success:false,error:"Unauthorized"},401);
  }
  return null;
}

async function ensure(env) {
  if (!env.DB) throw new Error("D1 binding is not configured");
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS upload_sessions (token_hash TEXT PRIMARY KEY, order_id TEXT NOT NULL, job_id TEXT NOT NULL, customer_id TEXT, brand_id TEXT, max_files INTEGER NOT NULL DEFAULT 10, uploaded_count INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT (datetime('now')), expires_at TEXT NOT NULL)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_upload_sessions_order ON upload_sessions(order_id)"),
    env.DB.prepare("CREATE UNIQUE INDEX IF NOT EXISTS idx_upload_sessions_one_open_job ON upload_sessions(job_id) WHERE active IN (1,2)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS uploaded_assets (asset_id TEXT PRIMARY KEY, order_id TEXT NOT NULL, job_id TEXT NOT NULL, customer_id TEXT, brand_id TEXT, original_name TEXT, r2_key TEXT NOT NULL, mime_type TEXT NOT NULL, size_bytes INTEGER, reuse_permission TEXT NOT NULL DEFAULT 'current_order_only', source_type TEXT NOT NULL DEFAULT 'supplied', created_at TEXT NOT NULL DEFAULT (datetime('now')))"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_uploaded_assets_order ON uploaded_assets(order_id)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_uploaded_assets_brand ON uploaded_assets(brand_id)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS upload_completions (job_id TEXT PRIMARY KEY, order_id TEXT NOT NULL, token_hash TEXT NOT NULL, asset_count INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'awaiting_verification', created_at TEXT NOT NULL DEFAULT (datetime('now')))")
  ]);
}

async function session(env, token) {
  if (typeof token !== "string" || token.length < 20 || token.length > 200 || !/^[A-Za-z0-9_-]+$/.test(token)) return null;
  const tokenHash = await hash(token);
  const row = await env.DB.prepare("SELECT token_hash,order_id,job_id,customer_id,brand_id,max_files,uploaded_count,active,expires_at FROM upload_sessions WHERE token_hash=?").bind(tokenHash).first();
  if (!row || Number(row.active) !== 1) return null;
  if (!Number.isFinite(Date.parse(row.expires_at)) || Date.parse(row.expires_at) <= Date.now()) return null;
  return row;
}

export async function createUploadSession(request, env) {
  const e = auth(request, env);
  if (e) return e;
  await ensure(env);
  let body;
  try { body = await request.json(); } catch { body = null; }
  if (!body || !safeId(body.order_id) || !safeId(body.job_id)) return j({success:false,error:"Invalid order_id or job_id"},400);
  if (body.customer_id && !safeId(body.customer_id)) return j({success:false,error:"Invalid customer_id"},400);
  if (body.brand_id && !safeId(body.brand_id)) return j({success:false,error:"Invalid brand_id"},400);

  const owner = await env.DB.prepare("SELECT o.customer_id,o.brand_id,o.payment_status,j.status,j.intake_status FROM orders o JOIN job_context j ON j.order_id=o.order_id WHERE o.order_id=? AND j.job_id=? AND j.job_role='primary'").bind(body.order_id,body.job_id).first();
  if (!owner || owner.payment_status !== "paid" || owner.status !== "awaiting_intake" || owner.intake_status !== "pending") return j({success:false,error:"Paid pending job required"},409);
  if ((body.customer_id && body.customer_id!==owner.customer_id)||(body.brand_id && body.brand_id!==owner.brand_id)) return j({success:false,error:"Order ownership conflict"},409);
  const finished = await env.DB.prepare("SELECT job_id FROM upload_completions WHERE job_id=?").bind(body.job_id).first();
  if (finished) return j({success:false,error:"Uploads already submitted for review"},409);
  body.customer_id=owner.customer_id;
  body.brand_id=owner.brand_id;
  const maxFiles = Math.min(Math.max(Math.floor(Number(body.max_files || DEFAULT_MAX_FILES)) || DEFAULT_MAX_FILES,1),20);
  const ttlHours = Math.min(Math.max(Number(body.ttl_hours || 48) || 48,1),168);
  const token = randomToken(32);
  const tokenHash = await hash(token);
  const expiresAt = new Date(Date.now() + ttlHours * 3600000).toISOString();

  // Expire only idle sessions. Never invalidate an in-flight upload or finish.
  await env.DB.prepare("UPDATE upload_sessions SET active=0 WHERE job_id=? AND active=1 AND julianday(expires_at)<=julianday('now')").bind(body.job_id).run();
  // A partial unique index makes concurrent requests fail closed. Count already
  // stored files across all sessions so an expired link cannot reset the quota.
  const inserted = await env.DB.prepare(`INSERT INTO upload_sessions (token_hash,order_id,job_id,customer_id,brand_id,max_files,uploaded_count,active,created_at,expires_at)
    SELECT ?,?,?,?,?,?,(SELECT COUNT(*) FROM uploaded_assets WHERE job_id=?),1,datetime('now'),?
    WHERE NOT EXISTS (SELECT 1 FROM upload_completions WHERE job_id=?)
    AND EXISTS (SELECT 1 FROM orders o JOIN job_context j ON j.order_id=o.order_id WHERE o.order_id=? AND j.job_id=? AND j.job_role='primary' AND o.payment_status='paid' AND j.status='awaiting_intake' AND j.intake_status='pending')
    ON CONFLICT DO NOTHING`)
    .bind(tokenHash,body.order_id,body.job_id,body.customer_id || null,body.brand_id || null,maxFiles,body.job_id,expiresAt,body.job_id,body.order_id,body.job_id).run();
  if(Number(inserted.meta?.changes||0)!==1)return j({success:false,error:"An upload session already exists or this order is no longer awaiting materials",production_released:false},409);

  return j({success:true,upload_url:BASE_URL + "/customer-upload/" + token,max_files:maxFiles,max_file_bytes:MAX_FILE_BYTES,expires_at:expiresAt});
}

export async function uploadPage(env, token) {
  await ensure(env);
  const s = await session(env, token);
  if (!s) return h("<h1>This upload link is unavailable or has expired.</h1>",404);
  const remaining = Math.max(0, Number(s.max_files)-Number(s.uploaded_count));
  const page = [
    "<!doctype html><html lang='en'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'>",
    "<title>Upload files — Make You Stop</title><style>",
    "body{margin:0;background:#0b0b0d;color:#fff;font-family:Arial,sans-serif}main{max-width:720px;margin:auto;padding:42px 20px}small{letter-spacing:.14em;color:#9ca3af}h1{font-size:42px}p{color:#d1d5db;line-height:1.6}.panel{padding:20px;border:1px solid #29292f;border-radius:18px;background:#151519}input,select,button{font:inherit}input{display:block;margin:16px 0}select{width:100%;padding:12px;background:#0b0b0d;color:#fff}button{padding:14px 18px;font-weight:700}.ok{color:#a7f3d0}.err{color:#fca5a5}",
    "</style></head><body><main><small>MAKE YOU STOP</small><h1>Upload your creative files.</h1>",
    "<p>Add the photos or video clips you want us to use. Files go directly into private Make You Stop storage.</p><div class='panel'>",
    "<p><strong>" + remaining + "</strong> upload slots remaining.</p>",
    "<label>Can these files be reused for future work for the same brand?</label><select id='reuse'><option value='current_order_only'>No — this order only</option><option value='same_brand_allowed'>Yes — same brand future work</option></select>",
    "<input id='files' type='file' multiple accept='image/png,image/jpeg,image/webp,video/mp4,video/quicktime'>",
    "<button id='go'" + (remaining < 1 ? " disabled" : "") + ">Upload files</button> <button id='finish' type='button'>Finish uploading</button><p id='status' role='status'></p>",
    "<p>Maximum 50 MB per file. Accepted: PNG, JPG/JPEG, WEBP, MP4 and MOV.</p></div></main>",
    "<script>",
    "const token=" + JSON.stringify(token) + ",limit=" + remaining + ",max=" + MAX_FILE_BYTES + ";const f=document.getElementById('files'),b=document.getElementById('go'),s=document.getElementById('status');",
    "b&&b.addEventListener('click',async()=>{const files=[...f.files];if(!files.length){s.className='err';s.textContent='Choose at least one file.';return}if(files.length>limit){s.className='err';s.textContent='Choose no more than '+limit+' files.';return}for(const x of files){if(x.size>max){s.className='err';s.textContent=x.name+' is larger than 50 MB.';return}}b.disabled=true;document.getElementById('finish').disabled=true;let n=0;try{for(const x of files){s.className='';s.textContent='Uploading '+x.name+'…';const r=await fetch('/customer-upload/'+encodeURIComponent(token)+'/file',{method:'PUT',headers:{'Content-Type':x.type||'application/octet-stream','X-File-Name':encodeURIComponent(x.name),'X-File-Size':String(x.size),'X-Reuse-Permission':document.getElementById('reuse').value},body:x});const d=await r.json().catch(()=>({}));if(!r.ok||!d.success)throw new Error(d.error||'Upload failed.');n++}s.className='ok';s.textContent=n+' file'+(n===1?'':'s')+' uploaded securely.';f.value='';b.disabled=true;document.getElementById('finish').disabled=false;const again=document.createElement('button');again.type='button';again.textContent='Add more files';again.onclick=()=>location.reload();if(n<limit)s.after(again)}catch(err){s.className='err';s.textContent=(err.message||'Upload failed.')+' Reload before trying again to avoid duplicate files.';f.value='';document.getElementById('finish').disabled=false}});",
    "const finish=document.getElementById('finish');finish.addEventListener('click',async()=>{if(f.files.length){s.textContent='Upload the selected files before finishing.';return}finish.disabled=true;b.disabled=true;try{const r=await fetch('/customer-upload/'+encodeURIComponent(token)+'/finish',{method:'POST'});const d=await r.json();if(!r.ok||!d.success)throw Error(d.error||'Unable to finish');s.className='ok';s.textContent='Files submitted. We will verify your materials before production begins.';f.disabled=true;document.getElementById('reuse').disabled=true}catch(e){s.className='err';s.textContent=e.message;finish.disabled=false;b.disabled=limit<1}});",
    "</script></body></html>"
  ].join("");
  return h(page,200);
}

export async function uploadFile(request, env, token) {
  await ensure(env);
  const s = await session(env, token);
  if (!s) return j({success:false,error:"Upload link unavailable or expired"},404);
  if (Number(s.uploaded_count) >= Number(s.max_files)) return j({success:false,error:"Upload limit reached"},409);

  const mime = request.headers.get("Content-Type") || "";
  const ext = TYPES[mime];
  if (!ext || mime === "application/pdf") return j({success:false,error:"Unsupported file type. Please supply an image or video."},400);

  const size = Number(request.headers.get("Content-Length") || request.headers.get("X-File-Size") || 0);
  if (!Number.isFinite(size) || size <= 0 || size > MAX_FILE_BYTES) return j({success:false,error:"Invalid or oversized file"},413);

  let name = "upload";
  try { name = decodeURIComponent(request.headers.get("X-File-Name") || "upload"); } catch {}
  const reuse = s.brand_id && s.customer_id && request.headers.get("X-Reuse-Permission") === "same_brand_allowed" ? "same_brand_allowed" : "current_order_only";
  const assetId = "asset_" + randomToken(18);
  const key = "assets/" + s.order_id + "/" + s.job_id + "/" + assetId + "." + ext;

  const lock = await env.DB.prepare("UPDATE upload_sessions SET active=2 WHERE token_hash=? AND active=1 AND julianday(expires_at)>julianday('now') AND uploaded_count<max_files AND NOT EXISTS (SELECT 1 FROM upload_completions WHERE job_id=?) AND EXISTS (SELECT 1 FROM orders o JOIN job_context j ON j.order_id=o.order_id WHERE o.order_id=? AND j.job_id=? AND o.payment_status='paid' AND j.status='awaiting_intake' AND j.intake_status='pending')").bind(s.token_hash,s.job_id,s.order_id,s.job_id).run();
  if(Number(lock.meta?.changes||0)!==1)return j({success:false,error:"Upload session busy or closed"},409);
  try {
  // Check actual bytes, not just browser-provided size metadata.
  const reader=request.body?.getReader();
  if(!reader)return j({success:false,error:"Missing file"},400);
  const chunks=[];let actual=0;
  while(true){const {done,value}=await reader.read();if(done)break;actual+=value.byteLength;if(actual>MAX_FILE_BYTES||actual>size){await reader.cancel();return j({success:false,error:"File exceeds declared size"},413)}chunks.push(value)}
  if(actual!==size)return j({success:false,error:"File size mismatch"},400);
  const data=new Blob(chunks,{type:mime});
  await env.BUCKET.put(key, data.stream(), {
    httpMetadata:{contentType:mime},
    customMetadata:{source:"customer_upload",reuse_permission:reuse}
  });

  await env.DB.batch([
    env.DB.prepare("INSERT INTO uploaded_assets (asset_id,order_id,job_id,customer_id,brand_id,original_name,r2_key,mime_type,size_bytes,reuse_permission,source_type,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,'supplied',datetime('now'))")
      .bind(assetId,s.order_id,s.job_id,s.customer_id || null,s.brand_id || null,String(name).slice(0,300),key,mime,size,reuse),
    env.DB.prepare("UPDATE upload_sessions SET uploaded_count=uploaded_count+1 WHERE token_hash=? AND active=2 AND uploaded_count<max_files").bind(s.token_hash)
  ]);

  return j({success:true,asset_id:assetId,mime_type:mime,size_bytes:size,reuse_permission:reuse});
  } finally {await env.DB.prepare("UPDATE upload_sessions SET active=1 WHERE token_hash=? AND active=2").bind(s.token_hash).run();}
}

export async function orderAssets(request, env, orderId) {
  const e = auth(request, env);
  if (e) return e;
  await ensure(env);
  if (!safeId(orderId)) return j({success:false,error:"Invalid order_id"},400);
  const result = await env.DB.prepare("SELECT asset_id,order_id,job_id,customer_id,brand_id,original_name,r2_key,mime_type,size_bytes,reuse_permission,source_type,created_at FROM uploaded_assets WHERE order_id=? ORDER BY created_at ASC").bind(orderId).all();
  return j({success:true,assets:result.results || []});
}

export async function finishUpload(request,env,token){
  await ensure(env);
  const s=await session(env,token);
  if(!s)return j({success:false,error:"Upload link unavailable or expired"},404);
  const lock=await env.DB.prepare("UPDATE upload_sessions SET active=2 WHERE token_hash=? AND active=1 AND julianday(expires_at)>julianday('now')").bind(s.token_hash).run();
  if(Number(lock.meta?.changes||0)!==1)return j({success:false,error:"Upload in progress"},409);
  try{
    const owner=await env.DB.prepare("SELECT o.payment_status,j.status,j.intake_status FROM orders o JOIN job_context j ON j.order_id=o.order_id WHERE o.order_id=? AND j.job_id=?").bind(s.order_id,s.job_id).first();
    if(!owner||owner.payment_status!=="paid"||owner.status!=="awaiting_intake"||owner.intake_status!=="pending")return j({success:false,error:"Order is not awaiting materials"},409);
    const rows=await env.DB.prepare("SELECT r2_key,size_bytes,mime_type FROM uploaded_assets WHERE order_id=? AND job_id=?").bind(s.order_id,s.job_id).all();
    const assets=rows.results||[];
    if(!assets.length)return j({success:false,error:"Upload at least one file before finishing"},400);
    for(const asset of assets){
      if(!asset.r2_key.startsWith("assets/"+s.order_id+"/"+s.job_id+"/")||!TYPES[asset.mime_type])return j({success:false,error:"Asset requires review"},409);
      const obj=await env.BUCKET.head(asset.r2_key);
      if(!obj||obj.size!==Number(asset.size_bytes)||obj.httpMetadata?.contentType!==asset.mime_type)return j({success:false,error:"File verification failed"},409);
    }
    // Explicit completion receipt only. No intake or production status changes.
    await env.DB.batch([
      env.DB.prepare("INSERT INTO upload_completions (job_id,order_id,token_hash,asset_count) VALUES (?,?,?,?) ON CONFLICT(job_id) DO NOTHING").bind(s.job_id,s.order_id,s.token_hash,assets.length),
      env.DB.prepare("UPDATE upload_sessions SET active=0 WHERE token_hash=? AND active=2").bind(s.token_hash)
    ]);
    return j({success:true,status:"awaiting_verification",asset_count:assets.length,production_released:false});
  }finally{
    await env.DB.prepare("UPDATE upload_sessions SET active=1 WHERE token_hash=? AND active=2").bind(s.token_hash).run();
  }
}

const TEST_UPLOAD_RECIPIENT = "hello@makeyoustop.com";

async function ensureInvitationClaims(env) {
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS upload_invitation_claims (
    job_id TEXT PRIMARY KEY, order_id TEXT NOT NULL, claim_id TEXT NOT NULL UNIQUE,
    recipient TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'claimed',
    provider_message_id TEXT, created_at TEXT NOT NULL DEFAULT(datetime('now')), sent_at TEXT
  )`).run();
}

function invitationCopy(url) {
  if (typeof url !== "string" || !/^https:\/\/make-you-stop-upload\.make-you-stop\.workers\.dev\/customer-upload\/[A-Za-z0-9_-]{43}$/.test(url)) throw new Error("Invalid upload URL");
  const subject = "Your Make You Stop order — send us your materials";
  const text = "Thanks for your order!\n\nUpload the photos or video clips you want us to review for your creative.\n\nUpload your materials: " + url + "\n\nThis private link is available for 48 hours. You can upload up to 10 files, each up to 50 MB. Select Finish uploading when you're done. We will verify your materials before production begins.\n\nNeed help? Contact hello@makeyoustop.com.\n\nMAKE YOU STOP";
  const html = '<div style="background:#111111;color:#fff;font-family:Arial,sans-serif;padding:30px;max-width:600px;margin:auto;border-radius:12px"><p style="font-weight:bold;letter-spacing:2px"><span style="color:#FF5F4A">●</span> MAKE YOU STOP</p><h1 style="font-size:28px">Send us your materials.</h1><p>Thanks for your order! Upload the photos or video clips you want us to review for your creative.</p><p style="margin:30px 0"><a style="background:#FF5F4A;color:#111111;font-weight:bold;padding:14px 20px;border-radius:6px;text-decoration:none" href="' + url + '">Upload your materials</a></p><p>Use this private link within 48 hours. Upload up to 10 files, each up to 50 MB. Select <strong>Finish uploading</strong> when you are done.</p><p>We will verify your materials before production begins.</p><p>Need help? <a style="color:#FF5F4A" href="mailto:hello@makeyoustop.com">Contact Make You Stop</a>.</p></div>';
  return {subject,html,text};
}

export async function claimUploadInvitation(request,env) {
  const e=auth(request,env);if(e)return e;
  if(env.UPLOAD_INVITATION_TEST_ENABLED!=="true")return j({success:false,send_allowed:false,error:"Upload invitation testing disabled"},503);
  let body;try{body=await request.json()}catch{return j({success:false,error:"Invalid JSON"},400)}
  if(!body||body.test_mode!==true||!safeId(body.order_id)||!safeId(body.job_id))return j({success:false,send_allowed:false,error:"Sandbox order and job required"},400);
  await ensure(env);
  await ensureInvitationClaims(env);
  const prior=await env.DB.prepare("SELECT state FROM upload_invitation_claims WHERE job_id=? AND order_id=?").bind(body.job_id,body.order_id).first();
  if(prior)return j({success:true,send_allowed:false,state:prior.state,reason:"already_claimed_or_sent"});
  const paid=await env.DB.prepare(`SELECT o.order_id FROM orders o JOIN checkout_payment_records p ON p.order_id=o.order_id AND p.customer_id=o.customer_id
    JOIN job_context j ON j.order_id=o.order_id
    WHERE o.order_id=? AND j.job_id=? AND j.job_role='primary' AND j.status='awaiting_intake' AND j.intake_status='pending'
    AND o.payment_status='paid' AND p.payment_status='paid' AND p.livemode=0 AND p.checkout_session_id LIKE 'cs_test_%'`).bind(body.order_id,body.job_id).first();
  if(!paid)return j({success:false,send_allowed:false,error:"Paid pending Sandbox order required"},409);
  const intents=await env.DB.prepare("SELECT brief_json FROM shopping_intents WHERE order_id=?").bind(body.order_id).all();
  const requires=(intents.results||[]).some(row=>{try{const b=JSON.parse(row.brief_json);return Boolean(b&&(b.materials_link||(b.asset_status&&b.asset_status!=="mys_decide")))}catch{return false}});
  if(!requires)return j({success:false,send_allowed:false,error:"No confirmed materials requirement"},409);
  const claimId="invite_"+randomToken(24);
  const claimed=await env.DB.prepare("INSERT OR IGNORE INTO upload_invitation_claims(job_id,order_id,claim_id,recipient,state) VALUES (?,?,?,?,'claimed')").bind(body.job_id,body.order_id,claimId,TEST_UPLOAD_RECIPIENT).run();
  if(Number(claimed.meta?.changes||0)!==1)return j({success:true,send_allowed:false,reason:"already_claimed_or_sent"});
  // A failed/ambiguous claim is retained for operator review, never automatically retried.
  const sessionRequest=new Request(new URL("/api/upload-sessions",request.url),{method:"POST",headers:{"Authorization":"Bearer "+env.UPLOAD_SECRET,"Content-Type":"application/json"},body:JSON.stringify({order_id:body.order_id,job_id:body.job_id,max_files:10,ttl_hours:48})});
  const sessionResponse=await createUploadSession(sessionRequest,env);
  const data=await sessionResponse.json();
  if(!sessionResponse.ok||!data.success)return j({success:false,send_allowed:false,state:"claimed",reason:"upload_session_requires_review"},409);
  const copy=invitationCopy(data.upload_url);
  return j({success:true,send_allowed:true,test_mode:true,recipient:TEST_UPLOAD_RECIPIENT,claim_id:claimId,state:"claimed",...copy,production_released:false});
}

export async function confirmUploadInvitation(request,env) {
  const e=auth(request,env);if(e)return e;
  let body;try{body=await request.json()}catch{return j({success:false,error:"Invalid JSON"},400)}
  if(!body||body.test_mode!==true||body.recipient!==TEST_UPLOAD_RECIPIENT||!safeId(body.order_id)||!safeId(body.job_id)||!safeId(body.claim_id)||typeof body.provider_message_id!=="string"||!/^[A-Za-z0-9_.-]{1,250}$/.test(body.provider_message_id))return j({success:false,error:"Invalid invitation confirmation"},400);
  await ensureInvitationClaims(env);
  await env.DB.prepare("UPDATE upload_invitation_claims SET state='sent',provider_message_id=?,sent_at=datetime('now') WHERE job_id=? AND order_id=? AND claim_id=? AND recipient=? AND state='claimed'").bind(body.provider_message_id,body.job_id,body.order_id,body.claim_id,TEST_UPLOAD_RECIPIENT).run();
  const row=await env.DB.prepare("SELECT state,provider_message_id FROM upload_invitation_claims WHERE job_id=? AND order_id=? AND claim_id=? AND recipient=?").bind(body.job_id,body.order_id,body.claim_id,TEST_UPLOAD_RECIPIENT).first();
  if(row?.state!=="sent"||row.provider_message_id!==body.provider_message_id)return j({success:false,error:"Invitation confirmation conflict"},409);
  return j({success:true,state:"sent",production_released:false});
}

/* Record operator review separately from production release. R2 metadata alone
   does not prove content suitability, malware safety or engine compatibility. */
export async function approveUploadedMaterials(request,env) {
  const e=auth(request,env);if(e)return e;
  if(env.UPLOAD_INVITATION_TEST_ENABLED!=="true")return j({success:false,error:"Sandbox materials review disabled"},503);
  let b;try{b=await request.json()}catch{return j({success:false,error:"Invalid JSON"},400)}
  if(!b||b.test_mode!==true||!safeId(b.order_id)||!safeId(b.job_id)||b.review_confirmed!==true||
    !Array.isArray(b.asset_ids)||!b.asset_ids.length||b.asset_ids.length>20||!b.asset_ids.every(safeId)||new Set(b.asset_ids).size!==b.asset_ids.length||
    typeof b.review_notes!=="string"||!b.review_notes.trim()||b.review_notes.length>2000)
    return j({success:false,error:"Explicit review, exact asset IDs and review notes required"},400);
  await ensure(env);
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS upload_material_reviews (
    job_id TEXT PRIMARY KEY, order_id TEXT NOT NULL, asset_snapshot_json TEXT NOT NULL,
    review_notes TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT(datetime('now'))
  )`).run();
  const owner=await env.DB.prepare(`SELECT o.customer_id,o.brand_id FROM orders o
    JOIN checkout_payment_records p ON p.order_id=o.order_id AND p.customer_id=o.customer_id
    JOIN job_context j ON j.order_id=o.order_id
    WHERE o.order_id=? AND j.job_id=? AND j.job_role='primary'
    AND j.status='awaiting_intake' AND j.intake_status='pending'
    AND o.payment_status='paid' AND p.payment_status='paid' AND p.livemode=0`).bind(b.order_id,b.job_id).first();
  if(!owner)return j({success:false,error:"Paid pending Sandbox job required"},409);
  const receipt=await env.DB.prepare("SELECT asset_count,status FROM upload_completions WHERE order_id=? AND job_id=?").bind(b.order_id,b.job_id).first();
  if(!receipt||receipt.status!=="awaiting_verification")return j({success:false,error:"Completed upload receipt required"},409);
  const active=await env.DB.prepare("SELECT token_hash FROM upload_sessions WHERE job_id=? AND active IN (1,2) LIMIT 1").bind(b.job_id).first();
  if(active)return j({success:false,error:"Upload session remains open"},409);
  const rows=await env.DB.prepare("SELECT asset_id,customer_id,brand_id,r2_key,mime_type,size_bytes FROM uploaded_assets WHERE order_id=? AND job_id=? ORDER BY asset_id").bind(b.order_id,b.job_id).all();
  const assets=rows.results||[];
  if(assets.length!==Number(receipt.asset_count)||assets.length!==b.asset_ids.length||!assets.every(a=>b.asset_ids.includes(a.asset_id)))
    return j({success:false,error:"Reviewed asset IDs must match all submitted files"},409);
  const snapshot=[];
  for(const a of assets){
    if((a.customer_id||null)!==(owner.customer_id||null)||(a.brand_id||null)!==(owner.brand_id||null)||
      !TYPES[a.mime_type]||!a.r2_key.startsWith("assets/"+b.order_id+"/"+b.job_id+"/")||
      !Number.isSafeInteger(Number(a.size_bytes))||Number(a.size_bytes)<=0||Number(a.size_bytes)>MAX_FILE_BYTES)
      return j({success:false,error:"Asset identity or file metadata conflict"},409);
    const obj=await env.BUCKET.head(a.r2_key);
    if(!obj||obj.size!==Number(a.size_bytes)||obj.httpMetadata?.contentType!==a.mime_type||!obj.etag)
      return j({success:false,error:"Stored file verification failed"},409);
    snapshot.push({asset_id:a.asset_id,r2_key:a.r2_key,mime_type:a.mime_type,size_bytes:Number(a.size_bytes),etag:obj.etag});
  }
  const serialized=JSON.stringify(snapshot);
  const result=await env.DB.prepare("INSERT OR IGNORE INTO upload_material_reviews(job_id,order_id,asset_snapshot_json,review_notes) VALUES (?,?,?,?)").bind(b.job_id,b.order_id,serialized,b.review_notes.trim()).run();
  const saved=await env.DB.prepare("SELECT order_id,asset_snapshot_json FROM upload_material_reviews WHERE job_id=?").bind(b.job_id).first();
  if(!saved||saved.order_id!==b.order_id||saved.asset_snapshot_json!==serialized)return j({success:false,error:"Review snapshot conflict"},409);
  return j({success:true,status:"review_recorded",idempotent_replay:Number(result.meta?.changes||0)===0,asset_count:assets.length,production_released:false,release_blocker:"engine_asset_contract_not_verified"});
}

 
// Controlled Sandbox inspection only. Never completes intake or dispatches production.
export async function reviewedAssetContext(request,env) {
  const e=auth(request,env);if(e)return e;
  if(env.UPLOAD_INVITATION_TEST_ENABLED!=="true")return j({success:false,error:"Sandbox asset handoff disabled"},503);
  let b;try{b=await request.json()}catch{return j({success:false,error:"Invalid JSON"},400)}
  if(!b||b.test_mode!==true||!safeId(b.order_id)||!safeId(b.job_id))return j({success:false,error:"Explicit Sandbox order and job required"},400);
  await ensure(env);
  const owner=await env.DB.prepare(`SELECT o.customer_id,o.brand_id,j.product_key FROM orders o
    JOIN checkout_payment_records p ON p.order_id=o.order_id AND p.customer_id=o.customer_id
    JOIN job_context j ON j.order_id=o.order_id
    WHERE o.order_id=? AND j.job_id=? AND j.job_role='primary'
    AND j.status='awaiting_intake' AND j.intake_status='pending'
    AND o.payment_status='paid' AND p.payment_status='paid' AND p.livemode=0`).bind(b.order_id,b.job_id).first();
  if(!owner||!owner.customer_id||!owner.brand_id)return j({success:false,error:"Paid pending Sandbox job and customer/brand identity required"},409);
  const brand=await env.DB.prepare("SELECT brand_id FROM brands WHERE brand_id=? AND customer_id=?").bind(owner.brand_id,owner.customer_id).first();
  if(!brand)return j({success:false,error:"Brand ownership conflict"},409);
  const reviewTable=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='upload_material_reviews'").first();
  if(!reviewTable)return j({success:false,error:"Materials review required"},409);
  const review=await env.DB.prepare("SELECT asset_snapshot_json FROM upload_material_reviews WHERE order_id=? AND job_id=?").bind(b.order_id,b.job_id).first();
  const receipt=await env.DB.prepare("SELECT asset_count,status FROM upload_completions WHERE order_id=? AND job_id=?").bind(b.order_id,b.job_id).first();
  const active=await env.DB.prepare("SELECT token_hash FROM upload_sessions WHERE job_id=? AND active IN (1,2) LIMIT 1").bind(b.job_id).first();
  if(!review||!receipt||receipt.status!=="awaiting_verification"||active)return j({success:false,error:"Completed and reviewed materials required"},409);
  const intents=await env.DB.prepare("SELECT brief_json,selected_product_key FROM shopping_intents WHERE order_id=?").bind(b.order_id).all();
  if((intents.results||[]).length!==1||intents.results[0].selected_product_key!==owner.product_key)return j({success:false,error:"Unique matching storefront brief required"},409);
  let brief,snapshot;
  try{brief=JSON.parse(intents.results[0].brief_json);snapshot=JSON.parse(review.asset_snapshot_json)}catch{return j({success:false,error:"Invalid stored brief or review"},409)}
  const policies={supplied_assets:"Use only my supplied assets",supporting_visuals:"Use my supplied assets and add supporting visuals where helpful",reference_only:"Use my uploads as reference/context only"};
  const policy=brief&&Object.hasOwn(policies,brief.asset_status)?policies[brief.asset_status]:null;
  if(!policy||brief.materials_link)return j({success:false,error:"Materials preference or external link requires separate review"},409);
  const rows=await env.DB.prepare("SELECT asset_id,order_id,job_id,customer_id,brand_id,original_name,r2_key,mime_type,size_bytes,reuse_permission,source_type,created_at FROM uploaded_assets WHERE order_id=? AND job_id=? ORDER BY asset_id").bind(b.order_id,b.job_id).all();
  const assets=rows.results||[];
  if(!Array.isArray(snapshot)||!assets.length||assets.length>20||assets.length!==snapshot.length||assets.length!==Number(receipt.asset_count))return j({success:false,error:"Reviewed asset count conflict"},409);
  // Check every file before issuing any capability URL.
  for(let i=0;i<assets.length;i++){
    const a=assets[i],v=snapshot[i];
    if(!v||a.customer_id!==owner.customer_id||a.brand_id!==owner.brand_id||a.source_type!=="supplied"||
      !["current_order_only","same_brand_allowed"].includes(a.reuse_permission)||
      !safeId(a.asset_id)||typeof a.r2_key!=="string"||!a.r2_key.startsWith("assets/"+b.order_id+"/"+b.job_id+"/")||
      !Object.hasOwn(TYPES,a.mime_type)||a.mime_type==="application/pdf"||
      !Number.isSafeInteger(Number(a.size_bytes))||Number(a.size_bytes)<=0||Number(a.size_bytes)>MAX_FILE_BYTES||
      v.asset_id!==a.asset_id||v.r2_key!==a.r2_key||v.mime_type!==a.mime_type||v.size_bytes!==Number(a.size_bytes)||!v.etag)
      return j({success:false,error:"Unsupported or conflicting reviewed asset"},409);
    const obj=await env.BUCKET.head(a.r2_key);
    if(!obj||obj.size!==Number(a.size_bytes)||obj.httpMetadata?.contentType!==a.mime_type||obj.etag!==v.etag)return j({success:false,error:"Reviewed R2 object has changed"},409);
  }
  const tokenTable=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='render_asset_tokens'").first();
  if(!tokenTable)return j({success:false,error:"Render-token migration required"},503);
  const expiresAt=new Date(Date.now()+60*60*1000).toISOString();
  const statements=[],supplied=[],manifest=[];
  for(const a of assets){
    const raw=randomToken(32),digest=await hash(raw);
    const name=String(a.original_name||a.asset_id).replace(/["\\\r\n]/g,"").slice(0,300)||a.asset_id;
    statements.push(env.DB.prepare(`INSERT INTO render_asset_tokens
      (token_hash,asset_id,order_id,job_id,r2_key,mime_type,size_bytes,display_name,active,created_at,expires_at)
      VALUES (?,?,?,?,?,?,?,?,1,datetime('now'),?)`).bind(digest,a.asset_id,b.order_id,b.job_id,a.r2_key,a.mime_type,Number(a.size_bytes),name,expiresAt));
    const metadata={asset_id:a.asset_id,order_id:a.order_id,job_id:a.job_id,customer_id:a.customer_id,brand_id:a.brand_id,original_name:name,mime_type:a.mime_type,size_bytes:Number(a.size_bytes),reuse_permission:a.reuse_permission,source_type:a.source_type,created_at:a.created_at};
    const referenceOnly=brief.asset_status==="reference_only";
    const isImage=a.mime_type.startsWith("image/");
    const verified={
      ...metadata,
      verification_status:"verified",
      availability_status:"available",
      expires_at:expiresAt,
      asset_role:referenceOnly?"reference_only":"customer_supplied",
      permitted_use:referenceOnly?["reference_context"]:isImage?["reference_context","supplied_asset","supplied_reframe"]:["reference_context","supplied_video"],
      reframe_instruction:!referenceOnly&&isImage?{fit:"contain",position:"center",crop_allowed:false,generated_pixels_allowed:false}:null
    };
    // URL is supplied only through the authenticated, expiring handoff.
    manifest.push(verified);
    supplied.push({...verified,id:a.asset_id,name,url:BASE_URL+"/render-asset/"+raw,mimeType:a.mime_type,size:Number(a.size_bytes)});
  }
  await env.DB.batch(statements);
  return j({success:true,test_mode:true,production_released:false,status:"reviewed_asset_context_only",order_id:b.order_id,job_id:b.job_id,asset_use_policy:policy,customer_context:{customer_id:owner.customer_id,brand_id:owner.brand_id,asset_use_policy:policy},asset_manifest:manifest,supplied_assets:supplied,expires_at:expiresAt});
}
