// Firmware inventory and safe routing. No firmware downloads, flash commands,
// account access, automatic pairing, erasure or device state changes.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
const exec=promisify(execFile);
const baseFirmwareRoutes=Object.freeze({
 samsung:{name:'Samsung Smart Switch',url:'https://www.samsung.com/us/support/owners/app/smart-switch',update:'https://www.samsung.com/us/support/answer/ANS10002027/',recovery:'https://update.kies.samsung.com/SmartSwitchPC_recovery_guide/firmware/emergencyrecovery/'},
 apple:{name:'Apple Devices (Windows) / Finder (Mac)',url:'https://apps.microsoft.com/detail/9np83lwlpz9k',update:'https://support.apple.com/guide/devices-windows/update-the-software-on-your-apple-device-mchl0e5e3d56/windows',recovery:'https://support.apple.com/en-us/118106'},
 pixel:{name:'Google Pixel Update and Software Repair',url:'https://pixelrepair.withgoogle.com/',update:'https://support.google.com/pixelphone/answer/14257407',recovery:'https://support.google.com/pixelphone/answer/4596836'},
 other:{name:'Manufacturer software update and recovery',url:'https://support.google.com/android/answer/7680439',update:'https://support.google.com/android/answer/7680439',recovery:null}
});
export function firmwareRoutesForHost(host=process.platform){
 const apple=baseFirmwareRoutes.apple,samsung=baseFirmwareRoutes.samsung;
 const mac=host==='darwin',windows=host==='win32';
 return Object.freeze({
  ...baseFirmwareRoutes,
  apple:Object.freeze({...apple,
   name:mac?'Apple Finder (Mac)':windows?'Apple Devices (Windows)':'Apple official update / recovery (supported computer required)',
   url:mac?'https://support.apple.com/en-us/109046':windows?apple.url:'https://support.apple.com/en-us/118106',
   update:mac?'https://support.apple.com/en-us/109046':windows?apple.update:'https://support.apple.com/en-us/118106',
   launchVendor:mac||windows?'apple':null,
   handoff:mac?'Finder is built into macOS. Select the trusted iPhone in its sidebar; no download is needed.':windows?'Install Apple Devices from Microsoft Store if missing.':'Use a supported Mac or Windows computer for Apple firmware service.'
  }),
  samsung:Object.freeze({...samsung,
   name:mac?'Samsung Smart Switch (Mac; manual handoff)':samsung.name,
   launchVendor:windows?'samsung':null,
   handoff:mac?'Install Smart Switch for Mac from Samsung if needed, then open it manually. OmniDiag does not launch or verify the Mac utility.':windows?'Use the installed, verified Samsung utility.':'Use Smart Switch on a supported Windows or Mac computer.'
  })
 });
}
export const firmwareRoutes=firmwareRoutesForHost();
const versionText=v=>typeof v==='string'&&/^[A-Za-z0-9 ._+,/-]{1,96}$/.test(v.trim())?v.trim():null;
export function recommendFirmware(platform,facts,host=process.platform){
 const manufacturer=String(facts.manufacturer||'').toLowerCase();
 const vendor=platform==='ios'?'apple':manufacturer==='samsung'?'samsung':manufacturer==='google'&&/^pixel\b/i.test(facts.model||'')?'pixel':'other';
 const reasons=[];
 if(!facts.model||!facts.release||!facts.build)reasons.push('Identity or installed firmware version incomplete.');
 if(facts.flags?.includes('battery-health-warning'))reasons.push('Battery health warning: stop ordinary servicing.');
 if(facts.flags?.includes('low-storage'))reasons.push('Low available storage: resolve safely before updating.');
 if(facts.bootCompleted===false)reasons.push('Boot indicator incomplete: investigate vendor recovery; no automatic flash.');
 if(platform==='android'){
  if(!facts.battery||!Number.isFinite(facts.battery.percent)||facts.battery.percent<0||facts.battery.percent>100||!['reported-good','overheat','dead','over-voltage','failure','cold'].includes(facts.battery.health))reasons.push('Battery charge or health unavailable: confirm in vendor preflight before updating.');
  if(!facts.storage||!Number.isSafeInteger(facts.storage.availableKiB)||facts.storage.availableKiB<0)reasons.push('Free storage unavailable: confirm in vendor preflight before updating.');
  if(facts.bootCompleted!==true&&facts.bootCompleted!==false)reasons.push('Boot indicator unavailable: confirm normal boot or vendor recovery eligibility.');
 }
 return {vendor,route:firmwareRoutesForHost(host)[vendor],installedKnown:!!(facts.model&&facts.release&&facts.build),hold:reasons.length>0,reasons,
  availableVersion:null,availability:'Vendor must confirm eligibility, exact region/carrier/model, signature and available release. Local version alone does not prove an update exists.'};
}
export async function readAndroidFirmware(command,transport,health){
 const fields={modelCode:'ro.product.device',build:'ro.build.display.id',incremental:'ro.build.version.incremental',baseband:'gsm.version.baseband',sku:'ro.boot.hardware.sku'};
 if(String(health.manufacturer||'').toLowerCase()==='samsung'){
  fields.pda='ro.build.PDA';fields.salesCode='ro.csc.sales_code';
 }
 const version={...health};
 for(const [key,prop] of Object.entries(fields)){
  try{version[key]=versionText(await command(['-t',transport,'shell','getprop',prop]))}catch{version[key]=null}
 }
 return version;
}
export function compareFirmware(before,after){
 if(!before||!after||!before.model||before.model!==after.model)return {status:'identity-unverified',changes:[]};
 const keys=['release','build','incremental','patch','baseband'];
 const changes=keys.filter(k=>before[k]!=null&&after[k]!=null&&before[k]!==after[k]).map(k=>({field:k,before:before[k],after:after[k]}));
 return {status:changes.length?'version-change-observed':before.build&&after.build?'no-version-change-observed':'version-inconclusive',changes};
}
const toolPath=name=>fileURLToPath(new URL('../tools/libimobiledevice/'+name+(process.platform==='win32'?'.exe':''),import.meta.url));
async function runApple(name,args){
 const {stdout}=await exec(toolPath(name),args,{windowsHide:true,timeout:10000,maxBuffer:32768});
 return stdout;
}
const udid=/^(?:[A-Fa-f0-9]{40}|[A-Fa-f0-9]{8}-[A-Fa-f0-9]{16})$/;
function ids(raw){return String(raw).trim().split(/\r?\n/).filter(Boolean).filter(x=>udid.test(x))}
export function makeAppleFirmwareInspector(command=runApple){
 let baseline=null,busy=false;
 return async phase=>{
  if(busy)return {status:'busy'};busy=true;
  try{
   const connected=ids(await command('idevice_id',['-l']));
   if(connected.length!==1)return {status:connected.length?'multiple-usb-devices':'no-usb-iphone'};
   const target=connected[0];
   // Read the existing local pair-record list only; never pair, validate via
   // handshake, fetch pairing material, or accept a trust prompt automatically.
   if(!ids(await command('idevicepair',['list'])).includes(target))return {status:'not-paired'};
   const facts={manufacturer:'Apple',model:null,release:null,build:null};
   const keys={model:'ProductType',release:'ProductVersion',build:'BuildVersion'};
   for(const [key,deviceKey] of Object.entries(keys)){
    try{facts[key]=versionText(await command('ideviceinfo',['-s','-u',target,'-k',deviceKey]))}catch{facts[key]=null}
   }
   const last=ids(await command('idevice_id',['-l']));
   if(last.length!==1||last[0]!==target)return {status:'device-changed'};
   if(!facts.model||!/^iPhone\d+,\d+$/.test(facts.model))return {status:'iphone-identity-unverified'};
   let comparison=null;
   if(phase==='baseline')baseline={target,facts};
   else comparison=baseline?.target===target?compareFirmware(baseline.facts,facts):{status:'baseline-missing-or-device-changed',changes:[]};
   return {status:'observed',facts,assessment:recommendFirmware('ios',facts),comparison};
  }catch(e){return {status:e.code==='ENOENT'?'apple-inspector-missing':'apple-inspector-unavailable'}}
  finally{busy=false;}
 };
}

// Open a supported installed vendor utility only; no device operation or file is
// passed. A process launch is not evidence that an update is offered or installed.
export const windowsVendorLaunch=Object.freeze({
 apple:String.raw`
$ErrorActionPreference='Stop'
$apps=@(Get-StartApps | Where-Object { $_.AppID -match '^AppleInc\.AppleDevices_[A-Za-z0-9]+![A-Za-z0-9_.-]+$' })
if($apps.Count -ne 1){ Write-Output 'missing'; exit 0 }
Start-Process -FilePath (Join-Path $env:SystemRoot 'explorer.exe') -ArgumentList ('shell:AppsFolder\'+$apps[0].AppID)
Write-Output 'requested'
`,
 samsung:String.raw`
$ErrorActionPreference='Stop'
$roots=@($env:ProgramFiles,[Environment]::GetEnvironmentVariable('ProgramFiles(x86)')) | Where-Object { $_ }
foreach($root in $roots){
  $exe=Join-Path $root 'Samsung\Smart Switch PC\SmartSwitchPC.exe'
  if(Test-Path -LiteralPath $exe -PathType Leaf){
    $sig=Get-AuthenticodeSignature -LiteralPath $exe
    if($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch 'Samsung Electronics'){continue}
    Start-Process -FilePath $exe
    Write-Output 'requested'; exit 0
  }
}
Write-Output 'missing'
`
});
export async function launchVendorFirmware(vendor,platform=process.platform,runner=exec){
 if(!Object.hasOwn(windowsVendorLaunch,vendor))return {status:'unsupported'};
 try{
  if(platform==='darwin'&&vendor==='apple'){
   await runner('/usr/bin/open',['-a','/System/Library/CoreServices/Finder.app'],{timeout:10000,maxBuffer:16384});
   return {status:'launch-requested'};
  }
  if(platform!=='win32')return {status:'manual-handoff'};
  const root=process.env.SystemRoot;
  if(!root||! /^[A-Za-z]:\\[^\r\n]+$/.test(root))return {status:'manual-handoff'};
  const executable=root+'\\System32\\WindowsPowerShell\\v1.0\\powershell.exe';
  const {stdout}=await runner(executable,['-NoLogo','-NoProfile','-NonInteractive','-Command',windowsVendorLaunch[vendor]],{windowsHide:true,timeout:15000,maxBuffer:16384});
  return {status:stdout.trim()==='requested'?'launch-requested':'vendor-tool-not-verified'};
 }catch{return {status:'launch-unconfirmed'}}
}
