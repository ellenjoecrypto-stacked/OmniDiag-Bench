// Local read-only host USB snapshot. Never opens a device handle, reads storage,
// runs adb, changes PnP/USB state, or returns identifying instance/serial strings.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
const exec=promisify(execFile);
const vendors=Object.freeze({'05AC':'Apple','04E8':'Samsung','18D1':'Google'});
const hex=/^[0-9a-f]{4}$/i;
export function sanitizeUsbRows(rows){
 if(!Array.isArray(rows))throw Error('Invalid USB snapshot');
 return rows.flatMap(row=>{
  if(!row||typeof row.vid!=='string'||typeof row.pid!=='string'||!hex.test(row.vid)||!hex.test(row.pid))return [];
  const vid=row.vid.toUpperCase(),pid=row.pid.toUpperCase();
  const vendor=vendors[vid];if(!vendor)return [];
  return [{vid,pid,vendorHint:vendor,status:['ok','error','unknown'].includes(row.status)?row.status:'unknown'}];
 }).slice(0,64);
}
export async function readLinuxUsb(root='/sys/bus/usb/devices'){
 const entries=await readdir(root);const rows=[];
 for(const entry of entries.slice(0,512)){
  // Ignore interface names and reject path separators. Only read VID and PID.
  if(!/^(?:usb\d+|\d+-\d+(?:\.\d+)*)$/.test(entry))continue;
  try{
   const [vid,pid]=await Promise.all(['idVendor','idProduct'].map(f=>readFile(join(root,entry,f),'utf8')));
   rows.push({vid:vid.trim(),pid:pid.trim(),status:'unknown'});
  }catch(e){if(e.code!=='ENOENT'&&e.code!=='ENOTDIR')throw e}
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
export function parseWindowsUsb(output){return sanitizeUsbRows(JSON.parse(output))}
export async function scanUsb(platform=process.platform){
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
