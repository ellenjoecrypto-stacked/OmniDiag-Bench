import test from 'node:test';
import assert from 'node:assert/strict';
import {validateImei, assessDeviceStatus, DEVICE_STATUS_SOURCES, DEVICE_STATUS_OPTIONS} from '../bench/device-status.mjs';

// Conventional illustrative checksum fixture, not a device read or user record.
const example = '490154203237518';
const reported = () => ({
  imeiValid: true,
  blacklist: {status:'no-report', source:'gsma-device-check'},
  carrierLock: {status:'unlocked', source:'apple-settings'},
  serviceLock: {status:'not-locked', source:'apple-on-device'}
});

test('IMEI format/check digit is strict and returns only a boolean', () => {
  assert.equal(validateImei(example), true);
  for (const bad of [example.slice(0,-1)+'9', '0'.repeat(15), example.slice(1), example+'1',
    ' '+example, example+'\n', example.slice(0,8)+'-'+example.slice(8), Number(example), null, undefined, {}, [], '１２３４５６７８９０１２３４５']) {
    assert.equal(validateImei(bad), false);
  }
});

test('independent technician reports with no restrictions never certify ownership', () => {
  const outcome=assessDeviceStatus(reported());
  assert.equal(outcome.decision,'review');
  assert.equal(outcome.checks.imei.basis,'local-format-only');
  assert.equal(outcome.checks.blacklist.status,'no-report');
  assert.equal(outcome.checks.carrierLock.status,'unlocked');
  assert.equal(outcome.checks.serviceLock.status,'not-locked');
  assert.equal(outcome.checks.blacklist.basis,'technician-reported-official-result');
  assert.match(outcome.notice,/No live lookup or ownership verification/);
  assert.equal(Object.hasOwn(outcome,'ownershipVerified'),false);
});

test('every missing, restrictive or independently unknown check requires a hold', () => {
  for(const [key,status] of [['blacklist','flagged'],['carrierLock','locked'],['serviceLock','locked']]) {
    const input=reported();
    input[key].status=status;
    assert.equal(assessDeviceStatus(input).decision,'hold');
    input[key].status='unknown';
    assert.equal(assessDeviceStatus(input).decision,'hold');
    delete input[key];
    assert.equal(assessDeviceStatus(input).decision,'hold');
  }
  for(const input of [undefined,null,[],{}, {'imeiValid':'true'}, {...reported(),imeiValid:false}]) assert.equal(assessDeviceStatus(input).decision,'hold');
});

test('unapproved, consumer, wrong-category and spoofed reports never become official results', () => {
  for(const bad of [
    {status:'no-report',source:'ctia-consumer'},
    {status:'no-report',source:'carrier'},
    {status:'unlocked',source:'gsma-device-check'},
    {status:'no-report',source:'custom'},
    {status:'no-report',source:['gsma-device-check']},
    {status:'clean',source:'gsma-device-check'},
    'no-report', null
  ]) {
    const result=assessDeviceStatus({...reported(),blacklist:bad});
    assert.deepEqual(result.checks.blacklist,{status:'unknown',source:null,basis:'not-established'});
    assert.equal(result.decision,'hold');
  }
});

test('identifier and unrelated input fields are not returned, metadata uses official links', () => {
  const input={...reported(),imei:example,serial:'private-serial',note:'private-note'};
  input.blacklist.imei=example;
  const serialized=JSON.stringify(assessDeviceStatus(input));
  assert.equal(serialized.includes(example),false);
  assert.doesNotMatch(serialized,/private-serial|private-note/);
  assert.ok(Object.isFrozen(DEVICE_STATUS_SOURCES));
  assert.ok(Object.isFrozen(DEVICE_STATUS_OPTIONS.blacklist.sources));
  assert.match(DEVICE_STATUS_SOURCES['ctia-consumer'].scope,/Noncommercial/);
  assert.equal(DEVICE_STATUS_OPTIONS.blacklist.sources.includes('ctia-consumer'),false);
  for(const options of Object.values(DEVICE_STATUS_OPTIONS)) for(const source of options.sources) assert.match(DEVICE_STATUS_SOURCES[source].url,/^https:\/\//);
});
