import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {request} from 'node:http';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import vm from 'node:vm';

async function withBench(run) {
 const dir=await mkdtemp(join(tmpdir(),'omnidiag-qa-'));
 const p=spawn(process.execPath,['bench/server.mjs','--developer'],{
  env:{...process.env,LOCALAPPDATA:dir},stdio:['ignore','pipe','pipe']
 });
 try {
  const s=await new Promise((resolve,reject)=>{
   let out='',err='';
   const timer=setTimeout(()=>reject(Error('Bench startup timed out')),5000);
   p.stderr.on('data',d=>{err+=d});
   p.stdout.on('data',d=>{
    out+=d;
    const u=out.match(/http:\/\/127\.0\.0\.1:\d+/),t=out.match(/Local API token: ([a-f0-9]{64})/);
    if(u&&t){clearTimeout(timer);resolve({url:u[0],token:t[1]})}
   });
   p.once('error',e=>{clearTimeout(timer);reject(e)});
   p.once('exit',c=>{clearTimeout(timer);reject(Error('Bench exited '+c+' '+err))});
  });
  const api=(path,{method='GET',headers={},body}={})=>new Promise((resolve,reject)=>{
   const req=request(s.url+path,{method,headers:{
    Authorization:'Bearer '+s.token,
    ...(body===undefined?{}:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body)}),
    ...headers
   }},res=>{
    let raw='';res.setEncoding('utf8');res.on('data',c=>{raw+=c});
    res.on('end',()=>{let value=raw;try{value=JSON.parse(raw)}catch{}resolve({status:res.statusCode,headers:res.headers,value})});
    res.on('error',reject);
   });
   req.setTimeout(5000,()=>req.destroy(Error('HTTP fixture timed out')));
   req.on('error',reject);req.end(body);
  });
  await run(api,s);
 } finally {
  try{if(p.exitCode===null&&p.signalCode===null){p.kill();await once(p,'exit')}}finally{await rm(dir,{recursive:true,force:true})}
 }
}
const post=(api,path,body,headers)=>api(path,{method:'POST',body:JSON.stringify(body),headers});
const intake={platform:'ios',model:'Apple',topic:'power',hazard:'none'};

test('HTTP trust boundary rejects foreign origins, spoofed hosts and unauthenticated requests',async()=>{
 await withBench(async(api,s)=>{
  const local=await api('/');
  assert.equal(local.status,200);
  assert.match(local.headers['content-security-policy'],/frame-ancestors 'none'; base-uri 'none'; form-action 'none'/);
  assert.equal(local.headers['cache-control'],'no-store');
  assert.equal(local.headers['x-content-type-options'],'nosniff');
  assert.equal(local.headers['referrer-policy'],'no-referrer');
  assert.equal(local.headers['access-control-allow-origin'],undefined);
  for(const headers of [{Host:'not-local.invalid'},{Origin:'null'},{Origin:'https://not-local.invalid'}]){
   const r=await api('/',{headers});
   assert.equal(r.status,403);
   assert.doesNotMatch(String(r.value),new RegExp(s.token),'denied response must not disclose token');
   assert.equal((await api('/v1/catalog',{headers})).status,403);
  }
  assert.equal((await api('/v1/catalog',{headers:{Authorization:'Bearer invalid'}})).status,403);
  assert.equal((await api('/v1/catalog',{headers:{Authorization:'Bearer '+s.token,Origin:s.url}})).status,200);
  assert.equal((await api('/v1/retest',{method:'OPTIONS',headers:{Origin:'https://not-local.invalid','Access-Control-Request-Method':'POST'}})).status,403);
 });
});

test('invalid shape, extra fields, unrecognized taxonomy and malformed JSON fail closed',async()=>{
 await withBench(async api=>{
  for(const input of [null,[],42,{}, {...intake,platform:'constructor'}, {...intake,model:'__proto__'}, {...intake,topic:'constructor'}, {...intake,hazard:'constructor'}, {...intake,model:'Samsung'}, {...intake,topic:'invalid'}, {...intake,serial:'fixture-only'}, {...intake,guide:'not-requested'}]){
   const result=await post(api,'/v1/guides',input);
   assert.equal(result.status,400,JSON.stringify(input));
  }
  const hasProto='{"platform":"ios","model":"Apple","topic":"power","hazard":"none","__proto__":{"polluted":true}}';
  assert.equal((await api('/v1/guides',{method:'POST',body:hasProto})).status,400);
  assert.equal((await api('/v1/guides',{method:'POST',body:'{"platform":'})).status,400);
  assert.equal((await api('/v1/guides',{method:'POST',body:JSON.stringify(intake),headers:{'Content-Type':'text/plain'}})).status,415);
  assert.equal((await api('/v1/guides',{method:'POST',body:JSON.stringify({...intake,padding:'x'.repeat(3000)})})).status,413);
  assert.equal((await api('/v1/guides',{method:'GET'})).status,404);
  assert.equal((await post(api,'/v1/not-a-route',{})).status,404);
  const valid=await post(api,'/v1/guides',intake);assert.equal(valid.status,200);
  assert.ok(valid.value.length>0);
  assert.ok(valid.value.every(g=>g.platforms.includes('ios')&&g.total===0&&g.passed===0));
 });
});

test('parallel and case-variant receipt replay is atomic; hazardous or conflicting submissions cannot train the local ranker',async()=>{
 await withBench(async api=>{
  const list=await post(api,'/v1/guides',intake);
  assert.equal(list.status,200);
  const guide=list.value[0].id,receipt=randomUUID();
  const payload={...intake,guide,receipt,completed:true,passed:true};
  for(const overrides of [{passed:'true'},{completed:1},{receipt:'not-uuid'},{hazard:'swollen'},{hazard:'unknown'},{guide:'unknown-guide'}]){
   const result=await post(api,'/v1/retest',{...payload,...overrides});
   assert.ok([400,409].includes(result.status),JSON.stringify(overrides));
  }
  const afterBad=await post(api,'/v1/guides',intake);
  assert.equal(afterBad.value.find(g=>g.id===guide).total,0);
  const replay=await Promise.all(Array.from({length:12},(_,i)=>post(api,'/v1/retest',{...payload,receipt:i%2?receipt.toUpperCase():receipt})));
  for(const r of replay){assert.equal(r.status,200);assert.equal(r.value.find(g=>g.id===guide).total,1)}
  assert.equal((await post(api,'/v1/retest',{...payload,passed:false})).status,409);
  // Model context is part of the receipt identity, even if the guide itself is shared.
  assert.equal((await post(api,'/v1/retest',{...payload,model:'iPhone USB-C'})).status,409);
  const final=await post(api,'/v1/guides',intake);
  const learned=final.value.find(g=>g.id===guide);
  assert.equal(learned.total,1);assert.equal(learned.passed,1);assert.equal(learned.rank,3/5);
 });
});

test('USB UI releases the scan lock on both success and request failure without allowing overlapping retests',async()=>{
 const html=await readFile('bench/index.html','utf8');
 const js=html.match(/<script nonce="TOKEN_HERE">([\s\S]*?)<\/script>/)[1];
 function createHarness(fail) {
  let finish;
  const callback=new Promise((resolve,reject)=>{finish=fail?()=>reject(Error('fixture failure')):()=>resolve({ok:true,json:async()=>({supported:true,rows:[]})})});
  const input={disabled:false,checked:true},button={disabled:false,closest:()=>({querySelector:()=>input})};
  const node=()=>({disabled:false,value:'',replaceChildren(){},append(){},textContent:''});
  const nodes=Object.fromEntries(['scan','platform','model','topic','hazard','usbList','scanStatus','retry','pixelRegion','pixelDiagnostics','pixelTests','pixelNotice'].map(k=>[k,node()]));
  nodes.platform.value='ios';nodes.model.value='Apple';nodes.topic.value='power';nodes.hazard.value='none';
  const selectors=['platform','model','topic','hazard'].map(k=>nodes[k]);
  const sandbox={
   document:{currentScript:{nonce:'fixture-token'},getElementById:id=>nodes[id],querySelectorAll:sel=>sel==='select'?selectors:sel==='article input'?[input]:sel==='article button'?[button]:[]},
   confirm:()=>true,
   fetch:(path)=>path==='/v1/catalog'?new Promise(()=>{}):callback
  };
  vm.createContext(sandbox);
  new vm.Script(js).runInContext(sandbox);
  return {nodes,input,button,selectors,finish};
 }
 for(const failure of [false,true]){
  const h=createHarness(failure);
  const scan=h.nodes.scan.onclick();
  assert.ok(h.selectors.every(c=>c.disabled),'intake locked while USB request is outstanding');
  assert.equal(h.nodes.scan.disabled,true);
  assert.equal(h.input.disabled,true,'retest attestation locked during scan');
  assert.equal(h.button.disabled,true,'retest command locked during scan');
  h.finish();await scan;
  assert.ok(h.selectors.every(c=>!c.disabled),'intake unlocks after USB request');
  assert.equal(h.nodes.scan.disabled,false);
  assert.equal(h.input.disabled,false);assert.equal(h.button.disabled,false);
 }
});

test('HTTP expert team is visible, symptom-scoped, and never bypasses safety or model filters',async()=>{
 await withBench(async api=>{
  const cat=await api('/v1/catalog');assert.equal(cat.status,200);
  const team=cat.value.expertTeam;
  assert.ok(Array.isArray(team)&&team.length>=6);
  assert.equal(new Set(team.map(e=>e.id)).size,team.length);
  assert.ok(team.every(e=>typeof e.name==='string'&&typeof e.scope==='string'));
  const known=new Set(team.map(e=>e.id));
  for(const [context,lead,expected] of [
   [{platform:'ios',model:'Apple',topic:'power',hazard:'none'},'ios','power'],
   [{platform:'ios',model:'iPhone USB-C',topic:'usb',hazard:'none'},'ios','connectivity'],
   [{platform:'android',model:'Samsung',topic:'firmware',hazard:'none'},'android','recovery']
  ]){
   const response=await post(api,'/v1/guides',context);assert.equal(response.status,200);
   assert.ok(response.value.length>0,context.topic);
   const teamMatched=response.value.some(g=>g.experts.includes(expected));
   assert.ok(teamMatched,context.topic+' requires '+expected);
   for(const g of response.value){
    assert.equal(g.experts[0],lead,g.id);
    assert.ok(g.experts.includes('qa'),g.id);
    assert.equal(new Set(g.experts).size,g.experts.length,g.id);
    assert.ok(g.experts.every(e=>known.has(e)),g.id);
    assert.ok(g.platforms.includes(context.platform)&&g.topics.includes(context.topic),g.id);
   }
  }
  const hold=await post(api,'/v1/guides',{...intake,hazard:'heat'});
  assert.equal(hold.status,409);assert.equal(hold.value.hold,true);assert.equal(hold.value.experts,undefined);
  const generic=await post(api,'/v1/guides',{platform:'android',model:'Other',topic:'display',hazard:'none'});
  assert.equal(generic.status,200);assert.ok(generic.value.every(g=>!g.modelHints));
 });
});

test('resource endpoint validates context, denies hazardous intake and keeps vendor routing exact',async()=>{
 await withBench(async api=>{
  const context={platform:'android',model:'Motorola',topic:'repair',hazard:'none'};
  const catalog=await api('/v1/catalog');assert.ok(catalog.value.models.android.includes('Motorola'));assert.ok(catalog.value.models.android.includes('OnePlus'));
  const result=await post(api,'/v1/resources',context);assert.equal(result.status,200);
  assert.ok(result.value.some(g=>g.id==='motorola-software-fix'));assert.ok(result.value.some(g=>g.id==='motorola-privacy'));
  assert.ok(!result.value.some(g=>g.provider==='Samsung'||g.id==='pixel-repair'||g.id==='oneplus-support'));
  assert.equal(result.value.at(-1).kind,'independent');
  for(const hazard of ['unknown','liquid','heat','swollen','damaged']){const hold=await post(api,'/v1/resources',{...context,hazard});assert.equal(hold.status,409);assert.equal(hold.value.hold,true);assert.equal(hold.value.url,undefined)}
  assert.equal((await post(api,'/v1/resources',{...context,imei:'fixture'})).status,400);
  assert.equal((await post(api,'/v1/resources',context,{Authorization:'Bearer invalid'})).status,403);
  assert.equal((await post(api,'/v1/resources',context,{Origin:'https://not-local.invalid'})).status,403);
  const guides=await post(api,'/v1/guides',context);assert.ok(guides.value.some(g=>g.id==='motorola-device-help-handoff'));assert.ok(guides.value.every(g=>g.total===0));
  const other=await post(api,'/v1/resources',{...context,model:'Other'});assert.ok(other.value.every(g=>!g.families));
  const surface=await post(api,'/v1/resources',{platform:'windows',model:'Surface',topic:'system'});assert.equal(surface.status,400);
 });
});

test('new shop-review endpoint never writes learning and developer mode blocks live ADB',async()=>{
 await withBench(async api=>{
  const cat=await api('/v1/catalog');assert.deepEqual(Object.keys(cat.value.models).sort(),['android','ios']);
  const input=Object.fromEntries(cat.value.shopStages.map(s=>[s.id,'confirmed']));
  assert.equal((await post(api,'/v1/shop-review',input)).value.status,'reviewed');
  assert.equal((await post(api,'/v1/shop-review',{...input,safety:'blocked'})).value.status,'hold');
  assert.equal((await post(api,'/v1/shop-review',{...input,safety:'unknown'})).value.status,'incomplete');
  assert.equal((await post(api,'/v1/shop-review',{...input,serial:'private'})).status,400);
  assert.equal((await post(api,'/v1/shop-review',input,{Authorization:'Bearer invalid'})).status,403);
  assert.equal((await post(api,'/v1/phone-scan',{confirm:true,hazard:'none'})).status,403);
  assert.equal((await post(api,'/v1/phone-restart',{confirm:true,hazard:'none',ticket:randomUUID()})).status,403);
  assert.ok((await post(api,'/v1/guides',intake)).value.every(g=>g.total===0));
 });
});

test('phone toolkit catalog provides capability labels and developer mode blocks new native actions',async()=>{
 await withBench(async api=>{
  const cat=await api('/v1/catalog');
  assert.equal(cat.value.toolkit.length,12);
  assert.ok(cat.value.phoneActions.includes('wifi'));
  const request={confirm:true,hazard:'none',ticket:randomUUID()};
  assert.equal((await post(api,'/v1/phone-health',request)).status,403);
  assert.equal((await post(api,'/v1/phone-mirror',request)).status,403);
  assert.equal((await post(api,'/v1/phone-settings',{...request,action:'wifi'})).status,403);
  assert.equal((await post(api,'/v1/phone-settings',{...request,action:'wifi'},{Authorization:'Bearer invalid'})).status,403);
 });
});

test('developer mode denies new firmware paths, catalog includes correct official vendor routes',async()=>{
 await withBench(async api=>{
  const cat=await api('/v1/catalog');assert.ok(cat.value.firmwareRoutes.samsung.url.startsWith('https://www.samsung.com/'));
  assert.ok(cat.value.phoneActions.includes('update'));
  assert.equal((await post(api,'/v1/phone-firmware',{confirm:true,hazard:'none',phase:'baseline',ticket:randomUUID()})).status,403);
  assert.equal((await post(api,'/v1/apple-firmware',{confirm:true,hazard:'none',phase:'baseline'})).status,403);
  assert.equal((await post(api,'/v1/vendor-launch',{confirm:true,hazard:'none',vendor:'apple'})).status,403);
 });
});

test('readiness reports component presence without returning paths or identifiers, local authenticated only',async()=>{
 await withBench(async api=>{
  const r=await api('/v1/readiness');assert.equal(r.status,200);
  assert.equal(r.value.mode,'developer');assert.equal(r.value.deviceActionsEnabled,false);
  assert.deepEqual(r.value.components.map(x=>x.id),['host-usb','adb','mirror','ios']);
  for(const item of r.value.components)assert.equal(typeof item.present,'boolean');
  assert.doesNotMatch(JSON.stringify(r.value),/LOCALAPPDATA|serial|results.sqlite|\/home\//i);
  assert.equal((await api('/v1/readiness',{headers:{Authorization:'Bearer invalid'}})).status,403);
 });
});

test('served UI embeds device-status logic and keeps IMEI validation local',async()=>{
 await withBench(async api=>{
  const r=await api('/');
  assert.equal(r.status,200);
  const script=String(r.value).match(/<script nonce="[a-f0-9]{64}">([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script);
  new vm.Script(script);
  assert.match(script,/function validateImei\(input\)/);
  assert.match(script,/imeiValid=validateImei\(input.value\);input.value=''/);
  const local=script.slice(script.indexOf(' let imeiValid=false;'),script.indexOf(' async function refreshReadiness()'));
  assert.doesNotMatch(local,/fetch\(|api\(|localStorage|sessionStorage|console\./);
  assert.match(local,/assessDeviceStatus\(input\)/);
  assert.match(script,/GSMA Device Check \(commercial\)/);
  assert.match(script,/Noncommercial consumer use only/);
  assert.equal((await post(api,'/v1/imei',{imei:'490154203237518'})).status,404);
 });
});
