#!/usr/bin/env node
// Controlled Sandbox checkout only. Deploy behind access protection; never publish repository root.
if(process.env.MYS_SANDBOX_BUILD !== 'confirmed') throw Error('Explicit Sandbox build confirmation required');
const fs = require('node:fs');
const path = require('node:path');
const out = 'sandbox-dist';
const pages = ['index.html','tiktok-shop-ready.html','terms.html','refund.html','privacy.html'];
const assets = new Set();
const missing = [];
const pendingMedia = [];
for(const file of [...pages,'styles.css']){
  if(!fs.existsSync(file)){missing.push(file);continue;}
  const data=fs.readFileSync(file,'utf8');
  for(const m of data.matchAll(/assets\/[A-Za-z0-9._/-]+/g)){
    const name=m[0];
    if(name.split('/').includes('..'))throw Error('Invalid asset path');
    if(/\.(png|jpe?g|webp|gif|svg|mp4|mov|webm|woff2?)$/i.test(name))assets.add(name);
  }
}
for(const file of assets){
  if(!fs.existsSync(file)){pendingMedia.push(file);assets.delete(file);continue;}
  const st=fs.lstatSync(file);
  if(!st.isFile()||st.isSymbolicLink())throw Error('Not a regular asset: '+file);
  if(st.size>25*1024*1024)throw Error('Pages asset exceeds 25 MiB: '+file);
}
if(missing.length)throw Error('Restore missing storefront files before deployment:\n'+missing.join('\n'));
fs.rmSync(out,{recursive:true,force:true});
fs.mkdirSync(out,{recursive:true});
for(const file of pages){
  let html=fs.readFileSync(file,'utf8');
  for(const script of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new Function(script[1]);
  if(file==='index.html'){
    const pattern=/const stripeCheckoutLinks=\{([^\n]+)\};/;
    const declaration=html.match(pattern);
    if(!declaration)throw Error('Missing Stripe checkout declaration');
    const links=Object.fromEntries([...declaration[1].matchAll(/([a-z_]+):'([^']+)'/g)].map(m=>[m[1],m[2]]));
    const keys=['hooks','image_words','what_to_say_guide','storyboard','storyboard_showcase','unboxing_product_reveal','guide_ebook','video_reel'];
    if(Object.keys(links).length!==8 || !keys.every(k=>/^https:\/\/buy\.stripe\.com\/test_[A-Za-z0-9]+$/.test(links[k]||'')))throw Error('Expected eight Sandbox-only payment links');
    if(/https:\/\/buy\.stripe\.com\/(?!test_)/.test(html))throw Error('Unexpected non-Sandbox Stripe link');
    // Only the generated Sandbox artifact may use the prefilled customer test.
    const entry = "applyControlledTestContext();";
    if(html.split(entry).length!==2)throw Error('Expected exactly one controlled-test entry');
    html=html.replace(entry, `if(new URLSearchParams(location.search).get('controlled_test')==='hooks'){
      applyControlledTestContext();
      const put=(id,value)=>{const el=document.getElementById(id);if(!el)throw Error('Missing test field '+id);el.value=value;};
      put('briefBrandName','Everyday Beauty — TEST');
      put('briefPromotion','My beauty creator page and realistic, affordable beauty content.');
      put('briefAudienceDetail','Women who enjoy makeup and skincare and want practical, believable routines and affordable product ideas.');
      put('briefDestination','Link in bio');
      put('briefUrl','');
      put('briefAction','Follow my page for realistic beauty routines and simple makeup ideas.');
      put('briefNotes','I want hooks to feel conversational and specific to real beauty frustrations or routines. Create curiosity without generic clickbait or exaggerated claims. Lead naturally into showing a routine, product, comparison or result.');
      const reels=document.querySelector('input[name="briefPlatform"][value="Instagram / Reels"]');
      if(reels)reels.checked=true;
    }else{applyControlledTestContext();}`);
    for(const script of html.matchAll(/<script>([\\s\\S]*?)<\\/script>/g))new Function(script[1]);


  }
  html=html.replace('</head>','<meta name="robots" content="noindex,nofollow"></head>');
  html=html.replace(/<body[^>]*>/i,m=>m+'<div style="background:#171717;color:white;text-align:center;padding:8px;font:600 12px system-ui">SANDBOX TEST — test cards only; not a live store</div>');
  fs.writeFileSync(path.join(out,file),html);
}
for(const file of ['styles.css',...assets]){
  const dest=path.join(out,file);
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  fs.copyFileSync(file,dest);
}
fs.writeFileSync(path.join(out,'_headers'),"/*\n  X-Robots-Tag: noindex, nofollow\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff\n  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src https://make-you-stop-upload.make-you-stop.workers.dev; form-action 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'\n");
if(pendingMedia.length)console.log('Reserved media not included: '+pendingMedia.join(', '));
console.log('Sandbox-only build: '+pages.length+' pages, '+assets.size+' allowlisted assets. No backend files copied.');
