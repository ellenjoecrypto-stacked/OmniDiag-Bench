// First-party compatibility snapshot, checked 2026-12-25. Link-only metadata.
// This is an eligibility hint for Google Settings, NOT a hardware test/result.
export const PIXEL_DIAGNOSTICS_SOURCE='https://support.google.com/pixelphone/answer/14140287?hl=en-25';
export const PIXEL_REPAIR_SOURCE='https://support.google.com/pixelphone/answer/14257407';
const pixelModels=Object.freeze({
 'pixel 3':3,'pixel 3 xl':3,'pixel 3a':3,'pixel 3a xl':3,
 'pixel 4':4,'pixel 4 xl':4,'pixel 4a':4,'pixel 4a (5g)':4,
 'pixel 5':5,'pixel 5a':5,'pixel 5a (5g)':5,
 'pixel 6':6,'pixel 6 pro':6,'pixel 6a':6,
 'pixel 7':7,'pixel 7 pro':7,'pixel 7a':7,'pixel fold':7,
 'pixel 8':8,'pixel 8 pro':8,'pixel 8a':8,
 'pixel 9':9,'pixel 9 pro':9,'pixel 9 pro xl':9,'pixel 9 pro fold':9,'pixel 9a':9,
 'pixel 10':10,'pixel 10 pro':10,'pixel 10 pro xl':10,'pixel 10 pro fold':10,'pixel 10a':10,
 'pixel 11':11,'pixel 11 pro':11,'pixel 11 pro xl':11,'pixel 11 pro fold':11
});
const normalizePixelField=v=>typeof v==='string'&&v.length<=64?v.trim().toLowerCase().replace(/ +/g,' '):'';
export function pixelDiagnosticPlan(facts,region='unknown',hazard='unknown'){
 const model=normalizePixelField(facts?.model);
 if(normalizePixelField(facts?.manufacturer)!=='google'||!model.startsWith('pixel'))return null;
 if(hazard!=='none'||facts.flags?.includes('battery-health-warning')||facts.bootCompleted!==true){
  return {status:'hold',tests:[],notice:'Resolve safety and confirm normal startup before using on-device diagnostics.'};
 }
 if(!Object.hasOwn(pixelModels,model)){
  return {status:'unknown',tests:[],notice:'Exact Pixel phone not recognized. Verify the model in official Google instructions; no tests are inferred.'};
 }
 const generation=pixelModels[model];
 const test=(id,label,status,reason)=>({id,label,status,reason});
 const general=generation>=6?'eligible':'unavailable';
 const touch=generation>=9?'eligible':'unavailable';
 const connectivity=generation!==11?'unavailable':region==='us'?'eligible':region==='other'?'unavailable':'unknown';
 return {status:'identified',tests:[
  test('health','Device health and support',general,general==='eligible'?'Listed for this generation.':'Requires Pixel 6 or newer.'),
  test('charging','Battery / charging Settings diagnostics',general,general==='eligible'?'Check feature presence on device.':'Not established for this generation.'),
  test('touch','Touch Settings diagnostics',touch,touch==='eligible'?'Listed for this generation.':'Requires Pixel 9 or newer.'),
  ...[['calls','Calls'],['mobile-data','Mobile data'],['wifi','Wi-Fi']].map(([id,label])=>test(id,label+' Settings diagnostics',connectivity,
   generation!==11?'Listed only for Pixel 11 series in the US.':region==='us'?'US availability listed; confirm actual menu.':region==='other'?'Not listed for non-US region.':'Confirm service region; no location inferred.')),
  test('repair-app','Separate Pixel Repair Diagnostics app','eligible','Google lists Pixel 3 and newer; English only. Use its official instructions.')
 ],notice:'Eligibility only. Check the menu on the authorized phone; unlisted or missing functionality is unavailable, not a hardware fault. No test ran.'};
}
