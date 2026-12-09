// Pure renderer: consumes the existing approved presentation contract, never generates creative.
// No external network calls, storage writes, or customer delivery.
import { PRESENTATION_TEMPLATES } from "./presentation_templates.js";

const esc = v => String(v ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const text = v => typeof v === "string" ? v.trim() : "";
const list = v => Array.isArray(v) ? v : [];
const n2 = n => String(n).padStart(2,"0");
const css = `
:root{color-scheme:light;--ink:#111111;--cream:#F4EEE5;--coral:#FF5F4A;--soft:#FFF8F2}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:var(--ink);color:var(--ink);font:18px/1.5 Arial,Helvetica,sans-serif;overflow-wrap:anywhere}
main{max-width:660px;margin:auto}.page{background:var(--cream);padding:32px 26px 36px;min-height:100svh;scroll-margin-top:12px;border-bottom:1px solid #d5c8ba}
.brand{display:flex;align-items:center;gap:9px;font-weight:800;letter-spacing:.14em;font-size:12px;margin-bottom:30px}.dot{width:10px;height:10px;border-radius:50%;background:var(--coral);flex:none}
h1,h2,h3,p{margin:0 0 14px}h1{font-size:clamp(32px,7vw,46px);line-height:1.12}h2{font-size:30px;line-height:1.2}h3{font-size:19px;line-height:1.3}.eyebrow{font-size:13px;font-weight:800;letter-spacing:.12em;color:#a72d20;text-transform:uppercase}
.rows{display:grid;gap:10px}.row{display:grid;grid-template-columns:2.3em 1fr 1em;gap:8px;align-items:start;background:var(--soft);border:1px solid #d5c8ba;border-radius:12px;padding:14px;color:var(--ink);text-decoration:none;min-height:48px}.num{font-weight:800;color:#a72d20}.arrow{font-weight:700}
.card{background:var(--ink);color:#fff;border-radius:16px;padding:21px;margin:16px 0;break-inside:avoid}.card h3{color:var(--coral)}.card p:last-child{margin:0;white-space:pre-wrap}.lead{font-size:24px;font-weight:750;line-height:1.3}
.nav{display:flex;flex-wrap:wrap;gap:12px;margin-top:24px}.nav a{display:inline-block;padding:10px 14px;border:1px solid #a72d20;border-radius:8px;color:#a72d20;text-decoration:none;font-weight:700;min-height:44px}a:focus-visible{outline:3px solid #a72d20;outline-offset:3px}
.note{font-size:15px;color:#4a4540}.footer{margin-top:32px;font-size:12px;color:#4a4540}.hero{display:block;width:100%;height:auto;max-height:420px;object-fit:contain;border-radius:12px;margin:18px 0}
@media(max-width:380px){.page{padding:24px 16px}.row{padding:12px;gap:6px}.lead{font-size:22px}}
@page{size:108mm 192mm;margin:0}
@media print{html{scroll-behavior:auto}body{background:#fff;font-size:10pt;-webkit-print-color-adjust:exact;print-color-adjust:exact}main{max-width:none}.page{min-height:0;padding:7mm 6mm;break-before:page;border:0}.page:first-child{break-before:auto}.brand{margin-bottom:5mm}h1{font-size:22pt}h2{font-size:17pt}h3{font-size:11pt}.lead{font-size:15pt}.row{padding:2mm;min-height:0;gap:2mm;break-inside:avoid}.rows{gap:1.5mm}.card{padding:4mm;margin:3mm 0}.nav a{min-height:0;padding:2mm}.footer{margin-top:5mm}.note{font-size:9pt}}
`;
const header = () => '<div class="brand"><span class="dot" aria-hidden="true"></span>MAKE YOU STOP</div>';
const page = (id,body) => '<section class="page" id="'+esc(id)+'">'+header()+body+'<footer class="footer">MAKE YOU STOP · Creative built for the scroll.</footer></section>';
const card = (title,body) => '<div class="card"><h3>'+esc(title)+'</h3><p>'+esc(body)+'</p></div>';
const back = () => '<nav class="nav"><a href="#contents">← All 10 Hooks</a><a href="#top-three">Top 3</a></nav>';
const link = (id,label) => '<a href="#'+esc(id)+'">'+esc(label)+'</a>';
const shell = (title,body) => '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><style>'+css+'</style></head><body><main>'+body+'</main></body></html>';

export function renderApprovedPresentation(contract) {
  const p=contract?.presentation ?? contract;
  if(!p || p.template_key!==PRESENTATION_TEMPLATES.hooks.template_key) throw new Error("Native preview currently supports Hooks only");
  const pages=list(p.pages);
  const hooks=pages.filter(x=>/^hook_\d{2}$/.test(x?.page_key||"")).sort((a,b)=>a.rank-b.rank);
  if(hooks.length!==10 || hooks.some((h,i)=>h.rank!==i+1 || h.page_key!=="hook_"+n2(i+1)||!text(h.hook_text)||!text(h.why_it_may_work)||!text(h.opening_visual_suggestion)||!text(h.platform_note))) throw new Error("Exactly ten complete approved hooks required");
  const top=list(pages.find(x=>x.page_key==="top_3")?.hooks);
  if(top.length!==3 || new Set(top.map(h=>h.rank)).size!==3 || top.some(h=>!hooks.some(x=>x.rank===h.rank&&x.hook_text===h.hook_text))) throw new Error("Top 3 must match approved hooks");
  const ctas=list(pages.find(x=>x.page_key==="cta_starters")?.items).filter(text);
  const usage=list(pages.find(x=>x.page_key==="usage_direction")?.items).filter(text);
  if(ctas.length<3 || !usage.length) throw new Error("Approved CTA and usage guidance required");
  const brief=pages.find(x=>x.page_key==="your_brief")||{};
  const rows=hooks.map(h=>'<a class="row" href="#hook-'+n2(h.rank)+'"><span class="num">'+n2(h.rank)+'</span><span>'+esc(h.hook_text)+'</span><span class="arrow" aria-hidden="true">›</span></a>').join("");
  let out=page("contents",'<p class="eyebrow">Your Hook Pack</p><h1>Your 10 Hooks</h1><p>Choose an opening to explore its creative direction.</p><div class="rows">'+rows+'</div><nav class="nav">'+link("top-three","Top 3")+link("brief","Your brief")+link("guidance","Testing & usage")+link("ctas","CTA starters")+'</nav>');
  out+=page("top-three",'<p class="eyebrow">Recommended openings</p><h2>Top 3 to test first</h2>'+top.map(h=>'<a class="row" href="#hook-'+n2(h.rank)+'"><span class="num">'+n2(h.rank)+'</span><span>'+esc(h.hook_text)+'</span><span aria-hidden="true">›</span></a>').join("")+back());
  for(const h of hooks){out+=page("hook-"+n2(h.rank),'<p class="eyebrow">Hook '+n2(h.rank)+'</p><h2 class="lead">'+esc(h.hook_text)+'</h2>'+card("Why it may work",h.why_it_may_work)+card("Open like this",h.opening_visual_suggestion)+card("Platform guidance",h.platform_note)+back());}
  // Deliberately use a neutral brand treatment until an approved, resolved visual is available.
  const details=[["Niche",brief.niche],["Audience",brief.audience],["Platforms",list(brief.platforms).join(" + ")],["Creative direction",brief.creative_direction],["Brand summary",brief.brand_summary]].filter(x=>text(x[1]));
  out+=page("brief",'<h2>Built for your content</h2>'+details.map(([k,v])=>card(k,v)).join("")+back());
  const education=pages.filter(x=>["why_hooks_work","first_seconds","creative_angles","quick_test_plan"].includes(x.page_key));
  out+=page("guidance",'<h2>Testing & usage</h2>'+education.map(x=>card(x.title,list(x.body).filter(text).join("\n\n"))).join("")+card("How to use your pack",usage.join("\n\n"))+back());
  out+=page("ctas",'<h2>CTA starters</h2>'+ctas.map((v,i)=>card("CTA "+n2(i+1),v)).join("")+back());
  return shell("Make You Stop — Hook Pack",out);
}
