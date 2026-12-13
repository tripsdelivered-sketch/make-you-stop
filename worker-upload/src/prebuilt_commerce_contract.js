// Isolated commercial entitlement validation. No payment or delivery side effects.
// All offers remain disabled until approved resource manifests and Stripe IDs exist.
export const PREBUILT_OFFERS = Object.freeze([
  {
    "key": "ugc_creator_kit",
    "stripe_product_id": "mys_ugc_creator_kit_v1",
    "stripe_price_id": "price_1Um1OiAnwF3j2X3xL6Q7BOg4",
    "layer": 3,
    "amount": 2900,
    "currency": "usd",
    "resources": [
      "ugc_creator_kit"
    ],
    "enabled": false
  },
  {
    "key": "faceless_storytelling_kit",
    "stripe_product_id": "mys_faceless_storytelling_kit_v1",
    "stripe_price_id": "price_1Um1OjAnwF3j2X3xuzTu23P8",
    "layer": 3,
    "amount": 2900,
    "currency": "usd",
    "resources": [
      "faceless_storytelling_kit"
    ],
    "enabled": false
  },
  {
    "key": "live_creator_kit",
    "stripe_product_id": "mys_live_creator_kit_v1",
    "stripe_price_id": "price_1Um1OlAnwF3j2X3xBuikqc13",
    "layer": 3,
    "amount": 2900,
    "currency": "usd",
    "resources": [
      "live_creator_kit"
    ],
    "enabled": false
  },
  {
    "key": "academy_creator",
    "stripe_product_id": "mys_academy_creator_v1",
    "stripe_price_id": "price_1Um1OnAnwF3j2X3xY8XDIREu",
    "layer": 4,
    "amount": 19900,
    "currency": "usd",
    "resources": [
      "lesson_audience",
      "lesson_hooks",
      "lesson_image_words",
      "lesson_camera",
      "lesson_storyboard",
      "lesson_showcase",
      "lesson_video",
      "lesson_reveal",
      "lesson_guides",
      "lesson_live",
      "lesson_selling",
      "lesson_brand",
      "lesson_planning",
      "lesson_analytics",
      "lesson_digital_products",
      "lesson_automation"
    ],
    "enabled": false
  },
  {
    "key": "academy_ugc",
    "stripe_product_id": "mys_academy_ugc_v1",
    "stripe_price_id": "price_1Um1OpAnwF3j2X3xZzpYVxHz",
    "layer": 4,
    "amount": 14900,
    "currency": "usd",
    "resources": [
      "lesson_audience",
      "lesson_hooks",
      "lesson_camera",
      "lesson_storyboard",
      "lesson_showcase",
      "lesson_video",
      "lesson_reveal",
      "lesson_selling",
      "lesson_ugc_business"
    ],
    "enabled": false
  },
  {
    "key": "academy_live",
    "stripe_product_id": "mys_academy_live_v1",
    "stripe_price_id": "price_1Um1OrAnwF3j2X3xqSbuYh8r",
    "layer": 4,
    "amount": 9900,
    "currency": "usd",
    "resources": [
      "lesson_audience",
      "lesson_camera",
      "lesson_live",
      "lesson_selling",
      "lesson_reveal",
      "lesson_planning"
    ],
    "enabled": false
  },
  {
    "key": "academy_small_business",
    "stripe_product_id": "mys_academy_small_business_v1",
    "stripe_price_id": "price_1Um1OtAnwF3j2X3xL7S5ZDmt",
    "layer": 4,
    "amount": 19900,
    "currency": "usd",
    "resources": [
      "lesson_audience",
      "lesson_brand",
      "lesson_hooks",
      "lesson_image_words",
      "lesson_camera",
      "lesson_storyboard",
      "lesson_video",
      "lesson_reveal",
      "lesson_selling",
      "lesson_planning",
      "lesson_analytics"
    ],
    "enabled": false
  },
  {
    "key": "academy_digital_business",
    "stripe_product_id": "mys_academy_digital_business_v1",
    "stripe_price_id": "price_1Um1OvAnwF3j2X3xwrveQNqO",
    "layer": 4,
    "amount": 19900,
    "currency": "usd",
    "resources": [
      "lesson_audience",
      "lesson_guides",
      "lesson_digital_products",
      "lesson_commerce",
      "lesson_automation",
      "lesson_brand",
      "lesson_selling",
      "lesson_analytics"
    ],
    "enabled": false
  },
  {
    "key": "academy_complete",
    "stripe_product_id": "mys_academy_complete_v1",
    "stripe_price_id": "price_1Um1OxAnwF3j2X3xupyWetwY",
    "layer": 4,
    "amount": 59900,
    "currency": "usd",
    "resources": [
      "lesson_audience",
      "lesson_hooks",
      "lesson_image_words",
      "lesson_camera",
      "lesson_storyboard",
      "lesson_showcase",
      "lesson_video",
      "lesson_reveal",
      "lesson_guides",
      "lesson_live",
      "lesson_selling",
      "lesson_brand",
      "lesson_planning",
      "lesson_analytics",
      "lesson_digital_products",
      "lesson_automation",
      "lesson_ugc_business",
      "lesson_commerce"
    ],
    "enabled": false
  }
].map(o=>Object.freeze({...o,resources:Object.freeze(o.resources)})));
export function validatePrebuiltPurchase(session,lines,offer,manifest){
 if(!offer||offer.enabled!==true||![3,4].includes(offer.layer)||!offer.stripe_price_id||!offer.stripe_product_id)throw Error("Offer not released");
 if(!session||session.livemode!==false||session.status!=="complete"||session.payment_status!=="paid"||!/^cs_test_[A-Za-z0-9_]+$/.test(session.id||"")||session.amount_total!==offer.amount||session.currency!==offer.currency)throw Error("Verified matching paid Sandbox session required");
 if(!Array.isArray(lines)||lines.length!==1||lines[0].quantity!==1||lines[0].price?.id!==offer.stripe_price_id||lines[0].price?.product!==offer.stripe_product_id||lines[0].price?.unit_amount!==offer.amount||lines[0].price?.currency!==offer.currency)throw Error("Stripe line item mismatch");
 const email=session.customer_details?.email;if(typeof email!=="string"||email.length>254||!/^\S+@\S+\.\S+$/.test(email))throw Error("Customer email required");
 if(!Array.isArray(manifest)||manifest.length!==offer.resources.length||new Set(offer.resources).size!==offer.resources.length||new Set(manifest.map(r=>r.key)).size!==manifest.length)throw Error("Incomplete resource manifest");
 for(const key of offer.resources){const r=manifest.find(x=>x.key===key);if(!r||r.status!=="verified"||r.owner!=="make_you_stop"||!Number.isSafeInteger(r.size)||r.size<=0||!/^digital-library\/[a-z0-9_-]+\/v[1-9][0-9]*\/[a-z0-9_.-]+$/.test(r.r2_key||"")||! /^[a-f0-9]{64}$/.test(r.sha256||""))throw Error("Unverified purchased resource");}
 return {checkout_session_id:session.id,product_key:offer.key,layer:offer.layer,amount:offer.amount,currency:offer.currency,resources:manifest.map(r=>({key:r.key,r2_key:r.r2_key,sha256:r.sha256})),dispatch_personalised_engine:false};
}
