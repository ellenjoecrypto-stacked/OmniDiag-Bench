// Optional real-browser integration test; temporary simulated ADB only.
// Run with Playwright installed and Chromium executable available.
import assert from 'node:assert/strict';
import {mkdtemp,cp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const dir=await mkdtemp(join(tmpdir(),'omni-browser-toolkit-'));
let server,browser;
try{
 if(process.platform!=='linux')throw Error('This fixture runner uses Linux; real Windows install is independently required.');
 await cp('bench',join(dir,'bench'),{recursive:true});
 await cp('shared',join(dir,'shared'),{recursive:true});
 await mkdir(join(dir,'tools','platform-tools'),{recursive:true});
 await writeFile(join(dir,'tools','platform-tools','adb'),`#!/usr/bin/env node
const a=process.argv.slice(6);
let reply;
if(a[0]==='version')reply='Android Debug Bridge version 1.0.41';
else if(a[0]==='devices')reply='List of devices attached\\nfixture device usb:1-2 transport_id:7';
else if(a[0]==='-d'&&a[1]==='get-serialno')reply='fixture';
else if(a[0]==='-t'&&a[1]==='7'){
 if(a[2]==='get-state')reply='device';
 else if(a[2]==='shell'&&a[3]==='getprop')reply=({'ro.product.manufacturer':'Google','ro.product.model':'Pixel 11 Pro','ro.build.version.release':'16','ro.build.version.security_patch':'2026-12-01','sys.boot_completed':'1'})[a[4]];
 else if(a[2]==='shell'&&a[3]==='dumpsys'&&a[4]==='battery')reply='level: 81\\nscale: 100\\nstatus: 2\\nhealth: 2\\ntemperature: 300';
 else if(a[2]==='shell'&&a[3]==='df')reply='/dev/block/dm-9 5000000 2000000 3000000 40% /data';
 else if(a[2]==='shell'&&a[3]==='am')reply='Starting: Intent\\nStatus: ok';
}
if(reply===undefined)process.exit(2);
console.log(reply);
`,{mode:0o700});
 server=spawn(process.execPath,['bench/server.mjs'],{cwd:dir,env:{...process.env,LOCALAPPDATA:dir},stdio:['ignore','pipe','pipe']});
 const url=await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Server startup timed out')),5000);
  server.stdout.on('data',d=>{const m=d.toString().match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);resolve(m[0])}});
  server.once('exit',c=>{clearTimeout(timer);reject(Error('server stopped: '+c))});
 });
 browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',d=>d.accept());
 await page.goto(url);
 await page.waitForSelector('#toolkitCards .resource-card');assert.equal(await page.locator('#toolkitCards .resource-card').count(),12);
 await page.selectOption('#platform','android');await page.waitForTimeout(250);
 await page.selectOption('#hazard','none');await page.waitForTimeout(250);
 await page.selectOption('#topic','storage');await page.waitForTimeout(250);
 await page.click('#adbScan');
 await page.waitForFunction(()=>document.getElementById('adbStatus').textContent.includes('Authorized USB ADB connection detected'));
 await page.click('#adbHealth');
 await page.waitForFunction(()=>document.getElementById('healthFacts').textContent.includes('81%'));
 assert.match(await page.locator('#healthFacts').innerText(),/Pixel 11 Pro/);
 assert.match(await page.locator('#healthFacts').innerText(),/Storage used: 40%/);
 await page.waitForSelector('#pixelDiagnostics:not([hidden])');
 assert.match(await page.locator('#pixelTests').innerText(),/Touch Settings diagnostics: Eligible/);
 assert.match(await page.locator('#pixelTests').innerText(),/Wi-Fi Settings diagnostics: Not confirmed/);
 await page.selectOption('#pixelRegion','other');
 assert.match(await page.locator('#pixelTests').innerText(),/Wi-Fi Settings diagnostics: Unavailable/);
 await page.selectOption('#pixelRegion','us');
 assert.match(await page.locator('#pixelTests').innerText(),/Wi-Fi Settings diagnostics: Eligible/);
 // A new scan must hide the prior observation and clear the region.

 await page.click('#adbScan');assert.equal(await page.locator('#pixelDiagnostics').isVisible(),false);assert.equal(await page.locator('#pixelRegion').inputValue(),'unknown');await page.getByRole('button',{name:'Storage settings',exact:true}).click();
 await page.waitForFunction(()=>document.getElementById('adbStatus').textContent.includes('Android accepted the settings launch'));
 await page.locator('#phoneToolkit details summary').click();
 const file={name:'fixture.bin',mimeType:'application/octet-stream',buffer:Buffer.from('identical')};
 await page.locator('#sourceFile').setInputFiles(file);
 await page.locator('#compareFile').setInputFiles(file);
 await page.click('#checkCopy');await page.waitForFunction(()=>document.getElementById('copyResult').textContent.includes('SHA-256 matches'));
 await page.locator('#compareFile').setInputFiles({...file,buffer:Buffer.from('different')});
 await page.click('#checkCopy');await page.waitForFunction(()=>document.getElementById('copyResult').textContent.includes('Files differ'));
 assert.deepEqual(errors,[]);
 console.log('Browser: 12 modules, USB health, settings launch, matching and mismatching file digest pass (simulated ADB).');
}finally{
 if(browser)await browser.close();
 if(server&&server.exitCode===null){server.kill();await once(server,'exit')}
 await rm(dir,{recursive:true,force:true});
}
