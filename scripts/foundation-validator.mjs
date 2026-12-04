export function validateFoundation(read,exists){
 const errors=[];
 const req=JSON.parse(read("specs/requirements.json")).requirements;
 const task=JSON.parse(read("tasks/registry.json")).tasks;
 const tests=JSON.parse(read("quality/acceptance-tests.json")).tests;
 const gates=JSON.parse(read("quality/gates.json")).gates;
 const api=JSON.parse(read("contracts/openapi.json"));
 function index(items,label){const m=new Map();for(const x of items){if(!x.id||m.has(x.id))errors.push(`duplicate/missing ${label} ${x.id}`);m.set(x.id,x);}return m;}
 const R=index(req,"requirement"),T=index(task,"task"),A=index(tests,"test"),G=index(gates,"gate");
 const statuses=new Set(["NOT_STARTED","IN_PROGRESS","BLOCKED","NOT_VERIFIED","VERIFIED"]);
 function evidence(x){if(!statuses.has(x.status))errors.push(`bad status ${x.id}`);if(x.status==="VERIFIED"&&(!x.evidence?.length||x.evidence.some(p=>typeof p!=="string"||!exists(p))))errors.push(`missing evidence ${x.id}`);}
 for(const r of req){if(!r.shall||!r.acceptance||!exists(r.spec))errors.push(`incomplete requirement ${r.id}`);if(!T.get(r.task)?.requirements.includes(r.id)||A.get(r.test)?.requirement!==r.id||!T.get(r.task)?.acceptanceTests.includes(r.test))errors.push(`broken trace ${r.id}`);if(r.status==="VERIFIED"&&(T.get(r.task)?.status!=="VERIFIED"||A.get(r.test)?.status!=="VERIFIED"))errors.push(`unverified trace ${r.id}`);}
 for(const t of task){evidence(t);if(!t.requirements.length||!t.acceptanceTests.length||!exists(t.spec))errors.push(`incomplete task ${t.id}`);for(const r of t.requirements)if(R.get(r)?.task!==t.id)errors.push(`bad task requirement ${t.id}:${r}`);for(const a of t.acceptanceTests)if(!A.has(a)||!t.requirements.includes(A.get(a).requirement))errors.push(`bad task test ${t.id}:${a}`);for(const d of t.dependsOn){if(!T.has(d)||d===t.id)errors.push(`invalid dependency ${t.id}:${d}`);if(t.status==="VERIFIED"&&T.get(d)?.status!=="VERIFIED")errors.push(`dependency not verified ${t.id}:${d}`);}if(t.status==="VERIFIED"&&t.acceptanceTests.some(a=>A.get(a)?.status!=="VERIFIED"))errors.push(`acceptance not verified ${t.id}`);}
 for(const a of tests){evidence(a);if(R.get(a.requirement)?.test!==a.id||!a.criteria)errors.push(`orphan test ${a.id}`);}
 const state=new Map();function visit(id){if(state.get(id)===1){errors.push(`cycle at ${id}`);return;}if(state.get(id)===2||!T.has(id))return;state.set(id,1);for(const d of T.get(id).dependsOn)visit(d);state.set(id,2);}for(const t of task)visit(t.id);
 for(const g of gates){evidence(g);if(!g.criteria?.length)errors.push(`empty gate ${g.id}`);for(const p of g.phases){const ts=task.filter(t=>t.phase===p);if(!ts.length)errors.push(`unknown gate phase ${p}`);if(g.status==="VERIFIED"&&ts.some(t=>t.status!=="VERIFIED"))errors.push(`gate dependency ${g.id}:${p}`);}}
 if(G.size!==9)errors.push("expected nine gates");
 const operations=new Set();for(const [path,methods] of Object.entries(api.paths)){for(const [method,o] of Object.entries(methods)){if(!o.operationId||operations.has(o.operationId))errors.push(`duplicate operation ${path}:${method}`);operations.add(o.operationId);if(!o.responses?.["200"])errors.push(`missing success response ${o.operationId}`);}}
 function refs(x){if(!x||typeof x!=="object")return;if(x.$ref){let v=api;for(const k of x.$ref.replace(/^#\//,"").split("/"))v=v?.[k.replace(/~1/g,"/").replace(/~0/g,"~")];if(v===undefined)errors.push(`unresolved ref ${x.$ref}`);}for(const v of Object.values(x))refs(v);}refs(api);
 return {errors,requirements:R.size,tasks:T.size,tests:A.size,gates:G.size,operations:operations.size};
}
