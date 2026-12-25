// Local read-only host USB snapshot. Never opens a device handle, reads storage,
// runs adb, changes PnP/USB state, or returns identifying instance/serial strings.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {constants} from 'node:fs';
import {readdir,open} from 'node:fs/promises';
import {join} from 'node:path';
const exec=promisify(execFile);
const vendors=Object.freeze({'05AC':'Apple','04E8':'Samsung','18D1':'Google'});
const hex=/^[0-9a-f]{4}$/i;
const USB_ROW_LIMIT=64;
const DEVICE_PROBE_LIMIT=512;
const TRANSIENT_DEVICE_ERRORS=new Set(['ENOENT','ENOTDIR','ENODEV','ENXIO','ESTALE']);
const USB_ATTRIBUTE_BYTES=8;
export function sanitizeUsbRows(rows){
 if(!Array.isArray(rows))throw Error('Invalid USB snapshot');
 return rows.flatMap(row=>{
  if(!row||typeof row.vid!=='string'||typeof row.pid!=='string'||!hex.test(row.vid)||!hex.test(row.pid))return [];
  const vid=row.vid.toUpperCase(),pid=row.pid.toUpperCase();
  const vendor=vendors[vid];if(!vendor)return [];
  return [{vid,pid,vendorHint:vendor,status:['ok','error','unknown'].includes(row.status)?row.status:'unknown'}];
 }).slice(0,USB_ROW_LIMIT);
}
// Sysfs device directories are normally kernel-created symlinks, so allow those.
// The attribute itself must be a regular file and not a symlink. Read only enough
// bytes to validate the four ASCII hex digits and optional final newline.
async function readUsbAttribute(path){
 const file=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
  if(!(await file.stat()).isFile())return null;
  const buffer=Buffer.alloc(USB_ATTRIBUTE_BYTES);
  // As with an unplugged device, a short/invalid read is not evidence.
  const {bytesRead}=await file.read(buffer,0,buffer.length,0);
  const value=buffer.subarray(0,bytesRead).toString('ascii');
  if(![4,5].includes(bytesRead)||!hex.test(value.slice(0,4))||(bytesRead===5&&value[4]!=='\n')||buffer.subarray(0,bytesRead).some(b=>b>127))return null;
  return value.trim();
 }finally{await file.close()}
}
export async function readLinuxUsb(root='/sys/bus/usb/devices'){
 const entries=(await readdir(root)).filter(entry=>/^(?:usb\d+|\d+-\d+(?:\.\d+)*)$/.test(entry));
 // Do not report a false empty snapshot when enumeration cannot complete.
 if(entries.length>DEVICE_PROBE_LIMIT)throw Error('USB host probe limit reached');
 const rows=[];
 for(const entry of entries){
  try{
   // Verify a matching VID/PID pair twice. A disconnect or changed pair is
   // discarded; this is still a best-effort observation, not identity proof.
   const pair=async()=>[await readUsbAttribute(join(root,entry,'idVendor')),await readUsbAttribute(join(root,entry,'idProduct'))];
   const [vid,pid]=await pair();
   if(!vid||!pid||!Object.hasOwn(vendors,vid.toUpperCase()))continue;
   const [secondVid,secondPid]=await pair();
   if(secondVid!==vid||secondPid!==pid)continue;
   rows.push({vid,pid,status:'unknown'});
   if(rows.length===USB_ROW_LIMIT)break;
  }catch(e){
   // Device removal can race the directory listing and attribute reads.
   // ELOOP indicates a rejected attribute symlink, not a real USB ID.
   if(!TRANSIENT_DEVICE_ERRORS.has(e.code)&&e.code!=='ELOOP')throw e;
  }
 }
 return sanitizeUsbRows(rows);
}
// Get-PnpDevice -PresentOnly; strip everything except VID/PID and a coarse status
// inside PowerShell, before stdout. All command text is constant and has no inputs.
export const windowsScan=String.raw`
$ErrorActionPreference='Stop'
$rows=@(Get-PnpDevice -PresentOnly | ForEach-Object {
  if ($_.InstanceId -match '^USB\\VID_([0-9A-F]{4})&PID_([0-9A-F]{4})(?:&[^\\]*)?\\') {
    $vid=$Matches[1]; $pid=$Matches[2]
    if ($vid -in @('05AC','04E8','18D1')) {
      $status='unknown'
      if ($_.Status -eq 'OK') {$status='ok'}
      elseif ($_.Status -in @('ERROR','DEGRADED')) {$status='error'}
      [pscustomobject]@{vid=$vid;pid=$pid;status=$status}
    }
  }
} | Select-Object -First 64)
ConvertTo-Json -InputObject $rows -Compress
`;
export function parseWindowsUsb(output){
 // Some Windows PowerShell hosts emit a UTF-8 BOM. Refuse oversize or
 // malformed responses rather than misreporting them as no matched devices.
 if(typeof output!=='string'||Buffer.byteLength(output,'utf8')>65536)throw Error('Invalid USB snapshot output');
 const rows=JSON.parse(output.replace(/^\uFEFF/,''));
 if(!Array.isArray(rows))throw Error('Invalid USB snapshot');
 if(rows.some(row=>!row||typeof row.vid!=='string'||typeof row.pid!=='string'||!hex.test(row.vid)||!hex.test(row.pid)))throw Error('Invalid USB snapshot row');
 return sanitizeUsbRows(rows);
}
export function parseMacUsb(raw){
 if(typeof raw!=='string'||Buffer.byteLength(raw,'utf8')>1048576)throw Error('Invalid Mac USB snapshot');
 const value=JSON.parse(raw);if(!Array.isArray(value.SPUSBDataType))throw Error('Invalid Mac USB tree');
 const rows=[];let probes=0;
 function visit(items,depth){
  if(depth>32)throw Error('USB tree depth exceeded');
  for(const node of items){
   if(++probes>512)throw Error('USB probe limit reached');
   if(!node||typeof node!=='object')continue;
   const vid=typeof node.vendor_id==='string'?node.vendor_id.match(/^0x([0-9a-f]{4})(?:\s|$)/i)?.[1]:null;
   const pid=typeof node.product_id==='string'?node.product_id.match(/^0x([0-9a-f]{4})(?:\s|$)/i)?.[1]:null;
   if(vid&&pid)rows.push({vid,pid,status:'unknown'});
   if(Array.isArray(node._items))visit(node._items,depth+1);
  }
 }
 visit(value.SPUSBDataType,0);return sanitizeUsbRows(rows);
}
export async function scanUsb(platform=process.platform){
 if(platform==='darwin'){
  const {stdout}=await exec('/usr/sbin/system_profiler',['-json','SPUSBDataType'],{timeout:12000,maxBuffer:1048576});
  return {supported:true,host:'macos',rows:parseMacUsb(stdout)};
 }
 if(platform==='linux')return {supported:true,host:'linux',rows:await readLinuxUsb()};
 if(platform==='win32'){
  const root=process.env.SystemRoot;
  if(!root||! /^[A-Za-z]:\\[^\r\n]+$/.test(root))throw Error('Windows root unavailable');
  const executable=join(root,'System32','WindowsPowerShell','v1.0','powershell.exe');
  const {stdout}=await exec(executable,['-NoLogo','-NoProfile','-NonInteractive','-Command',windowsScan],{windowsHide:true,timeout:12000,maxBuffer:65536});
  return {supported:true,host:'windows',rows:parseWindowsUsb(stdout)};
 }
 return {supported:false,host:'other',rows:[]};
}
