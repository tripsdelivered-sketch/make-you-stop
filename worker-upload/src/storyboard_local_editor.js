// Standalone prototype. Not connected to native delivery yet.
// Only trusted server-provided original images are accepted; replacement pixels stay in browser.
export const storyboardEditorCSS = `
.sb{background:#F4EEE5;color:#111111;padding:16px;border-radius:16px;font:16px/1.5 system-ui,sans-serif}
.sb h2,.sb h3{line-height:1.2}.sb h3{color:#ff7563}.sb header{background:#111111;color:#fff;padding:16px;border-radius:12px}
.sb .track{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;gap:12px;overscroll-behavior-inline:contain;padding:12px 0}
.sb .shot{box-sizing:border-box;flex:0 0 100%;min-width:0;scroll-snap-align:start;background:#fff;border-radius:12px;padding:14px}
.sb img{display:block;width:auto;height:auto;max-width:100%;max-height:480px;object-fit:contain;margin:0 auto 8px;border-radius:8px}.sb .brand-mark{display:flex;align-items:center;gap:8px;font-size:12px;font-weight:800;letter-spacing:.14em}.sb .stop-mark{display:inline-block;width:16px;height:16px;background:#FF5F4A;clip-path:polygon(29% 0,71% 0,100% 29%,100% 71%,71% 100%,29% 100%,0 71%,0 29%);flex:none}
.sb button,.sb .file-label{font:inherit;display:inline-block;background:#fff;color:#111111;border:1px solid #71685d;border-radius:8px;padding:10px;margin:3px;cursor:pointer}
.sb button:focus-visible,.sb input:focus-visible,.sb label:focus-within{outline:3px solid #c64935;outline-offset:2px}
.sb .accent{background:#111111;color:#fff}.sb .status{min-height:1.5em}.sb .controls{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between}
.sb .file-label input{width:100%;max-width:220px;display:block}.sb .shot p{overflow-wrap:anywhere}.sb .shot>strong{display:block;margin-top:12px}.sb progress{width:100%;height:12px;accent-color:#c64935}.sb .filming-summary{font-weight:600;color:#8f3427;margin:12px 0 4px}.sb .shot-feedback{font-size:13px;color:#9b392b;margin:4px 0;min-height:1em}.sb .shot h4{color:#a83d2e}.sb .file-label{box-sizing:border-box;max-width:100%}
@media(max-width:799px){.sb{padding:4px}.sb header{padding:12px}.sb .shot{padding:8px}.sb .shot h4{margin:6px 0 10px}.sb img{max-height:48vh;max-height:48svh}.sb .track{padding:8px 0}.sb .controls{gap:4px}.sb button,.sb .file-label{min-height:44px;box-sizing:border-box}.sb h2{margin:12px 0 8px}}
.sb [hidden]{display:none!important}.sb .shot-menu-group{background:#111111;color:#fff;border-radius:14px;padding:16px;margin:12px 0}.sb .shot-menu-group h3{color:#FF5F4A;margin:0 0 8px}.sb .shot-link{display:block;color:#fff;text-decoration:none;border-top:1px solid #555;padding:12px 4px;min-height:44px;font-weight:600}.sb .shot-link:focus-visible{outline:3px solid #FF5F4A}.sb .menu-progress{color:#fff;font-size:14px;margin:8px 0 0}.sb .shot-panel .track{max-width:640px;margin:auto}.sb .shot-panel .shot{flex:0 0 100%}
.sb .shot-visual,.sb .shot-guidance{min-width:0}.sb .shot-guidance{background:#111111;color:#fff;padding:16px;border-radius:12px}.sb .shot-guidance strong{display:block;color:#FF5F4A;margin-top:12px}.sb .shot-guidance strong:first-child{margin-top:0}.sb .shot-guidance label{display:block;margin-top:12px}.sb .overview-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,145px),1fr));gap:10px}.sb .overview-tile{display:flex;flex-direction:column;text-decoration:none;background:#111111;color:#fff;border-radius:10px;padding:10px;min-width:0}.sb .overview-tile img{height:clamp(100px,22vw,200px);max-width:100%;object-fit:contain}.sb .overview-tile strong{color:#FF5F4A}.sb .overview-tile span{font-size:13px}.sb .overview-tile:focus-visible{outline:3px solid #c64935}.sb .overview-group{margin:16px 0}.sb .overview-action{display:block;margin-top:8px;color:#fff;font-weight:700}.sb .overview-tile p{font-size:14px;margin:6px 0;overflow-wrap:anywhere}
@media(min-width:800px){.sb .shot-menu{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px}.sb .shot-panel .track{max-width:100%}.sb .shot-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:20px;align-items:start}.sb .overview-grid{grid-template-columns:repeat(5,minmax(0,1fr))}}
@media(max-width:799px){.sb .shot-guidance{margin-top:12px}.sb .overview-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
.sb .storyboard-actions{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.sb .storyboard-actions button{margin:0;background:#111111;color:#fff;border-color:#111111;font-weight:700;min-height:44px}.sb .storyboard-actions .overview-primary{background:#FF5F4A;color:#111111;border-color:#FF5F4A}.sb .storyboard-actions button:last-child{background:transparent;color:#a72d20;border-color:#a72d20}@media(max-width:799px){.sb .storyboard-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}.sb .storyboard-actions .overview-primary{grid-column:1/-1}}
@media(prefers-reduced-motion:reduce){.sb *{scroll-behavior:auto!important}}
`;
export function mountStoryboardEditor(root,model){
 if(!root||!model||typeof model.localKey!=="string"||!Array.isArray(model.directions))throw Error("Invalid storyboard model");
 const el=(tag,text,parent)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(parent)parent.append(n);return n};
 const button=(parent,label,fn)=>{const b=el("button",label,parent);b.type="button";b.addEventListener("click",fn);return b};
 const key="mys-storyboard-v1:"+model.localKey;
 let state={photos:{},done:{}};try{const s=JSON.parse(localStorage.getItem(key)||"null");if(s&&typeof s.photos==="object"&&s.photos&&typeof s.done==="object"&&s.done)state=s}catch{}
 const allowedData=s=>typeof s==="string"&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s);
 root.replaceChildren();root.classList.add("sb");
 const head=el("header",null,root);const brand=el("div",null,head);brand.className="brand-mark";const mark=el("span",null,brand);mark.className="stop-mark";mark.setAttribute("aria-hidden","true");brand.append("MAKE YOU STOP");el("h2",(model.title||"Your storyboard").replace(/^Make You Stop — /i,""),head);
 el("p","Choose any shot from the menu, then swipe left or right. Your replacement photos stay on this device. Save or export before clearing browser data.",head);
 const status=el("p","",root);status.className="status";status.setAttribute("role","status");
 const save=()=>{try{localStorage.setItem(key,JSON.stringify(state));status.textContent="Saved on this browser."}catch{status.textContent="Browser storage is full or unavailable. Download a copy before leaving."}};
 const actions=el("nav",null,root);actions.className="storyboard-actions";actions.setAttribute("aria-label","Storyboard actions");
 button(actions,"View Storyboard at a Glance",()=>showOverview()).className="overview-primary";
 button(actions,"Save on this device",save);
 const cards=[];
 const progressSummary=el("p","",root);progressSummary.className="filming-summary";progressSummary.setAttribute("role","status");
 const progressBar=el("progress",null,root);progressBar.setAttribute("aria-label","Overall filming progress");
 const updateFilmingProgress=()=>{const total=model.directions.reduce((n,d)=>n+(d.shots||[]).length,0);const count=model.directions.reduce((n,d,di)=>n+(d.shots||[]).filter((_,si)=>!!state.done[di+":"+si]).length,0);progressSummary.textContent=count+" of "+total+" shots filmed";progressBar.max=total||1;progressBar.value=count;};
 updateFilmingProgress();
 const menu=el("nav",null,root);menu.className="shot-menu";menu.setAttribute("aria-label","Choose your creative direction and shot");
 const panels=[];const overview=el("section",null,root);overview.className="storyboard-overview";overview.hidden=true;
 const showMenu=()=>{overview.hidden=true;menu.hidden=false;for(const p of panels)p.section.hidden=true;root.scrollIntoView({block:"start"});};
 const openShot=(di,si)=>{if(!panels[di])return;overview.hidden=true;menu.hidden=true;for(const [i,p] of panels.entries())p.section.hidden=i!==di;panels[di].go(si);root.scrollIntoView({block:"start"});};
 const showOverview=()=>{menu.hidden=true;for(const p of panels)p.section.hidden=true;overview.replaceChildren();overview.hidden=false;button(overview,"← All directions and shots",showMenu);el("h2","Your Storyboard at a Glance",overview);el("p","See your complete visual sequence. Select any frame to return to its filming instructions.",overview);for(const [di,d] of model.directions.entries()){const group=el("section",null,overview);group.className="overview-group";el("h3",d.name,group);if(d.hook)el("p",d.hook,group);const grid=el("div",null,group);grid.className="overview-grid";for(const [si,s] of (d.shots||[]).entries()){const id=di+":"+si;const tile=el("a",null,grid);tile.className="overview-tile";tile.href="#storyboard-shot-"+di+"-"+si;tile.addEventListener("click",e=>{e.preventDefault();openShot(di,si)});const src=allowedData(state.photos[id])?state.photos[id]:s.image;if(src){const image=el("img",null,tile);image.src=src;image.alt=s.imageAlt||"Shot reference";}el("strong",String(si+1).padStart(2,"0")+" — "+(s.role||"Shot"),tile);if(s.words)el("p",s.words,tile);el("span",state.done[id]?"✓ Filmed":"To film",tile);}}button(overview,"← All directions and shots",showMenu);root.scrollIntoView({block:"start"});};
 for(const [di,d] of model.directions.entries()){
  const group=el("div",null,menu);group.className="shot-menu-group";el("h3",d.name,group);el("p",d.hook,group);
  const section=el("section",null,root);section.className="shot-panel";section.hidden=true;button(section,"← All directions and shots",showMenu);el("h2",d.name,section);el("p",d.hook,section);
  if(d.emotionalAngle)el("p",d.emotionalAngle,section);if(d.payoff)el("p",d.payoff,section);
  const controls=el("div",null,section);controls.className="controls";
  const track=el("div",null,section);track.className="track";track.tabIndex=0;track.setAttribute("aria-label",d.name+" shots");
  const directionProgress=el("p","",section);directionProgress.className="filming-summary";directionProgress.setAttribute("role","status");
  const updateDirectionProgress=()=>{const shots=d.shots||[];directionProgress.textContent=shots.filter((_,si)=>!!state.done[di+":"+si]).length+" of "+shots.length+" shots filmed in this direction";};
  const menuProgress=el("p","",group);menuProgress.className="menu-progress";const refreshMenu=()=>{menuProgress.textContent=(d.shots||[]).filter((_,si)=>!!state.done[di+":"+si]).length+" of "+(d.shots||[]).length+" shots filmed";};refreshMenu();
  updateDirectionProgress();
  const progress=el("span","",controls);let position=0;const children=[];
  function go(i){if(!children.length)return;position=Math.min(children.length-1,Math.max(0,i));track.scrollTo({left:children[position].offsetLeft-track.firstElementChild.offsetLeft,behavior:"auto"});progress.textContent=(position+1)+" / "+children.length}
  panels.push({section,go});
  button(controls,"Previous",()=>go(position-1));button(controls,"Next",()=>go(position+1));
  track.addEventListener("scroll",()=>{if(!children.length)return;position=children.reduce((best,n,i)=>Math.abs(n.offsetLeft-children[0].offsetLeft-track.scrollLeft)<Math.abs(children[best].offsetLeft-children[0].offsetLeft-track.scrollLeft)?i:best,0);progress.textContent=(position+1)+" / "+children.length});
  for(const [si,s] of (d.shots||[]).entries()){
   const id=di+":"+si;const nav=el("a",null,group);nav.className="shot-link";nav.href="#storyboard-shot-"+di+"-"+si;const refreshLink=()=>{nav.textContent=(state.done[id]?"✓ ":"")+String(si+1).padStart(2,"0")+" — "+(s.role||"Shot")+" →";};refreshLink();nav.addEventListener("click",e=>{e.preventDefault();openShot(di,si)});const card=el("article",null,track);card.className="shot";children.push(card);
   el("h4","Shot "+(si+1)+(s.role?" — "+s.role:""),card);
   const layout=el("div",null,card);layout.className="shot-layout";const visual=el("div",null,layout);visual.className="shot-visual";const guidance=el("div",null,layout);guidance.className="shot-guidance";
   const img=el("img",null,visual);img.alt=s.imageAlt||"Filming reference";img.loading="lazy";
   const original=typeof s.image==="string"?s.image:"";
   const render=()=>{const replacement=state.photos[id];const src=allowedData(replacement)?replacement:original;if(src){img.src=src;img.hidden=false}else{img.removeAttribute("src");img.hidden=true}};
   render();
   const feedback=el("p","",visual);feedback.className="shot-feedback";feedback.setAttribute("role","status");
   const change=async file=>{
    if(!file)return;if(!/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type)||file.size>25*1024*1024){status.textContent="Choose a supported image up to 25 MB.";return}
    const url=URL.createObjectURL(file);try{const picture=new Image();picture.src=url;await picture.decode();const scale=Math.min(1,960/Math.max(picture.width,picture.height));const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(picture.width*scale));canvas.height=Math.max(1,Math.round(picture.height*scale));canvas.getContext("2d").drawImage(picture,0,0,canvas.width,canvas.height);state.photos[id]=canvas.toDataURL("image/jpeg",0.75);render();save();feedback.textContent="Photo replaced on this device."}catch{feedback.textContent="This image could not be opened. Try JPEG or PNG."}finally{URL.revokeObjectURL(url)}
   };
   for(const [label,camera] of [["Replace image",false],["Take a photo",true]]){const l=el("label",label,visual);l.className="file-label";const input=el("input",null,l);input.type="file";input.accept="image/*";if(camera)input.setAttribute("capture","environment");input.addEventListener("change",()=>change(input.files[0]));}
   button(visual,"Restore original",()=>{delete state.photos[id];for(const input of card.querySelectorAll('input[type="file"]'))input.value="";render();save();feedback.textContent="Original image restored."});
   for(const [label,value] of [["Story beat",s.beat],["Camera direction",s.camera],["On-screen wording",s.words],["Filming guidance",s.guidance]]){if(!value)continue;el("strong",label,guidance);el("p",value,guidance)}
   if(s.words)button(guidance,"Copy wording",async()=>{try{await navigator.clipboard.writeText(s.words);feedback.textContent="Wording copied — ready to paste."}catch{feedback.textContent="Select the wording and copy it manually."}});
   const check=el("label",null,guidance);const cb=el("input",null,check);cb.type="checkbox";cb.checked=!!state.done[id];check.append(" Mark shot as filmed");cb.addEventListener("change",()=>{state.done[id]=cb.checked;updateFilmingProgress();updateDirectionProgress();refreshMenu();refreshLink();save()});
   cards.push({id,s,d});
  }
  button(section,"← All directions and shots",showMenu);button(section,"View Storyboard at a Glance",showOverview);
  progress.textContent=children.length?"1 / "+children.length:"No shots";
 }
 button(actions,"Download storyboard (HTML)",async()=>{
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  // Only the original, verified reference URL is fetched; replacement data never enters a request.
  const images=new Map();
  for(const {id,s} of cards){
   if(allowedData(state.photos[id])){images.set(id,state.photos[id]);continue}
   if(typeof s.image!=="string"||!s.image)continue;
   try{
    const source=new URL(s.image,location.href);
    if(source.origin!==location.origin||!/^\/(native-media\/[a-f0-9]{64}\/[0-9]{1,3}\/view|storyboard-reference\/[a-z0-9-]+\.(png|webp|jpg))$/.test(source.pathname)||source.search||source.hash)throw Error("Unapproved reference");
    const image=new Image();image.src=source.href;await image.decode();
    const factor=Math.min(1,960/Math.max(image.width,image.height));const canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(image.width*factor));canvas.height=Math.max(1,Math.round(image.height*factor));
    canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
    images.set(id,canvas.toDataURL("image/jpeg",0.8));
   }catch{status.textContent="An original reference could not be exported. Open the storyboard online and retry.";return}
  }
  const html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>'+esc(model.title)+'</title><style>body{font:16px system-ui;background:#F4EEE5;color:#111111;max-width:720px;margin:auto;padding:16px}article{background:white;padding:16px;margin:12px 0;border-radius:12px}img{display:block;width:auto;height:auto;max-width:100%;max-height:480px;margin:auto;border-radius:8px}h2{color:#b43c2c}.export-brand{background:#111111;color:#fff;padding:12px;border-radius:10px;font-weight:800;letter-spacing:.12em}.export-brand span{display:inline-block;width:16px;height:16px;margin-right:8px;vertical-align:middle;background:#FF5F4A;clip-path:polygon(29% 0,71% 0,100% 29%,100% 71%,71% 100%,29% 100%,0 71%,0 29%)}@media(max-width:799px){body{padding:8px}article{padding:8px}img{max-height:48vh;max-height:48svh}} .export-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(112px,1fr));gap:10px}.export-tile{background:#111;color:#fff;padding:8px;border-radius:8px}.export-tile img{height:140px;max-width:100%;object-fit:contain}.export-tile strong{color:#FF5F4A}.export-tile a{color:#fff} </style><div class="export-brand"><span aria-hidden="true"></span>MAKE YOU STOP</div><h1>'+esc(model.title)+'</h1><h2>Your Storyboard at a Glance</h2>'+model.directions.map((d,di)=>'<h3>'+esc(d.name)+'</h3><div class="export-grid">'+d.shots.map((shot,si)=>{const id=di+":"+si;return '<div class="export-tile"><a href="#shot-'+id+'">'+(allowedData(images.get(id))?'<img alt="Filming reference" src="'+images.get(id)+'">':'')+'<strong>'+esc(shot.role)+'</strong><p>'+esc(shot.words)+'</p></a></div>'}).join("")+'</div>').join("")+'<h2>Shot-by-shot filming instructions</h2>'+cards.map(({id,s,d})=>'<article id="shot-'+id+'"><h2>'+esc(d.name)+' — '+esc(s.role||"Shot")+'</h2>'+(allowedData(images.get(id))?'<img alt="Filming reference" src="'+images.get(id)+'">':'<p>No reference image for this shot.</p>')+["beat","camera","words","guidance"].map(k=>'<p>'+esc(s[k])+'</p>').join("")+'<p>'+ (state.done[id]?"Filmed":"Not filmed")+'</p></article>').join("");
  const url=URL.createObjectURL(new Blob([html],{type:"text/html"}));const a=el("a",null,root);a.href=url;a.download="my-storyboard.html";a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 });
 button(actions,"Clear all local edits",()=>{if(!confirm("Remove all local photos and shot progress?"))return;state={photos:{},done:{}};try{localStorage.removeItem(key)}catch{}mountStoryboardEditor(root,model)});
}
