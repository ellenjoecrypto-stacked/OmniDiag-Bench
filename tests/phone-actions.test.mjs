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
