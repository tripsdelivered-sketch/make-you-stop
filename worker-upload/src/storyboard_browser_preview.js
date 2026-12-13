// Synthetic, read-only browser fixture. No D1, order, payment, email or provider calls.
import { renderApprovedPresentation } from "./presentation_native.js";
import { PRESENTATION_TEMPLATES } from "./presentation_templates.js";
import {attachStoryboardReferences} from "./storyboard_reference_binding.js";
import {STORYBOARD_REFERENCE_CATALOGUE} from "./storyboard_reference_catalogue.js";
const origin="https://layer1-interactive-storyboard-20261213-make-you-stop-upload.make-you-stop.workers.dev";
export async function storyboardBrowserPreview(request,env){
 const u=new URL(request.url);
 if(u.origin!==origin||env.STORYBOARD_INTERACTIVE_PREVIEW!=="true"||request.method!=="GET")return new Response("Not found",{status:404});
 const shot=(role,beat,camera,words,guidance)=>({role,beat,camera,words,guidance});
 const model={title:"Make You Stop — interactive Storyboard demo",localKey:"synthetic-preview-v1",directions:[
 {name:"The smaller routine",hook:"What if your routine needed less?",shots:[
 shot("Hook","Recognise the frustration","Direct to camera","Too many steps?","Open with an expressive look into the lens."),
 shot("Setup","Show the skincare products","Close-up","Keep it simple","Arrange unbranded skincare products in natural light."),
 shot("Action","Demonstrate one step","Close-up","One step at a time","Film hands demonstrating the texture."),
 shot("Payoff","Show the finished routine","Medium shot","Make it yours","Keep the framing steady."),
 shot("CTA","Invite a response","Direct to camera","What would you keep?","Finish with eye contact.")]},
 {name:"Your everyday skincare favourites",hook:"Which skincare product do you always reach for first?",shots:[
 shot("Hook","Ask the viewer a question","Direct to camera","Your everyday favourite?","Look straight into the lens."),
 shot("Setup","Show your skincare product","Close-up","Start with what you have","Frame the product clearly."),
 shot("Action","Demonstrate application","Close-up","Show the real routine","Film one simple action."),
 shot("Payoff","Show the completed step","Medium shot","Keep it realistic","Avoid claims or before-and-after comparisons."),
 shot("CTA","Invite a comment","Direct to camera","Tell us your favourite step","Leave a short pause.")]}]};
 const refs=await attachStoryboardReferences(model,STORYBOARD_REFERENCE_CATALOGUE,env,origin,"beauty");
 if(refs.missing)return new Response("Required reference images unavailable",{status:503});
 const block=(title,body)=>({title,body});
 const sections=[
 {id:"directions",blocks:model.directions.map(d=>block(d.name,d.hook))},
 {id:"story",blocks:model.directions.map(d=>block(d.name,d.shots.map((s,i)=>(i+1)+". "+s.role+" — "+s.beat+"; "+s.camera+"; "+s.words).join("\n")))},
 {id:"filming",blocks:model.directions.map(d=>block(d.name,d.shots.map(s=>s.guidance).join("\n")))}];
 const html=renderApprovedPresentation({template_key:PRESENTATION_TEMPLATES.storyboard.template_key,native_view:{version:1,channel:"website",niche:"Beauty — synthetic test only",platform:"TikTok / Reels",brief:[block("Test brief","Synthetic demonstration. No customer order, payment or email.")],primary:[block("Your creative plan","Choose one of the two example directions, then open the interactive Storyboard.")],sections,media:[],storyboard_editor:model}},origin);
 return new Response(html,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src "+origin+"/storyboard-reference/ data: blob:; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"}});
}
