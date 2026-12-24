import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {expertTeam,assignExperts} from '../shared/expertTeam.ts';
import {repairPlaybook,selectRepairPlaybook,repairTopics} from '../shared/repairPlaybook.ts';

test('specialist roles cover every guide and retain platform scope',()=>{
 const roles=new Set(expertTeam.map(e=>e.id));
 for(const g of repairPlaybook){const assigned=assignExperts(g);assert.equal(assigned.at(-1),'qa');assert.ok(assigned.every(r=>roles.has(r)),g.id);assert.equal(new Set(assigned).size,assigned.length);assert.equal(assigned[0],g.platforms.includes('ios')?'ios':g.platforms.includes('android')?'android':'pc')}
});
test('all phone topic matches remain discoverable, including expert modules',()=>{
 const examples=[['ios','Apple'],['ios','iPhone USB-C'],['ios','iPhone Lightning'],['android','Samsung'],['android','Pixel'],['android','Other'],['android','Motorola'],['android','Lenovo'],['android','OnePlus']];
 for(const [platform,model] of examples)for(const topic of repairTopics){
  const results=selectRepairPlaybook({platform,model,topic});assert.ok(results.length,`${platform} ${model} ${topic}`);assert.ok(results.every(g=>g.platforms.includes(platform)&&g.topics.includes(topic)));
 }
 // Every phone guide must be discoverable with at least one supported family.
 for(const guide of repairPlaybook.filter(g=>g.platforms.includes('ios')||g.platforms.includes('android'))){
  assert.ok(examples.some(([platform,model])=>guide.topics.some(topic=>selectRepairPlaybook({platform,model,topic}).some(g=>g.id===guide.id))),guide.id);
 }
 assert.ok(selectRepairPlaybook({platform:'windows',model:'Dell',topic:'boot'}).length<=3);
});
test('installer includes each expert module and UI identifies local routing',async()=>{
 const install=await readFile('Install-Bench.cmd','utf8');for(const file of ['expertTeam','iosExpert','androidExpert'])assert.ok(install.includes(`shared\\${file}.ts`));
 const html=await readFile('bench/index.html','utf8');assert.match(html,/Repair expert team/);assert.match(html,/rules-based, not a live model conversation/);
});
