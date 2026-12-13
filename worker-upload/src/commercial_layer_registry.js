// Planning metadata only. This registry does not authorize purchases, dispatch, or deployment.
export const COMMERCIAL_LAYERS=Object.freeze([
 Object.freeze({id:1,key:"personalised_creative",status:"controlled_sandbox_testing",products:Object.freeze(["hooks","image_words","what_to_say_guide","storyboard","storyboard_showcase","video_reel","unboxing_product_reveal","guide_ebook"]),fulfilment:"personalised",existing_routes_preserved:true}),
 Object.freeze({id:2,key:"specialist_creative_services",status:"existing_scope_deferred",offers:Object.freeze(["TikTok Shop Ready","Business Ready","Creator Ready","Brand / UGC"]),fulfilment:"reviewed_specialist",existing_routes_preserved:true}),
 Object.freeze({id:3,key:"ready_made_digital_products",status:"planned",checkout_enabled:false,fulfilment:"prebuilt_reusable_assets"}),
 Object.freeze({id:4,key:"self_paced_academies",status:"planned",checkout_enabled:false,fulfilment:"prebuilt_training_entitlements",coaching:false,programmes:Object.freeze(["creator","ugc","live","small_business","digital_business","complete"])})
]);
