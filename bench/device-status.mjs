// Offline status desk: no device queries, network access, identity collection, or
// persistence. Official results are entered by the technician, never retrieved
// or independently verified here. Format validity is not device authenticity.
const immutable = value => {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(immutable);
    Object.freeze(value);
  }
  return value;
};

export const DEVICE_STATUS_SOURCES = immutable({
  'imei-format': {
    name: 'GSMA IMEI technical specification',
    url: 'https://devicecheck.gsma.com/sg18/SG.18_v9.0',
    scope: 'Check digit validity only. No IMEI allocation or device identity verification.'
  },
  'gsma-device-check': {
    name: 'GSMA Device Check (commercial)',
    url: 'https://devicecheck.gsma.com/rtlapp/',
    links: [{name:'GSMA Device Check FAQ',url:'https://devicecheck.gsma.com/rtlapp/faqs/'}],
    scope: 'Commercial repair-shop route. Use an authorized account. A no-report result is limited to the records available at lookup time; it does not prove ownership or guarantee future eligibility.'
  },
  'ctia-consumer': {
    name: 'CTIA Stolen Phone Checker (US consumer only)',
    url: 'https://www.stolenphonechecker.org/spc/termsAndConditions.jsp',
    scope: 'Noncommercial consumer use only; do not use this service for repair-shop checks. Commercial route: GSMA Device Check.'
  },
  'ctia-commercial': {
    name: 'CTIA commercial referral',
    url: 'https://stolenphonechecker.org/spc/commercial',
    scope: 'Use the commercial service identified by CTIA, not its consumer portal.'
  },
  'apple-settings': {
    name: 'Apple carrier lock instructions',
    url: 'https://support.apple.com/en-us/109316',
    scope: 'Settings > General > About > Carrier Lock: No SIM restrictions indicates the iPhone is unlocked. Only the carrier can unlock it.'
  },
  'carrier': {
    name: 'Device’s actual carrier',
    url: 'https://www.att.com/deviceunlock/',
    scope: 'Use the actual carrier’s official eligibility or lock-status process. Compatibility alone is not proof of an unlocked phone; do not substitute a different carrier’s result.',
    links: [
      {name: 'AT&T unlock', url: 'https://www.att.com/deviceunlock/'},
      {name: 'T-Mobile unlock', url: 'https://www.t-mobile.com/support/devices/unlock-your-mobile-wireless-device'},
      {name: 'Verizon BYOD guidance (compatibility only)', url: 'https://www.verizon.com/support/bring-your-own-device-faqs/'}
    ]
  },
  'apple-on-device': {
    name: 'Apple Activation Lock / used-device guidance',
    url: 'https://support.apple.com/en-us/108794',
    scope: 'Use Apple’s official ownership and setup checks. A Home Screen or other absence of a prompt alone is not proof of an unlocked device. Never erase a device just to check status.',
    links: [{name: 'Buying a preowned iPhone',url: 'https://support.apple.com/en-us/104999'}]
  },
  'google-owner': {
    name: 'Google Android device protection',
    url: 'https://support.google.com/android/answer/9459346',
    scope: 'Use the official device-protection workflow with the authorized account holder or organization. No reset merely to test FRP and no bypass. If status cannot be established without a reset or account access, report unknown.'
  }
});

export const DEVICE_STATUS_OPTIONS = immutable({
  blacklist: {
    label: 'Lost/stolen blacklist',
    sources: ['gsma-device-check'],
    statuses: ['unknown', 'no-report', 'flagged'],
    acceptable: 'no-report',
    restricted: 'flagged'
  },
  carrierLock: {
    label: 'Carrier / SIM service lock',
    sources: ['apple-settings', 'carrier'],
    statuses: ['unknown', 'unlocked', 'locked'],
    acceptable: 'unlocked',
    restricted: 'locked'
  },
  serviceLock: {
    label: 'Activation Lock / Android device protection',
    sources: ['apple-on-device', 'google-owner'],
    statuses: ['unknown', 'not-locked', 'locked'],
    acceptable: 'not-locked',
    restricted: 'locked'
  }
});

/** An exact 15-digit ASCII IMEI and valid Luhn check digit; reject all-zero. */
export function validateImei(input) {
  if (typeof input !== 'string' || !/^[0-9]{15}$/.test(input) || /^0{15}$/.test(input)) return false;
  let sum = 0;
  for (let index = 0; index < 15; index++) {
    let digit = input.charCodeAt(index) - 48;
    if (index % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

function normalizeReport(input, options) {
  const source = input && typeof input === 'object' ? input.source : undefined;
  const status = input && typeof input === 'object' ? input.status : undefined;
  const sourceAllowed = typeof source === 'string' && options.sources.includes(source);
  const statusAllowed = typeof status === 'string' && options.statuses.includes(status);
  if (!sourceAllowed || !statusAllowed || status === 'unknown') return {status: 'unknown', source: null, basis: 'not-established'};
  return {status, source, basis: 'technician-reported-official-result'};
}

/**
 * Inputs contain the boolean format check only, and three independent result
 * classifications. Never pass an IMEI into this function. Additional fields
 * (including identifiers and free-text claims) are never echoed.
 */
export function assessDeviceStatus(input = {}) {
  const candidate = input && typeof input === 'object' ? input : {};
  const imeiValid = candidate.imeiValid === true;
  const reasons = [];
  if (!imeiValid) reasons.push('IMEI format or checksum not established.');
  const checks = {imei: {status: imeiValid ? 'valid' : 'invalid', basis: 'local-format-only'}};
  for (const [category, options] of Object.entries(DEVICE_STATUS_OPTIONS)) {
    const result = normalizeReport(candidate[category], options);
    checks[category] = result;
    if (result.status === 'unknown') reasons.push(options.label + ': official result not established.');
    else if (result.status === options.restricted) reasons.push(options.label + ': restriction reported; hold and refer to the official source.');
  }
  return {
    decision: reasons.length ? 'hold' : 'review',
    checks,
    reasons,
    notice: 'No live lookup or ownership verification was performed. IMEI validation is only a format check; other results are technician-reported and time-limited. Even if all reported results are non-restrictive, independently verify ownership, authorization and applicable carrier/device requirements before servicing.'
  };
}
