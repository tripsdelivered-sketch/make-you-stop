import test from 'node:test';
import assert from 'node:assert/strict';
import {renderApprovedPresentation} from '../src/presentation_native.js';
import {PRESENTATION_TEMPLATES} from '../src/presentation_templates.js';
const origin='https://make-you-stop-upload.make-you-stop.workers.dev';
const block=(title,body='Approved example',copyable=false)=>({title,body,copyable});
const nav={image_words:['thinking','usage','platform'],video_reel:['thinking','story','usage'],storyboard:['directions','story','filming'],storyboard_showcase:['directions','showcase','filming'],what_to_say_guide:['opening','talking','delivery'],unboxing_product_reveal:['strategy','shots','filming'],guide_ebook:['chapters','takeaways','actions']};
const fixture=key=>{
 const kind={image_words:'image',storyboard_showcase:'image',video_reel:'video',guide_ebook:'document'}[key];
 const count=key==='storyboard_showcase'?3:key==='image_words'?2:kind?1:0;
 const media=Array.from({length:count},(_,i)=>({kind,label:'Asset '+(i+1),view_path:'/native-media/'+ 'a'.repeat(64)+'/'+i+'/view',download_path:'/native-media/'+ 'a'.repeat(64)+'/'+i+'/download'}));
 return {template_key:PRESENTATION_TEMPLATES[key].template_key,native_view:{version:1,channel:'website',niche:'Travel',platform:'TikTok',brief:[block('Brief')],primary:[block('Opening','Unique copy example',true)],sections:nav[key].map(id=>({id,blocks:id==='showcase'?Array.from({length:3},(_,i)=>[block('Frame '+(i+1)),block('Filming guidance')]).flat():[block('Guidance')]})),media}};
};
for(const key of Object.keys(nav))test(key+' retains approved content and responsive shell',()=>{
 const c=fixture(key),html=renderApprovedPresentation(c,origin);
 assert.match(html,/name="viewport"/);
 assert.match(html,/scroll-snap-type:x mandatory/);
 assert.equal(html.split('Unique copy example').length-1,1);
 assert.match(html,/data-copy=/);
 for(const m of c.native_view.media)assert.ok(html.includes(origin+m.download_path));
 if(key==='storyboard_showcase'){
 assert.equal((html.match(/<details class="frame-guide">/g)||[]).length,3);
 assert.equal((html.match(/<img class="hero"/g)||[]).length,3);
 }
});
test('untrusted media paths remain rejected',()=>{const c=fixture('storyboard_showcase');c.native_view.media[0].view_path='https://example.com/image.png';assert.throws(()=>renderApprovedPresentation(c,origin));});
test('hooks preserve ten approved hooks and Top 3',()=>{
 const hooks=Array.from({length:10},(_,i)=>({page_key:'hook_'+String(i+1).padStart(2,'0'),rank:i+1,hook_text:'Hook '+(i+1),why_it_may_work:'Reason',opening_visual_suggestion:'Visual',platform_note:'Platform'}));
 const html=renderApprovedPresentation({template_key:PRESENTATION_TEMPLATES.hooks.template_key,pages:[...hooks,{page_key:'top_3',hooks:hooks.slice(0,3)},{page_key:'cta_starters',items:['One','Two','Three']},{page_key:'usage_direction',items:['Use']} ]},origin);
 assert.equal((html.match(/<section class="page" id="hook-/g)||[]).length,10);
 assert.match(html,/Top 3 to test first/);
});
