// Android USB adapter. Fixed commands only; no arbitrary shell, network pairing,
// file reads, reset, flashing, or credentials. Device identifiers stay in RAM.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {access} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
const exec=promisify(execFile);
const defaultAdb=fileURLToPath(new URL('../tools/platform-tools/'+(process.platform==='win32'?'adb.exe':'adb'),import.meta.url));
const env={...process.env};
for(const name of ['ADB_SERVER_SOCKET','ANDROID_ADB_SERVER_ADDRESS','ANDROID_ADB_SERVER_PORT','ANDROID_SERIAL','ADB_VENDOR_KEYS'])delete env[name];
async function locateAdb(){
 try{await access(defaultAdb);return defaultAdb}catch{}
 if(process.platform==='win32'&&process.env.LOCALAPPDATA){
  const link=join(process.env.LOCALAPPDATA,'Microsoft','WinGet','Links','adb.exe');
  await access(link);return link;
 }
 return defaultAdb;
}
const run=async args=>(await exec(await locateAdb(),['-H','127.0.0.1','-P','5037',...args],{env,windowsHide:true,timeout:12000,maxBuffer:32768})).stdout;
const idPattern=/^[A-Za-z0-9._-]{1,128}$/;
export function parseAdbRows(raw){
 if(typeof raw!=='string'||raw.length>32768)throw Error('Invalid ADB output');
 const lines=raw.trim().split(/\r?\n/);
 if(lines.shift()?.trim()!=='List of devices attached')throw Error('Invalid ADB device list');
 return lines.filter(Boolean).map(line=>{
  const [serial,state,...fields]=line.trim().split(/\s+/);
  const transport=fields.find(s=>/^transport_id:[1-9][0-9]{0,8}$/.test(s))?.split(':')[1];
  return {serial,state,transport};
 });
}
export function makePhoneAdapter(command=run,now=Date.now){
 let binding=null;
 let busy=false;
 async function detect(){
  const rows=parseAdbRows(await command(['devices','-l']));
  if(!rows.length)return {status:'not-connected'};
  // -d selects one actual USB ADB transport; no network/emulator fallback.
  let serial;
  try{serial=(await command(['-d','get-serialno'])).trim()}catch{return {status:'usb-unavailable'};}
  const matching=rows.filter(r=>r.serial===serial);
  if(!idPattern.test(serial)||matching.length!==1)return {status:'usb-unavailable'};
  const row=matching[0];
  if(row.state!=='device'||!row.transport)return {status:'not-authorized'};
  if((await command(['-t',row.transport,'get-state'])).trim()!=='device')return {status:'not-authorized'};
  return {status:'connected',serial,transport:row.transport};
 }
 async function exclusive(fn){if(busy)return {status:'busy'};busy=true;try{return await fn()}finally{busy=false}}
 return {
  async scan(){return exclusive(async()=>{
   binding=null;
   try{
    const version=await command(['version']);
    if(!/^Android Debug Bridge version [0-9.]+/m.test(version))return {status:'tools-invalid'};
    const device=await detect();
    if(device.status!=='connected')return {status:device.status};
    binding={...device,ticket:randomUUID(),expires:now()+60000};
    return {status:'connected',ticket:binding.ticket,validForSeconds:60};
   }catch(e){return {status:e.code==='ENOENT'?'tools-missing':'tools-unavailable'}}
  })},
  async restart(ticket){return exclusive(async()=>{
   const approved=binding;binding=null;
   if(!approved||approved.ticket!==ticket||now()>approved.expires)return {status:'rescan-required'};
   try{
    const current=await detect();
    if(current.status!=='connected'||current.serial!==approved.serial||current.transport!==approved.transport)return {status:'device-changed'};
    await command(['-t',approved.transport,'reboot']);
    return {status:'restart-requested'};
   }catch{return {status:'restart-unconfirmed'};}
  })}
 };
}
