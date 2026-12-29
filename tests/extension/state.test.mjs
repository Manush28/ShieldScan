import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { setImmediate as tick } from 'node:timers/promises';

const source = file => readFileSync(new URL('../../extension/' + file, import.meta.url), 'utf8');
const event = () => ({ addListener(fn) { this.fire = fn; } });

function browser(records = {}, documents = {}, schedule = setTimeout) {
  const badges = {}, requests = [];
  const session = {
    onChanged: event(),
    async get(name) { return name ? { [name]: records[name] } : { ...records }; },
    async set(values) { Object.assign(records, structuredClone(values)); },
    async remove(name) { delete records[name]; }
  };
  const nav = {
    onBeforeNavigate: event(), onCommitted: event(), onHistoryStateUpdated: event(),
    onReferenceFragmentUpdated: event(),
    async getAllFrames() { throw Error("Unavailable"); },
    async getFrame({ tabId }) { return { documentId: documents[tabId] }; }
  };
  const chrome = {
    permissions: { contains: async () => true }, storage: { session }, webNavigation: nav,
    tabs: { onRemoved: event(), onReplaced: event(), onActivated: event(), query: async () => [{ id: 1 }] },
    action: {
      async setBadgeText({ tabId, text }) { (badges[tabId] ??= {}).text = text; },
      async setBadgeBackgroundColor({ tabId, color }) { badges[tabId].color = color; }
    }
  };
  function fetch(endpoint, options) {
    const { promise, resolve, reject } = Promise.withResolvers();
    requests.push({ options, reject, resolve, finish: label => resolve({
      ok: true, json: async () => ({
        url: 'https://portal.example', label, score: 0.5, confidence: '50%',
        reasons: [], features: {}, explanation: 'Synthetic test'
      })
    }) });
    return promise; // Ignore abort so tests can deliver stale replies.
  }
  const context = vm.createContext({ chrome, fetch, crypto, URL, AbortController,
    setTimeout: schedule, clearTimeout, console,
    importScripts: file => vm.runInContext(source(file), context) });
  vm.runInContext(source('background.js'), context);
  async function open(tabId, documentId, change = nav.onCommitted) {
    documents[tabId] = documentId;
    await change.fire({ tabId, documentId, frameId: 0, documentLifecycle: 'active',
      url: 'https://portal.example/path?q=TEST_ONLY_42#marker' });
    return requests.at(-1);
  }
  return { open, records, badges, nav, chrome };
}

const fastRetry = (fn, ms) => ms < 1000 ? queueMicrotask(fn) : setTimeout(fn, ms);

for (const failureAt of [1, 2]) {
  test('recovers a temporary lookup failure at publication step ' + failureAt, async () => {
    const { open, nav, records, badges } = browser({}, {}, fastRetry);
    const scan = await open(1, 'a');
    const lookup = nav.getFrame;
    let calls = 0;
    nav.getFrame = async args => ++calls === failureAt ? Promise.reject(Error()) : lookup(args);
    scan.finish('SAFE');
    await tick();
    assert.equal(records['scan:1'].verdict, 'LOW_RISK');
    assert.equal(badges[1].text, '✓');
  });
}

test('exhausted retries leave an incomplete scan and do not block another tab', async () => {
  const { open, nav, records, badges } = browser({}, {}, fastRetry);
  const a = await open(1, 'a'), b = await open(2, 'b');
  const lookup = nav.getFrame;
  let attempts = 0;
  nav.getFrame = async args => {
    if (args.tabId === 2) return lookup(args);
    attempts++;
    return null;
  };
  nav.getAllFrames = async () => [{ frameId: 0, documentId: 'a' }];
  a.finish('SAFE');
  b.finish('SAFE');
  await tick();
  assert.equal(badges[2].text, '✓');
  await tick();
  assert.equal(attempts, 3);
  assert.equal(records['scan:1'].verdict, 'UNKNOWN');
  assert.equal(badges[1].text, '?');
});

test('navigation during retry cancels publication for the old document', async () => {
  const { open, nav, records, badges } = browser();
  const a = await open(1, 'a');
  const lookup = nav.getFrame;
  nav.getFrame = async () => null;
  a.finish('SUSPICIOUS');
  await tick();
  nav.getFrame = lookup;
  const b = await open(1, 'b');
  b.finish('SAFE');
  await tick();
  assert.equal(records['scan:1'].documentId, 'b');
  assert.equal(badges[1].text, '✓');
});

test('total lookup outage downgrades only the owned record without touching the badge', async () => {
  const { open, nav, chrome, records } = browser({}, {}, fastRetry);
  const scan = await open(1, 'a');
  nav.getFrame = async () => null;
  let writes = 0;
  chrome.action.setBadgeText = chrome.action.setBadgeBackgroundColor = async () => { writes++; };
  scan.finish('SAFE');
  await tick();
  assert.equal(records['scan:1'].verdict, 'UNKNOWN');
  assert.equal(writes, 0);
});

test('reverse completion keeps both badge properties and records separate', async () => {
  const { open, records, badges } = browser();
  const a = await open(1, 'a'), b = await open(2, 'b');
  b.finish('SAFE');
  a.finish('SUSPICIOUS');
  await tick();
  assert.equal(records['scan:1'].verdict, 'REVIEW');
  assert.equal(records['scan:2'].verdict, 'LOW_RISK');
  assert.deepEqual(badges[1], { text: '!', color: '#ad5800' });
  assert.deepEqual(badges[2], { text: '✓', color: '#187640' });
  assert.deepEqual(JSON.parse(a.options.body), { url: 'https://portal.example' });
  assert.doesNotMatch(JSON.stringify(records), /portal|marker|TEST_ONLY/);
});

test('old document and old route cannot overwrite current result', async () => {
  const { open, nav, records, badges } = browser();
  const a = await open(1, 'a');
  nav.onBeforeNavigate.fire({ tabId: 1, frameId: 0 });
  const b = await open(1, 'b');
  const c = await open(1, 'b', nav.onHistoryStateUpdated);
  assert.equal(records['scan:1'].revision, 2);
  c.finish('SAFE');
  await tick();
  const snapshot = structuredClone(records);
  a.finish('MALICIOUS');
  b.finish('MALICIOUS');
  await tick();
  assert.deepEqual(records, snapshot);
  assert.equal(badges[1].text, '✓');
});

test('navigation clears prior verdict, failure is incomplete, closure removes state', async () => {
  const { open, records, chrome, badges } = browser();
  (await open(1, 'a')).finish('SAFE');
  await tick();
  const b = await open(1, 'b');
  assert.equal(records['scan:1'].verdict, 'PENDING');
  b.reject(new Error('offline'));
  await tick();
  assert.equal(records['scan:1'].verdict, 'UNKNOWN');
  assert.equal(badges[1].text, '?');
  const c = await open(1, 'c');
  await chrome.tabs.onRemoved.fire(1);
  c.finish('SAFE');
  await tick();
  assert.deepEqual(records, {});
});

test('restart rechecks documents and marks interrupted work incomplete', async () => {
  const records = {};
  for (const id of [1, 2, 3]) records['scan:' + id] = {
    tabId: id, documentId: 'a', revision: 1, requestId: String(id),
    verdict: id === 1 ? 'PENDING' : 'REVIEW'
  };
  const { badges } = browser(records, { 1: 'a', 2: 'a', 3: 'b' });
  await tick();
  assert.equal(records['scan:1'].verdict, 'UNKNOWN');
  assert.equal(badges[2].text, '!');
  assert.equal(records['scan:3'], undefined);
});

test('popup reads only the active document and ignores stale storage', async () => {
  const docs = {};
  const { chrome, open } = browser({}, docs);
  (await open(1, 'a')).finish('SAFE');
  (await open(2, 'b')).finish('MALICIOUS');
  await tick();
  const node = {};
  vm.runInNewContext(source('popup.js'), { chrome, document: { getElementById: () => node } });
  await tick();
  assert.match(node.textContent, /No strong/);
  docs[1] = 'new';
  await chrome.tabs.onActivated.fire();
  assert.equal(node.textContent, 'Scan incomplete.');
});

test('missing host permission skips the request', async () => {
  const { chrome, open, records } = browser();
  chrome.permissions.contains = async () => false;
  assert.equal(await open(1, 'a'), undefined);
  assert.equal(records['scan:1'].verdict, 'UNKNOWN');
});

test('invalid HTTP, JSON and incomplete replies end in UNKNOWN', async () => {
  const { open, records, badges } = browser();
  for (const response of [
    { ok: false, json: async () => ({ label: 'MALICIOUS' }) },
    { ok: true, json: async () => JSON.parse('{') },
    { ok: true, json: async () => ({ label: 'SAFE' }) },
    { ok: true, json: async () => ({ label: 'MALICIOUS' }) }
  ]) {
    (await open(1, 'a')).resolve(response);
    await tick();
    assert.equal(records['scan:1'].verdict, 'UNKNOWN');
    assert.equal(badges[1].text, '?');
  }
});

test('deadline ends a hung scan and ignores a late reply even if fetch ignores abort', async () => {
  let expire;
  const { open, records } = browser({}, {}, callback => { expire = callback; });
  const request = await open(1, 'a');
  expire();
  await tick();
  assert.equal(records['scan:1'].verdict, 'UNKNOWN');
  request.finish('MALICIOUS');
  await tick();
  assert.equal(records['scan:1'].verdict, 'UNKNOWN');
});
