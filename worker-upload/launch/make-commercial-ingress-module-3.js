// Make module #3 replacement. Use unchanged session and event_session_id inputs.
// Sandbox only. Worker independently re-verifies the payment and its own allowlist.
const approved = [
  {
    "key": "ugc_creator_kit",
    "tier": "standard",
    "id": "price_1Um1OiAnwF3j2X3xL6Q7BOg4",
    "product": "mys_ugc_creator_kit_v1",
    "amount": 2900
  },
  {
    "key": "ugc_creator_kit",
    "tier": "christmas",
    "id": "price_1UmEH7AnwF3j2X3x8MWoNrcu",
    "product": "mys_ugc_creator_kit_v1",
    "amount": 1900
  },
  {
    "key": "faceless_storytelling_kit",
    "tier": "standard",
    "id": "price_1Um1OjAnwF3j2X3xuzTu23P8",
    "product": "mys_faceless_storytelling_kit_v1",
    "amount": 2900
  },
  {
    "key": "faceless_storytelling_kit",
    "tier": "christmas",
    "id": "price_1UmEH9AnwF3j2X3x5KdEbryt",
    "product": "mys_faceless_storytelling_kit_v1",
    "amount": 1900
  },
  {
    "key": "live_creator_kit",
    "tier": "standard",
    "id": "price_1Um1OlAnwF3j2X3xBuikqc13",
    "product": "mys_live_creator_kit_v1",
    "amount": 2900
  },
  {
    "key": "live_creator_kit",
    "tier": "christmas",
    "id": "price_1UmEHBAnwF3j2X3x322Tjall",
    "product": "mys_live_creator_kit_v1",
    "amount": 1900
  },
  {
    "key": "academy_creator",
    "tier": "legacy",
    "id": "price_1Um1OnAnwF3j2X3xY8XDIREu",
    "product": "mys_academy_creator_v1",
    "amount": 19900
  },
  {
    "key": "academy_creator",
    "tier": "standard",
    "id": "price_1UmEJAAnwF3j2X3xXll14xof",
    "product": "mys_academy_creator_v1",
    "amount": 14900
  },
  {
    "key": "academy_creator",
    "tier": "christmas",
    "id": "price_1UmEHDAnwF3j2X3xQMx1awbh",
    "product": "mys_academy_creator_v1",
    "amount": 9900
  },
  {
    "key": "academy_ugc",
    "tier": "legacy",
    "id": "price_1Um1OpAnwF3j2X3xZzpYVxHz",
    "product": "mys_academy_ugc_v1",
    "amount": 14900
  },
  {
    "key": "academy_ugc",
    "tier": "standard",
    "id": "price_1UmEJCAnwF3j2X3xNRvcSuap",
    "product": "mys_academy_ugc_v1",
    "amount": 11900
  },
  {
    "key": "academy_ugc",
    "tier": "christmas",
    "id": "price_1UmEHFAnwF3j2X3xEjSc2si8",
    "product": "mys_academy_ugc_v1",
    "amount": 7900
  },
  {
    "key": "academy_live",
    "tier": "legacy",
    "id": "price_1Um1OrAnwF3j2X3xqSbuYh8r",
    "product": "mys_academy_live_v1",
    "amount": 9900
  },
  {
    "key": "academy_live",
    "tier": "standard",
    "id": "price_1UmEJFAnwF3j2X3xaRtzZoeB",
    "product": "mys_academy_live_v1",
    "amount": 7900
  },
  {
    "key": "academy_live",
    "tier": "christmas",
    "id": "price_1UmEHHAnwF3j2X3xQS6soHXM",
    "product": "mys_academy_live_v1",
    "amount": 4900
  },
  {
    "key": "academy_small_business",
    "tier": "legacy",
    "id": "price_1Um1OtAnwF3j2X3xL7S5ZDmt",
    "product": "mys_academy_small_business_v1",
    "amount": 19900
  },
  {
    "key": "academy_small_business",
    "tier": "standard",
    "id": "price_1UmEJGAnwF3j2X3xuRVlJaeO",
    "product": "mys_academy_small_business_v1",
    "amount": 14900
  },
  {
    "key": "academy_small_business",
    "tier": "christmas",
    "id": "price_1UmEHJAnwF3j2X3xTq8sFqGb",
    "product": "mys_academy_small_business_v1",
    "amount": 9900
  },
  {
    "key": "academy_digital_business",
    "tier": "legacy",
    "id": "price_1Um1OvAnwF3j2X3xwrveQNqO",
    "product": "mys_academy_digital_business_v1",
    "amount": 19900
  },
  {
    "key": "academy_digital_business",
    "tier": "standard",
    "id": "price_1UmEJIAnwF3j2X3x2b1LrNHl",
    "product": "mys_academy_digital_business_v1",
    "amount": 14900
  },
  {
    "key": "academy_digital_business",
    "tier": "christmas",
    "id": "price_1UmEHLAnwF3j2X3xSIxrFG4r",
    "product": "mys_academy_digital_business_v1",
    "amount": 9900
  },
  {
    "key": "academy_complete",
    "tier": "legacy",
    "id": "price_1Um1OxAnwF3j2X3xupyWetwY",
    "product": "mys_academy_complete_v1",
    "amount": 59900
  },
  {
    "key": "academy_complete",
    "tier": "standard",
    "id": "price_1UmEJKAnwF3j2X3xhdRKJ9LO",
    "product": "mys_academy_complete_v1",
    "amount": 29900
  },
  {
    "key": "academy_complete",
    "tier": "christmas",
    "id": "price_1UmEHNAnwF3j2X3xxVkkQbzc",
    "product": "mys_academy_complete_v1",
    "amount": 19900
  },
  {
    "key": "beauty_grwm_kit",
    "tier": "standard",
    "id": "price_1Um6dHAnwF3j2X3xj6cRZle0",
    "product": "mys_beauty_grwm_kit_v1",
    "amount": 2900
  },
  {
    "key": "beauty_grwm_kit",
    "tier": "christmas",
    "id": "price_1UmEGwAnwF3j2X3x1Y3hYDyX",
    "product": "mys_beauty_grwm_kit_v1",
    "amount": 1900
  },
  {
    "key": "comedy_pov_kit",
    "tier": "standard",
    "id": "price_1Um6dPAnwF3j2X3xfJokBMWo",
    "product": "mys_comedy_pov_kit_v1",
    "amount": 2900
  },
  {
    "key": "comedy_pov_kit",
    "tier": "christmas",
    "id": "price_1UmEHPAnwF3j2X3x8npwUAxF",
    "product": "mys_comedy_pov_kit_v1",
    "amount": 1900
  },
  {
    "key": "fitness_transformation_kit",
    "tier": "standard",
    "id": "price_1Um6dRAnwF3j2X3xefYScbIp",
    "product": "mys_fitness_transformation_kit_v1",
    "amount": 2900
  },
  {
    "key": "fitness_transformation_kit",
    "tier": "christmas",
    "id": "price_1UmEHRAnwF3j2X3xVAO0N5kh",
    "product": "mys_fitness_transformation_kit_v1",
    "amount": 1900
  },
  {
    "key": "travel_lifestyle_kit",
    "tier": "standard",
    "id": "price_1Um6dSAnwF3j2X3xqTEc4Gpc",
    "product": "mys_travel_lifestyle_kit_v1",
    "amount": 2900
  },
  {
    "key": "travel_lifestyle_kit",
    "tier": "christmas",
    "id": "price_1UmEHSAnwF3j2X3xhUtSn0z5",
    "product": "mys_travel_lifestyle_kit_v1",
    "amount": 1900
  },
  {
    "key": "diy_crafts_kit",
    "tier": "standard",
    "id": "price_1Um6dUAnwF3j2X3xiQNP8WaR",
    "product": "mys_diy_crafts_kit_v1",
    "amount": 2900
  },
  {
    "key": "diy_crafts_kit",
    "tier": "christmas",
    "id": "price_1UmEHdAnwF3j2X3xhpeMEFr1",
    "product": "mys_diy_crafts_kit_v1",
    "amount": 1900
  },
  {
    "key": "small_business_toolkit",
    "tier": "standard",
    "id": "price_1Um6dWAnwF3j2X3xiw9BezwV",
    "product": "mys_small_business_toolkit_v1",
    "amount": 2900
  },
  {
    "key": "small_business_toolkit",
    "tier": "christmas",
    "id": "price_1UmEHfAnwF3j2X3xfVQyFR3F",
    "product": "mys_small_business_toolkit_v1",
    "amount": 1900
  },
  {
    "key": "food_recipe_kit",
    "tier": "standard",
    "id": "price_1Um6dXAnwF3j2X3x6tGkkg39",
    "product": "mys_food_recipe_kit_v1",
    "amount": 2900
  },
  {
    "key": "food_recipe_kit",
    "tier": "christmas",
    "id": "price_1UmEHhAnwF3j2X3xLREMCOHU",
    "product": "mys_food_recipe_kit_v1",
    "amount": 1900
  },
  {
    "key": "finance_education_kit",
    "tier": "standard",
    "id": "price_1Um6dZAnwF3j2X3xqyvdAd6Y",
    "product": "mys_finance_education_kit_v1",
    "amount": 2900
  },
  {
    "key": "finance_education_kit",
    "tier": "christmas",
    "id": "price_1UmEHjAnwF3j2X3xRlASI6YW",
    "product": "mys_finance_education_kit_v1",
    "amount": 1900
  },
  {
    "key": "fashion_styling_kit",
    "tier": "standard",
    "id": "price_1Um6daAnwF3j2X3x1GinAUpZ",
    "product": "mys_fashion_styling_kit_v1",
    "amount": 2900
  },
  {
    "key": "fashion_styling_kit",
    "tier": "christmas",
    "id": "price_1UmEHlAnwF3j2X3xtotPYiwV",
    "product": "mys_fashion_styling_kit_v1",
    "amount": 1900
  },
  {
    "key": "tech_ai_tutorial_kit",
    "tier": "standard",
    "id": "price_1Um6dcAnwF3j2X3xXIgW8hbg",
    "product": "mys_tech_ai_tutorial_kit_v1",
    "amount": 2900
  },
  {
    "key": "tech_ai_tutorial_kit",
    "tier": "christmas",
    "id": "price_1UmEHmAnwF3j2X3xtikZ5opo",
    "product": "mys_tech_ai_tutorial_kit_v1",
    "amount": 1900
  },
  {
    "key": "tiktok_shop_preparation",
    "tier": "standard",
    "id": "price_1Um6deAnwF3j2X3xiGPmxUAb",
    "product": "mys_tiktok_shop_preparation_v1",
    "amount": 1900
  },
  {
    "key": "tiktok_shop_preparation",
    "tier": "christmas",
    "id": "price_1UmEHoAnwF3j2X3xdIDAUDnO",
    "product": "mys_tiktok_shop_preparation_v1",
    "amount": 1200
  },
  {
    "key": "ugc_business",
    "tier": "standard",
    "id": "price_1Um6dfAnwF3j2X3xSwdjqpbd",
    "product": "mys_ugc_business_v1",
    "amount": 1900
  },
  {
    "key": "ugc_business",
    "tier": "christmas",
    "id": "price_1UmEHqAnwF3j2X3x2wkl2UZL",
    "product": "mys_ugc_business_v1",
    "amount": 1200
  },
  {
    "key": "analytics_tracker",
    "tier": "standard",
    "id": "price_1Um6dhAnwF3j2X3x0XIMI3hL",
    "product": "mys_analytics_tracker_v1",
    "amount": 1900
  },
  {
    "key": "analytics_tracker",
    "tier": "christmas",
    "id": "price_1UmEHsAnwF3j2X3x2oWzyfTs",
    "product": "mys_analytics_tracker_v1",
    "amount": 1200
  },
  {
    "key": "pricing_launch",
    "tier": "standard",
    "id": "price_1Um6diAnwF3j2X3x02ianOjo",
    "product": "mys_pricing_launch_v1",
    "amount": 1900
  },
  {
    "key": "pricing_launch",
    "tier": "christmas",
    "id": "price_1UmEHuAnwF3j2X3xk3dzy3Ne",
    "product": "mys_pricing_launch_v1",
    "amount": 1200
  },
  {
    "key": "marketing_starter",
    "tier": "standard",
    "id": "price_1Um6dkAnwF3j2X3xFsz9h1KH",
    "product": "mys_marketing_starter_v1",
    "amount": 1900
  },
  {
    "key": "marketing_starter",
    "tier": "christmas",
    "id": "price_1UmEHwAnwF3j2X3xzfRsiiNn",
    "product": "mys_marketing_starter_v1",
    "amount": 1200
  },
  {
    "key": "social_setup",
    "tier": "standard",
    "id": "price_1Um6dlAnwF3j2X3xMlRPzaVw",
    "product": "mys_social_setup_v1",
    "amount": 1900
  },
  {
    "key": "social_setup",
    "tier": "christmas",
    "id": "price_1UmEHyAnwF3j2X3xj2pORAai",
    "product": "mys_social_setup_v1",
    "amount": 1200
  },
  {
    "key": "creator_toolbox",
    "tier": "standard",
    "id": "price_1Um6dnAnwF3j2X3x5n91dtmM",
    "product": "mys_creator_toolbox_v1",
    "amount": 1900
  },
  {
    "key": "creator_toolbox",
    "tier": "christmas",
    "id": "price_1UmEHzAnwF3j2X3xHLWnCMdS",
    "product": "mys_creator_toolbox_v1",
    "amount": 1200
  },
  {
    "key": "affiliate_starter",
    "tier": "standard",
    "id": "price_1Um6doAnwF3j2X3xBXse1b9G",
    "product": "mys_affiliate_starter_v1",
    "amount": 1900
  },
  {
    "key": "affiliate_starter",
    "tier": "christmas",
    "id": "price_1UmEIAAnwF3j2X3xMA4zWMgw",
    "product": "mys_affiliate_starter_v1",
    "amount": 1200
  },
  {
    "key": "creator_challenge",
    "tier": "standard",
    "id": "price_1Um6dqAnwF3j2X3xAF3fS4NT",
    "product": "mys_creator_challenge_v1",
    "amount": 1900
  },
  {
    "key": "creator_challenge",
    "tier": "christmas",
    "id": "price_1UmEICAnwF3j2X3xTccPtOu1",
    "product": "mys_creator_challenge_v1",
    "amount": 1200
  },
  {
    "key": "beginner_creator_starter_bundle",
    "tier": "standard",
    "id": "price_1Um6hRAnwF3j2X3xO15EGSYE",
    "product": "mys_beginner_creator_starter_bundle_v1",
    "amount": 3900
  },
  {
    "key": "beginner_creator_starter_bundle",
    "tier": "christmas",
    "id": "price_1UmEIEAnwF3j2X3xVmlDYBcW",
    "product": "mys_beginner_creator_starter_bundle_v1",
    "amount": 2900
  },
  {
    "key": "ugc_business_creator_bundle",
    "tier": "standard",
    "id": "price_1Um6hTAnwF3j2X3xqoJQtWM2",
    "product": "mys_ugc_business_creator_bundle_v1",
    "amount": 5900
  },
  {
    "key": "ugc_business_creator_bundle",
    "tier": "christmas",
    "id": "price_1UmEIFAnwF3j2X3xKIua7wgm",
    "product": "mys_ugc_business_creator_bundle_v1",
    "amount": 3900
  },
  {
    "key": "faceless_creator_bundle",
    "tier": "standard",
    "id": "price_1Um6hVAnwF3j2X3xuFVMXQEV",
    "product": "mys_faceless_creator_bundle_v1",
    "amount": 4900
  },
  {
    "key": "faceless_creator_bundle",
    "tier": "christmas",
    "id": "price_1UmEIHAnwF3j2X3xUYRYGhTb",
    "product": "mys_faceless_creator_bundle_v1",
    "amount": 2900
  },
  {
    "key": "affiliate_social_selling_bundle",
    "tier": "standard",
    "id": "price_1Um6hXAnwF3j2X3xMOrDf1fy",
    "product": "mys_affiliate_social_selling_bundle_v1",
    "amount": 5900
  },
  {
    "key": "affiliate_social_selling_bundle",
    "tier": "christmas",
    "id": "price_1UmEIJAnwF3j2X3xZeuc70Ny",
    "product": "mys_affiliate_social_selling_bundle_v1",
    "amount": 3900
  },
  {
    "key": "small_business_marketing_bundle",
    "tier": "standard",
    "id": "price_1Um6hZAnwF3j2X3xR8itSyhx",
    "product": "mys_small_business_marketing_bundle_v1",
    "amount": 5900
  },
  {
    "key": "small_business_marketing_bundle",
    "tier": "christmas",
    "id": "price_1UmEILAnwF3j2X3xzI4QtrnI",
    "product": "mys_small_business_marketing_bundle_v1",
    "amount": 3900
  },
  {
    "key": "digital_business_launch_bundle",
    "tier": "standard",
    "id": "price_1Um6haAnwF3j2X3xssQrf7gP",
    "product": "mys_digital_business_launch_bundle_v1",
    "amount": 6900
  },
  {
    "key": "digital_business_launch_bundle",
    "tier": "christmas",
    "id": "price_1UmEIMAnwF3j2X3xSKTfUNzP",
    "product": "mys_digital_business_launch_bundle_v1",
    "amount": 3900
  },
  {
    "key": "complete_visual_storyboard_library",
    "tier": "standard",
    "id": "price_1Um6hcAnwF3j2X3xQNLehHiS",
    "product": "mys_complete_visual_storyboard_library_v1",
    "amount": 9900
  },
  {
    "key": "complete_visual_storyboard_library",
    "tier": "christmas",
    "id": "price_1UmEIOAnwF3j2X3xS1GUxBIe",
    "product": "mys_complete_visual_storyboard_library_v1",
    "amount": 5900
  },
  {
    "key": "tiktok_ready_creator_ebook",
    "tier": "standard",
    "id": "price_1UlFb9AnwF3j2X3xPvgaz9Vm",
    "product": "mys_tiktok_ready_creator_ebook_v1",
    "amount": 2900
  },
  {
    "key": "tiktok_ready_creator_ebook",
    "tier": "christmas",
    "id": "price_1UmEIQAnwF3j2X3xiAOYRAK4",
    "product": "mys_tiktok_ready_creator_ebook_v1",
    "amount": 1900
  },
  {
    "key": "tiktok_ready_business_ebook",
    "tier": "standard",
    "id": "price_1UlFb7AnwF3j2X3xOnmqOVQ4",
    "product": "mys_tiktok_ready_business_ebook_v1",
    "amount": 3900
  },
  {
    "key": "tiktok_ready_business_ebook",
    "tier": "christmas",
    "id": "price_1UmEISAnwF3j2X3xckaVYvMu",
    "product": "mys_tiktok_ready_business_ebook_v1",
    "amount": 2900
  },
  {
    "key": "tiktok_ready_complete_bundle",
    "tier": "standard",
    "id": "price_1UlFbBAnwF3j2X3xO9BDW0R7",
    "product": "mys_tiktok_ready_complete_bundle_v1",
    "amount": 5900
  },
  {
    "key": "tiktok_ready_complete_bundle",
    "tier": "christmas",
    "id": "price_1UmEIUAnwF3j2X3xX9huo0qX",
    "product": "mys_tiktok_ready_complete_bundle_v1",
    "amount": 3900
  },
  {
    "key": "2027_creative_vault",
    "tier": "christmas",
    "id": "price_1UmEIbAnwF3j2X3xQpTab7e4",
    "product": "mys_2027_creative_vault_v1",
    "amount": 9700
  }
];
let s;try{s=typeof input.session==='string'?JSON.parse(input.session):input.session}catch{return {allowed:false,session_id:null};}
const lines=s?.line_items,l=lines?.data?.[0],p=l?.price;
const offer=approved.find(o=>o.id===p?.id);
const allowed=!!(offer&&typeof s.id==='string'&&/^cs_test_[A-Za-z0-9_]{1,180}$/.test(s.id)&&s.id===input.event_session_id&&s.livemode===false&&s.status==='complete'&&s.payment_status==='paid'&&s.amount_total===offer.amount&&s.currency==='usd'&&s.customer_details?.email?.toLowerCase()==='hello@makeyoustop.com'&&lines?.has_more===false&&Array.isArray(lines.data)&&lines.data.length===1&&l.quantity===1&&(typeof p.product==='string'?p.product:p.product?.id)===offer.product&&p.unit_amount===offer.amount&&p.currency==='usd');
return {allowed,session_id:allowed?s.id:null,product_key:allowed?offer.key:null,price_id:allowed?offer.id:null};
