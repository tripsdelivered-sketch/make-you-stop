import * as FR from "./finished_reel_pilot.mjs";
import { ensureCoreSchema } from "./core_schema.js";

// Trusted Make ingress only. Live mode deliberately disabled until independently verified.
const json = (data,status=200) => new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
const safeId = x => typeof x==="string" && /^[A-Za-z0-9_-]{1,200}$/.test(x);
async function hash(s){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,"0")).join("").slice(0,24);}
export async function registerPaidCheckout(request,env){
  if(!env.UPLOAD_SECRET || request.headers.get("Authorization") !== "Bearer "+env.UPLOAD_SECRET) return json({success:false,error:"Unauthorized"},401);
  let b;try{b=await request.json();}catch{return json({success:false,error:"Invalid JSON"},400);}
  const s=b?.checkout_session;
  if(!s || s.livemode!==false || s.payment_status!=="paid" || s.status!=="complete" ||
    !safeId(s.id) || !s.id.startsWith("cs_test_") || !safeId(b.product_key) ||
    !Number.isSafeInteger(s.amount_total) || s.amount_total<0 ||
    !/^[a-z]{3}$/.test(s.currency||"")) return json({success:false,error:"Verified paid Sandbox checkout required"},409);
  // New offer must match exact trusted Stripe line items, not simply USD 39.
  const isFinished=b.product_key===FR.KEY;
  if(isFinished&&(!FR.checkoutAvailable(env)||!FR.exactPayment(b)||s.payment_link!==FR.sandboxPaymentLink(env).id))return json({success:false,error:"Finished Unboxing Sandbox product identity not verified"},409);
  if(!isFinished&&FR.mentionsFinishedPurchase(b))return json({success:false,error:"Finished Unboxing purchase cannot be registered as another product"},409);
  // Existing eight offers retain their original checks.
  const LAYER_ONE_SANDBOX_AMOUNTS = Object.freeze({
    hooks:1900, image_words:900, what_to_say_guide:900, storyboard:1200,
    storyboard_showcase:2200, unboxing_product_reveal:1900, guide_ebook:2900, video_reel:3900, [FR.KEY]:3900
  });
  if (!Object.hasOwn(LAYER_ONE_SANDBOX_AMOUNTS,b.product_key) ||
      s.currency !== "usd" || s.amount_total !== LAYER_ONE_SANDBOX_AMOUNTS[b.product_key]) {
    return json({success:false,error:"Sandbox product or amount does not match approved Layer 1 offer"},409);
  }
  const email=s.customer_details?.email;
  if(typeof email!=="string" || email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({success:false,error:"Checkout email required"},400);
  const stripeCustomer=s.customer||null;
  if(stripeCustomer && (!safeId(stripeCustomer)||!stripeCustomer.startsWith("cus_"))) return json({success:false,error:"Invalid Stripe customer"},400);
  const orderId="ord_"+await hash(s.id);
  const customerId="cust_"+await hash(stripeCustomer||email);
  const name=typeof s.customer_details?.name==="string"?s.customer_details.name.slice(0,300):null;
  const paymentIntent=s.payment_intent||null;
  if(paymentIntent && !safeId(paymentIntent)) return json({success:false,error:"Invalid payment intent"},400);
  // Do not take brand ownership from untrusted checkout metadata; preserve existing brand links.
  await ensureCoreSchema(env);
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS checkout_payment_records (
    checkout_session_id TEXT PRIMARY KEY, order_id TEXT NOT NULL UNIQUE, customer_id TEXT NOT NULL,
    livemode INTEGER NOT NULL CHECK(livemode IN (0,1)), payment_status TEXT NOT NULL,
    amount_total INTEGER NOT NULL, currency TEXT NOT NULL, stripe_customer_id TEXT,
    stripe_payment_intent_id TEXT, source TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT(datetime('now'))
  )`).run();
  const existing=await env.DB.prepare("SELECT customer_id,brand_id,product_key,checkout_session_id,stripe_checkout_session_id FROM orders WHERE order_id=?").bind(orderId).first();
  if(existing && (existing.customer_id!==customerId || (existing.product_key && existing.product_key!==b.product_key) ||
    (existing.checkout_session_id && existing.checkout_session_id!==s.id) ||
    (existing.stripe_checkout_session_id && existing.stripe_checkout_session_id!==s.id))) return json({success:false,error:"Existing order identity conflict"},409);
  // Metadata may select an existing owned brand, but may never create or transfer ownership.
  const requestedBrand=s.metadata?.brand_id || null;
  if(requestedBrand && !safeId(requestedBrand)) return json({success:false,error:"Invalid brand reference"},400);
  if(existing?.brand_id && requestedBrand && existing.brand_id!==requestedBrand) return json({success:false,error:"Existing order brand conflict"},409);
  const newBrand=isFinished&&!existing?.brand_id&&!requestedBrand;
  const brandId=existing?.brand_id || requestedBrand || (newBrand?"brand_"+await hash("finished_unboxing|"+orderId):null);
  if(brandId&&!newBrand){
    const owned=await env.DB.prepare("SELECT brand_id FROM brands WHERE brand_id=? AND customer_id=?").bind(brandId,customerId).first();
    if(!owned) return json({success:false,error:"Brand ownership requires review"},409);
  }
  const previous=await env.DB.prepare("SELECT * FROM checkout_payment_records WHERE checkout_session_id=?").bind(s.id).first();
  if(previous && (previous.order_id!==orderId || previous.customer_id!==customerId || previous.livemode!==0 || previous.amount_total!==s.amount_total || previous.currency!==s.currency)) return json({success:false,error:"Payment record conflict"},409);
  if(isFinished)await env.DB.prepare("CREATE TABLE IF NOT EXISTS finished_unboxing_payments(order_id TEXT PRIMARY KEY,checkout_session_id TEXT NOT NULL UNIQUE,stripe_product_id TEXT NOT NULL,stripe_price_id TEXT NOT NULL)").run();
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO customers(customer_id,email,customer_email,name,stripe_customer_id,source)
      VALUES(?,?,?,?,?,'stripe_sandbox') ON CONFLICT(customer_id) DO NOTHING`).bind(customerId,email,email,name,stripeCustomer),
    ...(newBrand?[env.DB.prepare("INSERT INTO brands(brand_id,customer_id,brand_name,source) VALUES(?,?,?,'finished_unboxing_sandbox') ON CONFLICT(brand_id) DO NOTHING").bind(brandId,customerId,name||"Customer brand")]:[]),
    env.DB.prepare(`INSERT INTO orders(order_id,customer_id,brand_id,customer_email,checkout_session_id,stripe_checkout_session_id,
      stripe_payment_intent_id,stripe_customer_id,payment_status,amount_total,currency,product_key,product_selected,source)
      VALUES(?,?,?,?,?,?,?,?,'paid',?,?,?,?,'stripe_sandbox')
      ON CONFLICT(order_id) DO UPDATE SET brand_id=COALESCE(orders.brand_id,excluded.brand_id),amount_total=excluded.amount_total,currency=excluded.currency,
      stripe_checkout_session_id=excluded.stripe_checkout_session_id,stripe_payment_intent_id=excluded.stripe_payment_intent_id,
      stripe_customer_id=excluded.stripe_customer_id,product_key=excluded.product_key,updated_at=datetime('now')
      WHERE orders.customer_id=excluded.customer_id AND (orders.product_key IS NULL OR orders.product_key=excluded.product_key) AND (orders.brand_id IS NULL OR orders.brand_id=excluded.brand_id)`)
      .bind(orderId,customerId,brandId,email,s.id,s.id,paymentIntent,stripeCustomer,s.amount_total,s.currency,b.product_key,b.product_key),
    env.DB.prepare(`INSERT INTO checkout_payment_records(checkout_session_id,order_id,customer_id,livemode,payment_status,amount_total,currency,stripe_customer_id,stripe_payment_intent_id,source)
      VALUES(?,?,?,0,'paid',?,?,?,?, 'trusted_make_sandbox') ON CONFLICT(checkout_session_id) DO NOTHING`)
      .bind(s.id,orderId,customerId,s.amount_total,s.currency,stripeCustomer,paymentIntent),
    ...(isFinished?[env.DB.prepare("INSERT OR IGNORE INTO finished_unboxing_payments(order_id,checkout_session_id,stripe_product_id,stripe_price_id) VALUES(?,?,?,?)").bind(orderId,s.id,FR.PRODUCT,FR.PRICE)]:[])
  ]);
  const saved=await env.DB.prepare("SELECT customer_id,brand_id,product_key FROM orders WHERE order_id=?").bind(orderId).first();
  if(!saved || saved.customer_id!==customerId || saved.product_key!==b.product_key || (saved.brand_id||null)!==brandId) return json({success:false,error:"Order registration conflict"},409);
  const history=await env.DB.prepare("SELECT COUNT(*) AS count FROM checkout_payment_records WHERE customer_id=? AND livemode=0 AND payment_status='paid'").bind(customerId).first();
  return json({success:true,order_id:orderId,customer_id:customerId,brand_id:brandId,product_key:b.product_key,livemode:false,sandbox_paid_orders:Number(history?.count||0),sandbox_returning_customer:Number(history?.count||0)>1,live_delivery_enabled:false});
}
