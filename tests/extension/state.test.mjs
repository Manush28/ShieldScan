import { createMockDetector, deferredScan } from './mock-detector.mjs';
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
    async getFrame({ tabId }) { return { documentId: documents[tabId], documentLifecycle: 'active',
      url: 'https://portal.example/path?q=TEST_ONLY_42#marker' }; }
  };
  const chrome = {
    runtime: { id: 'test', getURL: file=>'chrome-extension://test/'+file, onMessage: event() },
    scripting: { executeScript: async () => [] }, storage: { session }, webNavigation: nav,
    tabs: { sendMessage: async () => ({ state: 'empty' }), onRemoved: event(), onReplaced: event(), onActivated: event(), query: async () => [{ id: 1 }] },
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
  async function open(tabId, documentId, change, monitor = true) {
    documents[tabId] = documentId;
    if (change) {
      await change.fire({ tabId, documentId, frameId: 0, documentLifecycle: 'active',
        url: 'https://portal.example/path?q=TEST_ONLY_42#marker' });
    } else {
      await new Promise(resolve => chrome.runtime.onMessage.fire(
        {type:'rescan', tabId, documentId, monitor},
        {id:'test', url:chrome.runtime.getURL('popup.html')}, resolve));
    }
    return requests.at(-1);
  }
  return { open, records, badges, nav, chrome, requests, context };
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
  assert.equal(c, b); // Same origin lookup, different contextual revision.
  assert.equal(records['scan:1'].revision, 2);
  c.finish('SAFE');
  await tick();
  const snapshot = structuredClone(records);
  a.finish('MALICIOUS');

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
  let verdict;
  const context = vm.createContext({
    chrome, URL, document: { getElementById: eventTarget, querySelector: eventTarget },
    ui: { action:{}, more:{}, show(value){ verdict=value; } }
  });
  function eventTarget() { return {addEventListener(){}}; }
  vm.runInContext(source('scan.js'), context);
  vm.runInContext(source('popup.js'), context);
  await tick();
  assert.equal(verdict, 'LOW_RISK');
  docs[1] = 'new';
  await chrome.tabs.onActivated.fire();
  assert.equal(verdict, 'UNKNOWN');
});

test('missing host permission skips the request', async () => {
  const { chrome, open, records } = browser();
  chrome.scripting.executeScript = async () => { throw Error('denied'); };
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

const form = { state: 'form', formVisible: true, passwordFieldPresent: true, actionRelation: 'absent' };
function notify(chrome, overrides = {}) {
  chrome.runtime.onMessage.fire({ type: 'forms-changed' }, {
    id: 'test', tab: { id: 1 }, documentId: 'a', frameId: 0, documentLifecycle: 'active', ...overrides
  });
  return tick();
}

test('a delayed form rechecks locally and sends only browser-v0 fields to the mock', async () => {
  const { open, chrome, records, context, requests } = browser();
  (await open(1, 'a')).finish('SAFE');
  await tick();
  assert.equal(records['scan:1'].verdict, 'LOW_RISK');
  let captured, target;
  context.detectForm = request => {
    captured = structuredClone(request);
    return createMockDetector('REVIEW')(request);
  };
  chrome.tabs.sendMessage = async (id, message, options) => {
    target = [id, options.documentId];
    return form;
  };
  await notify(chrome);
  assert.deepEqual(target, [1, 'a']);
  assert.equal(records['scan:1'].verdict, 'REVIEW');
  assert.deepEqual(captured, {
    schema: 'browser-v0', requestId: records['scan:1'].requestId, host: 'portal.example',
    scheme: 'https', formVisible: true, passwordFieldPresent: true, actionRelation: 'absent'
  });
  assert.equal(requests.length, 1);
});

test('without a form detector keep warnings, never imply safe, ignore stale or framed notifications', async () => {
  for (const [label, expected] of [['SAFE', 'UNKNOWN'], ['MALICIOUS', 'HIGH_RISK']]) {
    const { open, chrome, records, requests } = browser();
    (await open(1, 'a')).finish(label);
    await tick();
    chrome.tabs.sendMessage = async () => form;
    await notify(chrome, { documentId: 'old' });
    await notify(chrome, { frameId: 2 });
    await notify(chrome, { id: 'other' });
    assert.equal(records['scan:1'].revision, 1);
    await notify(chrome);
    assert.equal(records['scan:1'].verdict, expected);
    assert.equal(requests.length, 1);
  }
});

test('a history change supersedes a pending form response without another fetch', async () => {
  const { open, chrome, nav, records, context, requests } = browser();
  (await open(1, 'a')).finish('SAFE');
  await tick();
  const delayed = deferredScan('HIGH_RISK');
  context.detectForm = delayed.detect;
  chrome.tabs.sendMessage = async () => form;
  await notify(chrome);
  assert.equal(records['scan:1'].verdict, 'PENDING');
  chrome.tabs.sendMessage = async () => ({ state: 'empty' });
  await open(1, 'a', nav.onHistoryStateUpdated);
  await tick();
  delayed.release();
  await tick();
  assert.equal(records['scan:1'].verdict, 'LOW_RISK');
  assert.equal(records['scan:1'].revision, 3);
  assert.equal(requests.length, 1);
});

test('popup retry starts a fresh scan only for the same document', async () => {
  const { chrome, open, records, requests } = browser();
  chrome.runtime.getURL = file => 'chrome-extension://test/' + file;
  const sender = {id:'test',url:chrome.runtime.getURL('popup.html')};
  (await open(1, 'a')).finish('SAFE');
  await tick();
  const old = records['scan:1'].requestId;
  const retry = documentId => new Promise(resolve => chrome.runtime.onMessage.fire(
    {type:'rescan', tabId:1, documentId}, sender, resolve));
  assert.equal(await retry('stale'), false);
  assert.equal(requests.length, 1);
  assert.equal(await retry('a'), true);
  assert.equal(records['scan:1'].verdict, 'PENDING');
  assert.notEqual(records['scan:1'].requestId, old);
  requests[1].finish('SUSPICIOUS');
  await tick();
  assert.equal(records['scan:1'].verdict, 'REVIEW');
});

test('exit targets the verified document and expires after navigation', async () => {
  const docs = {};
  const { chrome, open } = browser({}, docs);
  const context = vm.createContext({chrome, URL});
  vm.runInContext(source('scan.js'), context);
  (await open(1, 'a')).finish('MALICIOUS');
  await tick();
  const scan = await context.readScan(1);
  const exits = [];
  chrome.tabs.sendMessage = async (tabId, message, options) => {
    exits.push([tabId, message.type, options.documentId]);
    return true;
  };
  await context.leaveSite(scan);
  docs[1] = 'b';
  await assert.rejects(context.leaveSite(scan), /Expired/);
  assert.deepEqual(exits, [[1, 'leave-site', 'a']]);
});

test('manual scan never starts monitoring and a route change expires it',async()=>{
  const {open,nav,chrome,records,requests}=browser();
  const messages=[];
  chrome.tabs.sendMessage=async(id,message)=>{ messages.push(message);return {state:'empty'}; };
  await open(1,'a',nav.onHistoryStateUpdated);
  assert.equal(requests.length,0);
  (await open(1,'a',null,false)).finish('SAFE');
  await tick();
  await notify(chrome);
  assert.equal(messages.length,1);
  assert.equal(messages[0].monitor,false);
  assert.equal(records['scan:1'].revision,1);
  await open(1,'a',nav.onHistoryStateUpdated);
  assert.equal(records['scan:1'],undefined);
  assert.equal(requests.length,1);
  assert.doesNotMatch(JSON.stringify([messages,records,requests]),/TEST_ONLY|#marker/);
});

test('stopping monitoring clears state without another origin check',async()=>{
  const {open,chrome,records,requests}=browser();
  (await open(1,'a')).finish('SAFE');
  await tick();
  chrome.tabs.sendMessage=async(id,msg,opts)=>id===1 && msg.type==='stop-monitoring' && opts.documentId==='a';
  const ok=await new Promise(resolve=>chrome.runtime.onMessage.fire(
    {type:'stop-monitoring',tabId:1,documentId:'a'},
    {id:'test',url:chrome.runtime.getURL('popup.html')},resolve));
  assert.equal(ok,true);
  await notify(chrome);
  assert.deepEqual(records,{});
  assert.equal(requests.length,1);
});

for (const persistent of [false, true]) {
  test('form change clears stale green after ' + (persistent ? 'persistent' : 'temporary') + ' lookup failure', async () => {
    const { open, nav, chrome, records, badges, requests } = browser({}, {}, fastRetry);
    (await open(1, 'a')).finish('SAFE');
    await tick();
    assert.equal(badges[1].text, '✓');
    const lookup = nav.getFrame;
    let calls = 0;
    nav.getFrame = async args => {
      if (++calls === 1 || persistent) throw Error('lookup failed');
      return lookup(args);
    };
    chrome.tabs.sendMessage = async () => form;
    await notify(chrome);
    assert.equal(records['scan:1'].verdict, 'UNKNOWN');
    assert.equal(badges[1].text, '?');
    assert.equal(requests.length, 1);
    if (persistent) assert.equal(calls, 3);
    else assert.equal(records['scan:1'].revision, 2);
  });
}

test('route during failed injection cannot inherit requested monitoring', async () => {
  const { open, chrome, nav, records, requests } = browser();
  const injection = Promise.withResolvers();
  chrome.scripting.executeScript = () => injection.promise;
  const pending = open(1, 'a');
  await tick();
  const initial = records['scan:1'].monitor;
  const route = open(1, 'a', nav.onHistoryStateUpdated);
  await tick();
  injection.reject(Error('denied'));
  await Promise.all([pending, route]);
  await tick();
  assert.equal(records['scan:1'].monitor, false);
  assert.equal(records['scan:1'].verdict, 'UNKNOWN');
  assert.equal(initial, false);
  assert.equal(requests.length, 0);
});

test('observer startup failure never confirms monitoring', async () => {
  const { open, chrome, records, requests } = browser();
  chrome.tabs.sendMessage = async () => { throw Error('no listener'); };
  await open(1, 'a');
  requests[0]?.finish('SAFE');
  await tick();
  assert.equal(records['scan:1'].monitor, false);
  assert.equal(records['scan:1'].verdict, 'UNKNOWN');
});

test('navigation during form recovery protects the replacement document', async () => {
  const { open, nav, chrome, records, badges, requests } = browser();
  (await open(1, 'a')).finish('SAFE');
  await tick();
  const lookup = nav.getFrame;
  nav.getFrame = async () => null;
  await notify(chrome);
  nav.onBeforeNavigate.fire({ tabId: 1, frameId: 0 });
  nav.getFrame = lookup;
  (await open(1, 'b')).finish('MALICIOUS');
  await tick();
  assert.equal(records['scan:1'].documentId, 'b');
  assert.equal(records['scan:1'].verdict, 'HIGH_RISK');
  assert.equal(badges[1].text, '!');
  assert.equal(requests.length, 2);
});

test('monitoring waits for observer acknowledgement across a route change', async () => {
  const { open, chrome, records, nav } = browser();
  const observer = Promise.withResolvers();
  chrome.tabs.sendMessage = () => observer.promise;
  const pending = open(1, 'a');
  await tick();
  await open(1, 'a', nav.onHistoryStateUpdated);
  assert.equal(records['scan:1'].monitor, false);
  observer.resolve({ state: 'empty' });
  (await pending).finish('SAFE');
  await tick();
  assert.equal(records['scan:1'].monitor, true);
  assert.equal(records['scan:1'].verdict, 'LOW_RISK');
});

for (const failAt of [2, 3]) {
  test('lookup outage at form publication step ' + (failAt - 1) + ' retires stale green', async () => {
    const { open, nav, chrome, records, badges, requests } = browser({}, {}, fastRetry);
    (await open(1, 'a')).finish('SAFE');
    await tick();
    const lookup = nav.getFrame;
    let calls = 0;
    nav.getFrame = async args => ++calls >= failAt ? null : lookup(args);
    await notify(chrome);
    assert.equal(records['scan:1'].verdict, 'UNKNOWN');
    assert.equal(badges[1].text, '?');
    assert.equal(requests.length, 1);
  });
}

for (const event of ['onHistoryStateUpdated', 'onReferenceFragmentUpdated']) {
  test(event + ' retires a stale safe verdict when all document lookups fail', async () => {
    const { open, nav, records, badges, requests } = browser({}, {}, fastRetry);
    (await open(1, 'a')).finish('SAFE');
    await tick();
    assert.equal(records['scan:1'].verdict, 'LOW_RISK');
    assert.equal(badges[1].text, '✓');

    let attempts = 0;
    nav.getFrame = async () => {
      attempts++;
      throw Error('document lookup unavailable');
    };
    await open(1, 'a', nav[event]);

    assert.equal(attempts, 3);
    assert.equal(records['scan:1'].verdict, 'UNKNOWN');
    assert.equal(records['scan:1'].monitor, true);
    assert.deepEqual(badges[1], { text: '?', color: '#555555' });
    assert.equal(requests.length, 1);
  });
}
