import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm,readFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';

const context={platform:'android',model:'Samsung',topic:'display',hazard:'none'};
const guide='android-samsung-display';
async function launch(root,developer){
 const p=spawn(process.execPath,['bench/server.mjs',...(developer?['--developer']:[])],{env:{...process.env,LOCALAPPDATA:root},stdio:['ignore','pipe','pipe']});
 try{
 const url=await new Promise((resolve,reject)=>{
   let output='';const timeout=setTimeout(()=>reject(Error('Startup timed out')),5000);
   p.stdout.on('data',d=>{output+=d;const m=output.match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timeout);resolve(m[0])}});
   p.once('exit',c=>{clearTimeout(timeout);reject(Error('Startup exited '+c))});
 });
 const html=await fetch(url).then(r=>r.text());
 assert.ok(html.includes(developer?'DEVELOPER / isolated test results':'SHOP / local results'));
 const token=html.match(/<script nonce="([a-f0-9]{64})"/)?.[1];
 assert.ok(token);
 return {p,async req(path,payload){
  const r=await fetch(url+'/v1/'+path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(payload)});
  assert.equal(r.status,200);return (await r.json()).find(g=>g.id===guide);
 }};
 }catch(e){p.kill();throw e}
}
async function stop(p){if(p.exitCode===null&&p.signalCode===null){const ended=once(p,'exit');p.kill();await ended}}
test('developer fixtures never update legacy shop results, and persist separately through restart',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'omni mode separation '));
 const live=join(dir,'OmniDiagBench');
 await mkdir(live);
 const legacy=new DatabaseSync(join(live,'results.sqlite'));
 legacy.exec('CREATE TABLE results (context TEXT, guide TEXT, passed INTEGER, total INTEGER, PRIMARY KEY(context,guide))');
 legacy.prepare('INSERT INTO results VALUES (?,?,?,?)').run('android/Samsung/display',guide,1,1);legacy.close();
 let s;
 try{
  s=await launch(dir,false);let item=await s.req('guides',context);assert.deepEqual([item.passed,item.total],[1,1]);
  await stop(s.p);s=await launch(dir,true);item=await s.req('guides',context);assert.deepEqual([item.passed,item.total],[0,0]);
  const receipt=randomUUID(),payload={...context,guide,receipt,passed:false,completed:true};
  item=await s.req('retest',payload);assert.deepEqual([item.passed,item.total],[0,1]);
  await stop(s.p);s=await launch(dir,true);
  item=await s.req('retest',payload);assert.deepEqual([item.passed,item.total],[0,1]);
  await stop(s.p);s=await launch(dir,false);item=await s.req('guides',context);assert.deepEqual([item.passed,item.total],[1,1]);
 }finally{if(s)await stop(s.p);await rm(dir,{recursive:true,force:true})}
});
test('Windows launcher separates copy from readiness and preserves Node failure status',async()=>{
 const install=await readFile('Install-Bench.cmd','utf8');
 const start=await readFile('Start-Bench.cmd','utf8');
 assert.match(install,/Program files copied/);assert.doesNotMatch(install,/echo Installed in/);
 assert.match(install,/call "%APP%\\Start-Bench.cmd"\r?\nexit \/b %ERRORLEVEL%/);
 assert.match(start,/server\.mjs" %\*\r?\nset "BENCH_EXIT=%ERRORLEVEL%"/);
 assert.match(start,/exit \/b %BENCH_EXIT%/);
});
