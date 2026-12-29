import test from 'node:test';
import assert from 'node:assert/strict';
import { createMockDetector, deferredScan } from './mock-detector.mjs';

const request = {
  schema: 'browser-v0', requestId: 'demo-7', host: 'portal.example',
  scheme: 'https', formVisible: true, passwordFieldPresent: true,
  actionRelation: 'same-origin',
};

for (const [verdict, action, reasons, missing] of [
  ['LOW_RISK', 'ALLOW', [], []],
  ['REVIEW', 'WARN', ['CHECK_DESTINATION'], []],
  ['HIGH_RISK', 'INTERRUPT', ['DOMAIN_MISMATCH'], []],
  ['UNKNOWN', 'INFORM', [], ['HOST_CHECK']],
]) {
  test(verdict, async () => {
    const detect = createMockDetector(verdict);
    const expected = { schema: 'browser-v0', requestId: 'demo-7', verdict, action, reasons, missing };
    const result = await detect(request);
    assert.deepEqual(result, expected);
    result.reasons.push('changed');
    result.missing.push('changed');
    assert.deepEqual(await detect(request), expected);
  });
}

test('the harness selects responses independently of page observations', async () => {
  const detect = createMockDetector('LOW_RISK');
  assert.equal((await detect({ ...request, scenario: 'HIGH_RISK' })).verdict, 'LOW_RISK');
  await assert.rejects(createMockDetector('PENDING')(request), RangeError);
  await assert.rejects(detect({}), TypeError);
});

test('malformed replies and adapter failure', async () => {
  const run = scenario => createMockDetector(scenario)(request);
  assert.equal('verdict' in await run('missing-field'), false);
  assert.deepEqual((await run('unknown-code')).reasons, ['UNRECOGNIZED']);
  assert.notEqual((await run('wrong-id')).requestId, request.requestId);
  const mismatch = await run('mismatched-action');
  assert.deepEqual([mismatch.verdict, mismatch.action], ['REVIEW', 'INTERRUPT']);
  assert.equal(await run('invalid-data'), null);
  await assert.rejects(run('error'), /unavailable/);
});

test('the caller can expire a pending scan without a real timer', async () => {
  const controller = new AbortController();
  const detect = createMockDetector('timeout');
  const pending = detect(request, { signal: controller.signal });
  controller.abort(new DOMException('Test deadline', 'TimeoutError'));
  await assert.rejects(pending, { name: 'TimeoutError' });
  await assert.rejects(detect(request), TypeError);
});

test('two tab requests can finish in reverse order', async () => {
  const a = deferredScan('REVIEW');
  const b = deferredScan('UNKNOWN');
  const order = [];
  const start = (scan, requestId) => scan.detect({ ...request, requestId })
    .then(result => order.push(result.requestId));
  const first = start(a, 'tab-a');
  const second = start(b, 'tab-b');
  b.release();
  await second;
  assert.deepEqual(order, ['tab-b']);
  a.release();
  await first;
  assert.deepEqual(order, ['tab-b', 'tab-a']);
});

test('a cancelled scan can still deliver an old interrupt after a newer allow', async () => {
  const old = deferredScan('HIGH_RISK');
  const controller = new AbortController();
  const late = old.detect(request, { signal: controller.signal });
  controller.abort();
  const current = await createMockDetector('LOW_RISK')({ ...request, requestId: 'new' });
  assert.equal(current.action, 'ALLOW');
  old.release();
  const stale = await late;
  assert.equal(stale.requestId, request.requestId);
  assert.equal(stale.action, 'INTERRUPT');
});
