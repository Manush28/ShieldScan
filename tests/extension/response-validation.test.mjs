import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createMockDetector } from './mock-detector.mjs';

const file = new URL('../../extension/response-validation.js', import.meta.url);
const context = vm.createContext({});
vm.runInContext(readFileSync(file, 'utf8'), context);
const { validateBrowserReply: validate, legacyVerdict } = context;
const id = 'test-7';
const mock = scenario => createMockDetector(scenario)({ requestId: id });

test('all four contract pairs survive validation, including explicit UNKNOWN', async () => {
  for (const verdict of ['LOW_RISK', 'REVIEW', 'HIGH_RISK', 'UNKNOWN']) {
    const reply = await mock(verdict);
    assert.deepEqual(structuredClone(validate(reply, id)), reply);
  }
});

test('malformed mock scenarios never return an action', async () => {
  for (const scenario of ['missing-field', 'unknown-code', 'wrong-id', 'mismatched-action', 'invalid-data']) {
    assert.equal(validate(await mock(scenario), id), null, scenario);
  }
});

test('only a complete, correctly paired HIGH_RISK can carry INTERRUPT', async () => {
  const high = await mock('HIGH_RISK');
  for (const patch of [
    { schema: 'browser-v1' }, { extra: true }, { requestId: 7 },
    { verdict: 'PENDING' }, { verdict: ['HIGH_RISK'] }, { action: 'WARN' },
    { reasons: [] }, { reasons: 'DOMAIN_MISMATCH' },
    { reasons: ['DOMAIN_MISMATCH', 'DOMAIN_MISMATCH'] },
    { missing: ['HOST_CHECK'] }, { missing: null }
  ]) assert.equal(validate({ ...high, ...patch }, id), null);
  assert.equal(validate({ ...high, requestId: '' }, ''), null);
  assert.equal(validate({ ...await mock('LOW_RISK'), reasons: high.reasons }, id), null);
  for (const missing of [[], ['OTHER'], ['HOST_CHECK', 'HOST_CHECK']]) {
    assert.equal(validate({ ...await mock('UNKNOWN'), missing }, id), null);
  }
});

test('legacy early returns and scored replies use separate shapes', () => {
  const origin = 'https://portal.example';
  const safe = { url: origin, label: 'SAFE', score: 0, confidence: '100%', reasons: ['Trusted domain'] };
  assert.equal(legacyVerdict(safe, origin), 'LOW_RISK');
  assert.equal(legacyVerdict({ ...safe, label: 'MALICIOUS', score: 1,
    reasons: ['Domain is in banned list'] }, origin), 'HIGH_RISK');
  const scored = { ...safe, score: 0.4, label: 'SUSPICIOUS', confidence: '40.0%',
    reasons: [], explanation: 'Example', features: {} };
  assert.equal(legacyVerdict(scored, origin), 'REVIEW');
  for (const patch of [
    { url: origin + '/other' }, { label: '' }, { label: 'OTHER' },
    { score: '0' }, { score: 2 }, { score: NaN }, { reasons: [null] },
    { confidence: '101%' }, { features: [] }, { action: 'INTERRUPT' }
  ]) assert.equal(legacyVerdict({ ...scored, ...patch }, origin), 'UNKNOWN');
});
