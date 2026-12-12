// Trusted approved-output mapping for the optional interactive renderer.
const required=(v,label)=>{if(typeof v!=="string"||!v.trim())throw Error("Missing approved "+label);return v};
const optional=v=>typeof v==="string"?v:"";
export function buildStoryboardEditorModel(product,c,media,origin,localKey){
 if(!["storyboard","storyboard_showcase"].includes(product)||!/^job_[a-f0-9]{24}$/.test(localKey))throw Error("Invalid storyboard identity");
 if(!Array.isArray(c?.directions)||c.directions.length!==2)throw Error("Expected two directions");
 const roles=["Hook","Setup","Action","Payoff","CTA"];
 const directions=c.directions.map(d=>{
  if(!Array.isArray(d.five_stage_flow)||d.five_stage_flow.length!==5)throw Error("Expected five stages");
  return {name:required(d.direction_name,"direction"),hook:required(d.hook,"hook"),emotionalAngle:required(d.emotional_angle,"emotion"),payoff:required(d.payoff,"payoff"),shots:d.five_stage_flow.map((s,i)=>({role:roles[i],beat:required(s.story_beat,"story beat"),camera:required(s.shot_visual_direction,"camera"),words:optional(s.on_screen_text),guidance:required(s.filming_guidance,"filming")}))};
 });
 if(product==="storyboard_showcase"){
  const f=c.showcase?.showcase_frames;
  if(!Array.isArray(f)||f.length<3||f.length>5||!Array.isArray(media)||media.length!==f.length||![1,2].includes(c.selected_direction_index))throw Error("Incomplete approved showcase");
  const selected=directions[c.selected_direction_index-1];
  directions.push({name:"Visual showcase — "+selected.name,hook:selected.hook,shots:f.map((x,i)=>{
   const m=media[i];
   if(x.frame_number!==i+1||m?.kind!=="image"||!/^\/native-media\/[a-f0-9]{64}\/[0-9]{1,3}\/view$/.test(m.view_path))throw Error("Invalid verified frame");
   return {role:"Frame "+(i+1),beat:required(x.visual_description,"visual description")+"\n"+required(x.subject_action,"subject action"),camera:required(x.camera_shot_direction,"camera")+"\n"+required(x.framing,"framing"),words:optional(x.on_screen_text),guidance:required(x.filming_guidance,"filming"),image:origin+m.view_path,imageAlt:m.label};
  })});
 }
 return {title:product==="storyboard"?"Your Storyboard Pack":"Your Storyboard + Showcase",localKey,directions};
}
