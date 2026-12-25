// Android USB adapter. Fixed commands only; no arbitrary shell, network pairing,
// customer file reads, reset, flashing, or credentials. Device identifiers stay in RAM.
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {access} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {readAndroidFirmware,recommendFirmware,compareFirmware} from './firmware.mjs';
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

const settingsActions=Object.freeze({
 storage:'android.settings.INTERNAL_STORAGE_SETTINGS',
 apps:'android.settings.APPLICATION_SETTINGS',
 wifi:'android.settings.WIFI_SETTINGS',
 bluetooth:'android.settings.BLUETOOTH_SETTINGS',
 display:'android.settings.DISPLAY_SETTINGS',
 sound:'android.settings.SOUND_SETTINGS',
 battery:'android.settings.BATTERY_SAVER_SETTINGS',
 update:'android.settings.SYSTEM_UPDATE_SETTINGS'
});
export const phoneActions=Object.freeze(Object.keys(settingsActions));
const allowedInt=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max?v:null;
export function parseBattery(raw){
 const fields={};
 for(const line of String(raw).split(/\r?\n/)){
  const m=line.match(/^\s*(level|scale|status|health|temperature):\s*(-?\d+)\s*$/);
  if(m){if(Object.hasOwn(fields,m[1]))return null;fields[m[1]]=Number(m[2]);}
 }
 const scale=allowedInt(fields.scale,1,10000),level=scale&&allowedInt(fields.level,0,scale);
 const health=allowedInt(fields.health,1,7),status=allowedInt(fields.status,1,5),temp=allowedInt(fields.temperature,-500,1000);
 return {percent:scale&&level!==null?Math.round(100*level/scale):null,
  charging:status===2?'charging':status===3?'discharging':status===4?'not-charging':status===5?'full':'unknown',
  health:({2:'reported-good',3:'overheat',4:'dead',5:'over-voltage',6:'failure',7:'cold'})[health]||'unknown',
  temperatureC:temp===null?null:temp/10};
}
export function parseStorage(raw){
 const lines=String(raw).split(/\r?\n/).filter(x=>/\s\/data\s*$/.test(x));
 if(lines.length!==1)return null;
 const m=lines[0].trim().match(/^\S+\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)%\s+\/data$/);
 if(!m)return null;
 const [total,used,free,pct]=m.slice(1).map(Number);
 if(![total,used,free,pct].every(Number.isSafeInteger)||total<=0||used>total||free>total||pct>100)return null;
 return {totalKiB:total,availableKiB:free,usedPercent:pct};
}
const modelText=v=>typeof v==='string'&&/^[\p{L}\p{N} ._()+/-]{1,64}$/u.test(v.trim())?v.trim():null;
export async function readHealth(command,transport){
 // Read a minimal fixed set; discard every raw command output immediately.
 const observe=async(args,parse)=>{try{return parse(await command(['-t',transport,'shell',...args]))}catch{return null}};
 const [manufacturer,model,release,patch,boot,battery,storage]=await (async()=>{
  const values=[];
  for(const field of ['ro.product.manufacturer','ro.product.model','ro.build.version.release','ro.build.version.security_patch','sys.boot_completed']){
   values.push(await observe(['getprop',field],field==='sys.boot_completed'?v=>['0','1'].includes(v.trim())?v.trim()==='1':null:field==='ro.build.version.security_patch'?v=>/^\d{4}-\d{2}-\d{2}$/.test(v.trim())?v.trim():null:modelText));
  }
  values.push(await observe(['dumpsys','battery'],parseBattery),await observe(['df','-k','/data'],parseStorage));
  return values;
 })();
 const flags=[];
 if(battery&&['overheat','dead','over-voltage','failure','cold'].includes(battery.health))flags.push('battery-health-warning');
 if(storage&&storage.availableKiB<1048576)flags.push('low-storage');
 if(boot===false)flags.push('boot-incomplete');
 return {manufacturer,model,release,patch,bootCompleted:boot,battery,storage,flags};
}

let mirrorProcess=null;
async function launchMirror(serial){
 if(mirrorProcess)return {status:'mirror-already-running'};
 const binary=fileURLToPath(new URL('../tools/scrcpy/'+(process.platform==='win32'?'scrcpy.exe':'scrcpy'),import.meta.url));
 try{await access(binary)}catch{return {status:'mirror-tools-missing'}}
 const adb=await locateAdb();
 // Explicit selected device, display only. No recording, input, audio, clipboard or TCP bridge.
 const child=spawn(binary,['--serial',serial,'--no-control','--no-audio','--no-clipboard-autosync'],{env:{...env,ADB:adb},stdio:'ignore',windowsHide:false});
 mirrorProcess=child;
 const timer=setTimeout(()=>child.kill(),120000);timer.unref();
 const cleanup=()=>{clearTimeout(timer);if(mirrorProcess===child)mirrorProcess=null};
 child.once('exit',cleanup);child.once('error',cleanup);
 return new Promise(resolve=>{
  child.once('spawn',()=>resolve({status:'mirror-launch-requested'}));
  child.once('error',()=>resolve({status:'mirror-unavailable'}));
 });
}
export function makePhoneAdapter(command=run,now=Date.now,mirrorLauncher=launchMirror){
 let binding=null,firmwareBaseline=null;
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
  async mirror(ticket){return exclusive(async()=>{
   const approved=binding;binding=null;
   if(!approved||approved.ticket!==ticket||now()>approved.expires)return {status:'rescan-required'};
   try{
    const current=await detect();
    if(current.status!=='connected'||current.serial!==approved.serial||current.transport!==approved.transport)return {status:'device-changed'};
    return await mirrorLauncher(current.serial);
   }catch{return {status:'mirror-unavailable'}}
  })},
  async firmware(ticket,phase){return exclusive(async()=>{
   const approved=binding;binding=null;
   if(!['baseline','retest'].includes(phase)||!approved||approved.ticket!==ticket||now()>approved.expires)return {status:'rescan-required'};
   try{
    const current=await detect();
    if(current.status!=='connected'||current.serial!==approved.serial||current.transport!==approved.transport)return {status:'device-changed'};
    const health=await readHealth(command,approved.transport);
    const facts=await readAndroidFirmware(command,approved.transport,health);
    const last=await detect();
    if(last.status!=='connected'||last.serial!==approved.serial||last.transport!==approved.transport)return {status:'device-changed'};
    let comparison=null;
    if(phase==='baseline')firmwareBaseline={serial:approved.serial,facts};
    else comparison=firmwareBaseline?.serial===approved.serial?compareFirmware(firmwareBaseline.facts,facts):{status:'baseline-missing-or-device-changed',changes:[]};
    return {status:'observed',facts,assessment:recommendFirmware('android',facts),comparison};
   }catch{return {status:'firmware-unavailable'}}
  })},
  async health(ticket){return exclusive(async()=>{
   const approved=binding;binding=null;
   if(!approved||approved.ticket!==ticket||now()>approved.expires)return {status:'rescan-required'};
   try{
    const current=await detect();
    if(current.status!=='connected'||current.serial!==approved.serial||current.transport!==approved.transport)return {status:'device-changed'};
    const facts=await readHealth(command,approved.transport);
    const final=await detect();
    if(final.status!=='connected'||final.serial!==approved.serial||final.transport!==approved.transport)return {status:'device-changed'};
    return {status:'observed',facts};
   }catch{return {status:'health-unavailable'}}
  })},
  async settings(ticket,action){return exclusive(async()=>{
   const approved=binding;binding=null;
   if(!Object.hasOwn(settingsActions,action))return {status:'unsupported-action'};
   if(!approved||approved.ticket!==ticket||now()>approved.expires)return {status:'rescan-required'};
   try{
    const current=await detect();
    if(current.status!=='connected'||current.serial!==approved.serial||current.transport!==approved.transport)return {status:'device-changed'};
    const output=await command(['-t',approved.transport,'shell','am','start','-W','-a',settingsActions[action]]);
    if(!/^Status: ok\s*$/m.test(output)||/(?:Error:|Exception)/i.test(output))return {status:'settings-unconfirmed'};
    return {status:'settings-requested'};
   }catch{return {status:'settings-unconfirmed'}}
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
