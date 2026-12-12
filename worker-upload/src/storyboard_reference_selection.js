// Isolated selection helper; not wired into production.
const norm=v=>String(v??"").trim().toLowerCase();
export function selectStoryboardReference(assets,query={},usedIds=[]){
 const used=new Set(usedIds);
 const niche=norm(query.niche),shot=norm(query.shot),role=norm(query.role);
 const ranked=(Array.isArray(assets)?assets:[]).filter(a=>
 a?.source==="mys_owned_generated" && a.status==="ready" &&
 typeof a.id==="string" && /^[a-z0-9-]+$/.test(a.id) &&
 typeof a.r2_key==="string" && /^storyboard-reference\/[a-z0-9-]+\.(png|webp|jpg)$/.test(a.r2_key) &&
 a.orientation==="9:16" && !a.customer_id && !a.brand_id &&
 Array.isArray(a.niches) && Array.isArray(a.roles) &&
 (a.niches.map(norm).includes(niche)||a.niches.map(norm).includes("all"))
 ).map(a=>{
 const exactShot=!!shot&&norm(a.shot)===shot;
 const exactRole=!!role&&a.roles.map(norm).includes(role);
 const exactNiche=!!niche&&a.niches.map(norm).includes(niche);
 return {asset:a,score:(exactShot?12:0)+(exactRole?6:0)+(exactNiche?4:0)-(used.has(a.id)?3:0),eligible:exactShot||exactRole};
 }).filter(x=>x.eligible).sort((a,b)=>b.score-a.score||a.asset.id.localeCompare(b.asset.id));
 return ranked.length?{id:ranked[0].asset.id,r2_key:ranked[0].asset.r2_key,description:ranked[0].asset.description,source:"mys_owned_generated"}:null;
}
