// Live commercial ingress only. Install in a separate inactive scenario.
// Inputs: session (retrieved directly from live Stripe, expanded line_items), event_session_id, event_type, event_livemode.
const approved=[
  {
    "key": "ugc_creator_kit",
    "id": "price_1UmTzAGZQVWpdUHRsDijiJsP",
    "product": "mys_ugc_creator_kit_v1",
    "amount": 1900
  },
  {
    "key": "ugc_creator_kit",
    "id": "price_1UmU4SGZQVWpdUHRApbqYkaj",
    "product": "mys_ugc_creator_kit_v1",
    "amount": 2900
  },
  {
    "key": "faceless_storytelling_kit",
    "id": "price_1UmU0OGZQVWpdUHRtzizTEaS",
    "product": "mys_faceless_storytelling_kit_v1",
    "amount": 1900
  },
  {
    "key": "faceless_storytelling_kit",
    "id": "price_1UmU4UGZQVWpdUHRJ7ofaMBD",
    "product": "mys_faceless_storytelling_kit_v1",
    "amount": 2900
  },
  {
    "key": "live_creator_kit",
    "id": "price_1UmU0QGZQVWpdUHRI5Ea91X7",
    "product": "mys_live_creator_kit_v1",
    "amount": 1900
  },
  {
    "key": "live_creator_kit",
    "id": "price_1UmU4WGZQVWpdUHRQxu78LCp",
    "product": "mys_live_creator_kit_v1",
    "amount": 2900
  },
  {
    "key": "academy_creator",
    "id": "price_1UmU0SGZQVWpdUHRcAggByIH",
    "product": "mys_academy_creator_v1",
    "amount": 9900
  },
  {
    "key": "academy_creator",
    "id": "price_1UmU4YGZQVWpdUHRKpIYqXdL",
    "product": "mys_academy_creator_v1",
    "amount": 14900
  },
  {
    "key": "academy_ugc",
    "id": "price_1UmU0UGZQVWpdUHRVlFnJYPj",
    "product": "mys_academy_ugc_v1",
    "amount": 7900
  },
  {
    "key": "academy_ugc",
    "id": "price_1UmU4aGZQVWpdUHRjkm2D8Ux",
    "product": "mys_academy_ugc_v1",
    "amount": 11900
  },
  {
    "key": "academy_live",
    "id": "price_1UmU0XGZQVWpdUHRp66lZ2fJ",
    "product": "mys_academy_live_v1",
    "amount": 4900
  },
  {
    "key": "academy_live",
    "id": "price_1UmU4cGZQVWpdUHREnkfXhzL",
    "product": "mys_academy_live_v1",
    "amount": 7900
  },
  {
    "key": "academy_small_business",
    "id": "price_1UmU0ZGZQVWpdUHRfM3MdiNC",
    "product": "mys_academy_small_business_v1",
    "amount": 9900
  },
  {
    "key": "academy_small_business",
    "id": "price_1UmU4dGZQVWpdUHROcUQWXVQ",
    "product": "mys_academy_small_business_v1",
    "amount": 14900
  },
  {
    "key": "academy_digital_business",
    "id": "price_1UmU0bGZQVWpdUHRA4OxuANb",
    "product": "mys_academy_digital_business_v1",
    "amount": 9900
  },
  {
    "key": "academy_digital_business",
    "id": "price_1UmU4fGZQVWpdUHRE0g5yR6j",
    "product": "mys_academy_digital_business_v1",
    "amount": 14900
  },
  {
    "key": "academy_complete",
    "id": "price_1UmU0dGZQVWpdUHR7MtKLgzj",
    "product": "mys_academy_complete_v1",
    "amount": 19900
  },
  {
    "key": "academy_complete",
    "id": "price_1UmU4hGZQVWpdUHRDmrTlgst",
    "product": "mys_academy_complete_v1",
    "amount": 29900
  },
  {
    "key": "beauty_grwm_kit",
    "id": "price_1UmU0fGZQVWpdUHRQtPs6DRn",
    "product": "mys_beauty_grwm_kit_v1",
    "amount": 1900
  },
  {
    "key": "beauty_grwm_kit",
    "id": "price_1UmU4jGZQVWpdUHRy5sujbM4",
    "product": "mys_beauty_grwm_kit_v1",
    "amount": 2900
  },
  {
    "key": "comedy_pov_kit",
    "id": "price_1UmU0hGZQVWpdUHR3kEkygyt",
    "product": "mys_comedy_pov_kit_v1",
    "amount": 1900
  },
  {
    "key": "comedy_pov_kit",
    "id": "price_1UmU4lGZQVWpdUHR2xakMys9",
    "product": "mys_comedy_pov_kit_v1",
    "amount": 2900
  },
  {
    "key": "fitness_transformation_kit",
    "id": "price_1UmU0jGZQVWpdUHRIZbBjhsF",
    "product": "mys_fitness_transformation_kit_v1",
    "amount": 1900
  },
  {
    "key": "fitness_transformation_kit",
    "id": "price_1UmU4nGZQVWpdUHR4J6p64Sx",
    "product": "mys_fitness_transformation_kit_v1",
    "amount": 2900
  },
  {
    "key": "travel_lifestyle_kit",
    "id": "price_1UmU0kGZQVWpdUHR9ZbRVxbb",
    "product": "mys_travel_lifestyle_kit_v1",
    "amount": 1900
  },
  {
    "key": "travel_lifestyle_kit",
    "id": "price_1UmU4pGZQVWpdUHRAeRd7p1X",
    "product": "mys_travel_lifestyle_kit_v1",
    "amount": 2900
  },
  {
    "key": "diy_crafts_kit",
    "id": "price_1UmU10GZQVWpdUHRNYuownoS",
    "product": "mys_diy_crafts_kit_v1",
    "amount": 1900
  },
  {
    "key": "diy_crafts_kit",
    "id": "price_1UmU4rGZQVWpdUHR5pqySsel",
    "product": "mys_diy_crafts_kit_v1",
    "amount": 2900
  },
  {
    "key": "small_business_toolkit",
    "id": "price_1UmU12GZQVWpdUHRUYHlTeGj",
    "product": "mys_small_business_toolkit_v1",
    "amount": 1900
  },
  {
    "key": "small_business_toolkit",
    "id": "price_1UmU4tGZQVWpdUHRKlWiBiCa",
    "product": "mys_small_business_toolkit_v1",
    "amount": 2900
  },
  {
    "key": "food_recipe_kit",
    "id": "price_1UmU14GZQVWpdUHRL3MwgVP8",
    "product": "mys_food_recipe_kit_v1",
    "amount": 1900
  },
  {
    "key": "food_recipe_kit",
    "id": "price_1UmU4vGZQVWpdUHRwfavmoI3",
    "product": "mys_food_recipe_kit_v1",
    "amount": 2900
  },
  {
    "key": "finance_education_kit",
    "id": "price_1UmU16GZQVWpdUHREq7TnWRo",
    "product": "mys_finance_education_kit_v1",
    "amount": 1900
  },
  {
    "key": "finance_education_kit",
    "id": "price_1UmU4wGZQVWpdUHRjrabBQ9M",
    "product": "mys_finance_education_kit_v1",
    "amount": 2900
  },
  {
    "key": "fashion_styling_kit",
    "id": "price_1UmU18GZQVWpdUHRQUpSyQkB",
    "product": "mys_fashion_styling_kit_v1",
    "amount": 1900
  },
  {
    "key": "fashion_styling_kit",
    "id": "price_1UmU4yGZQVWpdUHRjKAmbSsM",
    "product": "mys_fashion_styling_kit_v1",
    "amount": 2900
  },
  {
    "key": "tech_ai_tutorial_kit",
    "id": "price_1UmU1BGZQVWpdUHRMAKt2zQ6",
    "product": "mys_tech_ai_tutorial_kit_v1",
    "amount": 1900
  },
  {
    "key": "tech_ai_tutorial_kit",
    "id": "price_1UmU9kGZQVWpdUHRfE5lCNwr",
    "product": "mys_tech_ai_tutorial_kit_v1",
    "amount": 2900
  },
  {
    "key": "tiktok_shop_preparation",
    "id": "price_1UmU1DGZQVWpdUHRq0bJi060",
    "product": "mys_tiktok_shop_preparation_v1",
    "amount": 1200
  },
  {
    "key": "tiktok_shop_preparation",
    "id": "price_1UmU9mGZQVWpdUHRNGuL87LK",
    "product": "mys_tiktok_shop_preparation_v1",
    "amount": 1900
  },
  {
    "key": "ugc_business",
    "id": "price_1UmU1FGZQVWpdUHR2247sODm",
    "product": "mys_ugc_business_v1",
    "amount": 1200
  },
  {
    "key": "ugc_business",
    "id": "price_1UmU9oGZQVWpdUHRjroul8oy",
    "product": "mys_ugc_business_v1",
    "amount": 1900
  },
  {
    "key": "analytics_tracker",
    "id": "price_1UmU1HGZQVWpdUHR1uFJBB61",
    "product": "mys_analytics_tracker_v1",
    "amount": 1200
  },
  {
    "key": "analytics_tracker",
    "id": "price_1UmU9qGZQVWpdUHRg4SNwWB5",
    "product": "mys_analytics_tracker_v1",
    "amount": 1900
  },
  {
    "key": "pricing_launch",
    "id": "price_1UmU1JGZQVWpdUHRlMhwglWe",
    "product": "mys_pricing_launch_v1",
    "amount": 1200
  },
  {
    "key": "pricing_launch",
    "id": "price_1UmU9sGZQVWpdUHRDtZ7eer5",
    "product": "mys_pricing_launch_v1",
    "amount": 1900
  },
  {
    "key": "marketing_starter",
    "id": "price_1UmU1LGZQVWpdUHR1PSl1YlE",
    "product": "mys_marketing_starter_v1",
    "amount": 1200
  },
  {
    "key": "marketing_starter",
    "id": "price_1UmU9tGZQVWpdUHR6MZKt7z2",
    "product": "mys_marketing_starter_v1",
    "amount": 1900
  },
  {
    "key": "social_setup",
    "id": "price_1UmU1NGZQVWpdUHRAfirekla",
    "product": "mys_social_setup_v1",
    "amount": 1200
  },
  {
    "key": "social_setup",
    "id": "price_1UmU9vGZQVWpdUHRQBBRQooK",
    "product": "mys_social_setup_v1",
    "amount": 1900
  },
  {
    "key": "creator_toolbox",
    "id": "price_1UmU1PGZQVWpdUHRGqaLSLO2",
    "product": "mys_creator_toolbox_v1",
    "amount": 1200
  },
  {
    "key": "creator_toolbox",
    "id": "price_1UmU9xGZQVWpdUHREvquvqBI",
    "product": "mys_creator_toolbox_v1",
    "amount": 1900
  },
  {
    "key": "affiliate_starter",
    "id": "price_1UmU1eGZQVWpdUHRao70Qp3B",
    "product": "mys_affiliate_starter_v1",
    "amount": 1200
  },
  {
    "key": "affiliate_starter",
    "id": "price_1UmU9zGZQVWpdUHRTV9ZS8M4",
    "product": "mys_affiliate_starter_v1",
    "amount": 1900
  },
  {
    "key": "creator_challenge",
    "id": "price_1UmU1gGZQVWpdUHR0kSG19iy",
    "product": "mys_creator_challenge_v1",
    "amount": 1200
  },
  {
    "key": "creator_challenge",
    "id": "price_1UmUA1GZQVWpdUHR6ZGPVcGH",
    "product": "mys_creator_challenge_v1",
    "amount": 1900
  },
  {
    "key": "beginner_creator_starter_bundle",
    "id": "price_1UmU1iGZQVWpdUHRR4dEw7u1",
    "product": "mys_beginner_creator_starter_bundle_v1",
    "amount": 2900
  },
  {
    "key": "beginner_creator_starter_bundle",
    "id": "price_1UmUADGZQVWpdUHRExfehR9r",
    "product": "mys_beginner_creator_starter_bundle_v1",
    "amount": 3900
  },
  {
    "key": "ugc_business_creator_bundle",
    "id": "price_1UmU1kGZQVWpdUHR56rVt1ZJ",
    "product": "mys_ugc_business_creator_bundle_v1",
    "amount": 3900
  },
  {
    "key": "ugc_business_creator_bundle",
    "id": "price_1UmUAFGZQVWpdUHRhs7cMIOK",
    "product": "mys_ugc_business_creator_bundle_v1",
    "amount": 5900
  },
  {
    "key": "faceless_creator_bundle",
    "id": "price_1UmU1mGZQVWpdUHReNl6zyWL",
    "product": "mys_faceless_creator_bundle_v1",
    "amount": 2900
  },
  {
    "key": "faceless_creator_bundle",
    "id": "price_1UmUAHGZQVWpdUHRCH4CKaqA",
    "product": "mys_faceless_creator_bundle_v1",
    "amount": 4900
  },
  {
    "key": "affiliate_social_selling_bundle",
    "id": "price_1UmU1oGZQVWpdUHRiElvDkcT",
    "product": "mys_affiliate_social_selling_bundle_v1",
    "amount": 3900
  },
  {
    "key": "affiliate_social_selling_bundle",
    "id": "price_1UmUAKGZQVWpdUHRLFxWABV6",
    "product": "mys_affiliate_social_selling_bundle_v1",
    "amount": 5900
  },
  {
    "key": "small_business_marketing_bundle",
    "id": "price_1UmU1qGZQVWpdUHRcCSEDKAN",
    "product": "mys_small_business_marketing_bundle_v1",
    "amount": 3900
  },
  {
    "key": "small_business_marketing_bundle",
    "id": "price_1UmUAMGZQVWpdUHRq3x07NgE",
    "product": "mys_small_business_marketing_bundle_v1",
    "amount": 5900
  },
  {
    "key": "digital_business_launch_bundle",
    "id": "price_1UmU1sGZQVWpdUHR26yS1VFD",
    "product": "mys_digital_business_launch_bundle_v1",
    "amount": 3900
  },
  {
    "key": "digital_business_launch_bundle",
    "id": "price_1UmUAOGZQVWpdUHREj5DJ1Uv",
    "product": "mys_digital_business_launch_bundle_v1",
    "amount": 6900
  },
  {
    "key": "complete_visual_storyboard_library",
    "id": "price_1UmU1uGZQVWpdUHRuFp7L3SL",
    "product": "mys_complete_visual_storyboard_library_v1",
    "amount": 5900
  },
  {
    "key": "complete_visual_storyboard_library",
    "id": "price_1UmUAQGZQVWpdUHR8zsA7n3A",
    "product": "mys_complete_visual_storyboard_library_v1",
    "amount": 9900
  },
  {
    "key": "tiktok_ready_creator_ebook",
    "id": "price_1UmU1wGZQVWpdUHR63zcuogN",
    "product": "mys_tiktok_ready_creator_ebook_v1",
    "amount": 1900
  },
  {
    "key": "tiktok_ready_creator_ebook",
    "id": "price_1UmUASGZQVWpdUHR47IjeOeR",
    "product": "mys_tiktok_ready_creator_ebook_v1",
    "amount": 2900
  },
  {
    "key": "tiktok_ready_business_ebook",
    "id": "price_1UmU1yGZQVWpdUHRgVinxbGt",
    "product": "mys_tiktok_ready_business_ebook_v1",
    "amount": 2900
  },
  {
    "key": "tiktok_ready_business_ebook",
    "id": "price_1UmUAUGZQVWpdUHRxcXMk476",
    "product": "mys_tiktok_ready_business_ebook_v1",
    "amount": 3900
  },
  {
    "key": "tiktok_ready_complete_bundle",
    "id": "price_1UmU20GZQVWpdUHRDdn6Zfc3",
    "product": "mys_tiktok_ready_complete_bundle_v1",
    "amount": 3900
  },
  {
    "key": "tiktok_ready_complete_bundle",
    "id": "price_1UmUAWGZQVWpdUHRze1uj0ll",
    "product": "mys_tiktok_ready_complete_bundle_v1",
    "amount": 5900
  },
  {
    "key": "2027_creative_vault",
    "id": "price_1UmU23GZQVWpdUHRPW0CqPpq",
    "product": "mys_2027_creative_vault_v1",
    "amount": 9700
  }
];
const deny=()=>({allowed:false,session_id:null,product_key:null,price_id:null});
let s;try{s=typeof input.session==="string"?JSON.parse(input.session):input.session;}catch{return deny();}
const list=s?.line_items,l=list?.data?.[0],p=l?.price,o=approved.find(x=>x.id===p?.id);
if(!o||input.event_type!=="checkout.session.completed"||input.event_livemode!==true||!/^cs_live_[A-Za-z0-9_]{1,180}$/.test(s?.id||"")||s.id!==input.event_session_id||s.livemode!==true||s.mode!=="payment"||s.status!=="complete"||s.payment_status!=="paid"||s.amount_total!==o.amount||s.currency!=="usd"||typeof s.customer_details?.email!=="string"||!/^\S+@\S+\.\S+$/.test(s.customer_details.email)||list?.has_more!==false||!Array.isArray(list.data)||list.data.length!==1||l.quantity!==1||p.product!==o.product||p.unit_amount!==o.amount||p.currency!=="usd"||p.livemode!==true||p.type!=="one_time")return deny();
return {allowed:true,session_id:s.id,product_key:o.key,price_id:o.id};
