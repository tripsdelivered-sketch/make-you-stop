// Offline checks for exact checkout resource snapshot identity and entitlements.
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const src=await readFile(new URL("../src/commercial_fulfilment.js",import.meta.url),"utf8");
const start=src.indexOf("function checkedLiveSnapshot("),end=src.indexOf("async function commercialLiveRoute",start);
assert.ok(start>=0&&end>start);
const validate=new Function(src.slice(start,end)+"\nreturn checkedLiveSnapshot;")();
const catalogue=JSON.parse(await readFile(new URL("../src/live_catalogue.json",import.meta.url),"utf8"));
for(const row of catalogue.offers)for(const p of [row.christmas,row.standard].filter(Boolean))test(row.key+" "+p.id,()=>{
 const offer={key:row.key,amount:p.amount,stripe_price_id:p.id,resources:row.resources};
 const manifest=row.resources.map(key=>({key,r2_key:"digital-library/"+key+"/v15/"+key+".html",size:100,sha256:"a".repeat(64),owner:"make_you_stop",status:"verified"}));
 const snap={amount:p.amount,currency:"usd",product_key:row.key,price_id:p.id,resources_json:JSON.stringify(manifest)};
 assert.deepEqual(validate(snap,offer),manifest);
 for(const patch of [{amount:p.amount+1},{currency:"aud"},{product_key:"hooks"},{price_id:"price_invalid"},{resources_json:"[]"}])assert.throws(()=>validate({...snap,...patch},offer));
 assert.throws(()=>validate(null,offer));
 assert.throws(()=>validate({...snap,resources_json:JSON.stringify([{...manifest[0],key:"wrong"},...manifest.slice(1)])},offer));
});
