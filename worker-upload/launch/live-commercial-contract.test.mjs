// Offline regression tests; no external requests or payments.
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const load=async path=>import("data:text/javascript;base64,"+Buffer.from(await readFile(new URL(path,import.meta.url),"utf8")).toString("base64"));
const {LIVE_COMMERCIAL_PRICES:rows,matchLiveCommercialPrice:match,validateLiveCommercialPayment:validate}=await load("../src/live_commercial_prices.js");
const cat=JSON.parse(await readFile(new URL("../src/live_catalogue.json",import.meta.url),"utf8"));
const env={PREBUILT_LIVE_ENABLED:"true",PREBUILT_LIVE_PRODUCTS:cat.offers.map(o=>o.key).join(",")};
test("exact commercial catalogue; no Layer 1 leakage",()=>{
 const expected=cat.offers.flatMap(o=>["christmas","standard","launch"].filter(t=>o[t]).map(t=>({key:o.key,tier:t,id:o[t].id,product:o.stripe_product_id,amount:o[t].amount,resources:o.resources,layer:o.layer})));
 assert.deepEqual(rows,expected);assert.equal(rows.length,78);assert.equal(new Set(rows.map(o=>o.id)).size,78);
 for(const p of cat.personalised_offers)assert.equal(match(p.price.id,env),null);
});
for(const row of rows)test(row.key+" "+row.tier+" payment contract",()=>{
 const o=match(row.id,env);assert.ok(o);assert.equal(match(row.id,{}),null);assert.equal(match(row.id,{...env,PREBUILT_LIVE_PRODUCTS:""}),null);
 const s={id:"cs_live_SYNTHETIC",livemode:true,mode:"payment",status:"complete",payment_status:"paid",amount_total:o.amount,currency:"usd",customer_details:{email:"test@example.com"}};
 const p={id:o.stripe_price_id,product:o.stripe_product_id,unit_amount:o.amount,currency:"usd",livemode:true,type:"one_time"};
 const l={has_more:false,data:[{quantity:1,price:p}]};
 assert.equal(validate(s,l,o),true);
 for(const patch of [{livemode:false},{id:"cs_test_SYNTHETIC"},{mode:"subscription"},{status:"open"},{payment_status:"unpaid"},{amount_total:o.amount-1},{currency:"aud"},{customer_details:{email:"invalid"}}])assert.throws(()=>validate({...s,...patch},l,o));
 for(const patch of [{id:"price_invalid"},{product:"prod_invalid"},{unit_amount:o.amount+1},{currency:"aud"},{livemode:false},{type:"recurring"}])assert.throws(()=>validate(s,{...l,data:[{quantity:1,price:{...p,...patch}}]},o));
 assert.throws(()=>validate(s,{...l,has_more:true},o));assert.throws(()=>validate(s,{...l,data:[{quantity:2,price:p}]},o));assert.throws(()=>validate(s,{...l,data:[]},o));
});
