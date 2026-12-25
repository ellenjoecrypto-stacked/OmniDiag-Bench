// OmniDiag shop practice checklist. Original summaries; source links only.
// Self-attested review evidence, not device inspection or permission to act.
export const shopStages = [
 {id:'intake',name:'01 · Intake & authorization',detail:'Confirm lawful authority, exact model/region/OS, reported symptom, existing damage, agreed diagnostic scope and estimate. Keep the signed ticket in the shop system, not OmniDiag.',choices:{unknown:'Not reviewed',confirmed:'Scope and authority confirmed',blocked:'Authority or scope unresolved'}},
 {id:'safety',name:'02 · Safety & bench preparation',detail:'Inspect exterior before connecting power or USB; follow the exact model manual, ESD procedure and battery-safe bench policy. Suspected moisture, swelling, smoke, abnormal heat or unsafe damage stops normal work.',choices:{unknown:'Not checked',confirmed:'Safe for agreed checks',blocked:'Safety hold'}},
 {id:'privacy',name:'03 · Data protection',detail:'Owner controls passwords and authentication privately. Confirm backup/data priority and supported repair/maintenance mode when available. A reset or data-risking service needs separate explicit approval. Do not copy private files or send logs to AI.',choices:{unknown:'Not reviewed',confirmed:'Data plan and privacy confirmed',blocked:'Data risk unresolved'}},
 {id:'baseline',name:'04 · Reproduce & isolate',detail:'Record symptom and repeatable non-sensitive baseline. Compare known-good compatible accessories and official diagnostics; record pass, fail or unavailable separately. USB descriptors are hints, not a diagnosis.',choices:{unknown:'Not completed',confirmed:'Baseline and scope established',blocked:'Baseline inconclusive'}},
 {id:'procedure',name:'05 · Procedure & parts',detail:'Match exact hardware revision, OS, service manual, part/source and required tools; verify approved scope, estimate and backup before service. Use official software, verified provenance and supported compatibility; never assume a generic flash or reset is safe.',choices:{unknown:'Not reviewed',confirmed:'Procedure and parts reviewed',blocked:'Compatibility, quote or approval unresolved'}},
 {id:'calibration',name:'06 · Post-service calibration',detail:'Check whether the exact model and affected parts require a manufacturer finish-repair, calibration or pairing step. A pending calibration can make a camera or biometrics unavailable; do not diagnose a failed replacement from that alone.',choices:{unknown:'Not checked',confirmed:'Applicable official completion verified',na:'Not required for this job (verified)',blocked:'Pending, unsupported or locked part'}},
 {id:'verification',name:'07 · Quality control',detail:'Repeat the original test under comparable conditions and check disturbed functions (charging, display/touch, camera, audio, radios, buttons as applicable). Require actual pass evidence, not a tool exit code. Inconclusive or failed checks remain open.',choices:{unknown:'Not completed',confirmed:'All applicable functions verified',blocked:'Failed or unavailable test'}},
 {id:'handoff',name:'08 · Return & learning',detail:'Review outcome, applicable limitations, estimate/parts record and warranty terms with customer. Owner verifies access and data expectations. Remove temporary repair access with consent. Record only anonymous outcome categories; keep customer records separate and follow retention/recycling policy.',choices:{unknown:'Not reviewed',confirmed:'Handoff and records reviewed',blocked:'Handoff or data issue unresolved'}}
] as const;

export const shopSources = [
 {name:'Apple · Prepare for service',url:'https://support.apple.com/en-us/109519',platform:'ios'},
 {name:'Apple · Exact model manuals',url:'https://support.apple.com/self-service-repair',platform:'ios'},
 {name:'Apple · Calibration and repair completion',url:'https://support.apple.com/en-us/120579',platform:'ios'},
 {name:'Apple · Independent Repair Provider program',url:'https://support.apple.com/irp-program',platform:'ios'},
 {name:'Google · Pixel Repair Mode',url:'https://support.google.com/pixelphone/answer/14266732',platform:'android'},
 {name:'Google · Pixel before/after diagnostics',url:'https://support.google.com/pixelphone/answer/14257407',platform:'android'},
 {name:'Samsung · Maintenance Mode',url:'https://www.samsung.com/us/support/answer/ANS10003675/',platform:'android'},
 {name:'Samsung · Diagnostic tests',url:'https://www.samsung.com/us/support/answer/ANS10003632/',platform:'android'},
 {name:'FTC · Protect customer information',url:'https://www.ftc.gov/business-guidance/resources/protecting-personal-information-guide-business',platform:'all'},
 {name:'EPA · Lithium battery safety and disposal',url:'https://www.epa.gov/recycle/frequent-questions-lithium-ion-batteries',platform:'all'}
] as const;

export function evaluateShopReview(input: unknown) {
 if(!input || typeof input!=='object' || Array.isArray(input)) return null;
 const record=input as Record<string,unknown>;
 if(Object.keys(record).length!==shopStages.length) return null;
 for(const step of shopStages){
  const value=record[step.id];
  if(typeof value!=='string'||!Object.hasOwn(step.choices,value)) return null;
 }
 const blocked=shopStages.filter(s=>record[s.id]==='blocked').map(s=>s.id);
 const pending=shopStages.filter(s=>record[s.id]==='unknown').map(s=>s.id);
 return {status:blocked.length?'hold':pending.length?'incomplete':'reviewed',blocked,pending,
  message:blocked.length?'Stop at the unresolved stage; no completion verdict.':pending.length?'Review is incomplete; no completion verdict.':'All checklist stages self-attested. Technician review only; not proof of repair, authorization, or manufacturer certification.'};
}
