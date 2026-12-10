// Pure approved-output adapter. No generation, network, payment or persistence.
// Only use with canonical verified creative output and verified brief.
const txt=v=>typeof v==="string"&&v.trim()?v:null;
const block=(title,body,copyable=false)=>{if(!txt(body))throw Error("Missing approved "+title);return {title,body,copyable}};
const optional=(title,body,copyable=false)=>txt(body)?[block(title,body,copyable)]:[];
const array=(v,n)=>{if(!Array.isArray(v)||v.length!==n)throw Error("Unexpected approved item count");return v};
export function storyboardView(c,ctx){
 const directions=array(c?.directions,2);
 const names=directions.map(d=>{if(!txt(d.direction_name))throw Error("Missing direction name");return d.direction_name});
 const primary=directions.map((d,i)=>block(names[i],d.hook,true));
 const overview=directions.flatMap((d,i)=>[block(names[i]+" — emotional angle",d.emotional_angle),block(names[i]+" — payoff",d.payoff),block(names[i]+" — CTA",d.cta_direction,true)]);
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
export function unboxingView(c,ctx){
 if(!Array.isArray(c.scenes)||c.scenes.length<3||c.scenes.length>20)throw Error("Expected approved reveal scenes");
 if(!Number.isInteger(c.duration_seconds)||c.duration_seconds<1||c.duration_seconds>60||c.scenes.some((s,i)=>s.scene_number!==i+1||!Number.isInteger(s.duration_seconds)||s.duration_seconds<1)||c.scenes.reduce((n,s)=>n+s.duration_seconds,0)!==c.duration_seconds)throw Error("Invalid reveal timing");
 const shots=c.scenes.flatMap(s=>[block("Scene "+s.scene_number+" — "+s.story_role+" ("+s.duration_seconds+"s)",s.story_beat),block("Visual direction",s.visual_direction),...optional("On-screen wording",s.on_screen_text,true),...optional("Suggested spoken wording",s.voiceover,true),block("Subject focus",s.product_or_subject_focus)]);
 const filming=c.scenes.flatMap(s=>[block("Scene "+s.scene_number+" — visual intent",s.visual_intent),block("Transition",s.transition),block("Transition logic",s.transition_logic),block("Retention purpose",s.retention_purpose)]);
 return view(ctx,[block("Opening hook",c.hook,true),block("Reveal concept",c.concept)],[
 {id:"strategy",blocks:[block("Core message",c.core_message),block("Visual direction",c.visual_direction),...optional("CTA",c.cta,true),...items("On-screen wording",c.on_screen_text,true)]},
 {id:"shots",blocks:shots},
 {id:"filming",blocks:[...filming,...optional("Suggested audio direction (not included)",c.audio_direction)]}
 ]);
}
