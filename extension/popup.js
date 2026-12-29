let version=0, displayed;
const monitor=document.querySelector('.monitor input');
const control=document.querySelector('.monitor');
monitor.onchange=async()=>{
  if(monitor.checked) return rescan(true);
  const scan=displayed;
  if(!scan?.monitor) return;
  try {
    const ok=await chrome.runtime.sendMessage({type:'stop-monitoring',tabId:scan.tabId,documentId:scan.documentId});
    if(!ok) throw Error('No active monitor');
  } catch {
    monitor.checked=true;
    ui.error('Could not confirm that monitoring stopped. Reload the page to end monitoring.');
  }
};
async function refresh() {
  const read=++version;
  try {
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    const scan=await readScan(tab.id);
    if(read!==version) return;
    displayed=scan;
    control.hidden=!scan || scan.verdict==='PENDING';
    monitor.checked=!!scan?.monitor;
    document.querySelector('.window').classList?.toggle('with-monitor',!control.hidden);
    ui.show(scan?.verdict,scan?.host,scan && !scan.requestId ? 'manual' : scan?.evidence);
  } catch {
    if(read!==version) return;
    control.hidden=true;
    displayed=null;
    ui.show('UNKNOWN');
  }
}

async function rescan(watch=monitor.checked){
  const scan=displayed;
  if(!scan) {
    ui.error('Open a regular web page to scan it.');
    return;
  }
  try {
    const ok=await chrome.runtime.sendMessage({type:'rescan',monitor:watch,tabId:scan.tabId,documentId:scan.documentId});
    if(!ok) throw Error('Page changed');
  } catch {
    monitor.checked=!!scan.monitor;
    ui.error('Could not start a scan. Reopen the popup on the current page.');
  }
}

ui.action.onclick=async()=>{
  if(!['REVIEW','HIGH_RISK'].includes(displayed?.verdict)) return rescan();
  try {
    await leaveSite(displayed);
    window.close();
  } catch {
    ui.error('Could not leave this page. Close the tab manually.');
  }
};
chrome.storage.session.onChanged.addListener(changes=>{
  if(!displayed || Object.hasOwn(changes,'scan:'+displayed.tabId)) refresh();
});
chrome.tabs.onActivated.addListener(()=>{displayed=null;ui.show('PENDING');return refresh()});
ui.show('PENDING');
refresh();
