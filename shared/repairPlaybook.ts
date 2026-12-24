import {mobilePlaybook} from './mobilePlaybook.ts';
import {iosExpertPlaybook} from './iosExpert.ts';
import {androidExpertPlaybook} from './androidExpert.ts';
import {vendorExpansion} from './vendorExpansion.ts';
type DiagnosticPlatform = "android" | "ios" | "windows" | "linux" | "macos";

export const repairTopics = ["boot", "power", "display", "storage", "system", "usb", "audio", "camera", "network", "cellular", "battery", "firmware", "repair"] as const;
export type RepairTopic = (typeof repairTopics)[number];

export const repairTopicLabels: Record<RepairTopic, string> = {
  boot: "Won’t boot", power: "Power & charging", display: "Screen & input",
  storage: "Storage", system: "Crashes & errors",
  usb: "USB data / computer detection", audio: "Audio & microphone", camera: "Camera & flash",
  network: "Wi-Fi & internet", cellular: "Cellular / SOS", battery: "Battery drain", firmware: "Firmware / official recovery", repair: "Parts & service preparation",
};

export type PlaybookEntry = {
  id: string;
  title: string;
  url: string;
  platforms: readonly DiagnosticPlatform[];
  topics: readonly RepairTopic[];
  modelHints?: readonly string[];
  note: string;
  limit: string;
  checks?: readonly string[];
  decision?: string;
  retest?: readonly string[];
};

// Original triage notes and source links, not copies of vendor guides.
export const repairPlaybook: readonly PlaybookEntry[] = [
  ...mobilePlaybook,
  ...iosExpertPlaybook,
  ...androidExpertPlaybook,
  ...vendorExpansion,
  { id:"apple-mobile", title:"Apple iPhone/iPad Diagnostics Mode", url:"https://support.apple.com/en-us/101944", platforms:["ios"], topics:["display","power","system"], note:"Use supported on-device diagnostics to narrow which function fails before specifying a part.", limit:"Confirm model, software and eligibility. No diagnostics were run by OmniDiag." },
  { id:"apple-mac", title:"Apple Diagnostics for Mac", url:"https://support.apple.com/en-us/102550", platforms:["macos"], topics:["boot","power","display","system"], note:"Check whether the symptom is reproducible outside macOS and record any Apple diagnostic reference code.", limit:"Use the startup instructions for the exact Mac hardware. An absent code does not rule out intermittent faults." },
  { id:"pixel", title:"Google Pixel Repair Diagnostics", url:"https://support.google.com/pixelphone/answer/14257407?hl=en", platforms:["android"], topics:["power","display","system"], modelHints:["pixel"], note:"Use the same supported on-device check before and after service to compare the affected function.", limit:"Only supported Pixel devices. The linked page also covers separate software tools; do not treat those as diagnostic steps." },
  { id:"samsung", title:"Samsung Members diagnostics", url:"https://www.samsung.com/us/support/answer/ANS10003632/", platforms:["android"], topics:["power","display","system"], modelHints:["galaxy","samsung","sm-"], note:"Choose the Galaxy test corresponding to the reported symptom rather than assuming a board fault.", limit:"Tests vary by model and software. Do not submit logs to Samsung without separate approval." },
  { id:"android-logs", title:"Android bug-report documentation", url:"https://developer.android.com/studio/debug/bug-report", platforms:["android"], topics:["system"], note:"Record when the symptom occurred and correlate it with a deliberate, owner-authorized reproduction if safe.", limit:"Diagnostic exports can contain private information. Review and redact a minimal excerpt rather than sharing the full file." },
  { id:"dell", title:"Dell Preboot Diagnostics", url:"https://www.dell.com/support/kbdoc/en-us/000181163/how-to-enter-the-built-in-diagnostics-32-bit-diagnostics-supportassist-epsa-epsa-and-psa", platforms:["windows","linux"], topics:["boot","power","display","storage","system"], modelHints:["dell","latitude","optiplex","inspiron","precision","xps"], note:"A check outside the installed OS can help distinguish a hardware signal from an OS startup problem.", limit:"Only supported Dell hardware. Confirm restart approval and log any diagnostic code locally." },
  { id:"hp", title:"HP PC Hardware Diagnostics UEFI", url:"https://support.hp.com/us-en/help/hp-pc-hardware-diagnostics", platforms:["windows","linux"], topics:["boot","power","display","storage","system"], modelHints:["hp","elitebook","probook","pavilion","omen","zbook","envy"], note:"Use the symptom-specific UEFI check on supported HP PCs and save any failure code locally.", limit:"Check exact model and restart approval. Do not assume an operating-system or board failure from a single result." },
  { id:"windows-sfc", title:"Microsoft Windows system-file checks", url:"https://support.microsoft.com/en-us/windows/experience/backup-recovery/using-system-file-checker-in-windows", platforms:["windows"], topics:["system"], note:"Collect exact Windows errors, identify recent OS changes, and consider system-file corruption only when evidence supports it.", limit:"The vendor page includes repair steps that change the system. Do not run them automatically or use them to infer drive health." },
  { id:"smartctl", title:"smartmontools SMART diagnostics", url:"https://github.com/smartmontools/smartmontools", platforms:["windows","macos","linux"], topics:["storage"], note:"Compare an authorized SMART snapshot with the observed storage symptoms. Missing SMART readings are not a pass.", limit:"If the drive is unstable, protect data and use a recovery specialist rather than stress testing it." },
  { id:"linux-journal", title:"Canonical Ubuntu system logging", url:"https://ubuntu.com/os/docs/latest/how-to/system-management/system-services/system-logging/", platforms:["linux"], topics:["system"], note:"Correlate the reported symptom with the relevant boot, service, and time window before deciding what to test.", limit:"Instructions are for supported Ubuntu setups. Journal entries are clues, not proof of a hardware fault; redact identifiers." },
];

const signals: Record<RepairTopic, RegExp> = {
  boot: /\b(?:boot|startup|won.t start|black screen|post failed|no post)\b/i,
  power: /\b(?:power|battery|charge|charging|shut.?down|charger)\b/i,
  display: /\b(?:display|screen|touchscreen|touch|camera|flicker|keyboard|trackpad)\b/i,
  storage: /\b(?:storage|nvme|sata|ssd|hdd|smartctl|i\/o error|disk|drive)\b/i,
  usb: /\b(?:usb|mtp|computer detection|not recognized)\b/i,
  audio: /\b(?:microphone|speaker|audio|sound|earpiece)\b/i,
  camera: /\b(?:camera|flash|focus)\b/i,
  network: /\b(?:wifi|wi-fi|bluetooth|router)\b/i,
  cellular: /\b(?:cellular|sos|no service|mobile signal)\b/i,
  battery: /\b(?:battery drain|battery health|unexpected shutdown)\b/i,
  firmware: /\b(?:firmware|recovery|restore error|update error)\b/i,
  repair: /\b(?:parts|service preparation|repair mode)\b/i,
  system: /\b(?:panic(?:string)?|crash(?:es|ed)?|watchdog|kernel|blue screen|bsod|whea|system error|hang(?:s)?)\b/i,
};

function fitsModel(entry: PlaybookEntry, model: string): boolean {
  return !entry.modelHints || entry.modelHints.some(hint =>
    new RegExp("(?:^|[^a-z0-9])" + hint + (hint.endsWith("-") ? "" : "(?:$|[^a-z0-9])"), "i").test(model)
  );
}

export function selectRepairPlaybook(input: {
  platform: DiagnosticPlatform; model?: string; topic?: RepairTopic; evidence?: string;
}): PlaybookEntry[] {
  const relevant = input.topic ? [input.topic] :
    repairTopics.filter(topic => signals[topic].test(input.evidence?.slice(0, 18_000) ?? ""));
  const model = input.model?.trim() ?? "";
  return repairPlaybook
    .filter(entry => entry.platforms.includes(input.platform) && fitsModel(entry, model) &&
      (!input.topic || entry.topics.includes(input.topic)))
    .map(entry => ({
      entry,
      score: relevant.filter(topic => entry.topics.includes(topic)).length + (entry.modelHints ? 0.25 : 0) + (entry.checks ? 0.1 : 0),
    }))
    .filter(match => match.score >= 1)
    .sort((a,b) => b.score - a.score)
    .slice(0, input.topic && ["ios", "android"].includes(input.platform) ? undefined : 3)
    .map(match => match.entry);
}

