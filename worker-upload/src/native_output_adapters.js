// Pure approved-output adapter. No generation, network, payment or persistence.
// Only use with canonical verified creative output and verified brief.
import {validateUnboxingVisualPlan,attachUnboxingVisualView} from "./unboxing_visual_runtime.mjs";
const txt=v=>typeof v==="string"&&v.trim()?v:null;
const block=(title,body,copyable=false)=>{if(!txt(body))throw Error("Missing approved "+title);return {title,body,copyable}};
const optional=(title,body,copyable=false)=>txt(body)?[block(title,body,copyable)]:[];
const array=(v,n)=>{if(!Array.isArray(v)||v.length!==n)throw Error("Unexpected approved item count");return v};
export function storyboardView(c,ctx){
 const directions=array(c?.directions,2);
 const names=directions.map(d=>{if(!txt(d.direction_name))throw Error("Missing direction name");return d.direction_name});
 const primary=directions.map((d,i)=>block(names[i],d.hook,true));
 const overview=directions.flatMap((d,i)=>[block(names[i]+" — emotional angle",d.emotional_angle),block(names[i]+" — payoff",d.payoff),...optional(names[i]+" — CTA",d.cta_direction,true)]);
 const story=directions.flatMap((d,i)=>array(d.five_stage_flow,5).flatMap((s,j)=>[
 block(names[i]+" — stage "+(j+1),s.story_beat),
 block("Shot / visual direction",s.shot_visual_direction),
 ...optional("On-screen text",s.on_screen_text,true),
 block("Filming guidance",s.filming_guidance)
 ]));
 const filming=directions.flatMap((d,i)=>{if(!Array.isArray(d.filming_notes)||!d.filming_notes.length)throw Error("Missing filming notes");return d.filming_notes.map((note,j)=>block(names[i]+" — filming note "+(j+1),note))});
 return {version:1,channel:"website",niche:ctx.niche,platform:ctx.platform,brief:[block("Your brief",ctx.brief),...optional("Audience",ctx.audience),...optional("Goal",ctx.desired_outcome)],primary,sections:[{id:"directions",blocks:overview},{id:"story",blocks:story},{id:"filming",blocks:filming}],media:[]};
}

const items=(title,v,copyable=false)=>{
 if(!Array.isArray(v)||v.some(x=>!txt(x)))throw Error("Invalid approved "+title);
 return v.map((x,i)=>block(title+" "+(i+1),x,copyable));
};
const view=(ctx,primary,sections,media=[])=>({version:1,channel:"website",niche:ctx.niche,platform:ctx.platform,brief:[block("Your brief",ctx.brief),...optional("Audience",ctx.audience),...optional("Goal",ctx.desired_outcome)],primary,sections,media});
export function whatToSayView(c,ctx){
 return view(ctx,[block(c.title,c.what_to_say,true)],[
 {id:"opening",blocks:[block("Opening",c.opening,true),block("Objective",c.objective),block("Audience",c.audience)]},
 {id:"talking",blocks:[block("What to say",c.what_to_say,true),...items("Key point",c.key_points),...items("Show or do",c.show_or_do),...optional("CTA",c.cta,true)]},
 {id:"delivery",blocks:[block("Timing and pacing",c.timing_pacing),...items("Direct to camera",c.direct_to_camera_moments),...items("Delivery guidance",c.delivery_guidance),...items("Natural voice",c.natural_voice_guidance)]}
 ]);
}
export function unboxingView(c,ctx,media=[]){
 if(!Array.isArray(c.scenes)||c.scenes.length<3||c.scenes.length>20)throw Error("Expected approved reveal scenes");
 if(!Number.isInteger(c.duration_seconds)||c.duration_seconds<1||c.duration_seconds>60||c.scenes.some((s,i)=>s.scene_number!==i+1||!Number.isInteger(s.duration_seconds)||s.duration_seconds<1)||c.scenes.reduce((n,s)=>n+s.duration_seconds,0)!==c.duration_seconds)throw Error("Invalid reveal timing");
 const shots=c.scenes.flatMap(s=>[block("Scene "+s.scene_number+" — "+s.story_role+" ("+s.duration_seconds+"s)",s.story_beat),block("Visual direction",s.visual_direction),...optional("On-screen wording",s.on_screen_text,true),...optional("Suggested spoken wording",s.voiceover,true),block("Subject focus",s.product_or_subject_focus)]);
 const filming=c.scenes.flatMap(s=>[block("Scene "+s.scene_number+" — visual intent",s.visual_intent),block("Transition",s.transition),block("Transition logic",s.transition_logic),block("Retention purpose",s.retention_purpose)]);
 const base=view(ctx,[block("Opening hook",c.hook,true),block("Reveal concept",c.concept)],[
 {id:"strategy",blocks:[block("Core message",c.core_message),block("Visual direction",c.visual_direction),...optional("CTA",c.cta,true),...items("On-screen wording",c.on_screen_text,true)]},
 {id:"shots",blocks:shots},
 {id:"filming",blocks:[...filming,...optional("Suggested audio direction (not included)",c.audio_direction)]}
 ]);
 const plan=validateUnboxingVisualPlan(c);
 const result=attachUnboxingVisualView(base,plan,media);
 if(!plan)return result;
 return {...result,unboxing_duration_seconds:c.duration_seconds,unboxing_scene_cards:c.scenes.map(s=>({scene_number:s.scene_number,duration_seconds:s.duration_seconds,role:s.story_role,what_to_film:s.visual_direction,story_beat:s.story_beat,overlay_text:s.on_screen_text||"",spoken_wording:s.voiceover||"",transition:s.transition})),unboxing_visual_direction:c.visual_direction,unboxing_audio_direction:c.audio_direction||"",unboxing_caption_starter:[c.core_message,c.cta].filter(txt).join("\n"),unboxing_cta:c.cta||""};
}

const requireMedia=(media,kind,count)=>{
 if(!Array.isArray(media)||media.length!==count||media.some(m=>m.kind!==kind))throw Error("Verified purchased media incomplete");
};
export function imageWordsView(c,ctx,media){
 if(![2,3].includes(c.slide_count))throw Error("Invalid slide count");
 requireMedia(media,"image",c.slide_count);
 const slides=array(c.slides,c.slide_count);
 if(slides.some((s,i)=>s.slide_number!==i+1))throw Error("Slide order mismatch");
 return view(ctx,[],[
 {id:"thinking",blocks:[block("Creative angle",c.overall_angle),block("Story pattern",c.story_pattern)]},
 {id:"usage",blocks:slides.flatMap(s=>[block("Slide "+s.slide_number+" — "+s.role,s.visual_direction),...optional("Approved overlay wording",s.overlay_text,true)])},
 {id:"platform",blocks:[block("Platform",c.platform),block("Design notes",c.design_notes),...optional("CTA direction",c.cta,true)]}
 ],media);
}
export function videoReelView(c,ctx,media){
 requireMedia(media,"video",1);
 const a=c.creative_contract;
 if(c.finished_video?.audio_mode!=="no_audio"||a.audio_choice?.resolved_mode!=="no_audio"||a.audio_choice?.voice_source!=="none"||a.audio_choice?.music_required!==false)throw Error("No-audio contract required");
 if(!Array.isArray(a.scenes)||!a.scenes.length||a.scenes.length>20||a.scenes.some((s,i)=>s.scene_number!==i+1||!Number.isInteger(s.duration_seconds)||s.duration_seconds<1)||a.scenes.reduce((n,s)=>n+s.duration_seconds,0)!==a.duration_seconds)throw Error("Invalid scene timing");
 return view(ctx,[block("Opening hook",a.hook,true)],[
 {id:"thinking",blocks:[block("Concept",a.concept),block("Core message",a.core_message),block("Visual direction",a.visual_direction)]},
 {id:"story",blocks:a.scenes.flatMap(s=>[block("Scene "+s.scene_number+" — "+s.story_role+" ("+s.duration_seconds+"s)",s.story_beat),block("Visual direction",s.visual_direction),...optional("On-screen wording",s.on_screen_text,true)])},
 {id:"usage",blocks:[block("Platform",a.platform),block("Format","9:16 vertical video; no included audio."),...optional("CTA",a.cta,true)]}
 ],media);
}
export function showcaseView(c,ctx,media){
 const base=storyboardView(c,ctx);
 const f=c.showcase?.showcase_frames;
 if(!Array.isArray(f)||f.length<3||f.length>5||f.some((x,i)=>x.frame_number!==i+1)||![1,2].includes(c.selected_direction_index))throw Error("Invalid showcase structure");
 requireMedia(media,"image",f.length);
 return view(ctx,base.primary,[
 {id:"directions",blocks:[...base.sections[0].blocks,...base.sections[1].blocks,block("Selected direction",c.directions[c.selected_direction_index-1].direction_name),block("Selection reason",c.selection_reason)]},
 {id:"showcase",blocks:f.flatMap(x=>[block("Frame "+x.frame_number,x.visual_description),block("Subject / action",x.subject_action),block("Camera",x.camera_shot_direction),block("Framing",x.framing),...optional("On-screen wording",x.on_screen_text,true),block("Filming guidance",x.filming_guidance)])},
 {id:"filming",blocks:[...base.sections[2].blocks,...items("Camera guidance",c.showcase.camera_shot_guide),...items("Phone filming tip",c.showcase.phone_filming_tips),...optional("Payoff / CTA",c.showcase.payoff_cta_guidance)]}
 ],media);
}
export function guideView(c,ctx,media){
 requireMedia(media,"document",1);
 if(c.knowledge_protection?.internal_system_details_excluded!==true||c.current_information_status?.requires_current_verification!==false||!Array.isArray(c.current_information_status?.source_placeholders)||c.current_information_status.source_placeholders.length)throw Error("Guide verification outstanding");
 if(!Array.isArray(c.sections)||!c.sections.length||!txt(c.guide_markdown))throw Error("Guide content missing");
 const chapters=c.sections.flatMap(s=>[block(s.heading,s.purpose),...items("Teaching point",s.teaching_points),...items("Practical example",s.practical_examples)]);
 const actions=c.sections.flatMap(s=>items(s.heading+" — action",s.actions));
 const checks=c.checklists.flatMap(s=>items(s.title,s.items));
 const takeaways=[block("Conclusion",c.conclusion),...c.callouts.map(x=>block(x.title,x.body))];
 return view(ctx,[block(c.title,c.introduction),...optional("Subtitle",c.subtitle)],[
 {id:"chapters",blocks:chapters},{id:"takeaways",blocks:takeaways},{id:"actions",blocks:[...actions,...checks,...optional("CTA",c.cta,true)]}
 ],media);
}
export const NATIVE_OUTPUT_ADAPTERS=Object.freeze({storyboard:storyboardView,what_to_say_guide:whatToSayView,unboxing_product_reveal:unboxingView,image_words:imageWordsView,video_reel:videoReelView,unboxing_finished_reel:videoReelView,storyboard_showcase:showcaseView,guide_ebook:guideView});
