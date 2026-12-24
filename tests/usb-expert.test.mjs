import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,symlink,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readLinuxUsb,parseWindowsUsb,scanUsb} from '../bench/usb.mjs';

async function fixture(fn){
 const dir=await mkdtemp(join(tmpdir(),'omni-usb-expert-'));
 try{await fn(dir)}finally{await rm(dir,{recursive:true,force:true})}
}
async function device(root,name,vid,pid){
 const dir=join(root,name);
 await mkdir(dir);
 await writeFile(join(dir,'idVendor'),vid);
 await writeFile(join(dir,'idProduct'),pid);
 return dir;
}

test('Linux uses only bounded, regular ASCII VID/PID attributes; ignores invalid and disappearing entries',{skip:process.platform!=='linux'},async()=>{
 await fixture(async(root)=>{
  await device(root,'1-1','05ac\n','12A8\n');
  await device(root,'1-2','04e8','abcd\n\n');
  await device(root,'1-3','04e8','abcd'+('x'.repeat(4096)));
  await device(root,'1-4','18d1',Buffer.from([0xb1,0x32,0x33,0x34]));
  await device(root,'1-5',' 18d1','4321');
  await device(root,'1-6','18d1','4321\0');
  await mkdir(join(root,'1-7')); // Removed/unavailable attributes.
  // A kernel sysfs device path can itself be a symlink.
  const dir=await device(root,'backing-device','18d1','1234');
  await symlink(dir,join(root,'1-8'),'dir');
  // But a VID/PID attribute symlink must never be followed.
  const invalid=join(root,'1-9');await mkdir(invalid);
  await writeFile(join(root,'private.txt'),'04e8');
  await symlink(join(root,'private.txt'),join(invalid,'idVendor'),'file');
  await writeFile(join(invalid,'idProduct'),'ffff');
  await device(root,'1-1:1.0','04e8','aaaa');
  assert.deepEqual((await readLinuxUsb(root)).sort((a,b)=>a.vid.localeCompare(b.vid)),[
   {vid:'05AC',pid:'12A8',vendorHint:'Apple',status:'unknown'},
   {vid:'18D1',pid:'1234',vendorHint:'Google',status:'unknown'}
  ]);
 });
});

test('Linux probe limit fails closed rather than returning a false empty snapshot',{skip:process.platform!=='linux'},async()=>{
 await fixture(async(root)=>{
  await Promise.all(Array.from({length:513},(_,i)=>mkdir(join(root,'1-'+(i+1)))));
  await assert.rejects(readLinuxUsb(root),/probe limit/);
 });
});

test('Windows parser handles BOM and rejects malformed or excessive output without leaking IDs',()=>{
 assert.deepEqual(parseWindowsUsb('\uFEFF[{"vid":"18D1","pid":"ffff","status":"ok","instanceId":"PRIVATE"}]'),[
  {vid:'18D1',pid:'FFFF',vendorHint:'Google',status:'ok'}
 ]);
 assert.deepEqual(parseWindowsUsb('[]'),[]);
 assert.throws(()=>parseWindowsUsb('{"vid":"05AC","pid":"1234"}'),/Invalid USB snapshot/);
 assert.throws(()=>parseWindowsUsb('[{"vid":"05AC","pid":"invalid"}]'),/Invalid USB snapshot row/);
 assert.throws(()=>parseWindowsUsb(' '.repeat(65537)),/Invalid USB snapshot output/);
 assert.throws(()=>parseWindowsUsb(Buffer.from('[]')),/Invalid USB snapshot output/);
});

test('Unsupported OS returns unavailable without scanning',async()=>{
 assert.deepEqual(await scanUsb('darwin'),{supported:false,host:'other',rows:[]});
});
