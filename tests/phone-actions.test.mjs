import test from 'node:test';
import assert from 'node:assert/strict';
import {makePhoneAdapter,parseAdbRows} from '../bench/phone.mjs';
import {shopStages,evaluateShopReview} from '../shared/shopStandard.ts';
import {readFile} from 'node:fs/promises';
function fixture(){
 const calls=[];let serial='shop-serial',state='device',transport='123',time=0,available=true;
 const run=async args=>{calls.push(args);if(!available)throw Object.assign(Error('missing'),{code:'ENOENT'});
 if(args[0]==='version')return 'Android Debug Bridge version 1.0.41\n';
 if(args[0]==='devices')return 'List of devices attached\n'+serial+' '+state+' usb:1-2 transport_id:'+transport+'\n';
 if(args[0]==='-d')return serial+'\n';
 if(args[2]==='get-state')return state+'\n';
 if(args[2]==='reboot')return '';
 throw Error('Unexpected command')};
 return {agent:makePhoneAdapter(run,()=>time),calls,swap:()=>{serial='other';transport='124'},expire:()=>{time=61000},unavailable:()=>{available=false},unauthorized:()=>{state='unauthorized'}};
}
test('authorized USB repair action binds a single transport, no serial or automatic repair claim',async()=>{
 const f=fixture();const scan=await f.agent.scan();assert.equal(scan.status,'connected');assert.ok(scan.ticket);assert.deepEqual(Object.keys(scan).sort(),['status','ticket','validForSeconds']);
 const response=await f.agent.restart(scan.ticket);assert.deepEqual(response,{status:'restart-requested'});assert.deepEqual(f.calls.at(-1),['-t','123','reboot']);
 assert.equal((await f.agent.restart(scan.ticket)).status,'rescan-required');
 assert.equal(f.calls.filter(c=>c.includes('reboot')).length,1);
});
test('missing tools, unauthorized phone, swapped phone and expired receipt never reboot',async()=>{
 const f=fixture();f.unavailable();assert.equal((await f.agent.scan()).status,'tools-missing');
 const denied=fixture();denied.unauthorized();assert.equal((await denied.agent.scan()).status,'not-authorized');
 const swapped=fixture(),s=await swapped.agent.scan();swapped.swap();assert.equal((await swapped.agent.restart(s.ticket)).status,'device-changed');assert.ok(!swapped.calls.some(c=>c.includes('reboot')));
 const expired=fixture(),e=await expired.agent.scan();expired.expire();assert.equal((await expired.agent.restart(e.ticket)).status,'rescan-required');assert.ok(!expired.calls.some(c=>c.includes('reboot')));
 assert.throws(()=>parseAdbRows('not a device list'));
});
test('shop checklist conservative completion and exact enums',()=>{
 const record=Object.fromEntries(shopStages.map(s=>[s.id,'unknown']));
 assert.equal(evaluateShopReview(record).status,'incomplete');
 for(const s of shopStages)record[s.id]='confirmed';
 record.calibration='na';assert.equal(evaluateShopReview(record).status,'reviewed');
 record.calibration='blocked';assert.equal(evaluateShopReview(record).status,'hold');
 record.calibration='confirmed';record.safety='na';assert.equal(evaluateShopReview(record),null);
 record.safety='confirmed';assert.equal(evaluateShopReview({...record,imei:'private'}),null);
});
test('phone-only UI and Windows copy include live module; no synthetic phone inventory',async()=>{
 const page=await readFile('bench/index.html','utf8');assert.match(page,/Detect authorized Android USB phone/);assert.match(page,/Restart connected Android/);assert.doesNotMatch(page,/options\('platform',\{[^}]*windows/);
 const install=await readFile('Install-Bench.cmd','utf8');assert.match(install,/bench\\phone\.mjs/);assert.match(install,/shared\\shopStandard\.ts/);
 const js=page.match(/<script nonce="TOKEN_HERE">([\s\S]*?)<\/script>/)[1];
 new (await import('node:vm')).Script(js);
});

test('live health parsers expose only bounded aggregate values, not serials or raw dumps',async()=>{
 const {parseBattery,parseStorage,readHealth}=await import('../bench/phone.mjs');
 const sample='Current Battery Service state:\n  level: 43\n  scale: 100\n  status: 2\n  health: 2\n  temperature: 305\n  serial: PRIVATE\n';
 assert.deepEqual(parseBattery(sample),{percent:43,charging:'charging',health:'reported-good',temperatureC:30.5});
 assert.equal(parseBattery(sample+'  level: 44\n'),null);
 assert.equal(parseBattery('level: 9999\nscale: 100').percent,null);
 assert.deepEqual(parseStorage('Filesystem 1K-blocks Used Available Use% Mounted on\n/dev/block/dm-8 2000000 1200000 800000 60% /data\n'),{totalKiB:2000000,availableKiB:800000,usedPercent:60});
 assert.equal(parseStorage('/dev/whatever 5 6 0 120% /data'),null);
 const calls=[];
 const result=await readHealth(async args=>{calls.push(args);const name=args.at(-1);
 if(name==='ro.product.manufacturer')return 'Example';
 if(name==='ro.product.model')return 'Example Phone';
 if(name==='ro.build.version.release')return '16';
 if(name==='ro.build.version.security_patch')return '2026-12-01';
 if(name==='sys.boot_completed')return '0';
 if(name==='battery')return sample.replace('health: 2','health: 3');
 if(name==='/data')return '/dev/block/dm-8 2000000 1200000 800000 60% /data';throw Error('unexpected');
 },'123');
 assert.deepEqual(result.flags,['battery-health-warning','low-storage','boot-incomplete']);
 assert.doesNotMatch(JSON.stringify(result),/PRIVATE|dm-8|serial|123/);
 assert.equal(calls.length,7);
 assert.ok(calls.every(c=>c[0]==='-t'&&c[1]==='123'&&c[2]==='shell'));
});
test('settings action is allowlisted, bound to USB transport and cannot inject a shell command',async()=>{
 let state='device';const calls=[];
 const adapter=makePhoneAdapter(async args=>{
  calls.push(args);
  if(args[0]==='version')return 'Android Debug Bridge version 1.0.41\n';
  if(args[0]==='devices')return 'List of devices attached\nfixture '+state+' usb:1-2 transport_id:123\n';
  if(args[0]==='-d')return 'fixture';
  if(args[2]==='get-state')return state;
  if(args[2]==='shell')return 'Starting: Intent\nStatus: ok\n';
  throw Error('unexpected');
 });
 let s=await adapter.scan();assert.equal((await adapter.settings(s.ticket,'wifi; reboot')).status,'unsupported-action');
 assert.equal(calls.filter(c=>c[2]==='shell').length,0);
 s=await adapter.scan();assert.equal((await adapter.settings(s.ticket,'wifi')).status,'settings-requested');
 assert.deepEqual(calls.at(-1),['-t','123','shell','am','start','-W','-a','android.settings.WIFI_SETTINGS']);
 assert.equal((await adapter.settings(s.ticket,'wifi')).status,'rescan-required');
 s=await adapter.scan();state='unauthorized';assert.equal((await adapter.settings(s.ticket,'storage')).status,'device-changed');
 assert.equal(calls.filter(c=>c[2]==='shell').length,1);
});
test('toolkit labels all feature pathways honestly and never represents unsupported access or erase as native',async()=>{
 const {toolkit}=await import('../shared/toolkit.ts');
 assert.equal(toolkit.length,12);
 assert.equal(new Set(toolkit.map(x=>x.id)).size,toolkit.length);
 assert.ok(toolkit.filter(x=>['access','passwords','erase','recovery','location'].includes(x.id)).every(x=>!x.mode.startsWith('Native')));
 for(const entry of toolkit){if(entry.url)assert.equal(new URL(entry.url).protocol,'https:');if(entry.iosUrl)assert.equal(new URL(entry.iosUrl).protocol,'https:');}
 const page=await readFile('bench/index.html','utf8');
 assert.match(page,/crypto\.subtle\.digest\('SHA-256'/);
 assert.match(page,/showSaveFilePicker/);
 assert.match(page,/No uploads, names or contents saved/);
 assert.match(page,/selected files contain identical bytes/);
});
test('actual file-tool script compares data and verifies saved copy with mocked file picker',async()=>{
 const vm=await import('node:vm'),{webcrypto}=await import('node:crypto');
 const page=await readFile('bench/index.html','utf8');
 const script=page.slice(page.indexOf(' const fileLimit='),page.indexOf(" $('adbScan').onclick=",page.indexOf(' const fileLimit=')));
 const nodes=Object.fromEntries(['checkCopy','saveCopy','sourceFile','compareFile','copyResult'].map(k=>[k,{disabled:false,files:[],textContent:''}]));
 const original=new File(['alpha'],'sample.bin'),other=new File(['bravo'],'sample.bin');
 nodes.sourceFile.files=[original];nodes.compareFile.files=[original];
 let stored;
 const sandbox={$:id=>nodes[id],crypto:webcrypto,confirm:()=>true,window:{showSaveFilePicker:async()=>({createWritable:async()=>({write:async f=>{stored=f},close:async()=>{},abort:async()=>{}}),getFile:async()=>stored})}};
 vm.runInNewContext(script,sandbox);
 await nodes.checkCopy.onclick();assert.match(nodes.copyResult.textContent,/SHA-256 matches/);
 nodes.compareFile.files=[other];await nodes.checkCopy.onclick();assert.match(nodes.copyResult.textContent,/Files differ/);
 await nodes.saveCopy.onclick();assert.match(nodes.copyResult.textContent,/SHA-256 verified/);
 assert.equal(await stored.text(),'alpha');
 nodes.sourceFile.files=[];await nodes.saveCopy.onclick();assert.match(nodes.copyResult.textContent,/Unable to verify/);
});
test('mirror launch is authoritatively bound to one USB ticket and no remote control features',async()=>{
 let serial='fixture';const launched=[];
 const adapter=makePhoneAdapter(async args=>{
  if(args[0]==='version')return 'Android Debug Bridge version 1.0.41';
  if(args[0]==='devices')return 'List of devices attached\n'+serial+' device usb:1-2 transport_id:7';
  if(args[0]==='-d')return serial;
  if(args[2]==='get-state')return 'device';
  throw Error('unexpected');
 },Date.now,async serial=>{launched.push(serial);return {status:'mirror-launch-requested'}});
 let s=await adapter.scan();assert.equal((await adapter.mirror(s.ticket)).status,'mirror-launch-requested');assert.deepEqual(launched,['fixture']);
 assert.equal((await adapter.mirror(s.ticket)).status,'rescan-required');
 s=await adapter.scan();serial='swapped';assert.equal((await adapter.mirror(s.ticket)).status,'device-changed');assert.equal(launched.length,1);
 const code=await readFile('bench/phone.mjs','utf8');
 assert.match(code,/\['--serial',serial,'--no-control','--no-audio','--no-clipboard-autosync'\]/);
});
test('remote support requires opt-in and opens only official attended provider links',async()=>{
 const vm=await import('node:vm');
 const page=await readFile('bench/index.html','utf8');
 const start=page.indexOf(" const remoteConsent=$('remoteConsent')");
 const end=page.indexOf(' function refreshToolkit()',start);
 assert.ok(start>=0&&end>start);
 const script=page.slice(start,end),nodes=Object.fromEntries(['remoteConsent','remoteHost','remoteHelper','remoteStatus'].map(k=>[k,{checked:false,disabled:true,textContent:''}]));
 const opened=[];
 const context=vm.createContext({$:id=>nodes[id],confirm:()=>true,window:{open:(...a)=>opened.push(a)}});
 vm.runInContext(script,context);
 nodes.remoteHost.onclick();assert.equal(opened.length,0);
 nodes.remoteConsent.checked=true;nodes.remoteConsent.onchange();assert.equal(nodes.remoteHost.disabled,false);
 nodes.remoteHost.onclick();assert.deepEqual(opened[0],['https://www.dwservice.net/en/download.html','_blank','noopener,noreferrer']);
 assert.equal(nodes.remoteConsent.checked,false);assert.equal(nodes.remoteHost.disabled,true);
 nodes.remoteConsent.checked=true;nodes.remoteConsent.onchange();nodes.remoteHelper.onclick();
 assert.deepEqual(opened[1],['https://www.dwservice.net/','_blank','noopener,noreferrer']);
 assert.match(nodes.remoteStatus.textContent,/Provider website requested/);
 assert.doesNotMatch(script,/fetch\(|localStorage|sessionStorage|password|token|clipboard/i);
});
