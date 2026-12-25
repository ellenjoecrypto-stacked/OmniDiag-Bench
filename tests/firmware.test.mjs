import test from 'node:test';
import assert from 'node:assert/strict';
import {recommendFirmware,compareFirmware,readAndroidFirmware,makeAppleFirmwareInspector,firmwareRoutesForHost} from '../bench/firmware.mjs';
test('vendor selection is based on observed manufacturer and exact current version, not family selection',()=>{
 const f={manufacturer:'Samsung',model:'SM-S928U',release:'16',build:'S928UXXU',flags:[],bootCompleted:true,battery:{percent:65,health:'reported-good'},storage:{availableKiB:4194304}};
 const a=recommendFirmware('android',f);assert.equal(a.vendor,'samsung');assert.equal(a.availableVersion,null);assert.equal(a.hold,false);
 assert.equal(recommendFirmware('android',{...f,flags:['low-storage']}).hold,true);
 assert.equal(recommendFirmware('android',{...f,flags:['battery-health-warning']}).hold,true);
 assert.equal(recommendFirmware('android',{...f,build:null}).hold,true);
 assert.equal(recommendFirmware('android',{...f,manufacturer:'Google',model:'Pixel 9'}).vendor,'pixel');
 assert.equal(recommendFirmware('android',{...f,manufacturer:'Other'}).vendor,'other');
});
test('firmware reads only allowlisted model/build/region props and version comparison does not claim repair',async()=>{
 const calls=[];
 const base={manufacturer:'Samsung',model:'SM-S928U',release:'16',patch:'2026-12-01',flags:[]};
 const facts=await readAndroidFirmware(async args=>{calls.push(args);return args.at(-1)==='ro.build.display.id'?'S928UXXU2':'XAA'},'7',base);
 assert.equal(facts.build,'S928UXXU2');assert.equal(facts.salesCode,'XAA');
 assert.ok(calls.every(c=>c[0]==='-t'&&c[1]==='7'&&c[2]==='shell'&&c[3]==='getprop'));
 assert.equal(compareFirmware(facts,{...facts,build:'S928UXXU3'}).status,'version-change-observed');
 assert.equal(compareFirmware(facts,{...facts,model:'Different'}).status,'identity-unverified');
 assert.equal(compareFirmware(facts,facts).status,'no-version-change-observed');
});
test('iPhone inspector requires one attached existing paired record and never initiates pairing',async()=>{
 let connected='00008030-0012345678901234',paired=connected,build='24A111';const calls=[];
 const inspect=makeAppleFirmwareInspector(async(name,args)=>{
  calls.push([name,...args]);
  if(name==='idevice_id')return connected;
  if(name==='idevicepair')return paired;
  if(name==='ideviceinfo')return ({ProductType:'iPhone18,2',ProductVersion:'27.1',BuildVersion:build})[args.at(-1)];
  throw Error('unexpected');
 });
 let r=await inspect('baseline');assert.equal(r.status,'observed');assert.equal(r.facts.build,'24A111');assert.equal(r.assessment.vendor,'apple');assert.doesNotMatch(JSON.stringify(r),/00008030/);
 build='24A222';r=await inspect('retest');assert.equal(r.comparison.status,'version-change-observed');
 paired='';assert.equal((await inspect('baseline')).status,'not-paired');
 assert.ok(calls.filter(x=>x[0]==='idevicepair').every(x=>x[1]==='list'));
 assert.ok(calls.filter(x=>x[0]==='ideviceinfo').every(x=>x[1]==='-s'));
 connected+='\n00008030-0012345678901235';assert.equal((await inspect('baseline')).status,'multiple-usb-devices');
});
test('native vendor launch opens only supported official utility, never performs firmware operation',async()=>{
 const {launchVendorFirmware,windowsVendorLaunch}=await import('../bench/firmware.mjs');
 const calls=[];const runner=async(...args)=>{calls.push(args);return {stdout:''}};
 assert.equal((await launchVendorFirmware('apple','darwin',runner)).status,'launch-requested');
 assert.deepEqual(calls[0].slice(0,2),['/usr/bin/open',['-a','/System/Library/CoreServices/Finder.app']]);
 assert.equal((await launchVendorFirmware('untrusted','darwin',runner)).status,'unsupported');assert.equal((await launchVendorFirmware('samsung','darwin',runner)).status,'manual-handoff');assert.equal(calls.length,1);
 assert.match(windowsVendorLaunch.samsung,/Get-AuthenticodeSignature/);assert.match(windowsVendorLaunch.apple,/AppleInc/);
});

test('unknown Android firmware prerequisites are not interpreted as safe',()=>{
 const valid={manufacturer:'Samsung',model:'SM-S928U',release:'16',build:'S928UXXU',flags:[],bootCompleted:true,battery:{percent:65,health:'reported-good'},storage:{availableKiB:4194304}};
 const checks=[{battery:null},{battery:{percent:65,health:'unknown'}},{battery:{percent:null,health:'reported-good'}},{storage:null},{storage:{availableKiB:null}},{bootCompleted:null}];
 for(const missing of checks){
  const result=recommendFirmware('android',{...valid,...missing});
  assert.equal(result.hold,true);
  assert.equal(result.installedKnown,true);
  assert.equal(result.availableVersion,null);
 }
 assert.equal(recommendFirmware('ios',{manufacturer:'Apple',model:'iPhone18,2',release:'27.1',build:'24A111'}).hold,false);
});
test('firmware routes match the actual host, with Samsung Mac as a manual handoff',()=>{
 const mac=firmwareRoutesForHost('darwin'),win=firmwareRoutesForHost('win32'),linux=firmwareRoutesForHost('linux');
 assert.match(mac.apple.name,/Finder/);
 assert.equal(mac.apple.update,'https://support.apple.com/en-us/109046');
 assert.equal(mac.apple.url,mac.apple.update);
 assert.equal(mac.apple.launchVendor,'apple');
 assert.equal(mac.samsung.launchVendor,null);
 assert.match(mac.samsung.handoff,/open it manually/);
 assert.equal(win.samsung.launchVendor,'samsung');
 assert.equal(win.apple.launchVendor,'apple');
 assert.match(win.apple.url,/apps.microsoft.com/);
 assert.equal(linux.apple.launchVendor,null);
 assert.equal(recommendFirmware('ios',{manufacturer:'Apple',model:'iPhone18,2',release:'27.1',build:'24A111'},'darwin').route.update,mac.apple.update);
});
