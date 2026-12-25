import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
import {readFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {execFile} from 'node:child_process';
import {scanUsb} from './usb.mjs';
import {makePhoneAdapter,phoneActions} from './phone.mjs';
import {makeAppleFirmwareInspector,firmwareRoutes,launchVendorFirmware} from './firmware.mjs';
const inspectApple=makeAppleFirmwareInspector();
import {toolkit} from '../shared/toolkit.ts';
const phone=makePhoneAdapter();
import {shopStages,shopSources,evaluateShopReview} from '../shared/shopStandard.ts';
import {selectRepairResources} from '../shared/repairResources.ts';
import {expertTeam,assignExperts} from '../shared/expertTeam.ts';
import {selectRepairPlaybook,repairTopicLabels} from '../shared/repairPlaybook.ts';

const models={android:['Other','Samsung','Pixel','Motorola','Lenovo','OnePlus'],ios:['Apple','iPhone USB-C','iPhone Lightning']};
const mobile=new Set(['ios','android']);
const baseTopics=['boot','power','display','storage','system'];
const topicsByPlatform=Object.fromEntries(Object.keys(models).map(p=>[p,mobile.has(p)?Object.keys(repairTopicLabels):baseTopics]));
const hazards={
 unknown:'Confirm exterior condition before running checks. Do not guess.',
 liquid:'Disconnect charging/data accessories. Do not charge or probe a wet connector. Refer to the exact manufacturer moisture guidance.',
 heat:'Stop normal testing for unusual heat, burn odor or smoke. Do not charge, stress or handle an unsafe device; follow the shop emergency procedure.',
 swollen:'Stop testing for suspected battery swelling or case separation. Do not press, puncture, charge or disassemble the device.',
 damaged:'Stop connector/screen testing for exposed conductors, cracked glass or damaged ports. Refer to a qualified technician.'
};
const developer=process.argv.includes('--developer');
const dir=join(process.env.LOCALAPPDATA||(process.platform==='darwin'?join(homedir(),'Library','Application Support'):homedir()),developer?'OmniDiagBenchDev':'OmniDiagBench');
mkdirSync(dir,{recursive:true,mode:0o700});
const db=new DatabaseSync(join(dir,'results.sqlite'));
db.exec(`CREATE TABLE IF NOT EXISTS results (context TEXT, guide TEXT, passed INTEGER, total INTEGER, PRIMARY KEY(context,guide));
CREATE TABLE IF NOT EXISTS retest_receipts (receipt TEXT PRIMARY KEY, context TEXT NOT NULL, guide TEXT NOT NULL, passed INTEGER NOT NULL CHECK(passed IN(0,1)))`);
const lookup=db.prepare('SELECT passed,total FROM results WHERE context=? AND guide=?');
const learn=db.prepare('INSERT INTO results VALUES (?,?,?,1) ON CONFLICT(context,guide) DO UPDATE SET passed=passed+excluded.passed,total=total+1');
const lookupReceipt=db.prepare('SELECT context,guide,passed FROM retest_receipts WHERE receipt=?');
const addReceipt=db.prepare('INSERT INTO retest_receipts VALUES (?,?,?,?)');
let scanning=false;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const token=randomBytes(32).toString('hex');
const html=readFileSync(new URL('index.html',import.meta.url),'utf8').replace('TOKEN_HERE',token).replace('BENCH_MODE_HERE',developer?'DEVELOPER / isolated test results':'SHOP / local results');
const matchesKeys=(value,keys)=>Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
const server=createServer(async(req,res)=>{
 const origin='http://127.0.0.1:'+server.address().port;
 res.setHeader('Cache-Control','no-store');
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'nonce-"+token+"'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
 res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('X-Content-Type-Options','nosniff');
 const send=(code,value)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(value))};
 if(req.headers.host!==origin.slice(7)||(req.headers.origin&&req.headers.origin!==origin))return send(403,'Local only');
 if(req.url==='/'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(html)}
 if(req.headers.authorization!=='Bearer '+token)return send(403,'Missing session token');
 if(req.url==='/v1/catalog'&&req.method==='GET')return send(200,{models,topics:repairTopicLabels,topicsByPlatform,hazards,expertTeam:expertTeam.filter(e=>e.id!=='pc'),shopStages,shopSources,toolkit,phoneActions,firmwareRoutes});
 const write=req.url==='/v1/retest';
 const usb=req.url==='/v1/usb';
 const resources=req.url==='/v1/resources';
 const shopReview=req.url==='/v1/shop-review';
 const phoneScan=req.url==='/v1/phone-scan',phoneRestart=req.url==='/v1/phone-restart',phoneHealth=req.url==='/v1/phone-health',phoneSettings=req.url==='/v1/phone-settings',phoneMirror=req.url==='/v1/phone-mirror',phoneFirmware=req.url==='/v1/phone-firmware',appleFirmware=req.url==='/v1/apple-firmware',vendorLaunch=req.url==='/v1/vendor-launch';
 if(req.method!=='POST'||(!write&&!usb&&!resources&&!shopReview&&!phoneScan&&!phoneRestart&&!phoneHealth&&!phoneSettings&&!phoneMirror&&!phoneFirmware&&!appleFirmware&&!vendorLaunch&&req.url!=='/v1/guides'))return send(404,'Unknown route');
 if(req.headers['content-type']!=='application/json')return send(415,'Use application/json');
 try{
 let raw='';
 for await(const chunk of req){raw+=chunk;if(raw.length>2048)return send(413,'Too large')}
 const input=JSON.parse(raw);
 if(!input||typeof input!=='object'||Array.isArray(input))return send(400,'Invalid request');
 if(phoneScan){
  if(developer)return send(403,'Device connection disabled in developer mode');
  if(!matchesKeys(input,['confirm','hazard'])||input.confirm!==true||input.hazard!=='none')return send(400,'Confirm safe, authorized Android USB connection');
  return send(200,await phone.scan());
 }
 if(vendorLaunch){
  if(developer)return send(403,'Vendor launch disabled in developer mode');
  if(!matchesKeys(input,['confirm','hazard','vendor'])||input.confirm!==true||input.hazard!=='none'||!['apple','samsung'].includes(input.vendor))return send(400,'Confirm exact supported vendor tool launch');
  return send(200,await launchVendorFirmware(input.vendor));
 }
 if(phoneFirmware||appleFirmware){
  if(developer)return send(403,'Live firmware inspection disabled in developer mode');
  const keys=['confirm','hazard','phase',...(phoneFirmware?['ticket']:[])];
  if(!matchesKeys(input,keys)||input.confirm!==true||input.hazard!=='none'||!['baseline','retest'].includes(input.phase)||(phoneFirmware&&(typeof input.ticket!=='string'||!uuid.test(input.ticket))))return send(400,'Confirm safe authorized firmware inspection');
  return send(200,phoneFirmware?await phone.firmware(input.ticket,input.phase):await inspectApple(input.phase));
 }
 if(phoneHealth||phoneSettings||phoneMirror){
  if(developer)return send(403,'Device connection disabled in developer mode');
  const keys=['confirm','hazard','ticket',...(phoneSettings?['action']:[])];
  if(!matchesKeys(input,keys)||input.confirm!==true||input.hazard!=='none'||typeof input.ticket!=='string'||!uuid.test(input.ticket)||(phoneSettings&&!phoneActions.includes(input.action)))return send(400,'Confirm the exact authorized USB action');
  return send(200,phoneHealth?await phone.health(input.ticket):phoneMirror?await phone.mirror(input.ticket):await phone.settings(input.ticket,input.action));
 }
 if(phoneRestart){
  if(developer)return send(403,'Device repair disabled in developer mode');
  if(!matchesKeys(input,['confirm','hazard','ticket'])||input.confirm!==true||input.hazard!=='none'||typeof input.ticket!=='string'||!uuid.test(input.ticket))return send(400,'Confirm restart of the identified authorized Android USB device');
  return send(200,await phone.restart(input.ticket));
 }
 if(shopReview){
  const review=evaluateShopReview(input);
  return review?send(200,review):send(400,'Use the exact anonymous checklist statuses');
 }
 if(usb){
  if(!matchesKeys(input,['confirm','hazard'])||input.confirm!==true||input.hazard!=='none')return send(400,'Confirm read-only USB snapshot');
  if(scanning)return send(429,'USB snapshot already running');
  scanning=true;
  try{return send(200,await scanUsb())}
  catch{return send(503,'USB host enumeration unavailable; use manufacturer tools')}
  finally{scanning=false}
 }
 const {platform,model,topic,guide,passed,hazard,receipt,completed}=input;
 if(![platform,model,topic].every(v=>typeof v==='string')||!Object.hasOwn(models,platform)||!models[platform].includes(model)||!topicsByPlatform[platform].includes(topic))return send(400,'Check catalog values');
 const keys=['platform','model','topic',...(mobile.has(platform)?['hazard']:[])];
 if(write)keys.push('guide','passed','receipt','completed');
 if(!matchesKeys(input,keys))return send(400,'Unexpected or missing fields');
 if(mobile.has(platform)&&hazard!=='none'){
  if(typeof hazard!=='string'||!Object.hasOwn(hazards,hazard))return send(400,'Invalid intake status');
  return send(409,{hold:true,message:hazards[hazard]});
 }
 if(resources)return send(200,selectRepairResources({platform,model,topic}));
 const key=[platform,model,topic].join('/');
 const matches=selectRepairPlaybook({platform,model,topic});
 if(write){
 if(typeof receipt!=='string'||!uuid.test(receipt)||completed!==true||typeof passed!=='boolean'||!matches.some(g=>g.id===guide))return send(400,'Require a completed matching retest and UUID receipt');
 // Atomic insert + aggregate update. A lost response can reuse its exact receipt.
 const normalized=receipt.toLowerCase();
 db.exec('BEGIN IMMEDIATE');
 try{
 const previous=lookupReceipt.get(normalized);
 if(previous){
  if(previous.context!==key||previous.guide!==guide||previous.passed!==Number(passed)){
   db.exec('ROLLBACK');
   return send(409,'Receipt already used for a different retest');
  }
 }else{
  addReceipt.run(normalized,key,guide,Number(passed));
  learn.run(key,guide,Number(passed));
 }
 db.exec('COMMIT');
 }catch(e){db.exec('ROLLBACK');throw e}
 }
 const guides=matches.map(g=>{
 const {passed,total}=lookup.get(key,g.id)||{passed:0,total:0};
 return {...g,experts:assignExperts(g),passed,total,rank:(passed+2)/(total+4)};
 }).sort((a,b)=>b.rank-a.rank);
 send(200,guides);
 }catch(e){if(e instanceof SyntaxError)return send(400,'Invalid JSON');send(500,'Unable to process request')}
});
server.listen(0,'127.0.0.1',()=>{
 const url='http://127.0.0.1:'+server.address().port;
 console.log(url);
 if(developer)console.log('Local API token:',token);
 if(process.platform==='win32'&&!developer)execFile('explorer.exe',[url],()=>{});
 if(process.platform==='darwin'&&!developer)execFile('/usr/bin/open',[url],()=>{});
});
