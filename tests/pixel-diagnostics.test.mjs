import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {pixelDiagnosticPlan} from '../bench/pixel-diagnostics.mjs';
const facts=(model,extra={})=>({manufacturer:'Google',model,bootCompleted:true,flags:[],...extra});
const get=(plan,id)=>plan.tests.find(t=>t.id===id)?.status;
test('Pixel 8: health eligible, touch and connectivity unavailable, separate app eligible',()=>{
 const p=pixelDiagnosticPlan(facts('Pixel 8'),'us','none');
 assert.equal(get(p,'health'),'eligible');assert.equal(get(p,'touch'),'unavailable');
 for(const id of ['calls','mobile-data','wifi'])assert.equal(get(p,id),'unavailable');
 assert.equal(get(p,'repair-app'),'eligible');
});
test('Pixel 9 and 10 exact variants: touch eligible, connectivity unavailable',()=>{
 for(const model of ['Pixel 9','Pixel 9 Pro Fold','Pixel 10a','Pixel 10 Pro XL']){
  const p=pixelDiagnosticPlan(facts(model),'us','none');assert.equal(get(p,'touch'),'eligible');assert.equal(get(p,'wifi'),'unavailable');
 }
});
test('Pixel 11 series network diagnostics require explicitly confirmed US region',()=>{
 for(const model of ['Pixel 11','Pixel 11 Pro','Pixel 11 Pro XL','Pixel 11 Pro Fold']){
  for(const [region,status] of [['unknown','unknown'],['other','unavailable'],['us','eligible']]){
   const p=pixelDiagnosticPlan(facts(model),region,'none');
   for(const id of ['calls','mobile-data','wifi'])assert.equal(get(p,id),status);
  }
 }
});
test('older Pixels and original Fold do not inherit newer features',()=>{
 const older=pixelDiagnosticPlan(facts('Pixel 4a (5G)'),'us','none');
 assert.equal(get(older,'repair-app'),'eligible');assert.equal(get(older,'health'),'unavailable');
 const fold=pixelDiagnosticPlan(facts('Pixel Fold'),'us','none');
 assert.equal(get(fold,'health'),'eligible');assert.equal(get(fold,'touch'),'unavailable');
});
test('unknown, tablet, speculative model and non-Google inputs never assume support',()=>{
 for(const model of ['Pixel 12','Pixel 11 Pro Evil','Pixel Tablet','Pixel 6 Pro XL']){
  const p=pixelDiagnosticPlan(facts(model),'us','none');assert.equal(p.status,'unknown');assert.deepEqual(p.tests,[]);
 }
 assert.equal(pixelDiagnosticPlan(facts('Pixel 11',{manufacturer:'Samsung'}),'us','none'),null);
 assert.equal(pixelDiagnosticPlan(facts('Test Phone'),'us','none'),null);
});
test('safety or unconfirmed boot blocks all suggestions',()=>{
 for(const args of [[facts('Pixel 11'),'us','unknown'],[facts('Pixel 11'),'us','liquid'],[facts('Pixel 11',{flags:['battery-health-warning']}),'us','none'],[facts('Pixel 11',{bootCompleted:false}),'us','none'],[facts('Pixel 11',{bootCompleted:null}),'us','none']]){
  const p=pixelDiagnosticPlan(...args);assert.equal(p.status,'hold');assert.deepEqual(p.tests,[]);
 }
});
test('browser module and installer include same local compatibility source',()=>{
 const html=readFileSync('bench/index.html','utf8'),server=readFileSync('bench/server.mjs','utf8');
 assert.match(html,/PIXEL_DIAGNOSTICS_MODULE/);assert.match(server,/pixel-diagnostics\.mjs/);assert.match(html,/observePixel\(f\)/);
 assert.match(readFileSync('Install-Bench.cmd','utf8'),/copy \/y "bench\\pixel-diagnostics\.mjs"/);
 assert.match(readFileSync('Install-Mac.command','utf8'),/bench\/pixel-diagnostics\.mjs/);
});

test('served browser logic renders observed Pixel, switches region, and clears stale values',()=>{
 const html=readFileSync('bench/index.html','utf8');
 const module=readFileSync('bench/pixel-diagnostics.mjs','utf8').replace(/^export (?=const |function )/gm,'');
 const script=html.match(/<script nonce="TOKEN_HERE">([\s\S]*?)<\/script>/)[1].replace('/* PIXEL_DIAGNOSTICS_MODULE */',()=>module);
 const node=()=>({hidden:false,value:'',textContent:'',children:[],append(n){this.children.push(n)},replaceChildren(){this.children=[]}});
 const nodes=Object.fromEntries(['scan','retry','pixelDiagnostics','pixelTests','pixelNotice','pixelRegion','platform','hazard'].map(k=>[k,node()]));
 const sandbox={document:{getElementById:k=>nodes[k],currentScript:{nonce:'fixture'},createElement:node},fetch:()=>new Promise(()=>{})};
 vm.createContext(sandbox);vm.runInContext(script,sandbox);
 nodes.platform.value='android';nodes.hazard.value='none';
 vm.runInContext('observePixel({manufacturer:"Google",model:"Pixel 11 Pro",bootCompleted:true,flags:[]})',sandbox);
 assert.equal(nodes.pixelDiagnostics.hidden,false);
 const displayed=()=>nodes.pixelTests.children.map(x=>x.textContent).join(' ');
 assert.match(displayed(),/Wi-Fi Settings diagnostics: Not confirmed/);
 nodes.pixelRegion.value='other';nodes.pixelRegion.onchange();assert.match(displayed(),/Wi-Fi Settings diagnostics: Unavailable/);
 nodes.pixelRegion.value='us';nodes.pixelRegion.onchange();assert.match(displayed(),/Wi-Fi Settings diagnostics: Eligible/);
 vm.runInContext('clearPixel()',sandbox);
 assert.equal(nodes.pixelDiagnostics.hidden,true);assert.equal(nodes.pixelRegion.value,'unknown');assert.equal(nodes.pixelTests.children.length,0);
});
