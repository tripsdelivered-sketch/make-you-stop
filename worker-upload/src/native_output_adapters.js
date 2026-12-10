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
