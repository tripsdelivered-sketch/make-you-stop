#!/usr/bin/env node
// Static visual review only. Never publish the repository root.
const fs = require('node:fs');
const path = require('node:path');
const out = 'preview-dist';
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
const guard = '<script>document.addEventListener("click",function(e){const t=e.target.closest("#briefContinue");if(t){e.preventDefault();e.stopImmediatePropagation();document.getElementById("briefStatus").textContent="Visual preview only — no payment or production request will be made."; }},true);</script>';
for(const file of pages){
  let html=fs.readFileSync(file,'utf8');
  for(const script of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new Function(script[1]);
  if(file==='index.html'){
    const pattern=/const stripeCheckoutLinks=\{[^\n]+/;
    if(!pattern.test(html))throw Error('Checkout declaration changed; review preview guard');
    html=html.replace(pattern,'const stripeCheckoutLinks={};');
    const script=html.match(/<script>([\s\S]*?)<\/script>/);
    if(!script)throw Error('Expected inline storefront script');
    new Function(script[1]);
    html=html.replace('</head>',guard+'</head>');
  }
  html=html.replace('</head>','<meta name="robots" content="noindex,nofollow"></head>');
  html=html.replace(/<body[^>]*>/i,m=>m+'<div style="background:#171717;color:white;text-align:center;padding:8px;font:600 12px system-ui">VISUAL PREVIEW — checkout and production disabled</div>');
  fs.writeFileSync(path.join(out,file),html);
}
for(const file of ['styles.css',...assets]){
  const dest=path.join(out,file);
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  fs.copyFileSync(file,dest);
}
fs.writeFileSync(path.join(out,'_headers'),"/*\n  X-Robots-Tag: noindex, nofollow\n  Referrer-Policy: no-referrer\n  X-Content-Type-Options: nosniff\n  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'none'; form-action 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'\n");
if(pendingMedia.length)console.log('Reserved media not included: '+pendingMedia.join(', '));
console.log('Visual-only build: '+pages.length+' pages, '+assets.size+' allowlisted assets. No backend files copied.');
