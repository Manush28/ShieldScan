const statusText = document.getElementById('status');
const messages = {
  PENDING: 'Checking this page…',
  UNKNOWN: 'Scan incomplete.',
  LOW_RISK: 'No strong warning signs found.',
  REVIEW: 'Review this site before signing in.',
  HIGH_RISK: 'High risk. Leave this site before signing in.'
};
let version = 0;
async function refresh() {
  const read = ++version;
  statusText.textContent = messages.PENDING;
  let message = messages.UNKNOWN;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const name = 'scan:' + tab.id;
    const record = (await chrome.storage.session.get(name))[name];
    const frame = await chrome.webNavigation.getFrame({ tabId: tab.id, frameId: 0 });
    if (record?.tabId === tab.id && frame?.documentId === record.documentId) {
      message = messages[record.verdict] || messages.UNKNOWN;
    }
  } catch {
    // A closing tab or unavailable frame has no usable decision.
  }
  if (read === version) statusText.textContent = message;
}
chrome.storage.session.onChanged.addListener(refresh);
chrome.tabs.onActivated.addListener(refresh);
refresh();
