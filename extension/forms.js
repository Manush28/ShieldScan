(() => {
  // Repeated manual scans reuse the isolated-world listener.
  if (globalThis.shieldScanReady) return;
  globalThis.shieldScanReady = true;
  const batchMs = 80;
  let timer, previous;

  function destination(form) {
    const action = Element.prototype.getAttribute.call(form, 'action')?.trim();
    if (!action) return 'absent';
    try {
      const target = new URL(action, document.baseURI);
      if (!['http:', 'https:'].includes(target.protocol)) return 'unsupported';
      return target.origin === location.origin ? 'same-origin' : 'cross-origin';
    } catch {
      return 'unsupported';
    }
  }

  function observe() {
    const forms = document.querySelectorAll('form');
    if (forms.length > 1) return { state: 'incomplete' };
    const form = forms[0];
    const passwords = document.querySelectorAll('input[type="password" i]');
    for (const field of passwords) {
      if (!form || field.form !== form) return { state: 'incomplete' };
    }
    if (!form) return { state: 'empty' };
    // Use native accessors even if a form control shadows a method by name.
    const rect = Element.prototype.getBoundingClientRect.call(form);
    return {
      state: 'form',
      formVisible: rect.width > 0 && rect.height > 0 && getComputedStyle(form).visibility === 'visible',
      passwordFieldPresent: passwords.length > 0,
      actionRelation: destination(form)
    };
  }

  function read() {
    try { return observe(); }
    catch { return { state: 'incomplete' }; }
  }

  function flush() {
    timer = undefined;
    const summary = read();
    const signature = JSON.stringify(summary);
    if (signature === previous) return;
    previous = signature;
    // The worker pulls a fresh snapshot from the exact sending document.
    chrome.runtime.sendMessage({ type: 'forms-changed' }).catch(() => { previous = undefined; });
  }

  const observer = new MutationObserver(() => {
    if (timer === undefined) timer = setTimeout(flush, batchMs);
  });
  function start() {
    observer.observe(document, {
      subtree: true, childList: true, attributes: true,
      attributeFilter: ['type', 'action', 'form', 'id', 'hidden', 'style', 'class', 'href', 'open']
    });
    flush();
  }

  function stop() {
    observer.disconnect();
    clearTimeout(timer);
    previous = timer = undefined;
  }
  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (message?.type === 'stop-monitoring' && sender.id === chrome.runtime.id) {
      stop();
      respond(true);
      return;
    }
    if (message?.type === "leave-site"  && sender.id === chrome.runtime.id &&
        ["popup.html", "block.html"].some(file => sender.url?.split("#")[0] === chrome.runtime.getURL(file))) {
      location.replace(chrome.runtime.getURL("exit.html"));
      respond(true);
      return;
    }
    if (message?.type === 'read-forms' && sender.id === chrome.runtime.id) {
      stop();
      const summary = read();
      previous = JSON.stringify(summary);
      if (message.monitor === true) start();
      respond(summary);
    }
  });
  addEventListener('pagehide', stop);
})();
