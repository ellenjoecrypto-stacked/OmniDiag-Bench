// Real loopback HTTP + child-process integration with synthetic ADB.
import assert from 'node:assert/strict';
import {mkdtemp,cp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {pixelDiagnosticPlan} from '../bench/pixel-diagnostics.mjs';
const dir=await mkdtemp(join(tmpdir(),'omni-browser-toolkit-'));
let server;
try{
 if(process.platform!=='linux')throw Error('This fixture runner uses Linux; real Windows install is independently required.');
 await cp('bench',join(dir,'bench'),{recursive:true});
 await cp('shared',join(dir,'shared'),{recursive:true});
 await mkdir(join(dir,'tools','platform-tools'),{recursive:true});
 await writeFile(join(dir,'tools','platform-tools','adb'),`#!/usr/bin/env node
const a=process.argv.slice(6);
let reply;
if(a[0]==='version')reply='Android Debug Bridge version 1.0.41';
else if(a[0]==='devices')reply='List of devices attached\\nfixture device usb:1-2 transport_id:7';
else if(a[0]==='-d'&&a[1]==='get-serialno')reply='fixture';
else if(a[0]==='-t'&&a[1]==='7'){
 if(a[2]==='get-state')reply='device';
 else if(a[2]==='shell'&&a[3]==='getprop')reply=({'ro.product.manufacturer':'Google','ro.product.model':'Pixel 8','ro.build.version.release':'16','ro.build.version.security_patch':'2026-12-01','sys.boot_completed':'1','ro.build.display.id':'TEST24','ro.build.version.incremental':'1','ro.product.device':'testdevice','ro.boot.hardware.sku':'TEST','gsm.version.baseband':'TEST1'})[a[4]];
 else if(a[2]==='shell'&&a[3]==='dumpsys'&&a[4]==='battery')reply='level: 81\\nscale: 100\\nstatus: 2\\nhealth: 2\\ntemperature: 300';
 else if(a[2]==='shell'&&a[3]==='df')reply='/dev/block/dm-9 5000000 2000000 3000000 40% /data';
 else if(a[2]==='shell'&&a[3]==='am')reply='Starting: Intent\\nStatus: ok';
}
if(reply===undefined)process.exit(2);
console.log(reply);
`,{mode:0o700});
 server=spawn(process.execPath,['bench/server.mjs'],{cwd:dir,env:{...process.env,LOCALAPPDATA:dir},stdio:['ignore','pipe','pipe']});
 const url=await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Server startup timed out')),5000);
  server.stdout.on('data',d=>{const m=d.toString().match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);resolve(m[0])}});
  server.once('exit',c=>{clearTimeout(timer);reject(Error('server stopped: '+c))});
 });

 const page=await fetch(url).then(r=>r.text());const token=page.match(/<script nonce="([a-f0-9]{64})"/)[1];
 assert.ok(page.includes('function pixelDiagnosticPlan'));assert.ok(!page.includes('/* PIXEL_DIAGNOSTICS_MODULE */'));
 async function api(path,payload){
  const r=await fetch(url+'/v1/'+path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(payload)});
  return {status:r.status,body:await r.json()};
 }
 const request={confirm:true,hazard:'none'};
 let scan=await api('phone-scan',request);assert.equal(scan.body.status,'connected');
 const health=await api('phone-health',{...request,ticket:scan.body.ticket});assert.equal(health.body.status,'observed');assert.equal(health.body.facts.battery.percent,81);
 assert.equal(health.body.facts.storage.usedPercent,40);assert.equal(health.body.facts.model,'Pixel 8');
 const pixel=pixelDiagnosticPlan(health.body.facts,'us','none');assert.equal(pixel.tests.find(t=>t.id==='touch').status,'unavailable');assert.equal(pixel.tests.find(t=>t.id==='repair-app').status,'eligible');
 assert.equal((await api('phone-health',{...request,ticket:scan.body.ticket})).body.status,'rescan-required');
 scan=await api('phone-scan',request);
 assert.equal((await api('phone-settings',{...request,ticket:scan.body.ticket,action:'wifi; reboot'})).status,400);
 assert.equal((await api('phone-settings',{...request,ticket:scan.body.ticket,action:'storage'})).body.status,'settings-requested');
 scan=await api('phone-scan',request);
 assert.equal((await api('phone-mirror',{...request,ticket:scan.body.ticket})).body.status,'mirror-tools-missing');
 scan=await api('phone-scan',request);
 const before=await api('phone-firmware',{...request,ticket:scan.body.ticket,phase:'baseline'});assert.equal(before.body.status,'observed');assert.equal(before.body.facts.build,'TEST24');assert.equal(before.body.assessment.availableVersion,null);
 scan=await api('phone-scan',request);
 const after=await api('phone-firmware',{...request,ticket:scan.body.ticket,phase:'retest'});assert.equal(after.body.comparison.status,'no-version-change-observed');
 assert.equal((await api('apple-firmware',{...request,phase:'baseline'})).body.status,'apple-inspector-missing');
 assert.equal((await api('phone-scan',{...request,hazard:'heat'})).status,400);
 console.log('Loopback USB adapter integration: metrics, one-use ticket, settings allowlist and hazard rejection passed with synthetic ADB.');
}finally{
 if(server&&server.exitCode===null){server.kill();await once(server,'exit')}
 await rm(dir,{recursive:true,force:true});
}
