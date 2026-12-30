// Read the hostname only from the current top-level document. Never put it
// into the warning URL, session storage or the detector's text fields.
async function readScan(tabId) {
  const key = 'scan:'+tabId;
  const record = (await chrome.storage.session.get(key))[key];
  const frame = await chrome.webNavigation.getFrame({tabId,frameId:0});
  if(!frame?.documentId || !/^https?:\/\//.test(frame.url) || frame.documentLifecycle!=='active') return null;
  const host = new URL(frame.url).hostname;
  if(record?.tabId===tabId && record.documentId===frame.documentId) return {...record,host};
  return {tabId,documentId:frame.documentId,host,verdict:'UNKNOWN'};
}

async function leaveSite(scan) {
  const latest = await readScan(scan.tabId);
  if(!latest || latest.requestId!==scan.requestId || latest.documentId!==scan.documentId ||
      !['REVIEW','HIGH_RISK'].includes(latest.verdict)) throw Error('Expired warning');
  const acknowledged = await chrome.tabs.sendMessage(scan.tabId,{type:'leave-site'},{documentId:scan.documentId});
  if (acknowledged !== true) throw Error('Exit unavailable');
}
