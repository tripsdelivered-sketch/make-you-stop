// Offline recovery contract test using Node's actual URLSearchParams.
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const src=await readFile(new URL("../src/commercial_fulfilment.js",import.meta.url),"utf8");
const start=src.indexOf("function liveIntentBinding("),end=src.indexOf("async function commercialLiveRoute",start);
assert.ok(start>=0&&end>start);
const bind=new Function(src.slice(start,end)+"\nreturn liveIntentBinding;")();
const offer={key:"beauty_grwm_kit",stripe_price_id:"price_SYNTHETIC"};
const request_id="request_SYNTHETIC_1234";
const session={id:"cs_live_SYNTHETIC",client_reference_id:request_id,metadata:{mys_release:"commercial_live_v1",mys_product_key:offer.key},created:10001};
const intent={request_id,product_key:offer.key,price_id:offer.stripe_price_id,created_at:10000,session_id:null,payload:new URLSearchParams({mode:"payment",client_reference_id:request_id,"line_items[0][price]":offer.stripe_price_id,"line_items[0][quantity]":"1","metadata[mys_release]":"commercial_live_v1","metadata[mys_product_key]":offer.key}).toString()};
test("recover unbound matching paid session",()=>assert.equal(bind(intent,session,offer),"recover"));
test("accept existing matching binding",()=>assert.equal(bind({...intent,session_id:session.id},session,offer),"bound"));
for(const patch of [{request_id:"wrong"},{product_key:"hooks"},{price_id:"wrong"},{session_id:"cs_live_OTHER"},{payload:""},{created_at:20000}])test("reject mismatched intent "+Object.keys(patch)[0],()=>assert.throws(()=>bind({...intent,...patch},session,offer)));
for(const patch of [{client_reference_id:"wrong"},{metadata:{}},{created:999999},{created:null}])test("reject mismatched session "+JSON.stringify(patch),()=>assert.throws(()=>bind(intent,{...session,...patch},offer)));
test("reject missing intent",()=>assert.throws(()=>bind(null,session,offer)));
