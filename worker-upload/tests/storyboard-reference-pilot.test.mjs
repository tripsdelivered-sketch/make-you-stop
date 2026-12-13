import test from "node:test";
import assert from "node:assert/strict";
import {selectStoryboardReference} from "../src/storyboard_reference_selection.js";
import {attachStoryboardReferences,storyboardNiche,storyboardShot} from "../src/storyboard_reference_binding.js";
import {buildStoryboardEditorModel} from "../src/storyboard_editor_model.js";
const asset={id:"camera-hook",source:"mys_owned_generated",status:"ready",r2_key:"storyboard-reference/camera-hook.jpg",orientation:"9:16",niches:["all"],roles:["hook"],shot:"direct_to_camera",description:"Camera reference"};
test("only ready owned assets with valid keys are selected",()=>{
 const q={niche:"beauty",shot:"direct_to_camera",role:"hook"};
 for(const a of [{...asset,status:"pending_generation"},{...asset,customer_id:"customer"},{...asset,brand_id:"brand"},{...asset,r2_key:"private/photo.jpg"},{...asset,source:"customer_supplied"}])assert.equal(selectStoryboardReference([a],q),null);
 assert.equal(selectStoryboardReference([asset],q).id,asset.id);
});
test("missing R2 object stays missing; valid object binds",async()=>{
 const model={directions:[{shots:[{role:"Hook",camera:"Eye level"}]}]};
 const origin="https://example.invalid";
 assert.deepEqual(await attachStoryboardReferences(model,[asset],{BUCKET:{head:async()=>null}},origin,"Beauty / Skincare"),{matched:0,missing:1});
 assert.deepEqual(await attachStoryboardReferences(model,[asset],{BUCKET:{head:async()=>({size:12,httpMetadata:{contentType:"image/jpeg"}})}},origin,"Beauty / Skincare"),{matched:1,missing:0});
 assert.equal(model.directions[0].shots[0].image,origin+"/"+asset.r2_key);
});
test("normalization does not treat education as pet content",()=>{assert.equal(storyboardNiche("Education"),"education");assert.equal(storyboardNiche("Beauty / Skincare"),"beauty");assert.equal(storyboardShot("Overhead shot"),"overhead")});
test("standard model retains approved text and rejects incomplete directions",()=>{
 const s={story_beat:"Beat",shot_visual_direction:"Camera",on_screen_text:"Words",filming_guidance:"Guidance"};
 const d={direction_name:"Direction",hook:"Hook",emotional_angle:"Emotion",payoff:"Payoff",five_stage_flow:Array(5).fill(s)};
 const id="job_"+"a".repeat(24);
 const model=buildStoryboardEditorModel("storyboard",{directions:[d,d]},[],"https://example.invalid",id);
 assert.equal(model.directions.length,2);assert.equal(model.directions[0].shots.length,5);assert.equal(model.directions[0].shots[0].words,"Words");
 assert.throws(()=>buildStoryboardEditorModel("storyboard",{directions:[d]},[],"https://example.invalid",id));
 assert.throws(()=>buildStoryboardEditorModel("storyboard_showcase",{directions:[d,d]},[],"https://example.invalid",id));
});

import {storyboardBrowserScript} from "../src/storyboard_browser_script.js";
import {mountStoryboardEditor} from "../src/storyboard_local_editor.js";
test("standalone browser script is synchronized and syntactically valid",()=>{assert.equal(storyboardBrowserScript,mountStoryboardEditor.toString());assert.equal(typeof new Function("return ("+storyboardBrowserScript+")")(),"function");});
