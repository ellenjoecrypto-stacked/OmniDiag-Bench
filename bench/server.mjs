import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
import {readFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {execFile} from 'node:child_process';
import {selectRepairPlaybook,repairTopicLabels} from '../shared/repairPlaybook.ts';

const models={android:['Other','Samsung','Pixel'],ios:['Apple'],windows:['Other','Dell','HP'],linux:['Other','Dell','HP'],macos:['Apple']};
const dir=join(process.env.LOCALAPPDATA||homedir(),'OmniDiagBench');
mkdirSync(dir,{recursive:true,mode:0o700});
const db=new DatabaseSync(join(dir,'results.sqlite'));
db.exec('CREATE TABLE IF NOT EXISTS results (context TEXT, guide TEXT, passed INTEGER, total INTEGER, PRIMARY KEY(context,guide))');
const lookup=db.prepare('SELECT passed,total FROM results WHERE context=? AND guide=?');
const learn=db.prepare('INSERT INTO results VALUES (?,?,?,1) ON CONFLICT(context,guide) DO UPDATE SET passed=passed+excluded.passed,total=total+1');
const token=randomBytes(32).toString('hex');
const html=readFileSync(new URL('index.html',import.meta.url),'utf8').replace('TOKEN_HERE',token);
const server=createServer(async(req,res)=>{
 const origin='http://127.0.0.1:'+server.address().port;
 res.setHeader('Cache-Control','no-store');
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'nonce-"+token+"'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
 res.setHeader('Referrer-Policy','no-referrer');
 const send=(code,value)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(value))};
 if(req.headers.host!==origin.slice(7)||(req.headers.origin&&req.headers.origin!==origin))return send(403,'Local only');
 if(req.url==='/'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(html)}
 if(req.headers.authorization!=='Bearer '+token)return send(403,'Missing session token');
 if(req.url==='/v1/catalog'&&req.method==='GET')return send(200,{models,topics:repairTopicLabels});
 const write=req.url==='/v1/retest';
 if(req.method!=='POST'||(!write&&req.url!=='/v1/guides'))return send(404,'Unknown route');
 if(req.headers['content-type']!=='application/json')return send(415,'Use application/json');
 try{
 let raw='';
 for await(const chunk of req){raw+=chunk;if(raw.length>1024)return send(413,'Too large')}
 const input=JSON.parse(raw);
 const {platform,model,topic,guide,passed}=input;
 if(![platform,model,topic].every(v=>typeof v==='string')||!Object.hasOwn(models,platform)||!models[platform].includes(model)||!Object.hasOwn(repairTopicLabels,topic)||Object.keys(input).length!==(write?5:3))return send(400,'Check catalog values');
 const key=[platform,model,topic].join('/');
 const matches=selectRepairPlaybook({platform,model,topic});
 if(write){
 if(typeof passed!=='boolean'||!matches.some(g=>g.id===guide))return send(400,'Invalid retest');
 learn.run(key,guide,Number(passed));
 }
 const guides=matches.map(g=>{
 const {passed,total}=lookup.get(key,g.id)||{passed:0,total:0};
 // Beta(2,2) prior limits the influence of the first few retests.
 return {...g,passed,total,rank:(passed+2)/(total+4)};
 }).sort((a,b)=>b.rank-a.rank);
 send(200,guides);
 }catch(e){if(e instanceof SyntaxError)return send(400,'Invalid JSON');send(500,'Unable to process request')}
});
server.listen(0,'127.0.0.1',()=>{
 const url='http://127.0.0.1:'+server.address().port;
 console.log(url);
 if(process.argv.includes('--developer'))console.log('Local API token:',token);
 if(process.platform==='win32'&&!process.argv.includes('--developer'))execFile('explorer.exe',[url],()=>{});
});
