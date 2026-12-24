import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import vm from 'node:vm';
import {selectRepairPlaybook,repairPlaybook} from '../shared/repairPlaybook.ts';

test('mobile guides have unique ids, sourced workflow and specific retest criteria',()=>{
 assert.equal(new Set(repairPlaybook.map(g=>g.id)).size,repairPlaybook.length);
 const newGuides=repairPlaybook.filter(g=>g.checks);
 assert.ok(newGuides.length>=25);
 for(const g of newGuides){
  assert.ok(g.checks.length>=2, g.id);
  assert.ok(g.retest.length>=2,g.id);
  assert.ok(g.decision&&g.limit);
  assert.ok(['support.apple.com','support.google.com','www.samsung.com','support.lenovo.com','help.motorola.com','pcsupport.lenovo.com','support.microsoft.com'].includes(new URL(g.url).hostname),g.id);
 }
});
test('model and symptoms isolate vendor-specific sources',()=>{
 for(const [platform,model,topic,id] of [['ios','iPhone USB-C','usb','iphone-usb'],['ios','Apple','storage','iphone-storage'],['android','Samsung','display','android-samsung-display'],['android','Pixel','firmware','android-pixel-recovery'],['android','Other','usb','android-usb']]){
  assert.ok(selectRepairPlaybook({platform,model,topic}).find(x=>x.id===id),id);
 }
 assert.ok(!selectRepairPlaybook({platform:'android',model:'Other',topic:'display'}).some(g=>g.modelHints));
 assert.equal(selectRepairPlaybook({platform:'windows',model:'Dell',topic:'boot'})[0].id,'dell');
});
test('browser script parses and install copies all modules',async()=>{
 const html=await readFile('bench/index.html','utf8');
 const js=html.match(/<script nonce="TOKEN_HERE">([\s\S]*?)<\/script>/)[1];
 new vm.Script(js);
 assert.ok(html.includes('Phone safety intake'));
 assert.ok(html.includes('crypto.randomUUID'));
 assert.ok((await readFile('Install-Bench.cmd','utf8')).includes('shared\\mobilePlaybook.ts'));
 assert.ok((await readFile('Install-Bench.cmd','utf8')).includes('bench\\usb.mjs'));
});
async function start(dir){
 const p=spawn(process.execPath,['bench/server.mjs','--developer'],{env:{...process.env,LOCALAPPDATA:dir},stdio:['ignore','pipe','pipe']});
 const started=await new Promise((resolve,reject)=>{
  let out='';const timer=setTimeout(()=>reject(Error('Server did not start')),5000);
  p.stdout.on('data',d=>{out+=d;const u=out.match(/http:\/\/127\.0\.0\.1:\d+/),t=out.match(/Local API token: ([a-f0-9]{64})/);if(u&&t){clearTimeout(timer);resolve({url:u[0],token:t[1]})}});
  p.on('exit',c=>{clearTimeout(timer);reject(Error('server exited '+c))});
 }).catch(e=>{p.kill();throw e});
 return {p,...started};
}
async function stop(p){if(p.exitCode===null){p.kill();await once(p,'exit')}}
const context={platform:'android',model:'Samsung',topic:'display',hazard:'none'};
function client(s){return async(path,data,extra={})=>{
 let r=await fetch(s.url+'/v1/'+path,{method:data?'POST':'GET',headers:{Authorization:'Bearer '+s.token,'Content-Type':'application/json',...extra},body:data?JSON.stringify(data):undefined});
 return {code:r.status,body:await r.json()}
}}
test('loopback mobile intake, fault matching, authenticated replay-safe learning and restart',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'omni-bench-test-'));
 let s;try{
  s=await start(dir);let req=client(s);
  assert.equal((await req('usb',{confirm:true,hazard:'liquid'})).code,400);
  assert.equal((await req('usb',{confirm:false,hazard:'none'})).code,400);
  assert.equal((await req('usb',{confirm:true,hazard:'none',command:'id'})).code,400);
  let cat=await req('catalog');assert.equal(cat.code,200);assert.ok(cat.body.topicsByPlatform.ios.includes('firmware'));assert.ok(!cat.body.topicsByPlatform.windows.includes('cellular'));
  assert.equal((await req('catalog',undefined,{Authorization:'Bearer fake'})).code,403);
  assert.equal((await req('catalog',undefined,{Origin:'https://example.com'})).code,403);
  for(const hazard of ['unknown','liquid','swollen','heat','damaged']){
   const hold=await req('guides',{...context,hazard});
   assert.equal(hold.code,409);assert.equal(hold.body.hold,true);
  }
  assert.equal((await req('guides',{platform:'android',model:'Samsung',topic:'display'})).code,400);
  assert.equal((await req('guides',{...context,imei:'000000000'})).code,400);
  let guides=await req('guides',context);assert.equal(guides.code,200);
  let g=guides.body.find(g=>g.id==='android-samsung-display');assert.equal(g.total,0);
  const receipt=randomUUID();let payload={...context,guide:g.id,passed:true,receipt,completed:true};
  assert.equal((await req('retest',{...payload,hazard:'liquid'})).code,409);
  assert.equal((await req('retest',{...payload,completed:false})).code,400);
  assert.equal((await req('retest',{...payload,guide:'iphone-touch'})).code,400);
  assert.equal((await req('retest',{...payload,receipt:'bad'})).code,400);
  let first=await req('retest',payload);assert.equal(first.code,200);assert.equal(first.body.find(x=>x.id===g.id).total,1);
  let replay=await req('retest',payload);assert.equal(replay.body.find(x=>x.id===g.id).total,1);
  assert.equal((await req('retest',{...payload,passed:false})).code,409);
  let failed=await req('retest',{...payload,passed:false,receipt:randomUUID()});assert.equal(failed.body.find(x=>x.id===g.id).total,2);assert.equal(failed.body.find(x=>x.id===g.id).passed,1);
  await stop(s.p);s=await start(dir);req=client(s);
  const again=await req('retest',payload);assert.equal(again.body.find(x=>x.id===g.id).total,2);assert.equal(again.body.find(x=>x.id===g.id).passed,1);
  const pc=await req('guides',{platform:'windows',model:'Dell',topic:'boot'});assert.equal(pc.code,200);assert.equal(pc.body[0].id,'dell');
 }finally{if(s)await stop(s.p);await rm(dir,{recursive:true,force:true})}
});

test('USB parser and Linux fixture discard non-matching vendors and identifiers',async()=>{
 const {readLinuxUsb,sanitizeUsbRows,parseWindowsUsb,windowsScan}=await import('../bench/usb.mjs');
 const {mkdir,writeFile}=await import('node:fs/promises');
 const dir=await mkdtemp(join(tmpdir(),'omni-usb-fixture-'));
 try{
  for(const [name,vid,pid] of [['1-1','05ac','12a8'],['1-2','04e8','6860'],['1-3','0000','1234'],['1-1:1.0','18d1','4ee7'],['1-4','05ac','INVALID']]){
   await mkdir(join(dir,name));await writeFile(join(dir,name,'idVendor'),vid);await writeFile(join(dir,name,'idProduct'),pid);await writeFile(join(dir,name,'serial'),'private.example');
  }
  const rows=await readLinuxUsb(dir);assert.equal(rows.length,2);assert.deepEqual(rows[0],{vid:'05AC',pid:'12A8',vendorHint:'Apple',status:'unknown'});assert.ok(!JSON.stringify(rows).includes('private'));
  const parsed=parseWindowsUsb(JSON.stringify([{vid:'18D1',pid:'FFFF',status:'error',serial:'PRIVATE'},{vid:'0000',pid:'FFFF',status:'ok'}]));assert.deepEqual(parsed,[{vid:'18D1',pid:'FFFF',vendorHint:'Google',status:'error'}]);
  assert.equal(sanitizeUsbRows(Array.from({length:80},()=>({vid:'05ac',pid:'1234'}))).length,64);
  assert.match(windowsScan,/Get-PnpDevice -PresentOnly/);assert.doesNotMatch(windowsScan,/Enable-PnpDevice|Disable-PnpDevice|Set-PnpDevice|adb/);
 }finally{await rm(dir,{recursive:true,force:true})}
});
