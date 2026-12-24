import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {repairResources,resourceCategories,selectRepairResources} from '../shared/repairResources.ts';
import {selectRepairPlaybook} from '../shared/repairPlaybook.ts';
const allowed=new Set(['support.apple.com','support.google.com','www.samsung.com','support.lenovo.com','help.motorola.com','service.oneplus.com','www.ifixit.com','support.microsoft.com','pcsupport.lenovo.com','www.dell.com','support.hp.com']);
test('curated resource records have unique identifiers, recognized source domains and review metadata',()=>{
 assert.equal(repairResources.length,new Set(repairResources.map(r=>r.id)).size);
 assert.equal(repairResources.length,new Set(repairResources.map(r=>r.url)).size);
 for(const r of repairResources){const u=new URL(r.url);assert.equal(u.protocol,'https:');assert.ok(allowed.has(u.hostname));assert.ok(!u.username&&!u.password);assert.match(r.checked,/^\d{4}-\d{2}-\d{2}$/);assert.ok(resourceCategories.includes(r.category));assert.ok(r.purpose&&r.boundary&&r.topics.length&&r.platforms.length);assert.equal(r.kind==='independent',u.hostname==='www.ifixit.com')}
});
test('resource priorities and vendor route isolation',()=>{
 const ios=selectRepairResources({platform:'ios',model:'Apple',topic:'repair'});assert.equal(ios.at(-1).id,'ifixit-phone');assert.ok(ios.every(r=>r.platforms.includes('ios')));
 for(const model of ['Samsung','Pixel','Motorola','OnePlus','Lenovo','Other']){
  const rows=selectRepairResources({platform:'android',model,topic:'repair'});assert.ok(rows.length>=2);assert.ok(rows.every(r=>r.platforms.includes('android')&&(!r.families||r.families.includes(model))));assert.equal(rows.at(-1).kind,'independent');
 }
 assert.ok(selectRepairPlaybook({platform:'windows',model:'Lenovo',topic:'boot'}).some(g=>g.id==='lenovo-pc-diagnostics'));
 assert.ok(selectRepairPlaybook({platform:'windows',model:'Surface',topic:'boot'}).some(g=>g.id==='surface-diag-handoff'));
 assert.ok(!selectRepairPlaybook({platform:'android',model:'Samsung',topic:'system'}).some(g=>g.id.startsWith('motorola-')));
});
test('installer and UI offer reference library without automatic external execution',async()=>{
 const install=await readFile('Install-Bench.cmd','utf8');assert.ok(install.includes('shared\\repairResources.ts'));assert.ok(install.includes('shared\\vendorExpansion.ts'));
 const html=await readFile('bench/index.html','utf8');assert.match(html,/Verified repair resource library/);assert.match(html,/api\('resources',ctx\)/);assert.match(html,/noopener noreferrer/);assert.doesNotMatch(html,/fetch\(source\.url|fetch\(r\.url/);
});
