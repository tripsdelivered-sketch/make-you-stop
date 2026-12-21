import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../src/index.js',import.meta.url),'utf8');
const slice=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const context=vm.createContext({Response,Request,JSON,Number,requireAuthorized:()=>null,ensureSupportTables:async()=>{},safeId:v=>typeof v==='string'&&/^[A-Za-z0-9_-]+$/.test(v),parseObjectKey:()=>({rule:{mime:['image/png']}}),readJson:r=>r.json(),json:(b,s=200)=>Response.json(b,{status:s}),BUCKET_NAME:'test',markNormalizedJobComplete:()=>{throw Error('premature completion')}});
vm.runInContext(slice('async function uploadObject(','async function completeDeliverable(')+slice('async function upsertComponent(','async function orderManifest('),context);
const key='showcases/ord/job/showcase-frame-1.png';
const body={component_id:'del_showcase_frame_1',deliverable_id:'del',order_id:'ord',job_id:'job',component_type:'showcase_frame',mime_type:'image/png',content_json:{frame_number:1},r2_key:key};
const req=b=>new Request('https://example.test/api/components',{method:'POST',body:JSON.stringify(b)});
function fixture({eligible=true,exists=true,conflict=false}={}){
 let saved=conflict?{job_id:'other'}:null;
 let inserts=0;
 return {get inserts(){return inserts},BUCKET:{head:async()=>exists?{size:20,httpMetadata:{contentType:'image/png'}}:null},DB:{prepare(sql){return {bind(...args){return {first:async()=>sql.includes('JOIN production_execution_permits')?(eligible?{job_id:'job'}:null):saved,run:async()=>{assert.match(sql,/INSERT OR IGNORE/);if(!saved){inserts++;saved={component_id:args[0],deliverable_id:args[1],order_id:args[2],job_id:args[3],component_type:'showcase_frame',status:'completed',content_json:args[4],r2_key:args[5],mime_type:'image/png'}}}}}}}}};
}
test('frame registration is non-counting and repeat is idempotent',async()=>{const env=fixture();for(let i=0;i<2;i++){const r=await context.upsertComponent(req(body),env);assert.equal(r.status,200);assert.equal((await r.json()).counting,false)}assert.equal(env.inserts,1)});
test('conflict, missing PNG, invalid identity and ineligible job fail closed',async()=>{for(const opts of [{conflict:true},{exists:false},{eligible:false}])assert.equal((await context.upsertComponent(req(body),fixture(opts))).status,409);assert.equal((await context.upsertComponent(req({...body,component_id:'wrong'}),fixture())).status,400)});
test('deterministic upload requests atomic create-only and rejects conflict',async()=>{let stored=false;const env={BUCKET:{put:async(k,b,o)=>{assert.equal(k,key);assert.equal(o.onlyIf.etagDoesNotMatch,'*');if(stored)return null;stored=true;return {etag:'first'}}}};const upload=()=>new Request('https://example.test/upload',{method:'PUT',headers:{'X-Object-Key':key,'Content-Type':'image/png'},body:'test'});assert.equal((await context.uploadObject(upload(),env)).status,200);assert.equal((await context.uploadObject(upload(),env)).status,409)});
