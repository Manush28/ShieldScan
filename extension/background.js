importScripts('response-validation.js');

const store = chrome.storage.session;
const key = id => 'scan:' + id;
const queues = new Map();
const active = new Map();
const badges = {
  PENDING: ['?', '#555555'], UNKNOWN: ['?', '#555555'],
  LOW_RISK: ['✓', '#187640'], REVIEW: ['!', '#ad5800'], HIGH_RISK: ['!', '#b62121']
};

// Serialize writes per tab, never wait for the detector inside the queue.
function enqueue(id, work) {
  const next = (queues.get(id) || Promise.resolve()).then(work).catch(() => {
    console.warn('ShieldScan could not update tab state');
  });
  queues.set(id, next);
  next.then(() => {
    if (queues.get(id) === next) queues.delete(id);
  });
  return next;
}

async function setBadge(tabId, verdict) {
  const [text, color] = badges[verdict];
  await Promise.all([
    chrome.action.setBadgeText({ tabId, text }),
    chrome.action.setBadgeBackgroundColor({ tabId, color })
  ]);
}

// A different document is definitive. Only missing identity warrants retries.
async function current(scan) {
  const { tabId, documentId } = scan;
  for (const delay of [0, 25, 75]) {
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    if (active.get(tabId) !== scan) return false;
    const frame = await chrome.webNavigation.getFrame({ tabId, frameId: 0 }).catch(() => null);
    if (active.get(tabId) !== scan) return false;
    if (frame?.documentId) return frame.documentId === documentId;
  }

  // Only downgrade our own record. The neutral pending badge also works
  // when Chrome cannot confirm the document for a tab-wide badge update.
  const frames = await chrome.webNavigation.getAllFrames({ tabId }).catch(() => null);
  const top = frames?.find(frame => frame.frameId === 0);
  if (top?.documentId && top.documentId !== documentId) return false;
  const name = key(tabId);
  const saved = (await store.get(name))[name];
  if (active.get(tabId) !== scan || saved?.requestId !== scan.requestId ||
      saved.documentId !== documentId || saved.revision !== scan.revision) return false;
  await store.set({ [name]: { ...saved, verdict: 'UNKNOWN' } });
  if (active.get(tabId) === scan && top?.documentId === documentId) {
    await setBadge(tabId, 'UNKNOWN');
  }
  return null;
}

async function publish(scan, verdict) {
  const { tabId, documentId, revision, requestId } = scan;
  if (!await current(scan)) return false;
  await store.set({ [key(tabId)]: { tabId, documentId, revision, requestId, verdict } });
  if (!await current(scan)) return false;
  await setBadge(tabId, verdict);
  return true;
}

// Temporary compatibility path until the reviewed local adapter is available.
async function detect(origin, signal) {
  const response = await fetch('http://127.0.0.1:8000/detect', {
    method: 'POST', signal, redirect: 'error', credentials: 'omit',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: origin })
  });
  if (!response.ok) return 'UNKNOWN';
  const data = await response.json();
  return signal.aborted ? 'UNKNOWN' : legacyVerdict(data, origin);
}

function invalidate(tabId, closed = false) {
  active.get(tabId)?.controller?.abort();
  active.delete(tabId);
  return enqueue(tabId, async () => {
    await store.remove(key(tabId));
    if (!closed) await chrome.action.setBadgeText({ tabId, text: '' });
  });
}

function assess({ tabId, frameId, documentId, url, documentLifecycle }) {
  if (frameId !== 0 || documentLifecycle !== 'active') return;
  const previous = active.get(tabId);
  invalidate(tabId);
  if (!documentId || !/^https?:\/\//.test(url)) return;
  const scan = {
    tabId, documentId, requestId: crypto.randomUUID(),
    revision: previous?.documentId === documentId ? previous.revision + 1 : 1,
    controller: new AbortController()
  };
  active.set(tabId, scan);
  return enqueue(tabId, async () => {
    if (!await publish(scan, 'PENDING')) return;
    // Navigation metadata alone does not establish site access.
    const { origin, protocol, hostname } = new URL(url);
    const allowed = await chrome.permissions.contains({
      origins: [protocol + '//' + hostname + '/*']
    }).catch(() => false);
    if (!allowed) return publish(scan, 'UNKNOWN');
    if (!await current(scan)) return;
    const { signal } = scan.controller;
    const timer = setTimeout(() => scan.controller.abort(), 10000);
    const expired = new Promise(resolve => {
      signal.addEventListener('abort', () => resolve('UNKNOWN'), { once: true });
    });
    Promise.race([detect(origin, signal), expired])
      .catch(() => 'UNKNOWN')
      .then(verdict => enqueue(tabId, () => publish(scan, verdict)))
      .finally(() => clearTimeout(timer));
  });
}

const nav = chrome.webNavigation;
nav.onBeforeNavigate.addListener(({ tabId, frameId }) => {
  if (frameId === 0) invalidate(tabId);
});
nav.onCommitted.addListener(assess);
nav.onHistoryStateUpdated.addListener(assess);
nav.onReferenceFragmentUpdated.addListener(assess);
chrome.tabs.onRemoved.addListener(id => invalidate(id, true));
chrome.tabs.onReplaced.addListener((added, removed) => {
  invalidate(removed, true);
  invalidate(added);
});

// Register listeners synchronously. A restarted worker cannot resume a fetch.
store.get(null).then(records => {
  for (const [name, record] of Object.entries(records)) {
    if (!name.startsWith('scan:')) continue;
    const id = record.tabId;
    enqueue(id, async () => {
      if (active.has(id)) return;
      const saved = (await store.get(name))[name];
      if (active.has(id) || saved?.requestId !== record.requestId) return;
      active.set(id, saved);
      const status = await current(saved);
      if (status) {
        await publish(saved, saved.verdict === 'PENDING' ? 'UNKNOWN' : saved.verdict);
      } else if (status === false && active.get(id) === saved) {
        invalidate(id);
      }
    });
  }
});
