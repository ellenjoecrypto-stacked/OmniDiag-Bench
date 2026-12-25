import type { PlaybookEntry } from './repairPlaybook.ts';

// Specialist responsibilities are deterministic policy and evidence routing,
// not independent model calls or a diagnosis of the connected device.
export const expertTeam = [
 {id:'ios',name:'iPhone specialist',scope:'Apple-specific symptom checks and exact-model references'},
 {id:'android',name:'Android specialist',scope:'Vendor-specific Android symptom checks and model compatibility'},
 {id:'power',name:'Power & hardware specialist',scope:'Safety intake, charging, battery and external hardware checks'},
 {id:'connectivity',name:'Connectivity specialist',scope:'Read-only host USB, network and communication isolation'},
 {id:'recovery',name:'Software & recovery specialist',scope:'Non-destructive checks first, backup and authorized manufacturer service'},
 {id:'qa',name:'Verification specialist',scope:'Explicit baseline, completed retest, no double-counted results'},
 {id:'pc',name:'PC specialist',scope:'Manufacturer diagnostics for the selected computer platform'},
] as const;
type ExpertId = typeof expertTeam[number]['id'];
export function assignExperts(guide:PlaybookEntry):ExpertId[]{
 const lead=guide.platforms.includes('ios')?'ios':guide.platforms.includes('android')?'android':'pc';
 const roles:ExpertId[]=[lead];
 if(guide.topics.some(t=>['power','battery','display','camera','audio','repair'].includes(t)))roles.push('power');
 if(guide.topics.some(t=>['usb','network','cellular','audio'].includes(t)))roles.push('connectivity');
 if(guide.topics.some(t=>['boot','system','storage','firmware','repair'].includes(t)))roles.push('recovery');
 roles.push('qa');
 return roles;
}
