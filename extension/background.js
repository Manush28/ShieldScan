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
async function current(scan, changedRecord = null) {
  const { tabId, documentId } = scan;
  for (const delay of [0, 25, 75]) {
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    if (active.get(tabId) !== scan) return false;
    const frame = await chrome.webNavigation.getFrame({ tabId, frameId: 0 }).catch(() => null);
    if (active.get(tabId) !== scan) return false;
    if (frame?.documentId) return frame.documentId === documentId && frame;
  }

  // Only downgrade our own record. A form notification from the active
  // top document can also retire its old badge if both lookups fail.
  const frames = await chrome.webNavigation.getAllFrames({ tabId }).catch(() => null);
  const top = frames?.find(frame => frame.frameId === 0);
  if (top?.documentId && top.documentId !== documentId) return false;
  const name = key(tabId);
  const saved = (await store.get(name))[name];
  const owner = changedRecord || scan;
  if (active.get(tabId) !== scan || saved?.requestId !== owner.requestId ||
      saved.documentId !== documentId || saved.revision !== owner.revision) return false;
  await store.set({ [name]: { ...saved, verdict: 'UNKNOWN' } });
  if (active.get(tabId) === scan && (changedRecord || top?.documentId === documentId)) {
    await setBadge(tabId, 'UNKNOWN');
  }
  return null;
}

async function publish(scan, verdict, changedRecord = null) {
  const { tabId, documentId, revision, requestId } = scan;
  if (!await current(scan, changedRecord)) return false;
  await store.set({ [key(tabId)]: { tabId, documentId, revision, requestId, verdict, monitor: Boolean(scan.monitor), evidence: scan.evidence || null } });
  if (!await current(scan, changedRecord ? scan : null)) return false;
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

// Replace this adapter only after the local detector contract is approved.
async function detectForm(request) {
  return null;
}

async function contextualVerdict(scan, hostname, protocol, summary) {
  if (hasExactFields(summary, ['state']) && summary.state === 'empty') return scan.originResult;
  if (hasExactFields(summary, ['state', 'formVisible', 'passwordFieldPresent', 'actionRelation'])
      && summary.state === 'form' && typeof summary.formVisible === 'boolean'
      && typeof summary.passwordFieldPresent === 'boolean'
      && ['absent', 'unsupported', 'same-origin', 'cross-origin'].includes(summary.actionRelation)) {
    const request = {
      schema: 'browser-v0', requestId: scan.requestId, host: hostname,
      scheme: protocol.slice(0, -1), formVisible: summary.formVisible,
      passwordFieldPresent: summary.passwordFieldPresent, actionRelation: summary.actionRelation
    };
    const reply = validateBrowserReply(await detectForm(request), scan.requestId);
    if (reply) {
      if (reply.reasons.includes('DOMAIN_MISMATCH')) scan.evidence = 'domain';
      else if (summary.actionRelation === 'cross-origin' && reply.reasons.includes('CHECK_DESTINATION'))
        scan.evidence = 'destination';
      return reply.verdict;
    }
  }
  // No contextual decision yet. Never erase a warning or imply a form is safe.
  scan.evidence = 'form';
  const origin = await scan.originResult;
  return ['HIGH_RISK', 'REVIEW'].includes(origin) ? origin : 'UNKNOWN';
}

function assess({ tabId, frameId, documentId, url, documentLifecycle }, mode, monitor = false) {
  if (frameId !== 0 || documentLifecycle !== 'active') return;
  const previous = active.get(tabId);
  const sameDocument = previous?.documentId === documentId;
  // A DOM mutation must never generate another network request.
  const reuse = ['form','route'].includes(mode) && sameDocument;
  if (mode === "rescan") previous?.controller?.abort();
  else if (!reuse) invalidate(tabId);
  if (!documentId || !/^https?:\/\//.test(url)) return;
  const scan = {
    tabId, documentId, requestId: crypto.randomUUID(),
    monitor: reuse && previous.monitor,
    initializing: mode === 'rescan' && monitor,
    revision: sameDocument ? previous.revision + 1 : 1,
    controller: (reuse && previous.controller) || new AbortController(),
    originResult: reuse ? previous.originResult : undefined
  };
  active.set(tabId, scan);
  return enqueue(tabId, async () => {
    if (!await publish(scan, 'PENDING', mode === 'form' ? previous : null)) {
      scan.initializing = false;
      return;
    }
    const { origin, protocol, hostname } = new URL(url);
    // Chrome checks activeTab for this exact document before any detector call.
    if (mode === 'rescan') {
      try {
        await chrome.scripting.executeScript({
          target: {tabId, documentIds:[documentId]}, files:['forms.js']
        });
      } catch {
        scan.initializing = false;
        scan.evidence = 'access';
        return publish(scan, 'UNKNOWN');
      }
    }
    if (!await current(scan)) {
      scan.initializing = false;
      return;
    }
    const requested = reuse ? previous.monitor : monitor;
    // forms.js replies only after installing the observer when requested.
    const summary = await chrome.tabs.sendMessage(tabId,
      { type: 'read-forms', monitor: requested }, { documentId }).catch(() => null);
    scan.initializing = false;
    if (active.get(tabId) !== scan) return;
    if (!['empty', 'form', 'incomplete'].includes(summary?.state)) {
      scan.monitor = false;
      scan.evidence = 'access';
      return publish(scan, 'UNKNOWN');
    }
    scan.monitor = requested;
    if (!reuse && requested && !await publish(scan, 'PENDING')) return;
    if (!scan.originResult && reuse) {
      // After a restart a saved warning can still be displayed, but never
      // infer an origin-only allow from a previously combined decision.
      const saved = sameDocument ? previous.verdict : undefined;
      scan.originResult = Promise.resolve(['REVIEW', 'HIGH_RISK'].includes(saved) ? saved : 'UNKNOWN');
    }
    if (!scan.originResult) {
      const { signal } = scan.controller;
      const timer = setTimeout(() => {
        scan.evidence = 'timeout';
        scan.controller.abort();
      }, 10000);
      const expired = new Promise(resolve => {
        signal.addEventListener('abort', () => resolve('UNKNOWN'), { once: true });
      });
      scan.originResult = Promise.race([detect(origin, signal), expired])
        .catch(() => 'UNKNOWN').finally(() => clearTimeout(timer));
    }
    const result = contextualVerdict(scan, hostname, protocol, summary);
    result.catch(() => 'UNKNOWN')
      .then(verdict => enqueue(tabId, () => publish(scan, verdict)));
  });
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (['rescan','stop-monitoring'].includes(message?.type) && sender.id === chrome.runtime.id &&
      sender.url === chrome.runtime.getURL('popup.html')) {
    const { tabId, documentId } = message;
    if (!Number.isInteger(tabId) || !documentId) { respond(false); return; }
    resume.then(async () => {
      const before = active.get(tabId);
      const frame = await chrome.webNavigation.getFrame({tabId,frameId:0});
      if (!frame || frame.documentId !== documentId || frame.documentLifecycle !== 'active' ||
          active.get(tabId) !== before || !/^https?:\/\//.test(frame.url)) return respond(false);
      if (message.type === 'stop-monitoring') {
        if (!before?.monitor || before.documentId !== documentId) return respond(false);
        const stopped=await chrome.tabs.sendMessage(tabId,{type:'stop-monitoring'},{documentId});
        if (!stopped) return respond(false);
        if (active.get(tabId)?.documentId === documentId) await invalidate(tabId);
      } else {
        await assess({...frame, tabId, frameId:0}, 'rescan', message.monitor === true);
      }
      respond(true);
    }).catch(() => respond(false));
    return true;
  }
  if (sender.id !== chrome.runtime.id || sender.frameId !== 0 || !sender.documentId ||
      sender.documentLifecycle !== 'active' || !sender.tab || message?.type !== 'forms-changed') return;
  const tabId = sender.tab.id;
  const documentId = sender.documentId;
  resume.then(async () => {
    const before = active.get(tabId);
    if (!before?.monitor || before.documentId !== documentId) return;
    // Supersede any pending verdict before retrying. Keep the record identity
    // until we can start a new revision or mark this one incomplete.
    const pending = { ...before };
    active.set(tabId, pending);
    return enqueue(tabId, async () => {
      const frame = await current(pending, before);
      if (!frame || active.get(tabId) !== pending) return;
      // assess queues its own work on this tab.
      assess({ ...frame, frameId: 0, tabId, documentLifecycle: sender.documentLifecycle }, 'form');
    });
  }).catch(() => {});
});

const nav = chrome.webNavigation;
nav.onBeforeNavigate.addListener(({tabId, frameId}) => {
  if (frameId !== 0) return;
  if (active.has(tabId)) return invalidate(tabId);
  return resume.then(() => { if (active.has(tabId)) return invalidate(tabId); });
});
async function routeChanged(event) {
  if (event.frameId !== 0 || event.documentLifecycle !== 'active') return;
  await resume;
  const scan = active.get(event.tabId);
  if (scan?.documentId !== event.documentId) return;
  // The first snapshot covers same-document changes during injection.
  if (scan.initializing) return;
  if (scan.monitor) return assess(event, 'route');
  return invalidate(event.tabId);
}
nav.onHistoryStateUpdated.addListener(routeChanged);
nav.onReferenceFragmentUpdated.addListener(routeChanged);
chrome.tabs.onRemoved.addListener(id => invalidate(id, true));
chrome.tabs.onReplaced.addListener((added, removed) => {
  invalidate(removed, true);
  invalidate(added);
});

// Register listeners synchronously. A restarted worker cannot resume a fetch.
const resume = store.get(null).then(async records => {
  const restoring = [];
  for (const [name, record] of Object.entries(records)) {
    if (!name.startsWith('scan:')) continue;
    const id = record.tabId;
    restoring.push(enqueue(id, async () => {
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
    }));
  }
  await Promise.all(restoring);
});
