import test from "node:test";import assert from "node:assert/strict";import {PREBUILT_OFFERS,validatePrebuiltPurchase} from "../src/prebuilt_commerce_contract.js";
const offer={...PREBUILT_OFFERS[0],enabled:true,stripe_price_id:"price_test",stripe_product_id:"prod_test"};
const session={id:"cs_test_example",livemode:false,status:"complete",payment_status:"paid",amount_total:offer.amount,currency:"usd",customer_details:{email:"example@example.com"}};
const lines=[{quantity:1,price:{id:"price_test",product:"prod_test",unit_amount:offer.amount,currency:"usd"}}];
const manifest=[{key:offer.resources[0],status:"verified",owner:"make_you_stop",size:100,r2_key:"digital-library/ugc_creator_kit/v1/kit.html",sha256:"a".repeat(64)}];
test("catalogue remains disabled",()=>assert.ok(PREBUILT_OFFERS.every(o=>!o.enabled)));
test("valid purchase never requests creative engine",()=>assert.equal(validatePrebuiltPurchase(session,lines,offer,manifest).dispatch_personalised_engine,false));
test("reject live unpaid wrong amount wrong currency and wrong line item",()=>{for(const patch of [{livemode:true},{payment_status:"unpaid"},{amount_total:1},{currency:"aud"}])assert.throws(()=>validatePrebuiltPurchase({...session,...patch},lines,offer,manifest));assert.throws(()=>validatePrebuiltPurchase(session,[{...lines[0],quantity:2}],offer,manifest));assert.throws(()=>validatePrebuiltPurchase(session,lines,offer,[]));assert.throws(()=>validatePrebuiltPurchase(session,lines,offer,[{...manifest[0],owner:"customer"}]));});
test("complete academy grants exactly the standalone package",()=>{const full=PREBUILT_OFFERS.find(o=>o.key==="academy_complete");assert.deepEqual(full.resources,["academy_complete_package"]);});

test("staged Stripe IDs are unique and remain disabled",()=>{assert.equal(PREBUILT_OFFERS.length,38);assert.equal(new Set(PREBUILT_OFFERS.map(o=>o.stripe_price_id)).size,38);assert.equal(new Set(PREBUILT_OFFERS.map(o=>o.key)).size,38);for(const o of PREBUILT_OFFERS){assert.equal(o.stripe_product_id,"mys_"+o.key+"_v1");assert.match(o.stripe_price_id,/^price_/);assert.equal(o.enabled,false);}});
