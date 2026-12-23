// Pure renderer: consumes the existing approved presentation contract, never generates creative.
// No external network calls, storage writes, or customer delivery.
import { PRESENTATION_TEMPLATES } from "./presentation_templates.js";

const esc = v => String(v ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const text = v => typeof v === "string" ? v.trim() : "";
const list = v => Array.isArray(v) ? v : [];
const n2 = n => String(n).padStart(2,"0");
const css = `
.site-links{display:flex;flex-wrap:wrap;gap:10px;margin-top:12px}.site-links a{color:#a72d20;font-weight:700}.media-download{display:block;background:var(--coral);color:#111;text-align:center;padding:14px;border-radius:10px;font-weight:800;text-decoration:none}.card .hero{max-height:none;width:100%;height:auto;object-fit:contain}.card .copy-tools label{color:#fff}

:root{color-scheme:light;--ink:#111111;--cream:#F4EEE5;--coral:#FF5F4A;--soft:#FFF8F2}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:var(--ink);color:var(--ink);font:18px/1.5 Arial,Helvetica,sans-serif;overflow-wrap:anywhere}
main{max-width:660px;margin:auto}.page{background:var(--cream);padding:32px 26px 36px;min-height:100svh;scroll-margin-top:12px;border-bottom:1px solid #d5c8ba}
.brand{display:flex;align-items:center;gap:9px;font-weight:800;letter-spacing:.14em;font-size:12px;margin-bottom:30px}.dot{width:10px;height:10px;border-radius:50%;background:var(--coral);flex:none}
h1,h2,h3,p{margin:0 0 14px}h1{font-size:clamp(32px,7vw,46px);line-height:1.12}h2{font-size:30px;line-height:1.2}h3{font-size:19px;line-height:1.3}.eyebrow{font-size:13px;font-weight:800;letter-spacing:.12em;color:#a72d20;text-transform:uppercase}
.rows{display:grid;gap:10px}.row{display:grid;grid-template-columns:2.1em minmax(0,1fr) 1em;gap:8px;align-items:start;background:var(--ink);border:1px solid var(--ink);border-radius:16px;padding:16px;color:#fff;text-decoration:none;min-height:48px}.row:hover{border-color:var(--coral)}.num{font-weight:800;color:var(--coral)}.arrow{font-weight:700;color:var(--coral)}.hook-action{display:block;margin-top:7px;color:var(--coral);font-size:14px;font-weight:700}.hook-wording{display:block}
.card{background:var(--ink);color:#fff;border-radius:16px;padding:21px;margin:16px 0;break-inside:avoid}.card h3{color:var(--coral)}.card p:last-child{margin:0;white-space:pre-wrap}.lead{font-size:24px;font-weight:750;line-height:1.3}
.contents-nav{margin-bottom:20px}.nav{display:flex;flex-wrap:wrap;gap:12px;margin-top:24px}.nav a{display:inline-block;padding:10px 14px;border:1px solid #a72d20;border-radius:8px;color:#a72d20;text-decoration:none;font-weight:700;min-height:44px}a:focus-visible{outline:3px solid #a72d20;outline-offset:3px}
.note{font-size:15px;color:#4a4540}.footer{margin-top:32px;font-size:12px;color:#4a4540}.hero{display:block;width:100%;height:auto;max-height:420px;object-fit:contain;border-radius:12px;margin:18px 0}
@media(max-width:380px){.page{padding:24px 16px}.row{padding:12px;gap:6px}.lead{font-size:22px}}
@page{size:108mm 192mm;margin:0}
@media print{html{scroll-behavior:auto}body{background:#fff;font-size:10pt;-webkit-print-color-adjust:exact;print-color-adjust:exact}main{max-width:none}.page{min-height:0;padding:7mm 6mm;break-before:page;border:0}.page:first-child{break-before:auto}.brand{margin-bottom:5mm}h1{font-size:22pt}h2{font-size:17pt}h3{font-size:11pt}.lead{font-size:15pt}.row{padding:2mm;min-height:0;gap:2mm;break-inside:avoid}.rows{gap:1.5mm}.card{padding:4mm;margin:3mm 0}.nav a{min-height:0;padding:2mm}.footer{margin-top:5mm}.note{font-size:9pt}}
`;
const mobileCss = ".phone{width:min(100%,340px);aspect-ratio:9/16;background:#000;color:#fff;border-radius:22px;margin:16px auto;display:flex;align-items:center;justify-content:center;padding:12% 9%;container-type:inline-size;overflow:hidden}.screen-text{font-family:Arial,Helvetica,sans-serif;font-size:clamp(16px,7.5cqw,30px);font-weight:700;line-height:1.25;text-align:center;white-space:pre-wrap;overflow-wrap:break-word;margin:0;user-select:text}.phone.long{aspect-ratio:auto;min-height:480px;overflow:visible}.copy-tools{margin:16px auto;max-width:440px}.copy-tools textarea{display:block;width:100%;min-height:100px;font:inherit;padding:12px;border:1px solid #b7afa5;border-radius:8px;background:#fff;color:#111;resize:vertical}.copy-tools button{font:inherit;font-weight:700;background:#111;color:#fff;border:0;border-radius:9px;padding:12px 20px;min-height:44px;cursor:pointer;margin-top:8px}.copy-tools button:focus-visible{outline:3px solid #a72d20;outline-offset:3px}.copy-status{display:block;min-height:1.5em;font-size:14px;margin-top:6px}.context-line{font-weight:700;margin-bottom:4px}.pager{justify-content:space-between}.js-ready .page[hidden]{display:none}@media print{.js-ready .page[hidden]{display:block!important}.phone{width:58mm;border-radius:3mm;padding:8mm;break-inside:avoid}.screen-text{font-size:12pt}.phone.long{min-height:0}.copy-tools{display:none}.pager{display:none}}";
const mobileUpgradeCss = "\n/* Mobile-first presentation styling; no change to approved content or media identity. */\nbody{background:var(--cream);font-size:16px;line-height:1.55}\nmain{max-width:1120px}\n.page{min-height:0;padding:28px clamp(16px,4vw,48px) 40px}\n.brand{margin-bottom:22px}\nh1{font-size:clamp(30px,5vw,44px)}h2{font-size:clamp(23px,4vw,30px)}\n.card,.row{background:#fff;color:var(--ink);border:1px solid #ded5ca;border-radius:14px}\n.card{padding:16px;margin:12px 0}.card h3{color:#8c3025}.card .copy-tools label{color:var(--ink)}\n.num,.arrow,.hook-action{color:#a72d20}.copy-tools{max-width:none;margin:10px 0}.copy-tools textarea{min-height:64px}.copy-tools button{margin-top:0}\n.media-strip{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,88%);gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;overscroll-behavior-inline:contain;padding:0 0 12px}\n.media-strip>.card{min-width:0;scroll-snap-align:start;margin:0}.media-strip .hero{aspect-ratio:9/16;object-fit:contain;background:#eee6dc;margin:8px 0}.media-strip .media-download{min-height:44px}\n.media-hint{font-size:14px;color:#4a4540}.frame-guide{margin-top:12px}.frame-guide summary{cursor:pointer;min-height:44px;font-weight:700;padding:10px 0}.frame-guide .card{padding:10px;margin:6px 0}\n@media(min-width:760px){.media-strip{grid-auto-flow:row;grid-template-columns:repeat(3,minmax(0,1fr));overflow:visible}.media-hint{display:none}}\n@media print{.media-strip{display:block;overflow:visible}.media-strip>.card{break-inside:avoid}.media-hint{display:none}}\n";
const interactionScript = "<script>(()=>{const pages=Array.from(document.querySelectorAll(\"main > .page\"));function show(){let id=location.hash.slice(1)||\"contents\";if(!pages.some(p=>p.id===id))id=\"contents\";for(const p of pages)p.hidden=p.id!==id;window.scrollTo(0,0)}document.documentElement.classList.add(\"js-ready\");window.addEventListener(\"hashchange\",show);show();document.addEventListener(\"click\",async e=>{const b=e.target.closest(\"[data-copy]\");if(!b)return;const t=document.getElementById(b.dataset.copy),s=b.parentElement.querySelector(\".copy-status\");if(!t)return;try{if(!navigator.clipboard||!window.isSecureContext)throw Error(\"clipboard unavailable\");await navigator.clipboard.writeText(t.value);s.textContent=\"Copied — ready to paste.\"}catch{t.focus();t.select();t.setSelectionRange(0,t.value.length);s.textContent=\"Text selected. Use your device’s Copy command.\"}})})();</script>";
const header = () => '<div class="brand"><span class="dot" aria-hidden="true"></span>MAKE YOU STOP</div>';
const page = (id,body) => '<section class="page" id="'+esc(id)+'">'+header()+body+'<footer class="footer">MAKE YOU STOP · Creative built for the scroll.'+footerLinks()+'</footer></section>';
const card = (title,body) => '<div class="card"><h3>'+esc(title)+'</h3><p>'+esc(body)+'</p></div>';
const back = () => '<nav class="nav"><a href="#contents">← All 10 Hooks</a><a href="#top-three">Top 3</a></nav>';
const link = (id,label) => '<a href="#'+esc(id)+'">'+esc(label)+'</a>';
const shell = (title,body) => '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><style>'+css+mobileCss+mobileUpgradeCss+'</style></head><body><main>'+body+'</main>'+interactionScript+'</body></html>';

export function renderApprovedPresentation(contract, mediaOrigin = "https://layer1-native-presentation-preview-2026121-make-you-stop-upload.make-you-stop.workers.dev") {
  const p=contract?.presentation ?? contract;
  if(!p) throw new Error("Presentation required");
  if(p.template_key!==PRESENTATION_TEMPLATES.hooks.template_key) return renderLanePresentation(p,mediaOrigin);
  const pages=list(p.pages);
  const hooks=pages.filter(x=>/^hook_\d{2}$/.test(x?.page_key||"")).sort((a,b)=>a.rank-b.rank);
  if(hooks.length!==10 || hooks.some((h,i)=>h.rank!==i+1 || h.page_key!=="hook_"+n2(i+1)||!text(h.hook_text)||!text(h.why_it_may_work)||!text(h.opening_visual_suggestion)||!text(h.platform_note))) throw new Error("Exactly ten complete approved hooks required");
  const top=list(pages.find(x=>x.page_key==="top_3")?.hooks);
  if(top.length!==3 || new Set(top.map(h=>h.rank)).size!==3 || top.some(h=>!hooks.some(x=>x.rank===h.rank&&x.hook_text===h.hook_text))) throw new Error("Top 3 must match approved hooks");
  const ctas=list(pages.find(x=>x.page_key==="cta_starters")?.items).filter(text);
  const usage=list(pages.find(x=>x.page_key==="usage_direction")?.items).filter(text);
  if(ctas.length<3 || !usage.length) throw new Error("Approved CTA and usage guidance required");
  const provenance=p.guidance_provenance||{};
  const brief=pages.find(x=>x.page_key==="your_brief")||{};
  const contextLine=[text(brief.niche),list(brief.platforms).filter(text).join(" · ")].filter(Boolean).map(v=>'<p class="context-line">'+esc(v)+'</p>').join("");
  const hookRow=h=>'<a class="row" href="#hook-'+n2(h.rank)+'"><span class="num">'+n2(h.rank)+'</span><span><span class="hook-wording">'+esc(h.hook_text)+'</span><span class="hook-action">Open Hook preview →</span></span><span class="arrow" aria-hidden="true">›</span></a>';
  const rows=hooks.map(hookRow).join("");
  let out=page("contents",'<p class="eyebrow">Your Hook Pack</p><h1>Your 10 Hooks</h1>'+contextLine+'<p>Tap any Hook below to open its mobile preview, copy the wording and explore its creative direction.</p><nav class="nav contents-nav">'+link("brief","Your brief")+link("top-three","Top 3")+link("guidance","Testing & usage")+link("ctas","CTA starters")+'</nav><div class="rows">'+rows+'</div>');
  out+=page("top-three",'<p class="eyebrow">Recommended openings</p><h2>Top 3 to test first</h2>'+(provenance.top_3==="ranked_fallback"?'<p class="note">Selected from the original hook ranking.</p>':"")+'<div class="rows">'+top.map(hookRow).join("")+'</div>'+back());
  for(const h of hooks){
    const id="hook-"+n2(h.rank), copyId="copy-"+n2(h.rank);
    const pager='<nav class="nav pager">'+(h.rank>1?link("hook-"+n2(h.rank-1),"← Previous"):"")+(h.rank<10?link("hook-"+n2(h.rank+1),"Next →"):"")+'</nav>';
    const preview='<div class="phone'+(h.hook_text.length>240?" long":"")+'" aria-label="Illustrative mobile Hook preview"><p class="screen-text">'+esc(h.hook_text)+'</p></div>';
    const copy='<div class="copy-tools"><label for="'+copyId+'">Ready-to-use Hook text</label><textarea id="'+copyId+'" readonly spellcheck="false">'+esc(h.hook_text)+'</textarea><button type="button" data-copy="'+copyId+'">Copy Hook</button><span class="copy-status" role="status" aria-live="polite"></span></div>';
    out+=page(id,'<p class="eyebrow">Hook '+n2(h.rank)+' / 10</p>'+back()+preview+copy+pager+'<h2>Creative direction</h2>'+card("Why it may work",h.why_it_may_work)+card("Open like this",h.opening_visual_suggestion)+card("Platform guidance",h.platform_note)+back());
  }
  // Deliberately use a neutral brand treatment until an approved, resolved visual is available.
  const details=[["Niche",brief.niche],["Audience",brief.audience],["Platforms",list(brief.platforms).join(" + ")],["Your goal",brief.desired_outcome],["Your message",brief.key_message],["Promoted subject",brief.promoted_subject],["Creative direction",brief.creative_direction],["Brand summary",brief.brand_summary]].filter(x=>text(x[1]));
  out+=page("brief",'<h2>Built for your content</h2>'+details.map(([k,v])=>card(k,v)).join("")+back());
  const education=pages.filter(x=>["why_hooks_work","first_seconds","creative_angles","quick_test_plan"].includes(x.page_key));
  out+=page("guidance",'<h2>Testing & usage</h2>'+(provenance.usage==="suggested_fallback"?'<p class="note">Suggested testing guidance for this pack.</p>':"")+education.map(x=>card(x.title,list(x.body).filter(text).join("\n\n"))).join("")+card("How to use your pack",usage.join("\n\n"))+back());
  out+=page("ctas",'<h2>CTA starters</h2>'+(provenance.cta==="suggested_fallback"?'<p class="note">Suggested starters: choose or adapt one to your actual message and goal.</p>':"")+ctas.map((v,i)=>card("CTA "+n2(i+1),v)).join("")+back());
  return shell("Make You Stop — Hook Pack",out);
}

 
// Shared native view contract. A trusted server-side adapter must supply verified
// media paths and exact approved text; never render raw engine JSON or caller URLs.
const laneViews = {
 image_words:{nav:[["thinking","Creative thinking"],["usage","How to use"],["platform","Platform tips"]],media:"image",required:[]},
 unboxing_finished_reel:{nav:[["thinking","Creative thinking"],["story","Story flow"],["usage","How to use"]],media:"video",required:[]},
 video_reel:{nav:[["thinking","Creative thinking"],["story","Story flow"],["usage","How to use"]],media:"video",required:[]},
 storyboard:{nav:[["directions","Creative directions"],["story","Story flow"],["filming","Filming tips"]],required:[]},
 storyboard_showcase:{nav:[["directions","Creative directions"],["showcase","Showcase"],["filming","Filming tips"]],media:"image",required:[]},
 what_to_say_guide:{nav:[["opening","Opening options"],["talking","Talking points"],["delivery","Delivery tips"]],required:[]},
 unboxing_product_reveal:{nav:[["strategy","Reveal strategy"],["shots","Shot direction"],["filming","Filming tips"]],required:[]},
 guide_ebook:{nav:[["chapters","Contents"],["takeaways","Key takeaways"],["actions","Action steps"]],media:"document",required:[]}
};
const footerLinks=()=>'<nav class="site-links" aria-label="Make You Stop website"><a href="https://makeyoustop.com/" target="_blank" rel="noopener noreferrer">Make You Stop</a><a href="https://makeyoustop.com/#shop" target="_blank" rel="noopener noreferrer">Create something new</a><a href="https://makeyoustop.com/#brand-path" target="_blank" rel="noopener noreferrer">Explore Brand / UGC</a><a href="https://makeyoustop.com/#terms" target="_blank" rel="noopener noreferrer">Terms &amp; Conditions</a><a href="https://makeyoustop.com/#refund-policy" target="_blank" rel="noopener noreferrer">Refund Policy</a><a href="https://makeyoustop.com/#privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</a></nav>';
const exact=v=>typeof v==="string"&&v.trim()&&v.length<=30000;
const verifiedPath=v=>typeof v==="string"&&/^\/native-media\/[a-f0-9]{64}\/[0-9]{1,3}\/(view|download)$/.test(v);
function renderLanePresentation(p,mediaOrigin){
 const key=Object.keys(laneViews).find(k=>PRESENTATION_TEMPLATES[k].template_key===p.template_key);
 const spec=laneViews[key], v=p.native_view;
 if(!spec||!v||v.version!==1||v.channel!=="website"||!exact(v.niche)||!exact(v.platform))throw Error("Approved native lane contract required");
 const validBlock=b=>b&&exact(b.title)&&exact(b.body)&&[undefined,true,false].includes(b.copyable);
 const blocks=items=>Array.isArray(items)&&items.length>0&&items.length<=100&&items.every(validBlock);
 if(!blocks(v.brief)||!Array.isArray(v.primary)||v.primary.length>100||!v.primary.every(validBlock))throw Error("Incomplete approved content");
 if(!Array.isArray(v.sections)||v.sections.length!==spec.nav.length||spec.nav.some(([id],i)=>v.sections[i]?.id!==id||!blocks(v.sections[i].blocks)))throw Error("Missing approved guidance sections");
 const media=v.media;
 if(!Array.isArray(media)||media.length>20||media.some(m=>!m||!exact(m.label)||!verifiedPath(m.download_path)||!["image","video","document"].includes(m.kind)||!verifiedPath(m.view_path)||m.view_path!==m.download_path.replace(/download$/,"view")))throw Error("Verified media references required");
 if(spec.media&&!media.some(m=>m.kind===spec.media))throw Error("Purchased file missing");
 if(key==="image_words"&&(![2,3].includes(media.length)||media.some(m=>m.kind!=="image")||spec.required.some(title=>![...v.primary,...v.sections.flatMap(s=>s.blocks)].some(b=>b.title===title))))throw Error("Image / Words deliverable incomplete");
 if(["video_reel","unboxing_finished_reel"].includes(key)&&(media.length!==1||media[0].kind!=="video"))throw Error("Expected one video");
 if(key==="storyboard_showcase"&&(media.filter(m=>m.kind==="image").length<3||media.filter(m=>m.kind==="image").length>5))throw Error("Expected 3–5 showcase frames");
 if(key==="unboxing_product_reveal"&&(v.unboxing_visual_v1===true?(media.length!==3||media.some((m,i)=>m.kind!=="image"||!exact(m.caption)||!exact(m.filming_note)||!exact(m.alt_text)||!Number.isInteger(m.scene_number)||(i>0&&m.scene_number<=media[i-1].scene_number))):media.length!==0))throw Error("Unboxing visual contract incomplete");
 if(!spec.media&&!v.primary.length)throw Error("Purchased content missing");
 if(key==="guide_ebook"&&!v.primary.length)throw Error("Guide contents required");
 let n=0;
 const draw=b=>{const cid="copy-lane-"+(++n);return '<div class="card"><h3>'+esc(b.title)+'</h3>'+(b.copyable?'':'<p>'+esc(b.body)+'</p>')+(b.copyable?'<div class="copy-tools"><label for="'+cid+'">Copy-ready wording</label><textarea readonly id="'+cid+'">'+esc(b.body)+'</textarea><button type="button" data-copy="'+cid+'">Copy wording</button><span class="copy-status" role="status" aria-live="polite"></span></div>':'')+'</div>'};
 if(!["https://layer1-native-presentation-preview-2026121-make-you-stop-upload.make-you-stop.workers.dev","https://make-you-stop-upload.make-you-stop.workers.dev"].includes(mediaOrigin))throw Error("Unapproved media origin");
 const frameGuide=i=>{
  if(key!=="storyboard_showcase")return "";
  const groups=[];
  for(const b of v.sections.find(s=>s.id==="showcase").blocks){
   if(/^Frame [0-9]+$/.test(b.title))groups.push([]);
   if(groups.length)groups[groups.length-1].push(b);
  }
  if(groups.length!==media.length)return "";
  return '<details class="frame-guide"><summary>Frame '+(i+1)+' · filming guidance</summary>'+groups[i].map(draw).join("")+'</details>';
 };
 const drawMedia=(m,i)=>'<div class="card"><h3>'+esc(m.label)+'</h3>'+(m.kind==="image"?'<img class="hero" alt="'+esc(m.label)+'" src="'+esc(mediaOrigin+m.view_path)+'">':m.kind==="video"?'<video class="hero" controls playsinline preload="metadata" src="'+esc(mediaOrigin+m.view_path)+'"></video>':'')+'<a class="media-download" href="'+esc(mediaOrigin+m.download_path)+'" target="_blank" rel="noopener noreferrer">Download '+esc(m.label)+' ↓</a>'+frameGuide(i)+'</div>';

 const visualUnboxing=key==="unboxing_product_reveal"&&v.unboxing_visual_v1===true;
 const copyVisual=(label,wording,action)=>{if(!text(wording))return "";const id="copy-visual-"+(++n);return '<div class="copy-tools'+(action==="Copy wording"?" unbox-scene-copy":"")+'"><label for="'+id+'">'+esc(label)+'</label><textarea readonly id="'+id+'">'+esc(wording)+'</textarea><button type="button" data-copy="'+id+'">'+esc(action)+'</button><span class="copy-status" role="status" aria-live="polite"></span></div>';};
 const visualUnboxingContents=()=>{
  const scenes=v.unboxing_scene_cards;
  if(!Array.isArray(scenes)||scenes.length<3||scenes.length>20||scenes.some((s,i)=>s.scene_number!==i+1||!Number.isInteger(s.duration_seconds)||s.duration_seconds<1||!exact(s.role)||!exact(s.what_to_film)||!exact(s.story_beat)||!exact(s.transition)||typeof s.overlay_text!=="string"||typeof s.spoken_wording!=="string")||scenes.reduce((n,s)=>n+s.duration_seconds,0)!==v.unboxing_duration_seconds||media.some(m=>!scenes.some(s=>s.scene_number===m.scene_number)))throw Error("Incomplete visual scene cards");
  const label=s=>s.role.replace(/[_-]+/g," ").replace(/\b\w/g,x=>x.toUpperCase());
  const picture=m=>m?'<figure class="unbox-figure"><img class="hero" alt="'+esc(m.alt_text)+'" src="'+esc(mediaOrigin+m.view_path)+'"><figcaption>'+esc(m.caption)+' · Illustrative filming mockup</figcaption><a class="unbox-download" href="'+esc(mediaOrigin+m.download_path)+'" target="_blank" rel="noopener noreferrer">Download mockup ↓</a></figure>':"";
  const sceneCards=scenes.map(s=>{const m=media.find(f=>f.scene_number===s.scene_number);return '<article class="unbox-scene'+(m?' with-image':'')+'">'+picture(m)+'<div class="unbox-direction"><h2>Scene '+esc(s.scene_number)+' · '+esc(label(s))+' · '+esc(s.duration_seconds)+' sec</h2>'+copyVisual("On-screen wording",s.overlay_text,"Copy wording")+'<p><strong>What to film</strong><br>'+esc(s.what_to_film)+'</p>'+(m?'<p><strong>Filming reference</strong><br>'+esc(m.filming_note)+'</p>':'')+(s.spoken_wording?'<p><strong>Suggested spoken wording</strong><br>'+esc(s.spoken_wording)+'</p>':'')+'<p><strong>Transition</strong><br>'+esc(s.transition)+'</p>'+'</div></article>';}).join("");
  const script=scenes.map(s=>"Scene "+s.scene_number+" ("+s.duration_seconds+"s)\n"+(s.overlay_text?"On-screen: "+s.overlay_text+"\n":"")+(s.spoken_wording?"Suggested spoken: "+s.spoken_wording+"\n":"")).join("\n");
  return '<style>.unbox-intro{margin:0 0 18px}.unbox-scene{background:#fff;border:1px solid #ded5ca;border-radius:18px;margin:16px 0;overflow:hidden;display:grid;gap:0}.unbox-direction{padding:18px;min-width:0}.unbox-scene h2{font-size:clamp(17px,3vw,21px);color:#8c3025;margin-bottom:12px}.unbox-scene-copy textarea{font-size:clamp(20px,4vw,28px);font-weight:800;line-height:1.25;min-height:78px}.unbox-figure{padding:14px;margin:0;background:#f7f2ec;text-align:center}.unbox-figure .hero{margin:0 auto 10px;width:min(100%,280px);height:auto;aspect-ratio:9/16;max-height:none;object-fit:contain}.unbox-figure figcaption{font-size:13px;color:#4a4540;text-align:left}.unbox-download{display:inline-flex;align-items:center;min-height:44px;color:#a72d20;font-weight:700}.unbox-toolbox{margin-top:24px}.unbox-toolbox h2{margin-bottom:10px}.unbox-check{padding-left:22px}.unbox-check li{margin-bottom:8px}.unbox-toolbox .copy-tools textarea{min-height:96px}@media(min-width:760px){.unbox-scene.with-image{grid-template-columns:minmax(0,30%) minmax(0,1fr);align-items:start}.unbox-figure{height:100%}}@media print{.unbox-scene{break-inside:avoid}.unbox-scene-copy textarea{font-size:14pt}.unbox-figure .hero{max-width:42mm}.unbox-download{display:none}.unbox-scene-copy{display:block}.unbox-scene-copy button,.unbox-scene-copy .copy-status{display:none}}</style><p class="eyebrow">Your personalised filming plan</p><h1>Your Unboxing Creative</h1><p class="context-line">'+esc(v.niche)+' · '+esc(v.platform)+' · '+esc(v.unboxing_duration_seconds)+' sec</p><p class="unbox-intro">'+esc(v.primary[1].body)+'</p><nav class="nav contents-nav">'+link("brief","Your brief")+link("strategy","Reveal strategy")+link("filming","Detailed filming tips")+'</nav><p class="note">Three illustrative filming mockups — not actual product photography. Use your real product when filming.</p>'+sceneCards+'<section class="unbox-toolbox"><h2>Your filming toolbox</h2>'+card("Phone setup","Film vertically in 9:16. Clean your lens and check focus before recording.")+card("Angles and lighting",v.unboxing_visual_direction)+ (text(v.unboxing_audio_direction)?card("Sound ideas (optional, not included)",v.unboxing_audio_direction):"") + '<div class="card"><h3>Filming checklist</h3><ul class="unbox-check"><li>Prepare your real product and packaging.</li><li>Check framing, stable camera and lighting.</li><li>Record the approved scenes in order.</li><li>Check readable wording, timing and transitions.</li><li>End on the approved payoff and CTA if applicable.</li></ul></div>'+copyVisual("Complete scene wording",script,"Copy script")+copyVisual("Caption starter — based on your approved message",v.unboxing_caption_starter,"Copy caption starter")+copyVisual("Approved CTA",v.unboxing_cta,"Copy CTA")+'</section>';
 };

 const home=()=>'<nav class="nav">'+link("contents","← Your creative")+'</nav>';
 let out=visualUnboxing?page("contents",visualUnboxingContents()):page("contents",'<p class="eyebrow">Your personalised creative</p><h1>Your '+esc(PRESENTATION_TEMPLATES[key].display_name)+'</h1><p class="context-line">'+esc(v.niche)+'</p><p class="context-line">'+esc(v.platform)+'</p><p>Explore your finished creative and supporting guidance below.</p><nav class="nav contents-nav">'+link("brief","Your brief")+spec.nav.map(([id,label])=>link(id,label)).join("")+'</nav>'+(media.length>1&&media.every(m=>m.kind==="image")?'<p class="media-hint">Swipe to see all '+media.length+' '+(key==="image_words"?"images":"frames")+'</p><div class="media-strip" aria-label="Visual frames">'+media.map(drawMedia).join("")+'</div>':media.map(drawMedia).join(""))+v.primary.map(draw).join(""));
 out+=page("brief",'<h2>Built for your content</h2>'+v.brief.map(draw).join("")+home());
 const drawSection=(section)=>{
  const grouped=(["storyboard","storyboard_showcase"].includes(key)&&["story","directions"].includes(section.id))||(["unboxing_product_reveal","video_reel","unboxing_finished_reel"].includes(key)&&["shots","story"].includes(section.id));
  if(!grouped)return section.blocks.map(draw).join("");
  const groups=[];
  for(const b of section.blocks){
   if(/ — stage [0-9]+$|^Scene [0-9]+ — /.test(b.title))groups.push({scene:true,blocks:[]});
   else if(!groups.length||(!groups[groups.length-1].scene))groups.push({scene:false,blocks:[]});
   groups[groups.length-1].blocks.push(b);
  }
  return groups.map(g=>g.scene?'<details class="frame-guide"><summary>'+esc(g.blocks[0].title)+'</summary>'+g.blocks.map(draw).join("")+'</details>':g.blocks.map(draw).join("")).join("");
 };
 for(const [i,[id,label]] of spec.nav.entries())out+=page(id,'<h2>'+esc(label)+'</h2>'+drawSection(v.sections[i])+home());
 return shell("Make You Stop — "+PRESENTATION_TEMPLATES[key].display_name,out);
}
