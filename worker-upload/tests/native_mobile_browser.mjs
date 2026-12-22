import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {renderApprovedPresentation} from '../src/presentation_native.js';
import {PRESENTATION_TEMPLATES} from '../src/presentation_templates.js';
const origin='https://make-you-stop-upload.make-you-stop.workers.dev';
const block=(title,body='Example approved creative guidance.',copyable=false)=>({title,body,copyable});
const nav={image_words:['thinking','usage','platform'],video_reel:['thinking','story','usage'],storyboard:['directions','story','filming'],storyboard_showcase:['directions','showcase','filming'],what_to_say_guide:['opening','talking','delivery'],unboxing_product_reveal:['strategy','shots','filming'],guide_ebook:['chapters','takeaways','actions']};
function fixture(key){
 if(key==='hooks'){
 const hooks=Array.from({length:10},(_,i)=>({page_key:'hook_'+String(i+1).padStart(2,'0'),rank:i+1,hook_text:'A relatable opening '+(i+1),why_it_may_work:'Reason',opening_visual_suggestion:'Visual',platform_note:'Platform'}));
 return {template_key:PRESENTATION_TEMPLATES.hooks.template_key,pages:[...hooks,{page_key:'top_3',hooks:hooks.slice(0,3)},{page_key:'cta_starters',items:['One','Two','Three']},{page_key:'usage_direction',items:['Use']}]};
 }
 const kind={image_words:'image',storyboard_showcase:'image',video_reel:'video',guide_ebook:'document'}[key];
 const count=key==='storyboard_showcase'?3:key==='image_words'?2:kind?1:0;
 const media=Array.from({length:count},(_,i)=>({kind,label:'Asset '+(i+1),view_path:'/native-media/'+ 'a'.repeat(64)+'/'+i+'/view',download_path:'/native-media/'+ 'a'.repeat(64)+'/'+i+'/download'}));
 return {template_key:PRESENTATION_TEMPLATES[key].template_key,native_view:{version:1,channel:'website',niche:'Travel',platform:'TikTok',brief:[block('Brief')],primary:[block('Opening','Copy this approved wording.',true)],sections:nav[key].map(id=>({id,blocks:id==='showcase'?Array.from({length:3},(_,i)=>[block('Frame '+(i+1)),block('Filming guidance')]).flat():[block('Guidance')]})),media}};
}
const browser=await chromium.launch({headless:true});
try{
 for(const width of [320,390,768,1440]){
 const page=await browser.newPage({viewport:{width,height:900}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route(origin+'/**',async route=>{
 const url=new URL(route.request().url());
 if(url.pathname==='/fixture')return route.fulfill({contentType:'text/html',body:renderApprovedPresentation(fixture(url.searchParams.get('lane')),origin)});
 if(url.pathname.endsWith('/view'))return route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL1sAAAAASUVORK5CYII=','base64')});
 return route.abort();
 });
 for(const key of Object.keys(PRESENTATION_TEMPLATES)){
 await page.goto(origin+'/fixture?lane='+key);
 const ids=await page.locator('main > section').evaluateAll(es=>es.map(e=>e.id));
 for(const id of ids){
 await page.evaluate(id=>location.hash=id,id);
 await page.waitForFunction(id=>!document.getElementById(id).hidden,id);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),key+' '+width+' '+id+' overflow');
 }
 await page.evaluate(()=>location.hash='contents');
 await page.waitForFunction(()=>!document.getElementById('contents').hidden);
 if(['image_words','storyboard_showcase'].includes(key)){
 await page.waitForFunction(()=>Array.from(document.images).every(i=>i.complete&&i.naturalWidth>0));
 }
 assert.deepEqual(errors,[]);
 console.log('PASS',key,width,ids.length,'pages');
 }
 await page.close();
 }
}finally{await browser.close();}
