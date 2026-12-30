// Chromium with unpacked extension support, disposable profile, loopback only.
import {cpSync,readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';

const calls=[];
const server=createServer((req,res)=>{
  if(req.url==='/detect' && req.method==='POST'){
    let body='';
    req.on('data',part=>body+=part);
    req.on('end',()=>{
      calls.push(body);
      res.setHeader('Content-Type','application/json');
      res.end(JSON.stringify({url:origin,label:'SAFE',score:0,confidence:'100%',reasons:['Fixture']}));
    });
  }else if(req.url.startsWith('/late.html')){
    res.setHeader('Content-Type','text/html');
    res.end(readFileSync('tests/extension/fixtures/late.html'));
  }else res.writeHead(404).end();
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const second=createServer(server.listeners('request')[0]);
await new Promise(resolve=>second.listen(0,'127.0.0.2',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const tmp=mkdtempSync('/tmp/ss-privacy-'),dir=tmp+'/extension';
cpSync('extension',dir,{recursive:true});
for(const file of ['background.js','manifest.json']){
  const path=dir+'/'+file;
  writeFileSync(path,readFileSync(path,'utf8').replaceAll('http://127.0.0.1:8000',origin));
}
const browser=spawn(process.env.CHROME_BIN||'chromium',[
  '--headless','--disable-background-networking','--no-first-run','--user-data-dir='+tmp+'/profile',
  '--disable-extensions-except='+dir,'--load-extension='+dir,'--remote-debugging-pipe','about:blank'
],{stdio:['ignore','ignore','inherit','pipe','pipe']});
browser.once('close',()=>rmSync(tmp,{recursive:true,force:true,maxRetries:3}));
const pending = new Map();
let count=0,buffer='';
browser.stdio[4].setEncoding('utf8').on('data', chunk=>{
  const parts=(buffer+chunk).split('\0');
  buffer=parts.pop();
  for(const part of parts){
    const message=JSON.parse(part);
    pending.get(message.id)?.(message);
    pending.delete(message.id);
  }
});
function call(method,params={},sessionId){
  return new Promise((resolve,reject)=>{
    const id=++count;
    pending.set(id, msg=>msg.error?reject(Error(msg.error.message)):resolve(msg.result));
    browser.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');
  });
}
async function open(url){
  const {targetId}=await call('Target.createTarget',{url});
  const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
  return async expression=>{
    const result=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},sessionId);
    if(result.exceptionDetails)throw Error(result.exceptionDetails.exception.description);
    return result.result.value;
  };
}
async function until(fn){
  for(let i=0;i<80;i++){const value=await fn();if(value)return value;await wait(50)}
  throw Error('Timed out waiting for '+fn);
}
const timer=setTimeout(()=>{browser.kill();process.exitCode=1},20000);
try{
  const worker=await until(async()=> (await call('Target.getTargets')).targetInfos.find(
    t=>t.type==='service_worker'&&t.url.endsWith('/background.js')));
  // A second loopback address is outside the extension host grant.
  const denied=await open('http://127.0.0.2:'+second.address().port+'/late.html');
  await until(()=>denied('!!document.querySelector("#show")'));
  const page=await open(origin+'/late.html?TEST_ONLY_42#TEST_ONLY_42');
  await until(()=>page('!!document.querySelector("#show")'));
  const popup=await open(new URL('popup.html',worker.url).href);
  await until(()=>popup('!!globalThis.chrome?.storage?.session && document.readyState==="complete"'));
  await popup(`(async()=>{
    const [tab]=await chrome.tabs.query({url:"http://127.0.0.1/*"});
    const frame=await chrome.webNavigation.getFrame({tabId:tab.id,frameId:0});
    window.send=(monitor,type='rescan')=>chrome.runtime.sendMessage({type,monitor,tabId:tab.id,documentId:frame.documentId});
    window.record=async()=>Object.values(await chrome.storage.session.get(null))[0];
  })()`);
  assert.equal(calls.length,0);
  assert.equal(await popup('send(false)'),true);
  await until(()=>popup('record().then(r=>r?.verdict==="LOW_RISK")'));
  await page('document.querySelector("#show").click()');
  await wait(300);
  assert.equal(await popup('record().then(r=>r.revision)'),1);
  assert.equal(await popup('send(true)'),true);
  await until(()=>popup('record().then(r=>r?.evidence==="form")'));
  await page('document.forms[0].remove()');
  await until(()=>popup('record().then(r=>r?.revision===3 && r.verdict==="LOW_RISK")'));
  const stored=await popup('Promise.all([chrome.storage.local.get(null), chrome.storage.session.get(null)])');
  assert.doesNotMatch(JSON.stringify(stored),/TEST_ONLY_42|127\.0\.0\.1/);
  assert.deepEqual(stored[0],{});
  assert.equal(await popup('send(false,"stop-monitoring")'),true);
  assert.deepEqual(await popup('chrome.storage.session.get(null)'),{});
  assert.deepEqual(calls,[JSON.stringify({url:origin}),JSON.stringify({url:origin})]);
  assert.equal(await popup(`(async()=>{
    const frameList=await Promise.all((await chrome.tabs.query({})).map(
      t=>chrome.webNavigation.getFrame({tabId:t.id,frameId:0}).then(frame=>({frame,id:t.id}))));
    const {id,frame}=frameList.find(t=>t.frame?.url.startsWith('http://127.0.0.2:'));
    return chrome.runtime.sendMessage({type:'rescan',monitor:true,tabId:id,documentId:frame.documentId});
  })()`),true);
  const result=await popup('record()');
  assert.equal(result.verdict,'UNKNOWN');
  assert.equal(result.evidence,'access');
  assert.equal(result.monitor,false);
  assert.equal(calls.length,2);
  await denied('location.replace("about:blank")');
  await until(()=>popup('record().then(r=>!r)'));
  console.log('PASS denied access and navigation cleanup');
  console.log('PASS unpacked extension: manual, opt-in, mutation, stop, storage and origin-only POST');
}finally{clearTimeout(timer);server.close();second.close();browser.kill()}
