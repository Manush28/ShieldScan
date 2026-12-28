// Test harness only. Select a scenario here, never from a page or its URL.
const decisions = Object.freeze({
  LOW_RISK: ['ALLOW', [], []],
  REVIEW: ['WARN', ['CHECK_DESTINATION'], []],
  HIGH_RISK: ['INTERRUPT', ['DOMAIN_MISMATCH'], []],
  UNKNOWN: ['INFORM', [], ['HOST_CHECK']],
});

function reply(requestId, verdict) {
  const [action, reasons, missing] = decisions[verdict];
  return {
    schema: 'browser-v0', requestId, verdict, action,
    reasons: [...reasons], missing: [...missing],
  };
}

// The caller owns the deadline. A timeout scenario stays pending until aborted.
function waitForAbort(signal) {
  if (!signal) throw new TypeError('Timeout scenario requires an AbortSignal');
  return new Promise((_, reject) => {
    if (signal.aborted) reject(signal.reason);
    else signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
}

export function createMockDetector(scenario) {
  return async function detect({ requestId }, { signal } = {}) {
    if (typeof requestId !== 'string' || !requestId.trim()) {
      throw new TypeError('Expected a nonempty requestId');
    }
    signal?.throwIfAborted();
    if (Object.hasOwn(decisions, scenario)) return reply(requestId, scenario);

    const warning = reply(requestId, 'REVIEW');
    switch (scenario) {
      case 'missing-field':
        delete warning.verdict;
        return warning;
      case 'unknown-code':
        return { ...warning, reasons: ['UNRECOGNIZED'] };
      case 'wrong-id':
        return { ...warning, requestId: requestId + '-other' };
      case 'mismatched-action':
        return { ...warning, action: 'INTERRUPT' };
      case 'invalid-data':
        return null;
      case 'error':
        throw new Error('Mock detector unavailable');
      case 'timeout':
        return waitForAbort(signal);
      default:
        throw new RangeError('Unknown mock scenario');
    }
  };
}

// One gate per scan. Release in any order, even after simulated navigation.
// Deliberately ignore cancellation to simulate a detector that replies late.
export function deferredScan(verdict) {
  if (!Object.hasOwn(decisions, verdict)) throw new RangeError('Unknown verdict');
  const detector = createMockDetector(verdict);
  const { promise, resolve } = Promise.withResolvers();
  return {
    async detect({ requestId }) {
      await promise;
      return detector({ requestId });
    },
    release: () => resolve(),
  };
}
